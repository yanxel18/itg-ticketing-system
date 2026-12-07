import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  GqlAnalyticsSummary,
  GqlAgentWorkload,
  GqlCountSlice,
  GqlResolutionStats,
  GqlTrendPoint,
} from './analytics.types';

/** Day-keyed counters for the created-vs-resolved trend. */
interface DayBuckets {
  created: Map<string, number>;
  resolved: Map<string, number>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/**
 * First audit-log entry that marks a ticket as resolved. Audit text is
 * written as `Status changed <from> → <to>` with live entries using the
 * uppercase enum values (`→ RESOLVED`) and seeded entries title case
 * (`→ Resolved`), so the match must be case-insensitive.
 */
const RESOLVED_MARKER = '→ RESOLVED';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(rangeDays: number): Promise<GqlAnalyticsSummary> {
    const days = Math.min(Math.max(Math.trunc(rangeDays) || 30, 1), 365);
    const since = new Date(Date.now() - days * DAY_MS);

    const tickets = await this.prisma.ticket.findMany({
      select: {
        id: true,
        status: true,
        priority: true,
        category: true,
        createdAt: true,
        slaTargetMinutes: true,
        slaRemainingMinutes: true,
        assigneeId: true,
        auditLogs: {
          // Case-insensitive: live entries log uppercase enum statuses.
          where: { action: { contains: RESOLVED_MARKER, mode: 'insensitive' } },
          select: { createdAt: true },
          orderBy: { createdAt: 'asc' },
          take: 1,
        },
      },
    });

    const agents = await this.prisma.user.findMany({
      where: { role: 'AGENT' },
      select: { id: true, name: true },
    });

    const byStatus = new Map<string, number>();
    const byPriority = new Map<string, number>();
    const byCategory = new Map<string, number>();
    const trend: DayBuckets = { created: new Map(), resolved: new Map() };
    const workload = new Map<string, GqlAgentWorkload>(
      agents.map((a) => [a.id, { agentId: a.id, name: a.name, open: 0, resolvedOrClosed: 0 }]),
    );

    let open = 0;
    let inProgress = 0;
    let resolved = 0;
    let closed = 0;
    let slaMet = 0;
    let slaBreached = 0;
    const durations: number[] = [];

    for (const t of tickets) {
      byStatus.set(t.status, (byStatus.get(t.status) ?? 0) + 1);
      byPriority.set(t.priority, (byPriority.get(t.priority) ?? 0) + 1);
      byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + 1);

      switch (t.status) {
        case 'OPEN': open++; break;
        case 'IN_PROGRESS': inProgress++; break;
        case 'RESOLVED': resolved++; break;
        case 'CLOSED': closed++; break;
        default: break;
      }

      const done = t.status === 'RESOLVED' || t.status === 'CLOSED';
      if (done) {
        // SLA compliance: minutes remaining against the category target when
        // the ticket reached a terminal state (> 0 = met, <= 0 = breached).
        if (t.slaRemainingMinutes > 0) slaMet++;
        else slaBreached++;
      }

      if (t.createdAt >= since) trend.created.set(dayKey(t.createdAt), (trend.created.get(dayKey(t.createdAt)) ?? 0) + 1);

      const resolvedAt = t.auditLogs[0]?.createdAt;
      if (done && resolvedAt) {
        if (resolvedAt >= since) {
          const key = dayKey(resolvedAt);
          trend.resolved.set(key, (trend.resolved.get(key) ?? 0) + 1);
        }
        durations.push((resolvedAt.getTime() - t.createdAt.getTime()) / 60000);
      }

      const entry = t.assigneeId ? workload.get(t.assigneeId) : undefined;
      if (entry) {
        if (done) entry.resolvedOrClosed++;
        else entry.open++;
      }
    }

    // Fill every day in the range so the line chart has a continuous axis.
    const trendPoints: GqlTrendPoint[] = [];
    const today = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const key = dayKey(new Date(today.getTime() - i * DAY_MS));
      trendPoints.push({
        day: key,
        created: trend.created.get(key) ?? 0,
        resolved: trend.resolved.get(key) ?? 0,
      });
    }

    return {
      total: tickets.length,
      open,
      inProgress,
      resolved,
      closed,
      slaMet,
      slaBreached,
      byStatus: slices(byStatus),
      byPriority: slices(byPriority),
      byCategory: slices(byCategory),
      trend: trendPoints,
      agentWorkload: [...workload.values()].sort((a, b) => b.open - a.open),
      resolution: resolutionStats(durations),
    };
  }
}

const slices = (m: Map<string, number>): GqlCountSlice[] =>
  [...m.entries()].map(([key, count]) => ({ key, count }));

function resolutionStats(durations: number[]): GqlResolutionStats {
  if (durations.length === 0) {
    return { averageMinutes: 0, medianMinutes: 0, fastestMinutes: 0, slowestMinutes: 0, samples: 0 };
  }
  const sorted = [...durations].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const average = sorted.reduce((sum, d) => sum + d, 0) / sorted.length;
  return {
    averageMinutes: round1(average),
    medianMinutes: round1(median),
    fastestMinutes: round1(sorted[0]),
    slowestMinutes: round1(sorted[sorted.length - 1]),
    samples: sorted.length,
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;