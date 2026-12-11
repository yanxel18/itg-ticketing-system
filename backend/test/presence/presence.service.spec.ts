import { describe, it, expect, vi } from 'vitest';
import {
  PresenceService,
  STALE_AFTER_MS,
  SWEEP_INTERVAL_MS,
} from '../../src/presence/presence.service';
import { PresenceRegistry } from '../../src/presence/presence-registry';
import { EventBus, REALTIME_EVENTS } from '../../src/realtime/event-bus';

/**
 * The service is the policy layer: registry transitions become real-time
 * events, and the stale sweep runs on a timer. The registry is real (it is
 * pure data); only the bus is mocked, because the assertions are about *what
 * gets published and when*.
 */

function makeBus() {
  return {
    publish: vi.fn(),
    subscribe: vi.fn(() => () => undefined),
  };
}

function makeService() {
  const registry = new PresenceRegistry();
  const bus = makeBus();
  const service = new PresenceService(registry, bus as unknown as EventBus);
  return { registry, bus, service };
}

function publishedTypes(bus: ReturnType<typeof makeBus>): string[] {
  return (bus.publish as ReturnType<typeof vi.fn>).mock.calls.map(
    (call) => (call[0] as { type: string }).type,
  );
}

describe('PresenceService', () => {
  describe('connection lifecycle → events', () => {
    it("publishes presence.online on a user's first connection only", () => {
      const { bus, service } = makeService();
      service.registerConnection('c1', 'u1');
      expect(bus.publish).toHaveBeenCalledTimes(1);
      expect(bus.publish).toHaveBeenCalledWith(
        { type: REALTIME_EVENTS.PRESENCE_ONLINE, userId: 'u1', at: expect.any(String) },
        'presence',
      );
      // A second tab ref-counts: no second event.
      service.registerConnection('c2', 'u1');
      expect(bus.publish).toHaveBeenCalledTimes(1);
    });

    it("publishes presence.offline on the user's last connection only", () => {
      const { bus, service } = makeService();
      service.registerConnection('c1', 'u1');
      service.registerConnection('c2', 'u1');
      (bus.publish as ReturnType<typeof vi.fn>).mockClear();

      service.releaseConnection('c1'); // still online via c2
      expect(bus.publish).not.toHaveBeenCalled();
      service.releaseConnection('c2'); // last one → offline
      expect(bus.publish).toHaveBeenCalledTimes(1);
      expect(bus.publish).toHaveBeenCalledWith(
        { type: REALTIME_EVENTS.PRESENCE_OFFLINE, userId: 'u1', at: expect.any(String) },
        'presence',
      );
    });

    it('releasing an unknown connection is a silent no-op', () => {
      const { bus, service } = makeService();
      expect(() => service.releaseConnection('never-registered')).not.toThrow();
      expect(bus.publish).not.toHaveBeenCalled();
    });

    it('the `at` timestamp is a valid ISO instant', () => {
      const { bus, service } = makeService();
      service.registerConnection('c1', 'u1');
      const payload = (bus.publish as ReturnType<typeof vi.fn>).mock.calls[0][0] as {
        at: string;
      };
      expect(Number.isNaN(Date.parse(payload.at))).toBe(false);
    });
  });

  describe('sweep', () => {
    it('announces every user whose connections went stale', () => {
      vi.useFakeTimers();
      try {
        const { bus, service } = makeService();
        service.registerConnection('c1', 'u1');
        service.registerConnection('c2', 'u2');
        vi.advanceTimersByTime(STALE_AFTER_MS + 1_000);
        const wentOffline = service.sweep();
        expect(wentOffline).toEqual(['u1', 'u2']);
        expect(publishedTypes(bus)).toContain(REALTIME_EVENTS.PRESENCE_OFFLINE);
        expect(service.onlineUserIds()).toEqual([]);
      } finally {
        vi.useRealTimers();
      }
    });

    it('keeps connections touched inside the window', () => {
      vi.useFakeTimers();
      try {
        const { service } = makeService();
        service.registerConnection('c1', 'u1');
        vi.advanceTimersByTime(STALE_AFTER_MS - 5_000);
        service.touchConnection('c1');
        // 5s short of the window again — the touch bought a full window.
        vi.advanceTimersByTime(STALE_AFTER_MS - 5_000);
        expect(service.sweep()).toEqual([]);
        vi.advanceTimersByTime(10_000);
        expect(service.sweep()).toEqual(['u1']);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('failure isolation', () => {
    it('a throwing bus does not break registration (the handshake must survive)', () => {
      const registry = new PresenceRegistry();
      const bus = {
        publish: vi.fn(() => {
          throw new Error('bus down');
        }),
        subscribe: vi.fn(),
      };
      const service = new PresenceService(registry, bus as unknown as EventBus);
      expect(() => service.registerConnection('c1', 'u1')).not.toThrow();
      // The registry state is still updated — a failed publish is not a failed
      // registration.
      expect(service.onlineUserIds()).toEqual(['u1']);
      expect(() => service.releaseConnection('c1')).not.toThrow();
      expect(service.onlineUserIds()).toEqual([]);
    });
  });

  describe('timer lifecycle', () => {
    it('onModuleInit arms the sweep; onModuleDestroy disarms it (idempotently)', () => {
      vi.useFakeTimers();
      try {
        const { service } = makeService();
        expect(vi.getTimerCount()).toBe(0);
        service.onModuleInit();
        expect(vi.getTimerCount()).toBe(1);
        service.onModuleDestroy();
        expect(vi.getTimerCount()).toBe(0);
        expect(() => service.onModuleDestroy()).not.toThrow();
      } finally {
        vi.useRealTimers();
      }
    });

    it('the armed sweep actually runs on the interval', () => {
      vi.useFakeTimers();
      try {
        const { bus, service } = makeService();
        service.onModuleInit();
        service.registerConnection('c1', 'u1');
        // Past one sweep interval AND the stale window: the timer must have
        // fired and announced the departure on its own.
        vi.advanceTimersByTime(SWEEP_INTERVAL_MS + STALE_AFTER_MS + 1_000);
        expect(publishedTypes(bus)).toContain(REALTIME_EVENTS.PRESENCE_OFFLINE);
        expect(service.onlineUserIds()).toEqual([]);
        service.onModuleDestroy();
      } finally {
        vi.useRealTimers();
      }
    });
  });
});