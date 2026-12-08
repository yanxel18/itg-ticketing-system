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

  /** Full rebuild of the search index. Returns the document count. */
  async reindexAll(): Promise<number> {
    return this.search.reindexAll([
      () => this.loadTickets(),
      () => this.loadUsers(),
      () => this.loadMacros(),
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