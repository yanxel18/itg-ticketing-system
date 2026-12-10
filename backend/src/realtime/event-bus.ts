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

/** Coarse routing topic. V6-1 only uses `ticket`; `user`/`presence` arrive in V6-3/V6-4. */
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
} as const;

export type RealtimeEventType =
  (typeof REALTIME_EVENTS)[keyof typeof REALTIME_EVENTS];

/**
 * A ticket-scoped real-time event. It carries the ticket's row-scope
 * (`requesterId` / `assigneeId`) so a subscriber can apply the filed-OR-assigned
 * visibility rule *in memory* — no per-event database hit per subscriber. For
 * comment events, `isInternal` drives the `comment.readInternal` gate.
 */
export interface RealtimeEvent {
  type: RealtimeEventType;
  ticketId: string;
  ticketNumber?: string | null;
  requesterId?: string | null;
  assigneeId?: string | null;
  isInternal?: boolean;
}

/**
 * Publish/subscribe contract. `subscribe` returns an unsubscribe function so a
 * subscription resolver can tear its listener down exactly when the client's
 * stream ends (disconnect, Complete, or error) — see `ticket-events.resolver.ts`.
 */
export abstract class EventBus {
  abstract publish(event: RealtimeEvent, scope: EventScope): void;
  abstract subscribe(
    scope: EventScope,
    handler: (event: RealtimeEvent) => void,
  ): () => void;
}

@Injectable()
export class InProcessEventBus extends EventBus {
  private readonly logger = new Logger(InProcessEventBus.name);
  private readonly listeners = new Map<EventScope, Set<Handler>>();

  publish(event: RealtimeEvent, scope: EventScope): void {
    const set = this.listeners.get(scope);
    if (!set || set.size === 0) return;
    // Snapshot the set: a handler that unsubscribes another during dispatch
    // must not mutate the collection being iterated.
    for (const handler of Array.from(set)) {
      try {
        handler(event);
      } catch (err) {
        // One broken subscriber must never break the publish (or the write
        // path that triggered it).
        this.logger.warn(
          `Real-time handler failed for ${event.type}: ${(err as Error).message}`,
        );
      }
    }
  }

  subscribe(scope: EventScope, handler: Handler): () => void {
    let set = this.listeners.get(scope);
    if (!set) {
      set = new Set();
      this.listeners.set(scope, set);
    }
    set.add(handler);
    return () => {
      set!.delete(handler);
      if (set!.size === 0) this.listeners.delete(scope);
    };
  }
}

type Handler = (event: RealtimeEvent) => void;
