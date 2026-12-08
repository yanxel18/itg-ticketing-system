import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  GqlAnalyticsSummary,
  GqlAgentWorkload,
  GqlCountSlice,
  GqlResolutionStats,
  GqlTrendPoint,
} from './analytics.types';

const DAY_MS = 24 * 60 * 60 * 1000;

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/**
 * How long a computed aggregate is reused. Analytics are a dashboard
 * concern, so a minute of staleness is invisible while avoiding a full
 * table scan every time the dashboard is opened or the range is switched.
 */
const CACHE_TTL_MS = 60_000;

/** A cached aggregate: its value plus the instant it was computed. */
interface CacheEntry<T> {
  value: T;
  at: number;
}

/** Row shape returned by the grouped-mix queries. */
interface GroupRow {
  key: string;
  count: number;
}

/** Shape of the range-independent aggregate payload. */
interface MixPayload {
  total: number;
  byStatus: GqlCountSlice[];
  byPriority: GqlCountSlice[];
  byCategory: GqlCountSlice[];
  statusCounts: Record<string, number>;
  sla: { met: number; breached: number };
  workload: Map<string, GqlAgentWorkload>;
}

/**
 * V3-7: aggregation is pushed into PostgreSQL. Previously every request
 * loaded all tickets (with their audit-log rows) into the service and
 * counted them in JavaScript, which is O(all tickets) per dashboard load.
 *
 * Two kinds of aggregates are computed:
 *  - range-independent (totals, status/priority/category mix, SLA split,
 *    per-agent workload, resolution stats) — cached, since they ignore
 *    `rangeDays`;
 *  - range-dependent (the created/resolved trend) — bucketed with
 *    `date_trunc` and summed in SQL, so only one row per active day crosses
 *    the wire.
 *
 * Resolution time reads the `resolvedAt` column rather than pattern-matching
 * audit-log text, so the database can aggregate it directly.
 */
