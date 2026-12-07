import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AnalyticsService } from '../../src/analytics/analytics.service';
import { createPrismaMock, PrismaMock } from '../helpers';

describe('AnalyticsService', () => {
  let prisma: PrismaMock;
  let service: AnalyticsService;

  const minsAgo = (m: number) => new Date(Date.now() - m * 60_000);

  const makeTicket = (over: Record<string, any> = {}) => ({
    id: over.id ?? 't1',
    status: over.status ?? 'OPEN',
    priority: over.priority ?? 'MEDIUM',
    category: over.category ?? 'NETWORK_VPN',
    createdAt: over.createdAt ?? minsAgo(60),
    slaTargetMinutes: over.slaTargetMinutes ?? 60,
    slaRemainingMinutes: over.slaRemainingMinutes ?? 15,
    assigneeId: over.assigneeId ?? null,
    auditLogs: over.auditLogs ?? [],
  });

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new AnalyticsService(prisma as any);
    prisma.ticket.findMany.mockResolvedValue([]);
    prisma.user.findMany.mockResolvedValue([]);
  });

  it('returns an empty-but-valid summary when there are no tickets', async () => {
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

  it('counts tickets by status, priority and category', async () => {
    prisma.ticket.findMany.mockResolvedValue([
      makeTicket({ id: 'a', status: 'OPEN', priority: 'HIGH', category: 'NETWORK_VPN' }),
      makeTicket({ id: 'b', status: 'RESOLVED', priority: 'HIGH', category: 'IDENTITY_IAM' }),
      makeTicket({ id: 'c', status: 'CLOSED', priority: 'LOW', category: 'IDENTITY_IAM' }),
    ]);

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

  it('classifies SLA met vs breached for terminal tickets only', async () => {
    prisma.ticket.findMany.mockResolvedValue([
      // Resolved with SLA time still on the clock -> met.
      makeTicket({ id: 'a', status: 'RESOLVED', slaTargetMinutes: 60, auditLogs: [{ createdAt: minsAgo(30) }] }),
      // Closed with zero remaining -> breached.
      makeTicket({ id: 'b', status: 'CLOSED', slaTargetMinutes: 60, slaRemainingMinutes: 0, auditLogs: [{ createdAt: minsAgo(10) }] }),
      // Still open: not counted either way.
      makeTicket({ id: 'c', status: 'OPEN', slaRemainingMinutes: 5 }),
    ]);

    const summary = await service.summary(30);
    expect(summary.slaMet).toBe(1);
    expect(summary.slaBreached).toBe(1);
  });

  it('builds a continuous trend line and fills empty days with zeros', async () => {
    prisma.ticket.findMany.mockResolvedValue([
      makeTicket({ id: 'a', status: 'OPEN', createdAt: minsAgo(60) }),
      makeTicket({
        id: 'b',
        status: 'RESOLVED',
        createdAt: minsAgo(60 * 24 * 3),
        auditLogs: [{ createdAt: minsAgo(60 * 24 * 3 - 120) }],
      }),
    ]);

    const summary = await service.summary(30);
    expect(summary.trend).toHaveLength(30);
    expect(summary.trend[summary.trend.length - 1].created).toBe(1);
    const totalCreated = summary.trend.reduce((s, p) => s + p.created, 0);
    const totalResolved = summary.trend.reduce((s, p) => s + p.resolved, 0);
    expect(totalCreated).toBe(2);
    expect(totalResolved).toBe(1);
  });

  it('computes agent workload including unassigned tickets', async () => {
    prisma.user.findMany.mockResolvedValue([
      { id: 'agent-1', name: 'Kenji' },
      { id: 'agent-2', name: 'Elena' },
    ]);
    prisma.ticket.findMany.mockResolvedValue([
      makeTicket({ id: 'a', status: 'OPEN', assigneeId: 'agent-1' }),
      makeTicket({ id: 'b', status: 'IN_PROGRESS', assigneeId: 'agent-1' }),
      makeTicket({ id: 'c', status: 'RESOLVED', assigneeId: 'agent-2', auditLogs: [{ createdAt: minsAgo(10) }] }),
      makeTicket({ id: 'd', status: 'OPEN', assigneeId: null }),
    ]);

    const summary = await service.summary(30);
    const kenji = summary.agentWorkload.find((w) => w.agentId === 'agent-1')!;
    const elena = summary.agentWorkload.find((w) => w.agentId === 'agent-2')!;
    expect(kenji).toMatchObject({ open: 2, resolvedOrClosed: 0 });
    expect(elena).toMatchObject({ open: 0, resolvedOrClosed: 1 });
    // Sorted by open workload descending -> Kenji first.
    expect(summary.agentWorkload[0].agentId).toBe('agent-1');
  });

  it('computes resolution statistics from audit-log transitions', async () => {
    // Resolved 30 min, 60 min and 90 min after creation.
    prisma.ticket.findMany.mockResolvedValue([
      makeTicket({ id: 'a', status: 'RESOLVED', createdAt: minsAgo(30), auditLogs: [{ createdAt: minsAgo(0) }] }),
      makeTicket({ id: 'b', status: 'CLOSED', createdAt: minsAgo(60), auditLogs: [{ createdAt: minsAgo(0) }] }),
      makeTicket({ id: 'c', status: 'RESOLVED', createdAt: minsAgo(90), auditLogs: [{ createdAt: minsAgo(0) }] }),
    ]);

    const stats = await service.summary(30).then((s) => s.resolution);
    expect(stats.samples).toBe(3);
    expect(stats.fastestMinutes).toBe(30);
    expect(stats.slowestMinutes).toBe(90);
    expect(stats.medianMinutes).toBe(60);
    expect(stats.averageMinutes).toBe(60);
  });

  it('clamps the range window to 1..365 days', async () => {
    const zero = await service.summary(0); // falls back to 30
    const negative = await service.summary(-5); // clamped to 1
    const huge = await service.summary(5000); // clamped to 365
    expect(zero.trend).toHaveLength(30);
    expect(negative.trend).toHaveLength(1);
    expect(huge.trend).toHaveLength(365);
  });

  it('queries audit logs case-insensitively for the resolved marker', async () => {
    await service.summary(30);
    const arg = prisma.ticket.findMany.mock.calls[0][0];
    // Live audit entries use uppercase enum statuses ("→ RESOLVED"), seeded
    // ones title case — the filter must be case-insensitive to match both.
    expect(arg.select.auditLogs.where.action.contains).toBe('→ RESOLVED');
    expect(arg.select.auditLogs.where.action.mode).toBe('insensitive');
  });

  it('handles an even-length duration set with an averaged median', async () => {
    prisma.ticket.findMany.mockResolvedValue([
      makeTicket({ id: 'a', status: 'RESOLVED', createdAt: minsAgo(10), auditLogs: [{ createdAt: minsAgo(0) }] }),
      makeTicket({ id: 'b', status: 'RESOLVED', createdAt: minsAgo(30), auditLogs: [{ createdAt: minsAgo(0) }] }),
    ]);
    const stats = await service.summary(30).then((s) => s.resolution);
    expect(stats.samples).toBe(2);
    expect(stats.medianMinutes).toBe(20);
    expect(stats.averageMinutes).toBe(20);
  });
});