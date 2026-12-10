import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  EventBus,
  REALTIME_EVENTS,
  RealtimeEvent,
} from '../realtime/event-bus';
import {
  GqlAppNotification,
  GqlNotificationPage,
} from './in-app-notifications.types';
import { resolveNotificationRecipients } from './notification-recipients';

/**
 * In-app notification inbox (TODO_V6 #V6-3). Distinct from the email
 * `NotificationsService` (v2 #9): this one persists personal rows, pages
 * them lazily, and pushes them over the `userEvents` subscription.
 *
 * Creation is event-driven: the service subscribes to the `ticket` scope and
 * turns every event into rows per the pure policy in
 * `notification-recipients.ts`, so `TicketsService` stays unaware of this
 * module. Each created row is published on the `user` scope (one event per
 * recipient) carrying the full snapshot, so an online recipient's open panel
 * prepends it with no refetch; an offline recipient simply finds the row at
 * next login.
 */

/** Rows kept per user. Oldest are pruned (read state included) past cap+hysteresis. */
const PER_USER_CAP = 200;
/** Prune only when the count exceeds cap + this, so pruning is not per-write. */
const PRUNE_HYSTERESIS = 25;

const DEFAULT_PAGE_SIZE = 15;
const MAX_PAGE_SIZE = 50;

interface NotificationCursor {
  createdAt: string;
  id: string;
}

/** Opaque cursor: base64url of `{createdAt, id}` — the keyset's sort pair. */
function encodeCursor(row: { createdAt: Date; id: string }): string {
  return Buffer.from(
    JSON.stringify({ createdAt: row.createdAt.toISOString(), id: row.id }),
    'utf8',
  ).toString('base64url');
}

/** Malformed or foreign cursors decode to null → the query falls back to page one. */
function decodeCursor(cursor: string): NotificationCursor | null {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (
      parsed &&
      typeof parsed.createdAt === 'string' &&
      typeof parsed.id === 'string' &&
      !Number.isNaN(new Date(parsed.createdAt).getTime())
    ) {
      return { createdAt: parsed.createdAt, id: parsed.id };
    }
    return null;
  } catch {
    return null;
  }
}

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  ticketId?: string | null;
  ticketNumber?: string | null;
  subject?: string | null;
  actorName?: string | null;
  detail?: string | null;
}

