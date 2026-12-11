import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventBus, REALTIME_EVENTS } from '../realtime/event-bus';
import { PresenceRegistry } from './presence-registry';

/**
 * A connection silent for this long is treated as gone and swept.
 *
 * graphql-ws's keep-alive pings every 12 s and terminates a socket that does
 * not answer within another 12 s, so a dead connection is released by
 * `onDisconnect` within ~24 s on its own. The sweep is the backstop for a
 * close that was somehow missed, so the window is deliberately wider than
 * the heartbeat: a live peer answers every ping (browsers and ws clients do
 * it at the protocol level), which refreshes `lastSeen` via the pong hook.
 */
export const STALE_AFTER_MS = 45_000;
/** How often the sweep runs. */
export const SWEEP_INTERVAL_MS = 30_000;

/**
 * Presence policy (TODO_V6 #V6-4): turns registry transitions into real-time
 * events and runs the stale-entry sweep. Owns nothing else — the registry is
 * the state, this is the notification + liveness policy around it.
 *
 * Publishing is best-effort like every other real-time side effect in this
 * codebase: a bus failure is logged, never propagated into the WebSocket
 * handshake that triggered it.
 */
@Injectable()
export class PresenceService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PresenceService.name);
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly registry: PresenceRegistry,
    private readonly eventBus: EventBus,
  ) {}

  onModuleInit(): void {
    this.sweepTimer = setInterval(() => this.sweep(), SWEEP_INTERVAL_MS);
    // Never hold the process open for the sweep.
    this.sweepTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.sweepTimer) clearInterval(this.sweepTimer);
    this.sweepTimer = null;
  }

  /** Registers a connection; publishes `presence.online` on the user's first. */
  registerConnection(connectionId: string, userId: string): void {
    if (this.registry.connect(connectionId, userId)) {
      this.publish(REALTIME_EVENTS.PRESENCE_ONLINE, userId);
    }
  }

  /** Releases a connection; publishes `presence.offline` on the user's last. */
  releaseConnection(connectionId: string): void {
    const userId = this.registry.userOf(connectionId);
    if (this.registry.disconnect(connectionId) && userId) {
      this.publish(REALTIME_EVENTS.PRESENCE_OFFLINE, userId);
    }
  }

  /** Refreshes liveness (called from the socket's pong hook). */
  touchConnection(connectionId: string): void {
    this.registry.touch(connectionId);
  }

  /** The current online set — the `usersOnline` query's answer. */
  onlineUserIds(): string[] {
    return this.registry.onlineUserIds();
  }

  /** Removes connections silent past {@link STALE_AFTER_MS}, announcing each departure. */
  sweep(): string[] {
    const wentOffline = this.registry.sweep(STALE_AFTER_MS);
    for (const userId of wentOffline) {
      this.publish(REALTIME_EVENTS.PRESENCE_OFFLINE, userId);
    }
    return wentOffline;
  }

  private publish(
    type: typeof REALTIME_EVENTS.PRESENCE_ONLINE | typeof REALTIME_EVENTS.PRESENCE_OFFLINE,
    userId: string,
  ): void {
    try {
      this.eventBus.publish({ type, userId, at: new Date().toISOString() }, 'presence');
    } catch (err) {
      this.logger.warn(`Presence publish failed for ${userId}: ${(err as Error).message}`);
    }
  }
}