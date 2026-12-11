import { describe, it, expect } from 'vitest';
import { PresenceResolver } from '../../src/presence/presence.resolver';
import { PresenceRegistry } from '../../src/presence/presence-registry';
import { PresenceService } from '../../src/presence/presence.service';
import { InProcessEventBus, REALTIME_EVENTS } from '../../src/realtime/event-bus';

/**
 * Integration test of the presence delivery pipeline minus the WebSocket
 * transport: a real registry, a real service, a real bus, the real stream
 * adapter and the real resolver. Only the socket layer is absent — that half
 * is pinned by the e2e spec.
 */

function makeHarness() {
  const registry = new PresenceRegistry();
  const bus = new InProcessEventBus();
  const presence = new PresenceService(registry, bus);
  const resolver = new PresenceResolver(presence, bus);
  return { registry, bus, presence, resolver };
}

describe('PresenceResolver.usersOnline', () => {
  it('returns the registry\'s sorted online set', () => {
    const { presence, resolver } = makeHarness();
    presence.registerConnection('c1', 'u2');
    presence.registerConnection('c2', 'u1');
    presence.registerConnection('c3', 'u2'); // ref-counted, not a second entry
    expect(resolver.usersOnline()).toEqual(['u1', 'u2']);
  });

  it('is empty when nobody is connected', () => {
    const { resolver } = makeHarness();
    expect(resolver.usersOnline()).toEqual([]);
  });
});

describe('PresenceResolver.presenceEvents', () => {
  it('maps an online transition to { userId, online: true, at }', async () => {
    const { presence, resolver } = makeHarness();
    const stream = resolver.presenceEvents();
    const it = stream[Symbol.asyncIterator]() as AsyncIterator<any>;

    const pending = it.next();
    presence.registerConnection('c1', 'u1');
    const got = await pending;
    expect(got.value.presenceEvents.userId).toBe('u1');
    expect(got.value.presenceEvents.online).toBe(true);
    expect(Number.isNaN(Date.parse(got.value.presenceEvents.at))).toBe(false);
    await it.return?.();
  });

  it('buffers transitions that arrive before the consumer awaits and delivers them in order', async () => {
    const { presence, resolver } = makeHarness();
    // The factory subscribes immediately; transitions before the first next()
    // are queued, not dropped.
    const stream = resolver.presenceEvents();
    presence.registerConnection('c1', 'u1');
    presence.releaseConnection('c1');

    const it = stream[Symbol.asyncIterator]() as AsyncIterator<any>;
    const first = await it.next();
    expect(first.value.presenceEvents.online).toBe(true);
    const second = await it.next();
    expect(second.value.presenceEvents.online).toBe(false);
    expect(second.value.presenceEvents.userId).toBe('u1');
    await it.return?.();
  });

  it('a ref-counted second connection produces no extra event', async () => {
    const { presence, resolver } = makeHarness();
    const stream = resolver.presenceEvents();
    const it = stream[Symbol.asyncIterator]() as AsyncIterator<any>;

    const pending = it.next();
    presence.registerConnection('c1', 'u1');
    presence.registerConnection('c2', 'u1'); // same user — must stay silent
    const got = await pending;
    expect(got.value.presenceEvents.online).toBe(true);

    // The only event was the first connection's; tear down and confirm the
    // stream ends cleanly with nothing queued behind it.
    await it.return?.();
    const after = await it.next();
    expect(after.done).toBe(true);
  });

  it('return() tears the stream down — later transitions are inert', async () => {
    const { presence, resolver } = makeHarness();
    const stream = resolver.presenceEvents();
    const it = stream[Symbol.asyncIterator]() as AsyncIterator<any>;
    await it.return?.();
    // No listener may remain: publishing must not throw or queue anything.
    expect(() => presence.registerConnection('c1', 'u1')).not.toThrow();
    const result = await it.next();
    expect(result.done).toBe(true);
  });

  it('the payload contract matches the bus event shape (online flag derived from the type)', async () => {
    const { bus, resolver } = makeHarness();
    const stream = resolver.presenceEvents();
    const it = stream[Symbol.asyncIterator]() as AsyncIterator<any>;
    const pending = it.next();
    bus.publish(
      { type: REALTIME_EVENTS.PRESENCE_OFFLINE, userId: 'u9', at: new Date(0).toISOString() },
      'presence',
    );
    const got = await pending;
    expect(got.value).toEqual({
      presenceEvents: { userId: 'u9', online: false, at: new Date(0) },
    });
    await it.return?.();
  });
});