import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';
import { PERMISSIONS } from '../permissions/permission-keys';
import { NotificationsService, NOTIFY_STATUSES } from '../notifications/notifications.service';
import { SearchIndexerService } from '../search/search-indexer.service';
import { AnalyticsService } from '../analytics/analytics.service';
import {
  EventBus,
  REALTIME_EVENTS,
  RealtimeEvent,
  RealtimeEventType,
} from '../realtime/event-bus';
import { localizedForbidden, localizedNotFound } from '../common/localized-errors';

/** Order-insensitive comparison of two tag lists (for change detection). */
function sameStringSet(a?: string[] | null, b?: string[] | null): boolean {
  const sa = [...(a ?? [])].sort();
  const sb = [...(b ?? [])].sort();
  return sa.length === sb.length && sa.every((v, i) => v === sb[i]);
}

/**
 * Comment bodies are truncated before they ride on a real-time event: the
 * excerpt renders on notification rows, and events/notifications should stay
 * small regardless of how long a comment is. (TODO_V6 #V6-3)
 */
const EXCERPT_MAX = 160;
function excerptOf(body: string): string {
  return body.length > EXCERPT_MAX ? `${body.slice(0, EXCERPT_MAX)}…` : body;
}

export const TICKET_INCLUDE = {
  requester: true,
  assignee: true,
  comments: { include: { author: true }, orderBy: { createdAt: 'asc' as const } },
  subtasks: { include: { assignee: true }, orderBy: { createdAt: 'asc' as const } },
  auditLogs: { include: { actor: true }, orderBy: { createdAt: 'desc' as const } },
} satisfies Prisma.TicketInclude;

/** Statuses that count as finished; drives resolvedAt and analytics splits. */
export const TERMINAL_STATUSES: string[] = ['RESOLVED', 'CLOSED'];

export interface TicketFilters {
  status?: string;
  priority?: string;
  category?: string;
  environment?: string;
  assigneeId?: string;
  requesterId?: string;
  search?: string;
  tag?: string;
}