@Injectable()
export class InAppNotificationsService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(InAppNotificationsService.name);
  private unsubscribeBus: (() => void) | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBus,
  ) {}

  onModuleInit(): void {
    this.unsubscribeBus = this.eventBus.subscribe('ticket', (event) => {
      // Fire-and-forget: a notification failure must never surface on the
      // write path that triggered it (same rule as ES sync and email).
      void this.handleTicketEvent(event);
    });
  }

  onModuleDestroy(): void {
    this.unsubscribeBus?.();
    this.unsubscribeBus = undefined;
  }

  // ---- Reads ----

  /**
   * One page of the caller's history, newest first, keyset-paginated by
   * `(createdAt, id)` — stable even when several rows share a timestamp.
   * Fetches one row beyond the page to answer "has more" without a count.
   */
  async findPage(
    userId: string,
    limit?: number | null,
    cursor?: string | null,
  ): Promise<GqlNotificationPage> {
    const requested = Math.trunc(limit ?? DEFAULT_PAGE_SIZE);
    const take = Math.min(
      Math.max(Number.isFinite(requested) && requested > 0 ? requested : DEFAULT_PAGE_SIZE, 1),
      MAX_PAGE_SIZE,
    );

    const where: Prisma.NotificationWhereInput = { userId };
    const decoded = cursor ? decodeCursor(cursor) : null;
    if (decoded) {
      const cursorDate = new Date(decoded.createdAt);
      where.OR = [
        { createdAt: { lt: cursorDate } },
        { createdAt: cursorDate, id: { lt: decoded.id } },
      ];
    }

    const [rows, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: take + 1,
      }),
      this.prisma.notification.count({ where: { userId, read: false } }),
    ]);

    const hasMore = rows.length > take;
    const items = (hasMore ? rows.slice(0, take) : rows).map((row) =>
      this.toGql(row),
    );
    const last = items[items.length - 1];
    const nextCursor =
      hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null;

    return { items, nextCursor, unreadCount };
  }

  async unreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { userId, read: false } });
  }

  // ---- Writes ----

  /**
   * Mark one notification read — scoped by `userId` in the where clause, so
   * a caller can never touch another user's row even with a guessed id.
   */
  async markRead(userId: string, notificationId: string): Promise<boolean> {
    const result = await this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { read: true },
    });
    return result.count > 0;
  }

  /** Mark every unread row read; returns how many were marked. */
  async markAllRead(userId: string): Promise<number> {
    const result = await this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    });
    return result.count;
  }

  /**
   * Notify every active admin (except the actor — the own-action rule) that
   * org-wide settings changed. Called directly by the settings service; the
   * detail string is a human-readable description of what changed.
   */
  async notifySettingsChanged(
    actorId: string | null,
    detail: string,
  ): Promise<void> {
    try {
      const admins = await this.prisma.user.findMany({
        where: { active: true, role: 'ADMIN' },
        select: { id: true },
      });
      for (const admin of admins) {
        if (admin.id === actorId) continue;
        await this.create({
          userId: admin.id,
          type: NotificationType.SETTINGS_CHANGED,
          detail,
        });
      }
    } catch (err) {
      this.logger.warn(
        `Settings notification failed: ${(err as Error).message}`,
      );
    }
  }

  /**
   * Create one row, push it to the recipient's `userEvents` stream, and keep
   * the per-user cap. Returns the GraphQL-shaped row.
   */
  async create(input: CreateNotificationInput): Promise<GqlAppNotification> {
    const row = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        ticketId: input.ticketId ?? null,
        ticketNumber: input.ticketNumber ?? null,
        subject: input.subject ?? null,
        actorName: input.actorName ?? null,
        detail: input.detail ?? null,
      },
    });
    this.publishCreated(row);
    void this.pruneIfNeeded(row.userId);
    return this.toGql(row);
  }

  // ---- Internals ----

  /** Turn one ticket event into notification rows (the matrix decides who). */
  private async handleTicketEvent(event: RealtimeEvent): Promise<void> {
    try {
      // Only the "new ticket" branch consumes the agent pool; skipping the
      // query for every other event keeps the hottest paths (comments,
      // status changes) free of an extra users round-trip.
      const agentIds =
        event.type === REALTIME_EVENTS.TICKET_CREATED
          ? (
              await this.prisma.user.findMany({
                where: { active: true, role: { in: ['ADMIN', 'AGENT'] } },
                select: { id: true },
              })
            ).map((a) => a.id)
          : [];
      const drafts = resolveNotificationRecipients(event, agentIds);
      if (drafts.length === 0) return;

      // One actor lookup per event (not per recipient) — the name is rendered
      // on every row this event produces.
      const actorName = event.actorId
        ? ((
            await this.prisma.user.findUnique({
              where: { id: event.actorId },
              select: { name: true },
            })
          )?.name ?? null)
        : null;

      for (const draft of drafts) {
        await this.create({
          userId: draft.userId,
          type: draft.type,
          ticketId: event.ticketId ?? null,
          ticketNumber: event.ticketNumber ?? null,
          subject: event.subject ?? null,
          actorName,
          detail: draft.detail ?? null,
        });
      }
    } catch (err) {
      this.logger.warn(
        `In-app notification creation failed for ${event.type}: ${(err as Error).message}`,
      );
    }
  }

  /** Publish the recipient-scoped `notification.created` event. Never throws. */
  private publishCreated(row: {
    id: string;
    userId: string;
    type: NotificationType;
    ticketId: string | null;
    ticketNumber: string | null;
    subject: string | null;
    actorName: string | null;
    detail: string | null;
    read: boolean;
    createdAt: Date;
  }): void {
    try {
      this.eventBus.publish(
        {
          type: REALTIME_EVENTS.NOTIFICATION_CREATED,
          userId: row.userId,
          notification: {
            id: row.id,
            type: row.type,
            ticketId: row.ticketId,
            ticketNumber: row.ticketNumber,
            subject: row.subject,
            actorName: row.actorName,
            detail: row.detail,
            read: row.read,
            createdAt: row.createdAt.toISOString(),
          },
        },
        'user',
      );
    } catch (err) {
      this.logger.warn(
        `Notification publish failed: ${(err as Error).message}`,
      );
    }
  }

  /**
   * Keep at most PER_USER_CAP rows per user, with hysteresis so the check is
   * one cheap COUNT per write and the delete runs at most once per
   * PRUNE_HYSTERESIS inserts. Oldest rows go first, read state included —
   * the inbox is recent history, not an archive (the audit log is that).
   */
  private async pruneIfNeeded(userId: string): Promise<void> {
    try {
      const count = await this.prisma.notification.count({ where: { userId } });
      if (count <= PER_USER_CAP + PRUNE_HYSTERESIS) return;

      const boundary = await this.prisma.notification.findFirst({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: PER_USER_CAP,
        select: { id: true, createdAt: true },
      });
      if (!boundary) return;

      await this.prisma.notification.deleteMany({
        where: {
          userId,
          OR: [
            { createdAt: { lt: boundary.createdAt } },
            { createdAt: boundary.createdAt, id: { lt: boundary.id } },
          ],
        },
      });
    } catch (err) {
      this.logger.warn(
        `Notification pruning failed for ${userId}: ${(err as Error).message}`,
      );
    }
  }

  private toGql(row: {
    id: string;
    type: NotificationType;
    ticketId: string | null;
    ticketNumber: string | null;
    subject: string | null;
    actorName: string | null;
    detail: string | null;
    read: boolean;
    createdAt: Date;
  }): GqlAppNotification {
    return {
      id: row.id,
      type: row.type,
      ticketId: row.ticketId,
      ticketNumber: row.ticketNumber,
      subject: row.subject,
      actorName: row.actorName,
      detail: row.detail,
      read: row.read,
      createdAt: row.createdAt,
    };
  }
}
