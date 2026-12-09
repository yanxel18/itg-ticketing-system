import { Injectable } from '@nestjs/common';
import { Int, Mutation, Resolver } from '@nestjs/graphql';
import { PrismaService } from '../prisma/prisma.service';
import { SearchService, SearchDoc } from './search.service';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions/permission-keys';
import { Throttle } from '@nestjs/throttler';
import { MUTATION_LIMIT } from '../common/rate-limit.module';

/**
 * Builds search documents from Postgres and drives backfill/reindex.
 */
@Injectable()
export class SearchIndexerService {
  constructor(
    private readonly prisma: PrismaService,
    readonly search: SearchService,
  ) {}

  async loadTickets(): Promise<SearchDoc[]> {
    const tickets = await this.prisma.ticket.findMany({
      include: { requester: true, assignee: true },
      orderBy: { createdAt: 'asc' },
    });
    return tickets.map((t) => ({
      id: t.id,
      type: 'ticket' as const,
      title: t.subject,
      body: `${t.description ?? ''}\n${t.resolutionNotes ?? ''}`,
      tags: t.tags,
      ref: t.ticketNumber,
      status: t.status,
      priority: t.priority,
      category: t.category,
      requesterName: t.requester?.name,
      assigneeName: t.assignee?.name,
      team: t.assignedTeam,
      createdAt: t.createdAt.toISOString(),
    }));
  }

  async loadUsers(): Promise<SearchDoc[]> {
    const users = await this.prisma.user.findMany({ orderBy: { email: 'asc' } });
    return users.map((u) => ({
      id: u.id,
      type: 'user' as const,
      title: `${u.name} (${u.email})`,
      body: `${u.title ?? ''} ${u.username ?? ''} ${u.base ?? ''}`,
      tags: [u.role],
      ref: u.username ?? u.email,
      createdAt: u.createdAt.toISOString(),
    }));
  }

  async loadMacros(): Promise<SearchDoc[]> {
    const macros = await this.prisma.macro.findMany({ orderBy: { name: 'asc' } });
    return macros.map((m) => ({
      id: m.id,
      type: 'macro' as const,
      title: m.name,
      body: m.body,
      tags: [],
      ref: m.shortcut,
      createdAt: m.createdAt.toISOString(),
    }));
  }

  async loadAudit(): Promise<SearchDoc[]> {
    const logs = await this.prisma.auditLog.findMany({
      include: { ticket: true, actor: true },
      orderBy: { createdAt: 'asc' },
      take: 5000,
    });
    return logs.map((a) => ({
      id: a.id,
      type: 'audit' as const,
      ticketId: a.ticketId,
      title: a.action,
      body: `${a.ticket?.subject ?? ''} by ${a.actor?.name ?? 'unknown'}`,
      tags: [],
      ref: a.ticket?.ticketNumber ?? '',
      createdAt: a.createdAt.toISOString(),
    }));
  }

  /**
   * Synthetic "team" documents (V5-17): one per distinct team name drawn from
   * ticket assignments and routing rules. There is no Team model — teams are
   * string fields — so the doc aggregates both sources; the gate is
   * `ticket.read` because team names are already visible to every ticket
   * reader in the queue (see search-permissions.ts).
   */
  async loadTeams(): Promise<SearchDoc[]> {
    const [tickets, rules] = await Promise.all([
      this.prisma.ticket.findMany({ select: { assignedTeam: true } }),
      this.prisma.routingRule.findMany({ select: { team: true, category: true } }),
    ]);
    const byTeam = new Map<string, string[]>();
    for (const t of tickets) {
      if (t.assignedTeam && !byTeam.has(t.assignedTeam)) byTeam.set(t.assignedTeam, []);
    }
    for (const r of rules) {
      if (!r.team) continue;
      const categories = byTeam.get(r.team) ?? [];
      categories.push(r.category);
      byTeam.set(r.team, categories);
    }
    return [...byTeam.entries()].map(([team, categories]) => ({
      id: team,
      type: 'team' as const,
      title: team,
      body:
        categories.length > 0
          ? `Service team — handles ${categories.join(', ')}`
          : 'Service team',
      tags: ['team'],
      ref: team,
    }));
  }

  async loadRoutingRules(): Promise<SearchDoc[]> {
    const rules = await this.prisma.routingRule.findMany({
      include: { assignee: true },
      orderBy: { category: 'asc' },
    });
    return rules.map((r) => ({
      id: r.id,
      type: 'routing' as const,
      title: `Routing — ${r.category}`,
      body: `Team ${r.team}${r.assignee ? ` · assignee ${r.assignee.name}` : ''} · SLA ${r.slaMinutes} min`,
      tags: [r.category],
      ref: r.category,
    }));
  }

  /** Archived reference values are excluded — they no longer apply to tickets. */
  async loadReferenceValues(): Promise<SearchDoc[]> {
    const values = await this.prisma.referenceValue.findMany({
      where: { active: true },
      orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }],
    });
    return values.map((v) => ({
      id: v.id,
      type: 'reference' as const,
      title: `${v.kind} — ${v.label || v.key}`,
      body: `Reference value · kind ${v.kind} · key ${v.key}`,
      tags: [v.kind],
      ref: `${v.kind}:${v.key}`,
      createdAt: v.createdAt.toISOString(),
    }));
  }

  /** Index (or re-index) a single ticket document from its current row. */
  async indexTicket(ticketId: string): Promise<void> {
    const t = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      include: { requester: true, assignee: true },
    });
    if (!t) {
      await this.search.unindex('ticket', ticketId);
      return;
    }
    await this.search.indexDoc({
      id: t.id,
      type: 'ticket',
      title: t.subject,
      body: `${t.description ?? ''}\n${t.resolutionNotes ?? ''}`,
      tags: t.tags,
      ref: t.ticketNumber,
      status: t.status,
      priority: t.priority,
      category: t.category,
      requesterName: t.requester?.name,
      assigneeName: t.assignee?.name,
      team: t.assignedTeam,
      createdAt: t.createdAt.toISOString(),
    });
  }

  /**
   * Full rebuild of the search index. Returns the document count.
   * Loader order is irrelevant (docs carry their own type:id), but keeping
   * it grouped by source table makes the reindexSearch count easy to audit.
   */
  async reindexAll(): Promise<number> {
    return this.search.reindexAll([
      () => this.loadTickets(),
      () => this.loadTeams(),
      () => this.loadUsers(),
      () => this.loadRoutingRules(),
      () => this.loadMacros(),
      () => this.loadReferenceValues(),
      () => this.loadAudit(),
    ]);
  }
}

@Resolver()
export class SearchIndexerResolver {
  constructor(private readonly indexer: SearchIndexerService) {}

  /**
   * Admin-only: rebuild the Elasticsearch index from Postgres.
   *
   * Capped separately (V4-3): this is the only mutation that scans every table
   * and pushes to Elasticsearch, so repeated clicks would pile up concurrent
   * rebuilds. Admin-only already limits who can trigger it; the cap stops one
   * impatient admin from queueing several.
   */
  @Mutation(() => Int, { name: 'reindexSearch' })
  @RequirePermissions(PERMISSIONS.USER_MANAGE)
  @Throttle({ default: { limit: MUTATION_LIMIT } })
  async reindexSearch(): Promise<number> {
    return this.indexer.reindexAll();
  }
}