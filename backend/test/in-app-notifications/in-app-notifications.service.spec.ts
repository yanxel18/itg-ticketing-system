import 'reflect-metadata';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Logger } from '@nestjs/common';
import { NotificationType } from '@prisma/client';
import { InAppNotificationsService } from '../../src/in-app-notifications/in-app-notifications.service';
import { REALTIME_EVENTS } from '../../src/realtime/event-bus';
import { createPrismaMock, type PrismaMock } from '../helpers';

/**
 * Inbox mechanics (V6-3): cursor pagination, per-user scoping of every
 * write, the publish-on-create contract, the event-driven creation path and
 * the cap/prune policy. The *policy* itself lives in
 * `notification-recipients.spec.ts`; this file pins the machinery around it.
 */

const NOW = new Date('2026-12-10T12:00:00.000Z');

function row(over: Record<string, unknown> = {}) {
  return {
    id: 'n-1',
    userId: 'u-1',
    type: NotificationType.TICKET_CREATED,
    ticketId: 't-1',
    ticketNumber: 'INC-1',
    subject: 'VPN down',
    actorName: 'Bryan',
    detail: null,
    read: false,
    createdAt: NOW,
    ...over,
  };
}

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(
    JSON.stringify({ createdAt: createdAt.toISOString(), id }),
    'utf8',
  ).toString('base64url');
}

