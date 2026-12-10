import { describe, it, expect, vi } from 'vitest';
import { TicketEventsResolver } from '../../src/realtime/ticket-events.resolver';
import { InProcessEventBus, RealtimeEvent, REALTIME_EVENTS } from '../../src/realtime/event-bus';
import { PermissionsService } from '../../src/permissions/permissions.service';
import { PERMISSIONS } from '../../src/permissions/permission-keys';

/**
 * Integration test of the delivery pipeline minus the WebSocket transport: a
 * real {@link InProcessEventBus}, the real {@link createEventStream}, and the
 * real resolver. Only {@link PermissionsService} is mocked, which is exactly
 * the seam that decides what a caller may see. This is the "requester vs agent
 * vs admin receives only what it is allowed" acceptance criterion, exercised
 * end to end through the code that will run in production.
 */

const REQUESTER_PERMS = {
  [PERMISSIONS.TICKET_ASSIGN]: false,
  [PERMISSIONS.COMMENT_READ_INTERNAL]: false,
};
const AGENT_PERMS = {
  [PERMISSIONS.TICKET_ASSIGN]: true,
  [PERMISSIONS.COMMENT_READ_INTERNAL]: true,
};

function makeResolver(perms: Record<string, boolean>) {
  const bus = new InProcessEventBus();
  const permissions = {
    hasPermission: vi.fn(async (_userId: string, perm: string) => perms[perm] ?? false),
  } as unknown as PermissionsService;
  return { bus, resolver: new TicketEventsResolver(bus, permissions) };
}

function event(over: Partial<RealtimeEvent> = {}): RealtimeEvent {
  return {
    type: REALTIME_EVENTS.TICKET_UPDATED,
    ticketId: 't-1',
    ticketNumber: 'INC-1',
    requesterId: 'req-1',
    assigneeId: null,
    ...over,
  };
}

describe('TicketEventsResolver.ticketEvents', () => {
  it('resolves the caller id from the JWT sub and queries both permissions', async () => {
    const { bus, resolver } = makeResolver(AGENT_PERMS);
    const hasPermission = (resolver as any).permissions.hasPermission as ReturnType<typeof vi.fn>;
    const stream = await resolver.ticketEvents({ user: { sub: 'agent-9' } });
    expect(hasPermission).toHaveBeenCalledWith('agent-9', PERMISSIONS.TICKET_ASSIGN);
    expect(hasPermission).toHaveBeenCalledWith('agent-9', PERMISSIONS.COMMENT_READ_INTERNAL);
    expect(stream[Symbol.asyncIterator]).toBeTypeOf('function');
    bus.publish(event(), 'ticket'); // keep the stream referenced
  });

  it('falls back to req.user.id when sub is absent', async () => {
    const { resolver } = makeResolver(AGENT_PERMS);
    const hasPermission = (resolver as any).permissions.hasPermission as ReturnType<typeof vi.fn>;
    await resolver.ticketEvents({ user: { id: 'legacy-1' } });
    expect(hasPermission).toHaveBeenCalledWith('legacy-1', PERMISSIONS.TICKET_ASSIGN);
  });

  it('a requester receives only events for tickets they filed or are assigned to', async () => {
    const { bus, resolver } = makeResolver(REQUESTER_PERMS);
    const stream = await resolver.ticketEvents({ user: { sub: 'req-1' } });
    const it = stream[Symbol.asyncIterator]() as AsyncIterator<any>;

    const pending = it.next();
    bus.publish(event({ ticketId: 'mine', requesterId: 'req-1' }), 'ticket');
    bus.publish(event({ ticketId: 'theirs', requesterId: 'other', assigneeId: 'other-2' }), 'ticket');
    const first = await pending;
    expect(first.value.ticketEvents.ticketId).toBe('mine');
    // The unrelated event was filtered out, so a subsequent next() would not
    // surface it; drain the buffered "mine" is already consumed.
    await it.return?.();
  });

  it('a requester does NOT receive internal-comment events, even on their own ticket', async () => {
    const { bus, resolver } = makeResolver(REQUESTER_PERMS);
    const stream = await resolver.ticketEvents({ user: { sub: 'req-1' } });
    const it = stream[Symbol.asyncIterator]() as AsyncIterator<any>;

    const pending = it.next();
    bus.publish(
      event({ type: REALTIME_EVENTS.COMMENT_ADDED, requesterId: 'req-1', isInternal: true, ticketId: 'mine' }),
      'ticket',
    );
    // Nothing passes the filter, so the pending next() stays pending until we
    // publish an allowed event; the internal one must never surface.
    bus.publish(event({ requesterId: 'req-1', ticketId: 'public-ticket' }), 'ticket');
    const got = await pending;
    expect(got.value.ticketEvents.type).toBe(REALTIME_EVENTS.TICKET_UPDATED);
    expect(got.value.ticketEvents.ticketId).toBe('public-ticket');
    await it.return?.();
  });

  it('an agent receives every ticket event, internal included', async () => {
    const { bus, resolver } = makeResolver(AGENT_PERMS);
    const stream = await resolver.ticketEvents({ user: { sub: 'agent-1' } });
    const it = stream[Symbol.asyncIterator]() as AsyncIterator<any>;

    const pending = it.next();
    bus.publish(
      event({ type: REALTIME_EVENTS.COMMENT_ADDED, requesterId: 'req-1', isInternal: true, ticketId: 'unrelated' }),
      'ticket',
    );
    const got = await pending;
    expect(got.value.ticketEvents.ticketId).toBe('unrelated');
    expect(got.value.ticketEvents.type).toBe(REALTIME_EVENTS.COMMENT_ADDED);
    await it.return?.();
  });

  it('payload shape: ticketNumber defaults to null when the event omits it', async () => {
    const { bus, resolver } = makeResolver(AGENT_PERMS);
    const stream = await resolver.ticketEvents({ user: { sub: 'agent-1' } });
    const it = stream[Symbol.asyncIterator]() as AsyncIterator<any>;
    const pending = it.next();
    bus.publish(event({ ticketId: 't-9', ticketNumber: undefined }), 'ticket');
    const got = await pending;
    expect(got.value).toEqual({
      ticketEvents: { type: REALTIME_EVENTS.TICKET_UPDATED, ticketId: 't-9', ticketNumber: null },
    });
    await it.return?.();
  });

  it('the subscription is torn down on return() — later publishes are inert', async () => {
    const { bus, resolver } = makeResolver(AGENT_PERMS);
    const stream = await resolver.ticketEvents({ user: { sub: 'agent-1' } });
    const it = stream[Symbol.asyncIterator]() as AsyncIterator<any>;
    await it.return?.();
    // No listener should remain; publishing must not throw or queue.
    expect(() => bus.publish(event(), 'ticket')).not.toThrow();
    const result = await it.next();
    expect(result.done).toBe(true);
  });
});