@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Range-independent aggregates, cached until the TTL expires. */
  private mixCache: CacheEntry<MixPayload> | null = null;

  /** Resolution stats: lifetime, so they are range-independent too. */
  private resolutionCache: CacheEntry<GqlResolutionStats> | null = null;

  /** Per-range trend, keyed by the clamped range in days. */
  private trendCache = new Map<number, CacheEntry<GqlTrendPoint[]>>();

  /**
   * Bumped on every invalidation. A computation that started before an
   * invalidation must not write its (pre-mutation) results back into the
   * cache, so each writer compares the epoch it started with.
   */
  private epoch = 0;

  async summary(rangeDays: number): Promise<GqlAnalyticsSummary> {
    const days = Math.min(Math.max(Math.trunc(rangeDays) || 30, 1), 365);
    const now = Date.now();

    const mix =
      this.mixCache && now - this.mixCache.at < CACHE_TTL_MS
        ? this.mixCache.value
        : await this.computeMix(now);

    const resolution =
      this.resolutionCache && now - this.resolutionCache.at < CACHE_TTL_MS
        ? this.resolutionCache.value
        : await this.resolutionFor(now);

    const trend = await this.trendFor(days, now);

    return this.assemble(mix, trend, resolution);
  }

  /** Drops cached aggregates. Called after any ticket mutation. */
  invalidate(): void {
    this.epoch++;
    this.mixCache = null;
    this.resolutionCache = null;
    this.trendCache.clear();
  }

  // ---- range-independent aggregates ----

  private async computeMix(now: number): Promise<MixPayload> {
    const startedAt = this.epoch;
    const [statusRows, priorityRows, categoryRows, agents, workloadRows, slaRows] =
      await Promise.all([
        this.groupCount('status'),
        this.groupCount('priority'),
        this.groupCount('category'),
        this.prisma.user.findMany({
          where: { role: 'AGENT' },
          select: { id: true, name: true },
        }),
        // Both workload counters in one pass over tickets.
        this.prisma.$queryRaw<
          { assigneeId: string; open: bigint | number; done: bigint | number }[]
        >`
          SELECT "assigneeId",
                 COUNT(*) FILTER (WHERE status NOT IN ('RESOLVED', 'CLOSED'))::bigint AS open,
                 COUNT(*) FILTER (WHERE status IN ('RESOLVED', 'CLOSED'))::bigint     AS done
            FROM tickets
           WHERE "assigneeId" IS NOT NULL
           GROUP BY "assigneeId"
        `,
        // SLA split: met when time remained on the clock, breached otherwise.
        this.prisma.$queryRaw<
          { met: bigint | number; breached: bigint | number }[]
        >`
          SELECT COUNT(*) FILTER (WHERE "slaRemainingMinutes" > 0)::bigint  AS met,
                 COUNT(*) FILTER (WHERE "slaRemainingMinutes" <= 0)::bigint AS breached
            FROM tickets
           WHERE status IN ('RESOLVED', 'CLOSED')
        `,
      ]);

    const statusCounts = Object.fromEntries(
      statusRows.map((r) => [r.key, r.count]),
    ) as Record<string, number>;
    const total = statusRows.reduce((sum, r) => sum + r.count, 0);

    const workload = new Map<string, GqlAgentWorkload>(
      agents.map((a) => [
        a.id,
        { agentId: a.id, name: a.name, open: 0, resolvedOrClosed: 0 },
      ]),
    );
    for (const row of workloadRows) {
      const entry = workload.get(row.assigneeId);
      if (entry) {
        entry.open = asNumber(row.open);
        entry.resolvedOrClosed = asNumber(row.done);
      }
    }

    const sla = slaRows[0] ?? { met: 0, breached: 0 };

    const payload: MixPayload = {
      total,
      byStatus: statusRows,
      byPriority: priorityRows,
      byCategory: categoryRows,
      statusCounts,
      sla: { met: asNumber(sla.met), breached: asNumber(sla.breached) },
      workload,
    };
    // A mutation may have landed while these queries were in flight; in that
    // case drop the result instead of caching pre-mutation data.
    if (startedAt === this.epoch) {
      this.mixCache = { value: payload, at: now };
      this.trendCache.clear();
    }
    return payload;
  }

  /**
   * Grouped count for one enum column via `GROUP BY`, ordered by frequency.
   *
   * The only `$queryRawUnsafe` in the codebase, so the safety argument matters:
   * `column` is interpolated into an identifier position, where parameters are
   * not allowed. It cannot be injected because every guard is closed — the
   * method is `private`, its argument is the literal union
   * `'status' | 'priority' | 'category'`, and all three call sites above pass
   * string literals. No value from a resolver reaches it.
   *
   * Note this is a *compile-time* guard, not a runtime allowlist. A future
   * `as any` at a call site would defeat it silently, so keep the union narrow
   * and re-check this comment if a dynamic column is ever needed.
   */
  private async groupCount(column: 'status' | 'priority' | 'category'): Promise<GroupRow[]> {
    const rows = await this.prisma.$queryRawUnsafe<
      { key: string; count: bigint | number }[]
    >(
      `SELECT "${column}"::text AS key, COUNT(*)::bigint AS count
         FROM tickets
        GROUP BY "${column}"
        ORDER BY COUNT(*) DESC`,
    );
    return rows.map((r) => ({ key: r.key, count: asNumber(r.count) }));
  }

  // ---- range-dependent aggregates ----

  /**
   * Day-bucketed created-vs-resolved trend. Bucketing happens in the database,
   * so only days that actually have activity cross the wire.
   */
  private async trendFor(days: number, now: number): Promise<GqlTrendPoint[]> {
    const cached = this.trendCache.get(days);
    if (cached && now - cached.at < CACHE_TTL_MS) return cached.value;

    const startedAt = this.epoch;
    const since = new Date(now - days * DAY_MS);
    const rows = await this.prisma.$queryRaw<
      { bucket: Date; created: number; resolved: number }[]
    >`
      SELECT bucket,
             SUM(created)::int  AS created,
             SUM(resolved)::int AS resolved
      FROM (
        SELECT date_trunc('day', "createdAt") AS bucket, 1 AS created, 0 AS resolved
          FROM tickets WHERE "createdAt" >= ${since}
        UNION ALL
        SELECT date_trunc('day', "resolvedAt") AS bucket, 0 AS created, 1 AS resolved
          FROM tickets WHERE "resolvedAt" IS NOT NULL AND "resolvedAt" >= ${since}
      ) AS buckets
      GROUP BY bucket
      ORDER BY bucket ASC
    `;

    const created = new Map<string, number>();
    const resolved = new Map<string, number>();
    for (const row of rows) {
      const key = dayKey(new Date(row.bucket));
      created.set(key, Number(row.created));
      resolved.set(key, Number(row.resolved));
    }

    // Fill every day in the range so the line chart has a continuous axis.
    const today = new Date(now);
    const points: GqlTrendPoint[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const key = dayKey(new Date(today.getTime() - i * DAY_MS));
      points.push({ day: key, created: created.get(key) ?? 0, resolved: resolved.get(key) ?? 0 });
    }
    if (startedAt === this.epoch) this.trendCache.set(days, { value: points, at: now });
    return points;
  }

  /**
   * Resolution-time statistics computed entirely in SQL: the average and the
   * fastest/slowest/median durations come from aggregate + percentile
   * functions, so individual tickets are never loaded into the service.
   *
   * Deliberately **not** filtered by the requested range: resolution time is
   * a lifetime quality metric, and the previous implementation accumulated
   * durations for every terminal ticket regardless of `rangeDays`. Keeping
   * that behaviour means the stats stay stable across range switches (and are
   * therefore cached alongside the other range-independent aggregates).
   */
  private async resolutionFor(now: number): Promise<GqlResolutionStats> {
    const startedAt = this.epoch;
    const rows = await this.prisma.$queryRaw<
      {
        samples: number;
        avg: number | null;
        median: number | null;
        fastest: number | null;
        slowest: number | null;
      }[]
    >`
      SELECT COUNT(*)::int                          AS samples,
             AVG(dur)::float                        AS avg,
             PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY dur)::float AS median,
             MIN(dur)::float                        AS fastest,
             MAX(dur)::float                        AS slowest
      FROM (
        SELECT EXTRACT(EPOCH FROM ("resolvedAt" - "createdAt")) / 60.0 AS dur
        FROM tickets
        WHERE "resolvedAt" IS NOT NULL
          AND "resolvedAt" >= "createdAt"
      ) AS d
    `;

    const row = rows[0];
    const samples = Number(row?.samples ?? 0);
    if (!samples) {
      const empty: GqlResolutionStats = {
        averageMinutes: 0,
        medianMinutes: 0,
        fastestMinutes: 0,
        slowestMinutes: 0,
        samples: 0,
      };
      if (startedAt === this.epoch) this.resolutionCache = { value: empty, at: now };
      return empty;
    }
    const stats: GqlResolutionStats = {
      averageMinutes: round1(Number(row!.avg ?? 0)),
      medianMinutes: round1(Number(row!.median ?? 0)),
      fastestMinutes: round1(Number(row!.fastest ?? 0)),
      slowestMinutes: round1(Number(row!.slowest ?? 0)),
      samples,
    };
    if (startedAt === this.epoch) this.resolutionCache = { value: stats, at: now };
    return stats;
  }

  private assemble(
    mix: MixPayload,
    trend: GqlTrendPoint[],
    resolution: GqlResolutionStats,
  ): GqlAnalyticsSummary {
    return {
      total: mix.total,
      open: mix.statusCounts['OPEN'] ?? 0,
      inProgress: mix.statusCounts['IN_PROGRESS'] ?? 0,
      resolved: mix.statusCounts['RESOLVED'] ?? 0,
      closed: mix.statusCounts['CLOSED'] ?? 0,
      slaMet: mix.sla.met,
      slaBreached: mix.sla.breached,
      byStatus: mix.byStatus,
      byPriority: mix.byPriority,
      byCategory: mix.byCategory,
      trend,
      agentWorkload: [...mix.workload.values()].sort((a, b) => b.open - a.open),
      resolution,
    };
  }
}

/** Postgres returns counts as bigint, which JSON cannot represent directly. */
const asNumber = (v: unknown): number => Number(v ?? 0);

const round1 = (n: number) => Math.round(n * 10) / 10;