/** Let fire-and-forget promises (`void this.pruneIfNeeded(...)`, the bus handler) settle. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('InAppNotificationsService', () => {
  let prisma: PrismaMock;
  let publish: ReturnType<typeof vi.fn>;
  let subscribe: ReturnType<typeof vi.fn>;
  let service: InAppNotificationsService;

  beforeEach(() => {
    prisma = createPrismaMock();
    publish = vi.fn();
    subscribe = vi.fn(() => () => undefined);
    service = new InAppNotificationsService(prisma as any, {
      publish,
      subscribe,
    } as any);
    prisma.notification.create.mockResolvedValue(row());
  });

  describe('findPage', () => {
    it('pages 15 by default, newest first, scoped to the caller', async () => {
      prisma.notification.findMany.mockResolvedValue([row(), row({ id: 'n-2' })]);
      prisma.notification.count.mockResolvedValue(3);

      const page = await service.findPage('u-1');

      expect(prisma.notification.findMany).toHaveBeenCalledWith({
        where: { userId: 'u-1' },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 16, // one extra row answers "has more" without a count
      });
      expect(prisma.notification.count).toHaveBeenCalledWith({
        where: { userId: 'u-1', read: false },
      });
      expect(page.items).toHaveLength(2);
      expect(page.items[0]).toMatchObject({ id: 'n-1', createdAt: NOW });
      expect(page.nextCursor).toBeNull();
      expect(page.unreadCount).toBe(3);
    });

    it.each([
      ['999', 999, 51],
      ['zero', 0, 16],
      ['negative', -5, 16],
      ['null', null, 16],
    ])('clamps a %s page size', async (_label, limit, take) => {
      prisma.notification.findMany.mockResolvedValue([]);
      prisma.notification.count.mockResolvedValue(0);

      await service.findPage('u-1', limit as number | null);

      expect(prisma.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take }),
      );
    });

    it('returns a nextCursor built from the last item when the page is full', async () => {
      const rows = Array.from({ length: 16 }, (_, i) =>
        row({ id: `n-${i}`, createdAt: new Date(NOW.getTime() - i * 60_000) }),
      );
      prisma.notification.findMany.mockResolvedValue(rows);
      prisma.notification.count.mockResolvedValue(50);

      const page = await service.findPage('u-1', 15);

      expect(page.items).toHaveLength(15);
      const last = rows[14];
      expect(page.nextCursor).toBe(
        encodeCursor(last.createdAt, last.id),
      );
    });

    it('round-trips the cursor: it decodes to the keyset pair of the last item', async () => {
      const cursor = encodeCursor(NOW, 'n-15');
      const decoded = JSON.parse(
        Buffer.from(cursor, 'base64url').toString('utf8'),
      );
      expect(decoded).toEqual({ createdAt: NOW.toISOString(), id: 'n-15' });
    });

    it('applies the keyset filter for a valid cursor', async () => {
      prisma.notification.findMany.mockResolvedValue([]);
      prisma.notification.count.mockResolvedValue(0);
      const cursor = encodeCursor(NOW, 'n-15');

      await service.findPage('u-1', 15, cursor);

      expect(prisma.notification.findMany).toHaveBeenCalledWith({
        where: {
          userId: 'u-1',
          OR: [
            { createdAt: { lt: NOW } },
            { createdAt: NOW, id: { lt: 'n-15' } },
          ],
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 16,
      });
    });

    it.each([
      ['not base64 at all', '!!!not-a-cursor!!!'],
      ['base64 of non-JSON', Buffer.from('hello').toString('base64url')],
      ['valid JSON of the wrong shape', Buffer.from('{"foo":1}').toString('base64url')],
      ['an unparseable date', Buffer.from(JSON.stringify({ createdAt: 'nope', id: 'x' })).toString('base64url')],
    ])('a %s cursor falls back to page one', async (_label, cursor) => {
      prisma.notification.findMany.mockResolvedValue([]);
      prisma.notification.count.mockResolvedValue(0);

      await service.findPage('u-1', 15, cursor);

      const where = prisma.notification.findMany.mock.calls[0][0].where;
      expect(where).toEqual({ userId: 'u-1' });
      expect(where.OR).toBeUndefined();
    });
  });

  describe('unreadCount', () => {
    it('counts only unread rows of the caller', async () => {
      prisma.notification.count.mockResolvedValue(7);
      await expect(service.unreadCount('u-1')).resolves.toBe(7);
      expect(prisma.notification.count).toHaveBeenCalledWith({
        where: { userId: 'u-1', read: false },
      });
    });
  });

  describe('markRead', () => {
    it('marks the row read when it belongs to the caller', async () => {
      prisma.notification.updateMany.mockResolvedValue({ count: 1 });
      await expect(service.markRead('u-1', 'n-1')).resolves.toBe(true);
      expect(prisma.notification.updateMany).toHaveBeenCalledWith({
        where: { id: 'n-1', userId: 'u-1' },
        data: { read: true },
      });
    });

    it('returns false for another user\'s row — the userId scoping makes a guessed id useless', async () => {
      prisma.notification.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.markRead('u-1', 'n-9')).resolves.toBe(false);
    });
  });

  describe('markAllRead', () => {
    it('marks every unread row of the caller and reports the count', async () => {
      prisma.notification.updateMany.mockResolvedValue({ count: 4 });
      await expect(service.markAllRead('u-1')).resolves.toBe(4);
      expect(prisma.notification.updateMany).toHaveBeenCalledWith({
        where: { userId: 'u-1', read: false },
        data: { read: true },
      });
    });
  });

  describe('notifySettingsChanged', () => {
    it('notifies every active admin except the actor', async () => {
      prisma.user.findMany.mockResolvedValue([
        { id: 'a-1' },
        { id: 'a-2' },
        { id: 'actor-1' },
      ]);

      await service.notifySettingsChanged('actor-1', 'SLA at-risk horizon: 30 → 45 min');

      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: { active: true, role: 'ADMIN' },
        select: { id: true },
      });
      expect(prisma.notification.create).toHaveBeenCalledTimes(2);
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'a-1',
          type: NotificationType.SETTINGS_CHANGED,
          detail: 'SLA at-risk horizon: 30 → 45 min',
        }),
      });
      const notifiedUserIds = prisma.notification.create.mock.calls.map(
        (call) => (call[0] as any).data.userId,
      );
      expect(notifiedUserIds).not.toContain('actor-1');
      expect(publish).toHaveBeenCalledTimes(2);
    });

    it('notifies every admin when the actor is null', async () => {
      prisma.user.findMany.mockResolvedValue([{ id: 'a-1' }, { id: 'a-2' }]);

      await service.notifySettingsChanged(null, 'changed');

      expect(prisma.notification.create).toHaveBeenCalledTimes(2);
    });

    it('swallows a lookup failure — a settings write must never break', async () => {
      prisma.user.findMany.mockRejectedValue(new Error('db down'));
      await expect(
        service.notifySettingsChanged('a-1', 'changed'),
      ).resolves.toBeUndefined();
    });
  });

  describe('create', () => {
    it('persists defaults, publishes the snapshot on the user scope, and kicks the prune', async () => {
      const created = await service.create({
        userId: 'u-1',
        type: NotificationType.TICKET_CREATED,
      });

      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: {
          userId: 'u-1',
          type: NotificationType.TICKET_CREATED,
          ticketId: null,
          ticketNumber: null,
          subject: null,
          actorName: null,
          detail: null,
        },
      });
      expect(publish).toHaveBeenCalledWith(
        {
          type: REALTIME_EVENTS.NOTIFICATION_CREATED,
          userId: 'u-1',
          notification: {
            id: 'n-1',
            type: NotificationType.TICKET_CREATED,
            ticketId: 't-1',
            ticketNumber: 'INC-1',
            subject: 'VPN down',
            actorName: 'Bryan',
            detail: null,
            read: false,
            createdAt: NOW.toISOString(),
          },
        },
        'user',
      );
      expect(created).toMatchObject({ id: 'n-1', type: NotificationType.TICKET_CREATED });
      // The cap check runs fire-and-forget after the row is returned.
      await vi.waitFor(() =>
        expect(prisma.notification.count).toHaveBeenCalledWith({
          where: { userId: 'u-1' },
        }),
      );
    });

    it('a publish failure never fails the create (the row is the source of truth)', async () => {
      publish.mockImplementation(() => {
        throw new Error('bus down');
      });

      await expect(
        service.create({ userId: 'u-1', type: NotificationType.RESOLVED }),
      ).resolves.toMatchObject({ id: 'n-1' });
    });
  });

  describe('event-driven creation (ticket scope)', () => {
    let handler: (event: any) => void;
    let unsubscribe: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      subscribe.mockImplementation((_scope: string, h: (event: any) => void) => {
        handler = h;
        unsubscribe = vi.fn(() => undefined);
        return unsubscribe;
      });
      service.onModuleInit();
    });

    it('subscribes to the ticket scope on init and unsubscribes on destroy', () => {
      expect(subscribe).toHaveBeenCalledWith('ticket', expect.any(Function));
      service.onModuleDestroy();
      expect(unsubscribe).toHaveBeenCalledOnce();
    });

    it('turns a ticket.created event into one row per agent with the actor name', async () => {
      prisma.user.findMany.mockResolvedValue([{ id: 'a-1' }, { id: 'a-2' }]);
      prisma.user.findUnique.mockResolvedValue({ name: 'Bryan' });

      handler({
        type: REALTIME_EVENTS.TICKET_CREATED,
        ticketId: 't-1',
        ticketNumber: 'INC-9',
        subject: 'VPN down',
        actorId: 'req-1',
      });

      await vi.waitFor(() =>
        expect(prisma.notification.create).toHaveBeenCalledTimes(2),
      );
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'a-1',
          type: NotificationType.TICKET_CREATED,
          ticketId: 't-1',
          ticketNumber: 'INC-9',
          subject: 'VPN down',
          actorName: 'Bryan',
        }),
      });
      // One actor lookup per event, not per recipient.
      expect(prisma.user.findUnique).toHaveBeenCalledTimes(1);
      expect(publish).toHaveBeenCalledTimes(2);
    });

    it('does not query the agent pool for events that never use it', async () => {
      handler({
        type: REALTIME_EVENTS.TICKET_STATUS_CHANGED,
        ticketId: 't-1',
        requesterId: 'req-1',
        actorId: 'agent-1',
        oldStatus: 'OPEN',
        newStatus: 'RESOLVED',
      });

      await vi.waitFor(() =>
        expect(prisma.notification.create).toHaveBeenCalledTimes(1),
      );
      expect(prisma.user.findMany).not.toHaveBeenCalled();
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'req-1',
          type: NotificationType.RESOLVED,
        }),
      });
    });

    it('an internal note creates nothing', async () => {
      handler({
        type: REALTIME_EVENTS.COMMENT_ADDED,
        ticketId: 't-1',
        requesterId: 'req-1',
        assigneeId: 'agent-1',
        actorId: 'agent-1',
        isInternal: true,
      });

      await flush();
      expect(prisma.notification.create).not.toHaveBeenCalled();
      expect(publish).not.toHaveBeenCalled();
    });

    it('swallows a lookup failure — the write path that fired the event never sees it', async () => {
      const warn = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      prisma.user.findMany.mockRejectedValue(new Error('db down'));

      handler({
        type: REALTIME_EVENTS.TICKET_CREATED,
        ticketId: 't-1',
        actorId: 'req-1',
      });

      await vi.waitFor(() => expect(warn).toHaveBeenCalled());
      expect(prisma.notification.create).not.toHaveBeenCalled();
      warn.mockRestore();
    });
  });

  describe('per-user cap and pruning', () => {
    // 200 rows kept per user, pruning kicks in past 225 so the delete runs at
    // most once per 25 inserts (one cheap COUNT per write otherwise).
    const prune = (userId: string) =>
      (service as any).pruneIfNeeded(userId) as Promise<void>;

    it('does not prune at or below cap + hysteresis', async () => {
      prisma.notification.count.mockResolvedValue(225);

      await prune('u-1');

      expect(prisma.notification.findFirst).not.toHaveBeenCalled();
      expect(prisma.notification.deleteMany).not.toHaveBeenCalled();
    });

    it('deletes the oldest rows past the cap, keyset-stable', async () => {
      const boundaryDate = new Date('2026-12-01T00:00:00.000Z');
      prisma.notification.count.mockResolvedValue(226);
      prisma.notification.findFirst.mockResolvedValue({
        id: 'b-1',
        createdAt: boundaryDate,
      });

      await prune('u-1');

      expect(prisma.notification.findFirst).toHaveBeenCalledWith({
        where: { userId: 'u-1' },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: 200,
        select: { id: true, createdAt: true },
      });
      expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
        where: {
          userId: 'u-1',
          OR: [
            { createdAt: { lt: boundaryDate } },
            { createdAt: boundaryDate, id: { lt: 'b-1' } },
          ],
        },
      });
    });

    it('stops when the boundary row is gone (a concurrent prune won the race)', async () => {
      prisma.notification.count.mockResolvedValue(226);
      prisma.notification.findFirst.mockResolvedValue(null);

      await prune('u-1');

      expect(prisma.notification.deleteMany).not.toHaveBeenCalled();
    });

    it('swallows a count failure', async () => {
      const warn = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      prisma.notification.count.mockRejectedValue(new Error('db down'));

      await expect(prune('u-1')).resolves.toBeUndefined();
      warn.mockRestore();
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });
});
