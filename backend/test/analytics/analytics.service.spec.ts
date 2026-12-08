import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AnalyticsService } from '../../src/analytics/analytics.service';
import { createPrismaMock, PrismaMock } from '../helpers';

/**
 * V3-7 moved aggregation into PostgreSQL, so the service now talks to the
 * database through grouped/percentile SQL rather than loading tickets. These
 * tests stub those raw queries the way Postgres would answer them.
 */
describe('AnalyticsService', () => {
  let prisma: PrismaMock;
  let service: AnalyticsService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = createPrismaMock();
    service = new AnalyticsService(prisma as any);

    // Default: empty database. Individual tests override per column.
    prisma.$queryRawUnsafe.mockImplementation(async (sql: string) => {
      if (sql.includes('"status"')) return [{ key: 'OPEN', count: 2n }, { key: 'RESOLVED', count: 1n }];
      if (sql.includes('"priority"')) return [{ key: 'HIGH', count: 2n }, { key: 'LOW', count: 1n }];
      if (sql.includes('"category"')) return [{ key: 'NETWORK_VPN', count: 3n }];
      return [];
    });
    // Default raw-SQL results (trend + resolution stats); tests override.
    prisma.$queryRaw.mockResolvedValue([]);
    prisma.user.findMany.mockResolvedValue([]);
  });

  /** Sets the trend/resolution answers for one service call. */
  const stubRaw = (trend: unknown[], resolution: unknown[] = []) => {
    prisma.$queryRaw.mockImplementation(async (sql: TemplateStringsArray) => {
      const text = sql.join('');
      if (text.includes('date_trunc')) return trend;
      if (text.includes('PERCENTILE_CONT')) return resolution;
      return [];
    });
  };

  it('returns an empty-but-valid summary when there are no tickets', async () => {
    prisma.$queryRawUnsafe.mockResolvedValue([]);
    stubRaw([]);

    const summary = await service.summary(30);
    expect(summary.total).toBe(0);
    expect(summary.byStatus).toEqual([]);
    expect(summary.trend).toHaveLength(30);
    expect(summary.trend.every((p) => p.created === 0 && p.resolved === 0)).toBe(true);
    expect(summary.resolution).toEqual({
      averageMinutes: 0,
      medianMinutes: 0,
      fastestMinutes: 0,
      slowestMinutes: 0,
      samples: 0,
    });
  });

  it('counts tickets by status, priority and category in the database', async () => {
    prisma.$queryRawUnsafe.mockImplementation(async (sql: string) => {
      if (sql.includes('"status"')) {
        return [
          { key: 'OPEN', count: 1n },
          { key: 'RESOLVED', count: 1n },
          { key: 'CLOSED', count: 1n },
        ];
      }
      if (sql.includes('"priority"')) {
        return [{ key: 'HIGH', count: 2n }, { key: 'LOW', count: 1n }];
      }
      return [{ key: 'NETWORK_VPN', count: 1n }, { key: 'IDENTITY_IAM', count: 2n }];
    });
    stubRaw([]);

    const summary = await service.summary(30);
    expect(summary.total).toBe(3);
    expect(summary.open).toBe(1);
    expect(summary.resolved).toBe(1);
    expect(summary.closed).toBe(1);

    const priority = Object.fromEntries(summary.byPriority.map((s) => [s.key, s.count]));
    expect(priority).toEqual({ HIGH: 2, LOW: 1 });

    const category = Object.fromEntries(summary.byCategory.map((s) => [s.key, s.count]));
    expect(category).toEqual({ NETWORK_VPN: 1, IDENTITY_IAM: 2 });
  });

  it('reads the SLA met/breached split from the database', async () => {
    prisma.$queryRaw.mockImplementation(async (sql: TemplateStringsArray) => {
      const text = sql.join('');
      if (text.includes('slaRemainingMinutes')) return [{ met: 4n, breached: 2n }];
      return [];
    });

    const summary = await service.summary(30);
    expect(summary.slaMet).toBe(4);
    expect(summary.slaBreached).toBe(2);
  });

  it('maps day buckets onto a continuous trend line with zero-filled gaps', async () => {
    const today = new Date().toISOString().slice(0, 10);
    stubRaw([
      { bucket: new Date(), created: 2n, resolved: 1n },
    ]);

    const summary = await service.summary(30);
    expect(summary.trend).toHaveLength(30);
    // Today is the last point and carries the bucketed counts.
    expect(summary.trend[29]).toEqual({ day: today, created: 2, resolved: 1 });
    // Empty days stay zero rather than being dropped.
    expect(summary.trend.slice(0, 29).every((p) => p.created === 0)).toBe(true);
  });

  it('computes agent workload from the grouped workload query', async () => {
    prisma.user.findMany.mockResolvedValue([
      { id: 'agent-1', name: 'Kenji' },
      { id: 'agent-2', name: 'Elena' },
    ]);
    prisma.$queryRaw.mockImplementation(async (sql: TemplateStringsArray) => {
      const text = sql.join('');
      if (text.includes('FILTER (WHERE status NOT IN')) {
        return [
          { assigneeId: 'agent-1', open: 2n, done: 0n },
          { assigneeId: 'agent-2', open: 0n, done: 1n },
        ];
      }
      if (text.includes('date_trunc')) return [];
      return [];
    });

    const summary = await service.summary(30);
    const kenji = summary.agentWorkload.find((w) => w.agentId === 'agent-1')!;
    const elena = summary.agentWorkload.find((w) => w.agentId === 'agent-2')!;
    expect(kenji).toMatchObject({ open: 2, resolvedOrClosed: 0 });
    expect(elena).toMatchObject({ open: 0, resolvedOrClosed: 1 });
    // Sorted by open workload descending -> Kenji first.
    expect(summary.agentWorkload[0].agentId).toBe('agent-1');
  });

  it('includes agents with no tickets as zero workload', async () => {
    prisma.user.findMany.mockResolvedValue([
      { id: 'agent-1', name: 'Kenji' },
      { id: 'agent-2', name: 'Idle' },
    ]);
    prisma.$queryRaw.mockImplementation(async (sql: TemplateStringsArray) =>
      sql.join('').includes('FILTER (WHERE status NOT IN')
        ? [{ assigneeId: 'agent-1', open: 3n, done: 1n }]
        : [],
    );

    const summary = await service.summary(30);
    expect(summary.agentWorkload.find((w) => w.agentId === 'agent-2')).toMatchObject({
      open: 0,
      resolvedOrClosed: 0,
    });
  });

  it('reports resolution statistics computed by SQL', async () => {
    stubRaw(
      [],
      [{ samples: 3n, avg: 60, median: 60, fastest: 30, slowest: 90 }],
    );

    const stats = await service.summary(30).then((s) => s.resolution);
    expect(stats).toEqual({
      samples: 3,
      averageMinutes: 60,
      medianMinutes: 60,
      fastestMinutes: 30,
      slowestMinutes: 90,
    });
  });

  it('does not filter resolution statistics by the requested range', async () => {
    // Regression guard: the previous implementation accumulated durations for
    // every terminal ticket regardless of rangeDays, so the stats stay stable
    // when the user switches the 7/30/90-day window.
    const seen: string[] = [];
    prisma.$queryRaw.mockImplementation(async (sql: TemplateStringsArray) => {
      const text = sql.join('');
      if (text.includes('PERCENTILE_CONT')) {
        seen.push(text);
        return [{ samples: 2n, avg: 100, median: 100, fastest: 50, slowest: 150 }];
      }
      return [];
    });

    const a = await service.summary(7);
    const b = await service.summary(90);
    expect(a.resolution.samples).toBe(2);
    expect(b.resolution.samples).toBe(2);
    // The resolution query must not carry a range predicate.
    expect(seen[0]).not.toMatch(/resolvedAt"\s*>=\s*\$\{/);
  });

  it('rounds resolution statistics to one decimal place', async () => {
    stubRaw(
      [],
      [{ samples: 4n, avg: 42.26, median: 40.05, fastest: 10.04, slowest: 99.96 }],
    );

    const stats = await service.summary(30).then((s) => s.resolution);
    expect(stats).toMatchObject({
      averageMinutes: 42.3,
      medianMinutes: 40.1,
      fastestMinutes: 10,
      slowestMinutes: 100,
    });
  });

  it('clamps the range window to 1..365 days', async () => {
    const zero = await service.summary(0); // falls back to 30
    const negative = await service.summary(-5); // clamped to 1
    const huge = await service.summary(5000); // clamped to 365
    expect(zero.trend).toHaveLength(30);
    expect(negative.trend).toHaveLength(1);
    expect(huge.trend).toHaveLength(365);
  });

  it('reuses cached range-independent aggregates across range switches', async () => {
    stubRaw([]);
    await service.summary(30);
    const statusQueries = () =>
      prisma.$queryRawUnsafe.mock.calls.filter(([sql]) => String(sql).includes('"status"')).length;

    const before = statusQueries();
    await service.summary(7);
    // Same cached mix -> the grouped status query must not run again.
    expect(statusQueries()).toBe(before);
  });

  it('recomputes aggregates after invalidate() (ticket mutation)', async () => {
    stubRaw([]);
    await service.summary(30);
    const statusQueries = () =>
      prisma.$queryRawUnsafe.mock.calls.filter(([sql]) => String(sql).includes('"status"')).length;

    service.invalidate();
    await service.summary(30);
    expect(statusQueries()).toBe(2);
  });

  /**
   * TODO_V4 #V4-1 is an audit, not a rewrite: the decision was to keep the raw
   * queries *provided they are proven safe*. These tests are what makes that
   * claim checkable rather than asserted — if a future change starts
   * interpolating caller-controlled text, the captured SQL stops matching.
   */
  describe('raw SQL is free of caller-controlled interpolation', () => {
    it('only ever interpolates the three fixed column names', async () => {
      stubRaw([]);
      await service.summary(30);

      const unsafe = prisma.$queryRawUnsafe.mock.calls.map(([sql]) => String(sql));
      expect(unsafe.length).toBeGreaterThan(0);
      for (const sql of unsafe) {
        // The identifier position is quoted as "${column}". Anything but the
        // three known enum columns here means untrusted text reached SQL.
        const identifiers = [...sql.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
        const allowed = new Set(['status', 'priority', 'category', 'key', 'count']);
        expect(identifiers.filter((id) => !allowed.has(id))).toEqual([]);
      }
    });

    it('binds the trend date as a parameter instead of splicing it', async () => {
      stubRaw([]);
      await service.summary(30);

      // `$queryRaw` (tagged) binds interpolated values as parameters. If the
      // date were ever spliced in, the placeholder disappears.
      const tagged = prisma.$queryRaw.mock.calls.map(([sql]) =>
        Array.isArray(sql) ? sql.join('?') : String(sql),
      );
      const trend = tagged.find((s) => s.includes('date_trunc'));
      expect(trend).toBeDefined();
      expect(trend).toContain('createdAt" >= ?');
      expect(trend).toContain('resolvedAt" >= ?');
    });

    it('keeps the other tagged queries free of interpolation entirely', async () => {
      stubRaw([]);
      await service.summary(30);

      const tagged = prisma.$queryRaw.mock.calls.map(([sql]) =>
        Array.isArray(sql) ? sql.join('?') : String(sql),
      );
      const literals = tagged.filter((s) => !s.includes('date_trunc'));
      expect(literals.length).toBeGreaterThan(0);
      for (const sql of literals) {
        // Workload + SLA + percentiles are static SQL. A `?` here would mean
        // a value reached one of them.
        expect(sql).not.toContain('?');
      }
    });
  });

  it('converts bigint counts into plain numbers for GraphQL', async () => {
    // Postgres COUNT() arrives as bigint, which GraphQL Int cannot serialize.
    prisma.$queryRawUnsafe.mockImplementation(async (sql: string) =>
      sql.includes('"status"') ? [{ key: 'OPEN', count: 42n }] : [],
    );
    stubRaw([]);

    const summary = await service.summary(30);
    expect(typeof summary.total).toBe('number');
    expect(summary.total).toBe(42);
    expect(summary.byStatus[0].count).toBe(42);
  });
});
