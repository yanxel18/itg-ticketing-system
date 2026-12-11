import { Injectable, Logger } from '@nestjs/common';

/**
 * Real-time event backbone (TODO_V6 #V6-1).
 *
 * `EventBus` is the seam every real-time feature hangs on. The in-process
 * implementation below is deliberately trivial — a `Map<scope, Set<handler>>`
 * — because the pilot runs a single API container. When a second instance is
 * ever deployed, this is swapped for a Redis pub/sub adapter behind the *same*
 * interface (TODO_V6 #V6-6): publishers and subscribers do not change, only the
 * binding in `RealtimeModule`. That is why the contract lives on an abstract
 * class (used as the DI token) rather than on the concrete implementation.
 */

/** Coarse routing topic. `ticket` (V6-1), `user` (V6-3) and `presence` (V6-4) are all in use. */
export type EventScope = 'ticket' | 'user' | 'presence';

/**
 * The event catalog. Emitted fire-and-forget from the services that own the
 * mutations (never breaks the write path — same rule as ES indexing).
 *
 * `ticket.deleted` is an addition to the TODO_V6 initial list: a deleted ticket
 * must leave every viewer's queue/kanban, which V6-2 needs, and deletion is a
 * change like any other. `macro.applied` is intentionally absent — macros are
 * CRUD-only in this codebase (there is no server-side "apply macro" mutation),
 * so applying one flows through `updateTicket`/`addComment` and is already
 * covered by `ticket.updated` / `comment.added`.
 */
export const REALTIME_EVENTS = {
  TICKET_CREATED: 'ticket.created',
  TICKET_UPDATED: 'ticket.updated',
  TICKET_STATUS_CHANGED: 'ticket.status_changed',
  TICKET_ASSIGNED: 'ticket.assigned',
  TICKET_DELETED: 'ticket.deleted',
  COMMENT_ADDED: 'comment.added',
  COMMENT_EDITED: 'comment.edited',
  COMMENT_DELETED: 'comment.deleted',
  SUBTASK_CHANGED: 'subtask.changed',
  TAGS_CHANGED: 'tags.changed',
  /**
   * V6-3: published on the `user` scope, once per in-app notification row
   * created, carrying the full snapshot so the recipient's open panel can
   * prepend it without a refetch.
   */
  NOTIFICATION_CREATED: 'notification.created',
  /**
   * V6-4: published on the `presence` scope when a user's last WebSocket
   * connection opens (`presence.online`) or closes (`presence.offline`).
   * One transition per user, never per connection — a user with two tabs
   * going offline in one tab produces no event.
   */
  PRESENCE_ONLINE: 'presence.online',
  PRESENCE_OFFLINE: 'presence.offline',
} as const;

export type RealtimeEventType =
  (typeof REALTIME_EVENTS)[keyof typeof REALTIME_EVENTS];

/**
 * A ticket-scoped real-time event. It carries the ticket's row-scope
 * (`requesterId` / `assigneeId`) so a subscriber can apply the filed-OR-assigned
 * visibility rule *in memory* — no per-event database hit per subscriber. For
 * comment events, `isInternal` drives the `comment.readInternal` gate.
 *
 * The V6-3 fields (`actorId`, `subject`, `oldStatus`/`newStatus`, `excerpt`)
 * are an optional rendering/enrichment snapshot consumed by the in-app
 * notification listener — they let it build notification rows without a second
 * round-trip to the (possibly already deleted) ticket. The `ticketEvents`
 * wire payload is unchanged: the resolver still maps only type/ticketId/
 * ticketNumber, so no client sees the extra fields.
 */
export interface RealtimeEvent {
  type: RealtimeEventType;
  ticketId: string;
  ticketNumber?: string | null;
  requesterId?: string | null;
  assigneeId?: string | null;
  isInternal?: boolean;
  /** The user whose action triggered the event — lets subscribers exclude self-notifications. */
  actorId?: string | null;
  /** Ticket subject snapshot (notification rendering). */
  subject?: string | null;
  /** Canonical status keys for status-change events (e.g. "OPEN" → "IN_PROGRESS"). */
  oldStatus?: string | null;
  newStatus?: string | null;
  /** Comment body excerpt for comment events (truncated at the emit site). */
  excerpt?: string | null;
}

