import { RealtimeEvent } from './event-bus';

/**
 * The resolved view a subscriber holds when an event arrives. Computed once,
 * at subscribe time, from the caller's *effective* permissions (role baseline
 * + explicit grants) — the same source the read paths use, so a per-user grant
 * changes what someone sees in real time exactly as it changes their queue.
 */
export interface TicketEventViewer {
  userId: string;
  /** Holds `ticket.assign` → sees every ticket's events (agents, admins). */
  canSeeAll: boolean;
  /** Holds `comment.readInternal` → sees internal-note events (agents, admins). */
  canSeeInternal: boolean;
}

/**
 * The single visibility rule for `ticketEvents`, mirroring `findAll`/`findOne`:
 *
 *  1. Internal notes are agent/admin-only. A requester never receives a
 *     `comment.added`/`edited`/`deleted` event flagged internal, even for a
 *     ticket they filed — the read path withholds those comments too (V5-15).
 *  2. `ticket.assign` holders see all ticket events.
 *  3. Everyone else sees only events for tickets they filed **or** are assigned
 *     to (the filed-OR-assigned scope from V5-15).
 *
 * Keeping this a pure function is what makes the isolation acceptance criteria
 * pinnable by tests without a WebSocket, a database, or a running server.
 */
export function canReceiveTicketEvent(
  event: RealtimeEvent,
  viewer: TicketEventViewer,
): boolean {
  if (event.isInternal && !viewer.canSeeInternal) return false;
  if (viewer.canSeeAll) return true;
  return event.requesterId === viewer.userId || event.assigneeId === viewer.userId;
}
