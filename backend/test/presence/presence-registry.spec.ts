import { describe, it, expect, beforeEach } from 'vitest';
import { PresenceRegistry } from '../../src/presence/presence-registry';

/**
 * The registry is pure data — ref-counted connections, user-level transitions,
 * liveness timestamps. Every method takes an explicit `now`, so these tests
 * control the clock without faking timers.
 */
describe('PresenceRegistry', () => {
  let registry: PresenceRegistry;
  beforeEach(() => {
    registry = new PresenceRegistry();
  });

  describe('connect', () => {
    it("reports the offline → online transition on a user's first connection", () => {
      expect(registry.connect('c1', 'u1', 1_000)).toBe(true);
      expect(registry.isOnline('u1')).toBe(true);
    });

    it('ref-counts extra connections without a second transition', () => {
      expect(registry.connect('c1', 'u1', 1_000)).toBe(true);
      expect(registry.connect('c2', 'u1', 1_000)).toBe(false);
      expect(registry.connectionCount()).toBe(2);
      expect(registry.isOnline('u1')).toBe(true);
    });

    it('a re-connect with a known id is a no-op refresh, not a second entry', () => {
      registry.connect('c1', 'u1', 1_000);
      expect(registry.connect('c1', 'u1', 5_000)).toBe(false);
      expect(registry.connectionCount()).toBe(1);
      // The refresh moved lastSeen to 5 000, so a sweep anchored at 6 000 with
      // a 2 000 window still finds the connection fresh.
      expect(registry.sweep(2_000, 6_000)).toEqual([]);
    });

    it('different users connect independently', () => {
      expect(registry.connect('c1', 'u1', 1_000)).toBe(true);
      expect(registry.connect('c2', 'u2', 1_000)).toBe(true);
      expect(registry.onlineUserIds()).toEqual(['u1', 'u2']);
    });
  });

  describe('disconnect', () => {
    it("returns true only for the user's last connection", () => {
      registry.connect('c1', 'u1', 1_000);
      registry.connect('c2', 'u1', 1_000);
      expect(registry.disconnect('c1')).toBe(false);
      expect(registry.isOnline('u1')).toBe(true);
      expect(registry.disconnect('c2')).toBe(true);
      expect(registry.isOnline('u1')).toBe(false);
    });

    it('an unknown connection id is a no-op', () => {
      expect(registry.disconnect('nope')).toBe(false);
    });

    it('frees the user slot so the next connect transitions again', () => {
      registry.connect('c1', 'u1', 1_000);
      registry.disconnect('c1');
      expect(registry.connect('c2', 'u1', 2_000)).toBe(true);
    });
  });

  describe('userOf', () => {
    it('maps a connection to its user', () => {
      registry.connect('c1', 'u1', 1_000);
      expect(registry.userOf('c1')).toBe('u1');
      expect(registry.userOf('missing')).toBeUndefined();
    });
  });

  describe('touch + sweep', () => {
    it('sweep removes connections silent past the window and reports the users that went offline', () => {
      registry.connect('c1', 'u1', 1_000);
      registry.connect('c2', 'u2', 1_000);
      registry.touch('c2', 9_000); // u2 stays fresh
      const wentOffline = registry.sweep(5_000, 10_000); // c1 silent 9s, c2 silent 1s
      expect(wentOffline).toEqual(['u1']);
      expect(registry.onlineUserIds()).toEqual(['u2']);
    });

    it('a user goes offline only when every one of their connections is stale', () => {
      registry.connect('c1', 'u1', 1_000);
      registry.connect('c2', 'u1', 1_000);
      registry.touch('c2', 9_000);
      // c1 is stale, but u1 still holds the fresh c2 — no transition.
      expect(registry.sweep(5_000, 10_000)).toEqual([]);
      expect(registry.isOnline('u1')).toBe(true);
      // Now let c2 go stale too.
      expect(registry.sweep(5_000, 15_000)).toEqual(['u1']);
      expect(registry.connectionCount()).toBe(0);
    });

    it('reports multiple departed users sorted', () => {
      registry.connect('c1', 'zeta', 1_000);
      registry.connect('c2', 'alpha', 1_000);
      expect(registry.sweep(5_000, 9_000)).toEqual(['alpha', 'zeta']);
    });

    it('touch refreshes liveness so the entry survives a sweep anchored on the old clock', () => {
      registry.connect('c1', 'u1', 1_000);
      registry.touch('c1', 4_000);
      expect(registry.sweep(5_000, 8_000)).toEqual([]); // 4s since the touch
      expect(registry.sweep(5_000, 9_500)).toEqual(['u1']); // 5.5s since the touch
    });

    it('touch on an unknown id is ignored', () => {
      expect(() => registry.touch('nope', 1_000)).not.toThrow();
    });
  });

  describe('onlineUserIds / clear', () => {
    it('returns the online set sorted', () => {
      registry.connect('c1', 'b', 1_000);
      registry.connect('c2', 'a', 1_000);
      expect(registry.onlineUserIds()).toEqual(['a', 'b']);
    });

    it('clear empties everything', () => {
      registry.connect('c1', 'u1', 1_000);
      registry.clear();
      expect(registry.onlineUserIds()).toEqual([]);
      expect(registry.connectionCount()).toBe(0);
      expect(registry.userOf('c1')).toBeUndefined();
    });
  });
});