/**
 * The full rendering snapshot of one notification row, carried on the user
 * scope so a client can prepend it to the open panel with no refetch.
 * `type` is the canonical `NotificationType` key (a string here to keep this
 * module free of the Prisma import; the resolver casts to the GraphQL enum).
 */
export interface AppNotificationSnapshot {
  id: string;
  type: string;
  ticketId?: string | null;
  ticketNumber?: string | null;
  subject?: string | null;
  actorName?: string | null;
  detail?: string | null;
  read: boolean;
  /** ISO timestamp. */
  createdAt: string;
}

/**
 * A user-scoped real-time event (V6-3): exactly one per notification row
 * created, addressed to a single recipient. The `userEvents` subscription
 * filters on `userId === caller` — a notification is never visible to anyone
 * else, so the filter is an equality check, not a permission lookup.
 */
export interface UserNotificationEvent {
  type: typeof REALTIME_EVENTS.NOTIFICATION_CREATED;
  userId: string;
  notification: AppNotificationSnapshot;
}

/**
 * A presence-scoped real-time event (V6-4): one per user-level online/offline
 * transition. `at` is the ISO timestamp of the transition — clients render or
 * log it; the registry (not the event) is the source of truth for current
 * state, so a client that misses one reconciles with the `usersOnline` query.
 */
export interface PresenceEvent {
  type: typeof REALTIME_EVENTS.PRESENCE_ONLINE | typeof REALTIME_EVENTS.PRESENCE_OFFLINE;
  userId: string;
  /** ISO timestamp of the transition. */
  at: string;
}

/** Any event on any scope — the bus's internal storage type. */
export type AnyRealtimeEvent = RealtimeEvent | UserNotificationEvent | PresenceEvent;

/**
 * Scope → event-shape mapping. This is what makes `publish`/`subscribe`
 * type-safe per scope: a publisher cannot accidentally send a
 * `UserNotificationEvent` on the `ticket` scope, and a subscriber's handler is
 * typed for the scope it chose.
 */
export interface ScopeEventMap {
  ticket: RealtimeEvent;
  user: UserNotificationEvent;
  presence: PresenceEvent;
}

/**
 * Publish/subscribe contract. `subscribe` returns an unsubscribe function so a
 * subscription resolver can tear its listener down exactly when the client's
 * stream ends (disconnect, Complete, or error) — see `ticket-events.resolver.ts`.
 *
 * Both methods are generic over the scope (V6-3): the event shape is tied to
 * the scope literal via {@link ScopeEventMap}, so a publisher cannot send a
 * user-scope event on the ticket scope and a handler is typed for its scope.
 */
export abstract class EventBus {
  abstract publish<S extends EventScope>(event: ScopeEventMap[S], scope: S): void;
  abstract subscribe<S extends EventScope>(
    scope: S,
    handler: (event: ScopeEventMap[S]) => void,
  ): () => void;
}

@Injectable()
export class InProcessEventBus extends EventBus {
  private readonly logger = new Logger(InProcessEventBus.name);
  private readonly listeners = new Map<EventScope, Set<Handler>>();

  publish<S extends EventScope>(event: ScopeEventMap[S], scope: S): void {
    const set = this.listeners.get(scope);
    if (!set || set.size === 0) return;
    // Snapshot the set: a handler that unsubscribes another during dispatch
    // must not mutate the collection being iterated.
    for (const handler of Array.from(set)) {
      try {
        handler(event as AnyRealtimeEvent);
      } catch (err) {
        // One broken subscriber must never break the publish (or the write
        // path that triggered it).
        this.logger.warn(
          `Real-time handler failed for ${event.type}: ${(err as Error).message}`,
        );
      }
    }
  }

  subscribe<S extends EventScope>(
    scope: S,
    handler: (event: ScopeEventMap[S]) => void,
  ): () => void {
    let set = this.listeners.get(scope);
    if (!set) {
      set = new Set();
      this.listeners.set(scope, set);
    }
    // Storage is the wide handler type; the scope guarantees the runtime shape
    // each handler actually receives, which is why the cast is sound.
    const stored = handler as Handler;
    set.add(stored);
    return () => {
      set!.delete(stored);
      if (set!.size === 0) this.listeners.delete(scope);
    };
  }
}

type Handler = (event: AnyRealtimeEvent) => void;
