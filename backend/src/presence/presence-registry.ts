import { Injectable } from '@nestjs/common';

/**
 * The in-process presence registry (TODO_V6 #V6-4).
 *
 * A connection is one acknowledged GraphQL WebSocket. A user is online while
 * they hold at least one connection — the registry ref-counts, so a user with
 * two tabs open goes offline only when the last one closes. The data
 * structure is deliberately pure (no bus, no database, no timers): liveness
 * policy lives in {@link PresenceService}, and this is the Redis swap seam
 * for multi-instance deployments (V6-6) — the same `Map<connection, …>`
 * becomes a Redis set of connection keys behind this class's methods.
 *
 * Every method takes an optional `now` so tests control the clock without
 * faking timers.
 */
interface PresenceConnection {
  userId: string;
  /** Timestamp of the last confirmed liveness signal (connect or pong). */
  lastSeen: number;
}

@Injectable()
export class PresenceRegistry {
  /** connectionId → connection record. */
  private readonly connections = new Map<string, PresenceConnection>();
  /** userId → the set of connection ids that user currently holds. */
  private readonly byUser = new Map<string, Set<string>>();

  /**
   * Registers a connection. Returns `true` only when this connection made the
   * user transition offline → online (their first); extra connections for an
   * already-online user ref-count without announcing. A re-`connect` with a
   * known id is a no-op refresh, never a second entry.
   */
  connect(connectionId: string, userId: string, now: number = Date.now()): boolean {
    if (this.connections.has(connectionId)) {
      const existing = this.connections.get(connectionId)!;
      existing.lastSeen = now;
      return false;
    }
    this.connections.set(connectionId, { userId, lastSeen: now });
    let held = this.byUser.get(userId);
    if (!held) {
      held = new Set();
      this.byUser.set(userId, held);
    }
    const cameOnline = held.size === 0;
    held.add(connectionId);
    return cameOnline;
  }

  /**
   * Removes a connection. Returns `true` only when it was the user's last one
   * (the online → offline transition). Unknown ids are a no-op — graphql-ws
   * can report a close for a connection that never registered (e.g. the hook
   * threw during `onConnect`).
   */
  disconnect(connectionId: string): boolean {
    const connection = this.connections.get(connectionId);
    if (!connection) return false;
    this.connections.delete(connectionId);
    const held = this.byUser.get(connection.userId);
    if (!held) return false;
    held.delete(connectionId);
    if (held.size === 0) {
      this.byUser.delete(connection.userId);
      return true;
    }
    return false;
  }

  /** The user a connection belongs to, or undefined when it is not registered. */
  userOf(connectionId: string): string | undefined {
    return this.connections.get(connectionId)?.userId;
  }

  /**
   * Refreshes a connection's liveness timestamp (the pong hook calls this on
   * every keep-alive reply). Unknown ids are ignored.
   */
  touch(connectionId: string, now: number = Date.now()): void {
    const connection = this.connections.get(connectionId);
    if (connection) connection.lastSeen = now;
  }

  /**
   * Removes every connection silent for longer than `maxAgeMs` and returns
   * the users that transitioned offline because of it. This is the stale-entry
   * sweep: graphql-ws's own keep-alive terminates dead sockets within ~24 s
   * and `onDisconnect` releases them normally, so the sweep only ever finds
   * connections whose close was somehow missed — it must therefore be far
   * more generous than the heartbeat window (a live peer answers every ping).
   */
  sweep(maxAgeMs: number, now: number = Date.now()): string[] {
    const wentOffline = new Set<string>();
    for (const [connectionId, connection] of this.connections) {
      if (now - connection.lastSeen <= maxAgeMs) continue;
      if (this.disconnect(connectionId)) wentOffline.add(connection.userId);
    }
    return [...wentOffline].sort();
  }

  /** Every currently-online user id, sorted for stable output. */
  onlineUserIds(): string[] {
    return [...this.byUser.keys()].sort();
  }

  isOnline(userId: string): boolean {
    return this.byUser.has(userId);
  }

  /** Total live connections across all users (diagnostics/tests). */
  connectionCount(): number {
    return this.connections.size;
  }

  /** Drops everything — teardown and tests only. */
  clear(): void {
    this.connections.clear();
    this.byUser.clear();
  }
}