@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
    private readonly notifications: NotificationsService,
    private readonly searchIndexer: SearchIndexerService,
    private readonly analytics: AnalyticsService,
    private readonly eventBus: EventBus,
  ) {}

  /**
   * Ticket include with comments filtered by the *caller's* visibility.
   * Internal notes are service-desk coordination material: the write path
   * already rejects them from callers without `comment.readInternal`
   * (`addComment`), but the read path used to ship every comment to everyone,
   * leaking what the UI is told to withhold. TODO_V5 #V5-15.
   */
  private includeFor(canSeeInternal: boolean): Prisma.TicketInclude {
    if (canSeeInternal) return TICKET_INCLUDE;
    return {
      ...TICKET_INCLUDE,
      comments: { ...TICKET_INCLUDE.comments, where: { visibility: 'PUBLIC' } },
    };
  }

  private buildWhere(filters: TicketFilters): Prisma.TicketWhereInput {
    const where: Prisma.TicketWhereInput = {};
    if (filters.status) where.status = filters.status as any;
    if (filters.priority) where.priority = filters.priority as any;
    if (filters.category) where.category = filters.category as any;
    if (filters.environment) where.environment = filters.environment as any;
    if (filters.assigneeId) where.assigneeId = filters.assigneeId;
    if (filters.requesterId) where.requesterId = filters.requesterId;
    if (filters.tag) where.tags = { has: filters.tag };
    if (filters.search) {
      where.OR = [
        { subject: { contains: filters.search, mode: 'insensitive' } },
        { description: { contains: filters.search, mode: 'insensitive' } },
        { ticketNumber: { contains: filters.search, mode: 'insensitive' } },
      ];
    }
    return where;
  }

  async findAll(filters: TicketFilters, userId: string) {
    const where = this.buildWhere(filters);
    const [canSeeAll, canSeeInternal] = await Promise.all([
      this.permissions.hasPermission(userId, PERMISSIONS.TICKET_ASSIGN),
      this.permissions.hasPermission(userId, PERMISSIONS.COMMENT_READ_INTERNAL),
    ]);
    if (!canSeeAll) {
      // "Tickets related to my account" = filed by me OR assigned to me
      // (TODO_V5 #V5-15). AND-wrapped so it composes with buildWhere's
      // search OR instead of overwriting it.
      const prior = Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : [];
      where.AND = [...prior, { OR: [{ requesterId: userId }, { assigneeId: userId }] }];
    }
    return this.prisma.ticket.findMany({
      where,
      include: this.includeFor(canSeeInternal),
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string, userId: string) {
    const [canSeeAll, canSeeInternal] = await Promise.all([
      this.permissions.hasPermission(userId, PERMISSIONS.TICKET_ASSIGN),
      this.permissions.hasPermission(userId, PERMISSIONS.COMMENT_READ_INTERNAL),
    ]);
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      include: this.includeFor(canSeeInternal),
    });
    if (!ticket) localizedNotFound('TICKET_NOT_FOUND', { id });
    // Same relation as findAll's scope: filed by me OR assigned to me.
    if (!canSeeAll && ticket.requesterId !== userId && ticket.assigneeId !== userId) {
      localizedForbidden('OWN_TICKETS_ONLY');
    }
    return ticket;
  }

  async create(
    data: {
      subject: string;
      description: string;
      category: string;
      environment?: string;
      priority?: string;
      asset?: string;
      tags?: string[];
    },
    requesterId: string,
  ) {
    // Apply routing rule defaults for category
    const rule = await this.prisma.routingRule.findUnique({
      where: { category: data.category as any },
    });
    const count = await this.prisma.ticket.count();
    const ticket = await this.prisma.ticket.create({
      data: {
        ticketNumber: `INC-${4109 + count}`,
        subject: data.subject,
        description: data.description,
        category: data.category as any,
        environment: (data.environment as any) ?? 'PRODUCTION',
        priority: (data.priority as any) ?? 'MEDIUM',
        asset: data.asset,
        tags: data.tags ?? [],
        requesterId,
        assignedTeam: rule?.team,
        assigneeId: rule?.assigneeId ?? undefined,
        slaTargetMinutes: rule?.slaMinutes ?? 60,
        slaRemainingMinutes: rule?.slaMinutes ?? 60,
      },
      include: TICKET_INCLUDE,
    });
    await this.log(ticket.id, requesterId, 'Created ticket via Service Portal');
    this.notifyTicketCreated(ticket);
    this.reindexTicket(ticket.id); // best-effort ES sync (V3-5)
    this.analytics.invalidate(); // V3-7
    this.emitTicketEvent({
      type: REALTIME_EVENTS.TICKET_CREATED,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      requesterId: ticket.requesterId,
      assigneeId: ticket.assigneeId,
      // V6-3 enrichment: the notification listener needs the actor (to apply
      // the never-notify-yourself rule) and the subject (rendering snapshot).
      actorId: requesterId,
      subject: ticket.subject,
    });
    return ticket;
  }

  async update(
    id: string,
    data: Record<string, any>,
    actorId: string,
  ) {
    const existing = await this.prisma.ticket.findUnique({ where: { id } });
    if (!existing) localizedNotFound('TICKET_NOT_FOUND', { id });

    const changes: string[] = [];
    if (data.status && data.status !== existing.status) {
      changes.push(`Status changed ${existing.status} → ${data.status}`);
    }
    if (data.priority && data.priority !== existing.priority) {
      changes.push(`Priority set to ${data.priority}`);
    }
    if (data.assigneeId !== undefined && data.assigneeId !== existing.assigneeId) {
      changes.push(`Assigned to ${data.assignedTeam ?? 'team'}`);
    }

    // V3-7: keep resolvedAt in step with terminal statuses so analytics can
    // aggregate resolution time in SQL instead of reading audit-log text.
    const patch = { ...data };
    if (data.status && data.status !== existing.status) {
      if (TERMINAL_STATUSES.includes(data.status)) {
        // Only stamp on the first transition into a terminal state, so
        // RESOLVED → CLOSED does not overwrite the resolution time.
        if (!existing.resolvedAt) patch.resolvedAt = new Date();
      } else {
        // Reopened: resolution time no longer applies.
        patch.resolvedAt = null;
      }
    }

    // The actor may hold ticket.update without comment.readInternal (a
    // per-user grant), so the returned payload is filtered the same way the
    // read paths are. TODO_V5 #V5-15.
    const canSeeInternal = await this.permissions.hasPermission(
      actorId,
      PERMISSIONS.COMMENT_READ_INTERNAL,
    );
    const ticket = await this.prisma.ticket.update({
      where: { id },
      data: patch,
      include: this.includeFor(canSeeInternal),
    });
    if (changes.length > 0) {
      await this.log(id, actorId, changes.join(', '));
    }
    this.notifyTicketUpdated(existing, ticket);
    this.reindexTicket(id); // best-effort ES sync (V3-5)
    this.analytics.invalidate(); // V3-7: aggregates are cached per range
    // The client refetches the whole ticket on any of these, so the type only
    // tunes the toast it shows; status/assignment are the ones worth naming.
    let eventType: RealtimeEventType = REALTIME_EVENTS.TICKET_UPDATED;
    const statusChanged = !!data.status && data.status !== existing.status;
    const assigneeChanged =
      data.assigneeId !== undefined && data.assigneeId !== existing.assigneeId;
    const tagsChanged =
      data.tags !== undefined && !sameStringSet(data.tags, existing.tags);
    if (statusChanged) eventType = REALTIME_EVENTS.TICKET_STATUS_CHANGED;
    else if (assigneeChanged) eventType = REALTIME_EVENTS.TICKET_ASSIGNED;
    else if (tagsChanged) eventType = REALTIME_EVENTS.TAGS_CHANGED;
    this.emitTicketEvent({
      type: eventType,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      requesterId: ticket.requesterId,
      assigneeId: ticket.assigneeId,
      // V6-3 enrichment (see `create`); the status pair is what lets the
      // notification listener pick RESOLVED / ESCALATED / STATUS_CHANGED.
      actorId,
      subject: ticket.subject,
      oldStatus: statusChanged ? existing.status : null,
      newStatus: statusChanged ? (data.status as string) : null,
    });
    return ticket;
  }

  async remove(id: string, actorId?: string) {
    const existing = await this.prisma.ticket.findUnique({ where: { id } });
    if (!existing) localizedNotFound('TICKET_NOT_FOUND', { id });
    await this.prisma.ticket.delete({ where: { id } });
    this.unindexTicket(id);
    this.analytics.invalidate();
    this.emitTicketEvent({
      type: REALTIME_EVENTS.TICKET_DELETED,
      ticketId: existing.id,
      ticketNumber: existing.ticketNumber,
      requesterId: existing.requesterId,
      assigneeId: existing.assigneeId,
      // V6-3 enrichment: the ticket row is already gone, so the snapshot on
      // the event is the only source the notification listener has.
      actorId,
      subject: existing.subject,
    });
    return true;
  }

  /** Fire-and-forget ES delete of a ticket doc; never breaks the write path. */
  private unindexTicket(ticketId: string): void {
    void this.searchIndexer.search.unindex('ticket', ticketId).catch(() => undefined);
  }

  /** Fire-and-forget ES reindex of one ticket; never breaks the write path. */
  private reindexTicket(ticketId: string): void {
    void this.searchIndexer.indexTicket(ticketId).catch(() => undefined);
  }

  // ---- Real-time events (TODO_V6 #V6-1) ----

  /**
   * Publish a ticket event fire-and-forget. Never throws: a broken subscriber
   * or bus must not fail the write that triggered it — the same rule the
   * best-effort ES sync and email notifications follow.
   */
  private emitTicketEvent(event: RealtimeEvent): void {
    try {
      this.eventBus.publish(event, 'ticket');
    } catch (err) {
      this.logger.warn(
        `Real-time emit failed for ${event.type}: ${(err as Error).message}`,
      );
    }
  }

  // ---- Email notifications (v2 #9) ----

  private async requesterEmail(ticket: { requesterId: string }): Promise<string> {
    const requester = await this.prisma.user.findUnique({
      where: { id: ticket.requesterId },
      select: { email: true },
    });
    return requester?.email ?? '';
  }

  private notifyTicketCreated(ticket: any): void {
    void (async () => {
      const to = await this.requesterEmail(ticket);
      await this.notifications.notify(
        'TICKET_CREATED',
        to,
        {
          recipientName: ticket.requester?.name ?? '',
          ticketNumber: ticket.ticketNumber,
          subject: ticket.subject,
          priority: ticket.priority,
          status: ticket.status,
          category: ticket.category,
        },
        ticket.id,
      );
      // Routing rules may pre-assign an agent at creation — notify them too.
      if (ticket.assigneeId) {
        await this.notifyAssignee(ticket);
      }
    })().catch((err) => {
      this.logger.warn(`Ticket-created notification failed: ${(err as Error).message}`);
    });
  }

  private notifyTicketUpdated(before: any, after: any): void {
    void (async () => {
      // Assignment → email the (new) assignee.
      if (after.assigneeId && after.assigneeId !== before.assigneeId) {
        await this.notifyAssignee(after);
      }
      // Status change up to Resolved → email the requester.
      if (
        after.status !== before.status &&
        NOTIFY_STATUSES.includes(after.status)
      ) {
        const to = await this.requesterEmail(after);
        await this.notifications.notify(
          'TICKET_STATUS_CHANGED',
          to,
          {
            recipientName: after.requester?.name ?? '',
            ticketNumber: after.ticketNumber,
            subject: after.subject,
            oldStatus: before.status,
            status: after.status,
          },
          after.id,
        );
      }
    })().catch((err) => {
      this.logger.warn(`Ticket-updated notification failed: ${(err as Error).message}`);
    });
  }

  private async notifyAssignee(ticket: any): Promise<void> {
    const assignee = await this.prisma.user.findUnique({
      where: { id: ticket.assigneeId },
      select: { email: true, name: true },
    });
    if (!assignee?.email) return;
    await this.notifications.notify(
      'TICKET_ASSIGNED',
      assignee.email,
      {
        recipientName: assignee.name,
        ticketNumber: ticket.ticketNumber,
        subject: ticket.subject,
        priority: ticket.priority,
        status: ticket.status,
        requesterName: ticket.requester?.name ?? '',
      },
      ticket.id,
    );
  }

  async bulkUpdate(ids: string[], data: Record<string, any>, actorId: string) {
    for (const id of ids) {
      await this.update(id, data, actorId);
    }
    return true;
  }

  // ---- Comments ----

  async addComment(
    ticketId: string,
    body: string,
    visibility: string,
    authorId: string,
  ) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) localizedNotFound('TICKET_NOT_FOUND', { id: ticketId });
    if (visibility === 'INTERNAL') {
      const canInternal = await this.permissions.hasPermission(
        authorId,
        PERMISSIONS.COMMENT_READ_INTERNAL,
      );
      if (!canInternal) {
        localizedForbidden('NO_INTERNAL_NOTES');
      }
    }
    const comment = await this.prisma.comment.create({
      data: { ticketId, body, visibility: visibility as any, authorId },
      include: { author: true },
    });
    await this.log(ticketId, authorId, 'Added comment');
    this.emitTicketEvent({
      type: REALTIME_EVENTS.COMMENT_ADDED,
      ticketId,
      ticketNumber: ticket.ticketNumber,
      requesterId: ticket.requesterId,
      assigneeId: ticket.assigneeId,
      isInternal: visibility === 'INTERNAL',
      // V6-3 enrichment: public replies become notification rows for the
      // other participants; the excerpt is their body snippet.
      actorId: authorId,
      subject: ticket.subject,
      excerpt: excerptOf(body),
    });
    return comment;
  }

  async editComment(commentId: string, body: string, userId: string) {
    // `include: { ticket: true }` carries the row scope for the event, so the
    // emit needs no second round-trip (the ticket FK is always present).
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      include: { ticket: true },
    });
    if (!comment) localizedNotFound('COMMENT_NOT_FOUND', { id: commentId });
    const isOwner = comment.authorId === userId;
    const canEditAny = await this.permissions.hasPermission(
      userId,
      PERMISSIONS.COMMENT_EDIT_ANY,
    );
    if (!isOwner && !canEditAny) {
      localizedForbidden('EDIT_OWN_COMMENTS_ONLY');
    }
    const updated = await this.prisma.comment.update({
      where: { id: commentId },
      data: { body, edited: true },
      include: { author: true },
    });
    this.emitTicketEvent({
      type: REALTIME_EVENTS.COMMENT_EDITED,
      ticketId: comment.ticketId,
      ticketNumber: comment.ticket?.ticketNumber,
      requesterId: comment.ticket?.requesterId,
      assigneeId: comment.ticket?.assigneeId,
      isInternal: comment.visibility === 'INTERNAL',
    });
    return updated;
  }

  async deleteComment(commentId: string, userId: string) {
    const canDelete = await this.permissions.hasPermission(
      userId,
      PERMISSIONS.COMMENT_DELETE_ANY,
    );
    if (!canDelete) localizedForbidden('CANNOT_DELETE_COMMENTS');
    // Load the row scope before the delete removes the only pointer to it.
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      include: { ticket: true },
    });
    await this.prisma.comment.delete({ where: { id: commentId } });
    if (comment) {
      this.emitTicketEvent({
        type: REALTIME_EVENTS.COMMENT_DELETED,
        ticketId: comment.ticketId,
        ticketNumber: comment.ticket?.ticketNumber,
        requesterId: comment.ticket?.requesterId,
        assigneeId: comment.ticket?.assigneeId,
        isInternal: comment.visibility === 'INTERNAL',
      });
    }
    return true;
  }

  // ---- Subtasks ----

  async addSubtask(ticketId: string, title: string, actorId: string) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) localizedNotFound('TICKET_NOT_FOUND', { id: ticketId });
    const subtask = await this.prisma.subtask.create({
      data: { ticketId, title, assigneeId: ticket.assigneeId ?? undefined },
      include: { assignee: true },
    });
    await this.log(ticketId, actorId, `Added subtask: ${title}`);
    this.emitTicketEvent({
      type: REALTIME_EVENTS.SUBTASK_CHANGED,
      ticketId,
      ticketNumber: ticket.ticketNumber,
      requesterId: ticket.requesterId,
      assigneeId: ticket.assigneeId,
    });
    return subtask;
  }

  async toggleSubtask(subtaskId: string, completed: boolean, actorId: string) {
    const subtask = await this.prisma.subtask.findUnique({
      where: { id: subtaskId },
      include: { ticket: true },
    });
    if (!subtask) localizedNotFound('SUBTASK_NOT_FOUND', { id: subtaskId });
    const updated = await this.prisma.subtask.update({
      where: { id: subtaskId },
      data: { completed },
      include: { assignee: true },
    });
    await this.log(
      subtask.ticketId,
      actorId,
      `Subtask ${completed ? 'completed' : 'reopened'}: ${subtask.title}`,
    );
    this.emitTicketEvent({
      type: REALTIME_EVENTS.SUBTASK_CHANGED,
      ticketId: subtask.ticketId,
      ticketNumber: subtask.ticket?.ticketNumber,
      requesterId: subtask.ticket?.requesterId,
      assigneeId: subtask.ticket?.assigneeId,
    });
    return updated;
  }

  async removeSubtask(subtaskId: string) {
    // Load the row scope before the delete removes the only pointer to it.
    const subtask = await this.prisma.subtask.findUnique({
      where: { id: subtaskId },
      include: { ticket: true },
    });
    await this.prisma.subtask.delete({ where: { id: subtaskId } });
    if (subtask) {
      this.emitTicketEvent({
        type: REALTIME_EVENTS.SUBTASK_CHANGED,
        ticketId: subtask.ticketId,
        ticketNumber: subtask.ticket?.ticketNumber,
        requesterId: subtask.ticket?.requesterId,
        assigneeId: subtask.ticket?.assigneeId,
      });
    }
    return true;
  }

  // ---- Audit ----

  private async log(ticketId: string, actorId: string, action: string) {
    await this.prisma.auditLog.create({ data: { ticketId, actorId, action } });
  }

  async tickSla() {
    // Decrement SLA for all non-closed tickets
    await this.prisma.ticket.updateMany({
      where: {
        status: { notIn: ['RESOLVED', 'CLOSED'] },
        slaRemainingMinutes: { gt: -1440 },
      },
      data: { slaRemainingMinutes: { decrement: 1 } },
    });
    // The SLA counters feed analytics, so drop the cached aggregates.
    this.analytics.invalidate();
    return true;
  }
}