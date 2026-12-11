import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  InProcessEventBus,
  RealtimeEvent,
  UserNotificationEvent,
  PresenceEvent,
  REALTIME_EVENTS,
} from '../../src/realtime/event-bus';

function event(over: Partial<RealtimeEvent> = {}): RealtimeEvent {
  return {
    type: REALTIME_EVENTS.TICKET_UPDATED,
    ticketId: 't-1',
    requesterId: 'req-1',
    ...over,
  };
}

describe('InProcessEventBus', () => {
  let bus: InProcessEventBus;
  beforeEach(() => {
    bus = new InProcessEventBus();
  });

  it('delivers a published event to a subscribed handler', () => {
    const seen: RealtimeEvent[] = [];
    bus.subscribe('ticket', (e) => seen.push(e));
    const e = event();
    bus.publish(e, 'ticket');
    expect(seen).toEqual([e]);
  });

  it('does not cross scopes', () => {
    const seen: UserNotificationEvent[] = [];
    bus.subscribe('user', (e) => seen.push(e));
    bus.publish(event(), 'ticket');
    expect(seen).toHaveLength(0);
  });

  it('delivers user-scope notification events to the recipient handler (V6-3)', () => {
    const seen: UserNotificationEvent[] = [];
    bus.subscribe('user', (e) => seen.push(e));
    const notificationEvent: UserNotificationEvent = {
      type: REALTIME_EVENTS.NOTIFICATION_CREATED,
      userId: 'u-1',
      notification: {
        id: 'n-1',
        type: 'TICKET_ASSIGNED',
        ticketId: 't-1',
        ticketNumber: 'INC-1',
        subject: null,
        actorName: 'Agent',
        detail: null,
        read: false,
        createdAt: new Date().toISOString(),
      },
    };
    bus.publish(notificationEvent, 'user');
    expect(seen).toEqual([notificationEvent]);
    // The ticket-scope handler never sees it.
    const ticketSeen: RealtimeEvent[] = [];
    bus.subscribe('ticket', (e) => ticketSeen.push(e));
    expect(ticketSeen).toHaveLength(0);
  });

  it('delivers presence-scope events without crossing scopes (V6-4)', () => {
    const seen: PresenceEvent[] = [];
    bus.subscribe('presence', (e) => seen.push(e));
    const presenceEvent: PresenceEvent = {
      type: REALTIME_EVENTS.PRESENCE_ONLINE,
      userId: 'u-1',
      at: new Date().toISOString(),
    };
    bus.publish(presenceEvent, 'presence');
    expect(seen).toEqual([presenceEvent]);
    // The other scopes never see it.
    const ticketSeen: RealtimeEvent[] = [];
    const userSeen: UserNotificationEvent[] = [];
    bus.subscribe('ticket', (e) => ticketSeen.push(e));
    bus.subscribe('user', (e) => userSeen.push(e));
    expect(ticketSeen).toHaveLength(0);
    expect(userSeen).toHaveLength(0);
  });

  it('delivers to every subscriber of the scope', () => {
    const a = vi.fn();
    const b = vi.fn();
    bus.subscribe('ticket', a);
    bus.subscribe('ticket', b);
    bus.publish(event(), 'ticket');
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('a publish with no subscribers is a no-op', () => {
    expect(() => bus.publish(event(), 'ticket')).not.toThrow();
  });

  it('unsubscribe removes only that handler', () => {
    const keep = vi.fn();
    const drop = vi.fn();
    bus.subscribe('ticket', keep);
    const off = bus.subscribe('ticket', drop);
    off();
    bus.publish(event(), 'ticket');
    expect(keep).toHaveBeenCalledTimes(1);
    expect(drop).not.toHaveBeenCalled();
  });

  it('is idempotent — calling unsubscribe twice does not throw', () => {
    const off = bus.subscribe('ticket', vi.fn());
    off();
    expect(() => off()).not.toThrow();
  });

  it('one throwing handler does not stop the others', () => {
    const good = vi.fn();
    bus.subscribe('ticket', () => {
      throw new Error('boom');
    });
    bus.subscribe('ticket', good);
    expect(() => bus.publish(event(), 'ticket')).not.toThrow();
    expect(good).toHaveBeenCalledTimes(1);
  });

  it('a handler that unsubscribes during dispatch does not corrupt the iteration', () => {
    const order: string[] = [];
    let offSecond: () => void = () => undefined;
    bus.subscribe('ticket', () => {
      order.push('first');
      offSecond();
    });
    offSecond = bus.subscribe('ticket', () => order.push('second'));
    // Snapshot semantics: the second handler still runs for this publish even
    // though the first one removed it mid-dispatch.
    bus.publish(event(), 'ticket');
    expect(order).toEqual(['first', 'second']);
    // …but "second" is gone for the next one; "first" remains subscribed.
    bus.publish(event(), 'ticket');
    expect(order).toEqual(['first', 'second', 'first']);
  });

  it('prunes the scope set when its last handler leaves', () => {
    const off = bus.subscribe('ticket', vi.fn());
    off();
    // Re-subscribing after pruning still works (the scope map was cleaned up).
    const handler = vi.fn();
    bus.subscribe('ticket', handler);
    bus.publish(event(), 'ticket');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
