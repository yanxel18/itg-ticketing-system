import { describe, it, expect, vi } from 'vitest';
import { createPresenceWsHooks } from '../../src/presence/presence.ws-hooks';
import { PresenceService } from '../../src/presence/presence.service';
import type { WsHookContext } from '../../src/realtime/ws-auth';

/**
 * The hooks are the bridge between the graphql-ws connection lifecycle and the
 * presence service. graphql-ws hands the *same* context object to onConnect
 * and onDisconnect, and `ctx.extra` is mutable per-connection state — these
 * tests pin that the id stashed at connect is the one read back at disconnect,
 * and that every failure mode degrades quietly.
 */

function makeService() {
  const registerConnection = vi.fn();
  const releaseConnection = vi.fn();
  const touchConnection = vi.fn();
  const service = {
    registerConnection,
    releaseConnection,
    touchConnection,
  } as unknown as PresenceService;
  return { service, registerConnection, releaseConnection, touchConnection };
}

/** A fake ws socket that records listeners so tests can fire 'pong' by hand. */
function fakeSocket() {
  const listeners = new Map<string, Array<() => void>>();
  return {
    on: vi.fn((event: string, listener: () => void) => {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event)!.push(listener);
      return undefined;
    }),
    emit: (event: string) => (listeners.get(event) ?? []).forEach((l) => l()),
  };
}

describe('createPresenceWsHooks', () => {
  describe('onAuthorized (connect)', () => {
    it('registers the connection under a generated id and stashes it on ctx.extra', () => {
      const { service, registerConnection } = makeService();
      const hooks = createPresenceWsHooks(service);
      const ctx: WsHookContext = { extra: {} };
      hooks.onAuthorized(ctx, 'u1');
      const connectionId = ctx.extra.presenceConnId;
      expect(typeof connectionId).toBe('string');
      expect(connectionId.length).toBeGreaterThan(0);
      expect(registerConnection).toHaveBeenCalledWith(connectionId, 'u1');
    });

    it('creates ctx.extra when the context arrived without one', () => {
      const { service, registerConnection } = makeService();
      const hooks = createPresenceWsHooks(service);
      const ctx: WsHookContext = {};
      expect(() => hooks.onAuthorized(ctx, 'u1')).not.toThrow();
      expect(typeof ctx.extra?.presenceConnId).toBe('string');
      expect(registerConnection).toHaveBeenCalledWith(ctx.extra.presenceConnId, 'u1');
    });

    it('is idempotent per connection — a second call reuses the stashed id', () => {
      const { service, registerConnection } = makeService();
      const hooks = createPresenceWsHooks(service);
      const ctx: WsHookContext = { extra: {} };
      hooks.onAuthorized(ctx, 'u1');
      const first = ctx.extra.presenceConnId;
      hooks.onAuthorized(ctx, 'u1');
      expect(ctx.extra.presenceConnId).toBe(first);
      expect(registerConnection).toHaveBeenCalledTimes(2);
      expect(registerConnection).toHaveBeenLastCalledWith(first, 'u1');
    });

    it('gives distinct connections distinct ids', () => {
      const { service } = makeService();
      const hooks = createPresenceWsHooks(service);
      const a: WsHookContext = { extra: {} };
      const b: WsHookContext = { extra: {} };
      hooks.onAuthorized(a, 'u1');
      hooks.onAuthorized(b, 'u2');
      expect(a.extra.presenceConnId).not.toBe(b.extra.presenceConnId);
    });

    it('attaches a pong listener that refreshes the connection liveness', () => {
      const { service, touchConnection } = makeService();
      const hooks = createPresenceWsHooks(service);
      const socket = fakeSocket();
      const ctx: WsHookContext = { extra: { socket } };
      hooks.onAuthorized(ctx, 'u1');
      expect(socket.on).toHaveBeenCalledWith('pong', expect.any(Function));
      // The keep-alive reply arrives — the registry timestamp must refresh.
      socket.emit('pong');
      expect(touchConnection).toHaveBeenCalledWith(ctx.extra.presenceConnId);
    });

    it('degrades quietly when the socket cannot carry events (close path + sweep still cover it)', () => {
      const { service } = makeService();
      const hooks = createPresenceWsHooks(service);
      expect(() => hooks.onAuthorized({ extra: { socket: {} } }, 'u1')).not.toThrow();
      expect(() => hooks.onAuthorized({ extra: {} }, 'u1')).not.toThrow();
    });
  });

  describe('onDisconnected', () => {
    it('releases the connection id stashed at connect time', () => {
      const { service, releaseConnection } = makeService();
      const hooks = createPresenceWsHooks(service);
      const ctx: WsHookContext = { extra: { presenceConnId: 'conn-abc' } };
      hooks.onDisconnected(ctx);
      expect(releaseConnection).toHaveBeenCalledWith('conn-abc');
    });

    it('a full connect → disconnect round trip releases exactly the stashed id', () => {
      const { service, registerConnection, releaseConnection } = makeService();
      const hooks = createPresenceWsHooks(service);
      const ctx: WsHookContext = { extra: {} };
      hooks.onAuthorized(ctx, 'u1');
      hooks.onDisconnected(ctx);
      expect(releaseConnection).toHaveBeenCalledWith(
        (registerConnection as ReturnType<typeof vi.fn>).mock.calls[0][0],
      );
    });

    it('does nothing when no id was stashed (a connection that never completed onConnect)', () => {
      const { service, releaseConnection } = makeService();
      const hooks = createPresenceWsHooks(service);
      expect(() => hooks.onDisconnected({ extra: {} })).not.toThrow();
      expect(() => hooks.onDisconnected({})).not.toThrow();
      expect(() => hooks.onDisconnected({ extra: { presenceConnId: 42 } })).not.toThrow();
      expect(releaseConnection).not.toHaveBeenCalled();
    });
  });
});