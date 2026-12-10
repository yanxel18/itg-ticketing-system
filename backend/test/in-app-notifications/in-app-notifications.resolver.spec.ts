import 'reflect-metadata';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NotificationType } from '@prisma/client';
import { InAppNotificationsResolver } from '../../src/in-app-notifications/in-app-notifications.resolver';
import { PERMISSIONS_KEY } from '../../src/permissions/decorators/require-permissions.decorator';
import { REALTIME_EVENTS } from '../../src/realtime/event-bus';

/**
 * The inbox resolver is a thin pass-through, but two things must not drift:
 *  - every operation is scoped to the *caller's* id (no cross-user reads are
 *    even expressible), and
 *  - the resolver carries **no** permission metadata on purpose — the inbox
 *    is owner-only by design (same precedent as `systemSettings`); the global
 *    JWT guard is the only gate. Pinned here so a refactor cannot "helpfully"
 *    add a guard that would lock users out of their own notifications.
 */

function snapshot(over: Record<string, unknown> = {}) {
  return {
    id: 'n-1',
    type: 'TICKET_CREATED',
    ticketId: 't-1',
    ticketNumber: 'INC-1',
    subject: 'VPN down',
    actorName: 'Bryan',
    detail: null,
    read: false,
    createdAt: '2026-12-10T12:00:00.000Z',
    ...over,
  };
}

describe('InAppNotificationsResolver', () => {
  let inbox: {
    findPage: ReturnType<typeof vi.fn>;
    markRead: ReturnType<typeof vi.fn>;
    markAllRead: ReturnType<typeof vi.fn>;
  };
  let publish: ReturnType<typeof vi.fn>;
  let userHandler: ((event: any) => void) | undefined;
  let unsubscribe: ReturnType<typeof vi.fn>;
  let resolver: InAppNotificationsResolver;

  beforeEach(() => {
    vi.clearAllMocks();
    inbox = {
      findPage: vi.fn().mockResolvedValue({ items: [], nextCursor: null, unreadCount: 0 }),
      markRead: vi.fn().mockResolvedValue(true),
      markAllRead: vi.fn().mockResolvedValue(3),
    };
    publish = vi.fn();
    unsubscribe = vi.fn(() => undefined);
    resolver = new InAppNotificationsResolver(inbox as any, {
      publish,
      subscribe: vi.fn((_scope: string, handler: (event: any) => void) => {
        userHandler = handler;
        return unsubscribe;
      }),
    } as any);
  });

  it('delegates the notifications query with the caller id from the JWT payload', async () => {
    await resolver.notifications(10, 'cur', { user: { sub: 'u1' } });
    expect(inbox.findPage).toHaveBeenCalledWith('u1', 10, 'cur');
  });

  it('falls back to req.user.id when the payload has no sub', async () => {
    await resolver.notifications(null, null, { user: { id: 'u9' } });
    expect(inbox.findPage).toHaveBeenCalledWith('u9', null, null);
  });

  it('delegates markNotificationRead scoped to the caller', async () => {
    await expect(
      resolver.markNotificationRead('n-1', { user: { sub: 'u1' } }),
    ).resolves.toBe(true);
    expect(inbox.markRead).toHaveBeenCalledWith('u1', 'n-1');
  });

  it('delegates markAllNotificationsRead and reports the marked count', async () => {
    await expect(
      resolver.markAllNotificationsRead({ user: { sub: 'u1' } }),
    ).resolves.toBe(3);
    expect(inbox.markAllRead).toHaveBeenCalledWith('u1');
  });

  it('carries no permission metadata — the inbox is owner-only by design', () => {
    const proto = InAppNotificationsResolver.prototype;
    expect(Reflect.getMetadata(PERMISSIONS_KEY, proto.notifications)).toBeUndefined();
    expect(Reflect.getMetadata(PERMISSIONS_KEY, proto.markNotificationRead)).toBeUndefined();
    expect(Reflect.getMetadata(PERMISSIONS_KEY, proto.markAllNotificationsRead)).toBeUndefined();
  });

  describe('userEvents subscription', () => {
    it('subscribes to the user scope and tears the listener down on return()', async () => {
      const stream = await resolver.userEvents({ user: { sub: 'u1' } });
      expect(publish).not.toHaveBeenCalled();
      // The bus subscription happened through createEventStream.
      await stream[Symbol.asyncIterator]().return?.();
      expect(unsubscribe).toHaveBeenCalledOnce();
    });

    it('delivers only the caller\'s notifications, mapped for GraphQL', async () => {
      const stream = await resolver.userEvents({ user: { sub: 'u1' } });
      const iterator = stream[Symbol.asyncIterator]();
      const pending = iterator.next();

      // Somebody else's notification: filtered out by the bus handler.
      userHandler?.({
        type: REALTIME_EVENTS.NOTIFICATION_CREATED,
        userId: 'u2',
        notification: snapshot({ id: 'n-x' }),
      });
      // The caller's: delivered with createdAt as a Date (GraphQL scalar).
      userHandler?.({
        type: REALTIME_EVENTS.NOTIFICATION_CREATED,
        userId: 'u1',
        notification: snapshot(),
      });

      const result = await pending;
      expect(result.value?.userEvents.notification).toMatchObject({
        id: 'n-1',
        type: NotificationType.TICKET_CREATED,
        ticketNumber: 'INC-1',
      });
      expect(result.value?.userEvents.notification.createdAt).toBeInstanceOf(Date);
      await iterator.return?.();
    });

    it('a stream ended by return() delivers nothing further', async () => {
      const stream = await resolver.userEvents({ user: { sub: 'u1' } });
      const iterator = stream[Symbol.asyncIterator]();
      await iterator.return?.();

      userHandler?.({
        type: REALTIME_EVENTS.NOTIFICATION_CREATED,
        userId: 'u1',
        notification: snapshot(),
      });

      const result = await iterator.next();
      expect(result.done).toBe(true);
    });
  });
});
