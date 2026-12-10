import { NotificationType } from '@prisma/client';
import { REALTIME_EVENTS, RealtimeEvent } from '../realtime/event-bus';

/**
 * The notification matrix (TODO_V6 #V6-3) as a pure function — the whole
 * policy in one place, pinnable by unit tests without a database, a bus or a
 * running server (the same philosophy as `ticket-scope.ts`).
 *
 * Rules:
 *  - **Never notify a user about their own action** (`actorId` is excluded
 *    from every recipient set).
 *  - Requester: assigned to them, public reply, status change, resolution,
 *    escalation, deletion of their ticket.
 *  - Agent/admin: every new ticket filed, public replies, assignments.
 *  - Internal notes never notify anyone (service-desk coordination material;
 *    live sync covers them for agents/admins).
 *  - Tag-only, subtask, comment-edit/delete and generic updates never notify
 *    (too noisy; V6-2 live sync covers them).
 *
 * `agentIds` is the pool of active ADMIN/AGENT user ids (the service queries
 * it per event — the users table is tiny at pilot scale). It is a parameter,
 * not a lookup, so the policy stays a pure function.
 */

/** Terminal statuses = "resolved" for notification purposes. Mirrors
 *  `TERMINAL_STATUSES` in tickets.service.ts (kept local to avoid importing
 *  the fat service into this module; the sets must stay in sync). */
const TERMINAL_STATUSES = ['RESOLVED', 'CLOSED'];

export interface NotificationDraft {
  userId: string;
  type: NotificationType;
  /** Type-specific rendering detail (see GqlAppNotification.detail). */
  detail?: string | null;
}

export function resolveNotificationRecipients(
  event: RealtimeEvent,
  agentIds: string[],
): NotificationDraft[] {
  const actorId = event.actorId ?? null;
  const drafts: NotificationDraft[] = [];
  const seen = new Set<string>();

  const add = (
    userId: string | null | undefined,
    type: NotificationType,
    detail: string | null = null,
  ): void => {
    // The owner-action rule and the duplicate guard live here so no branch
    // can forget them.
    if (!userId || userId === actorId || seen.has(userId)) return;
    seen.add(userId);
    drafts.push({ userId, type, detail });
  };

  switch (event.type) {
    case REALTIME_EVENTS.TICKET_CREATED:
      // "Receiving new ticket" — the whole agent/admin pool hears about it
      // (the creator is the actor, so their own filing never notifies them).
      for (const agentId of agentIds) {
        add(agentId, NotificationType.TICKET_CREATED);
      }
      break;

    case REALTIME_EVENTS.TICKET_ASSIGNED:
      // The new assignee hears about it — unless they assigned it to
      // themselves (own action).
      add(event.assigneeId, NotificationType.TICKET_ASSIGNED);
      break;

    case REALTIME_EVENTS.TICKET_STATUS_CHANGED: {
      const next = event.newStatus;
      if (!next) break;
      if (TERMINAL_STATUSES.includes(next)) {
        add(event.requesterId, NotificationType.RESOLVED, next);
      } else if (next === 'ESCALATED') {
        add(event.requesterId, NotificationType.TICKET_ESCALATED, event.oldStatus ?? null);
      } else {
        add(
          event.requesterId,
          NotificationType.STATUS_CHANGED,
          event.oldStatus ? `${event.oldStatus} → ${next}` : next,
        );
      }
      break;
    }

    case REALTIME_EVENTS.TICKET_DELETED:
      // "Deletions, cancellations" — everyone with a stake, minus the actor.
      add(event.requesterId, NotificationType.TICKET_DELETED);
      add(event.assigneeId, NotificationType.TICKET_DELETED);
      break;

    case REALTIME_EVENTS.COMMENT_ADDED:
      // Public replies only: every other participant hears about it. The
      // actor-exclusion in `add` turns "agent replies → requester" and
      // "requester replies → assignee" out of the same two lines.
      if (event.isInternal) break;
      add(event.requesterId, NotificationType.COMMENT_ADDED, event.excerpt ?? null);
      add(event.assigneeId, NotificationType.COMMENT_ADDED, event.excerpt ?? null);
      break;

    default:
      // ticket.updated / tags.changed / subtask.changed / comment.edited /
      // comment.deleted: deliberately silent (see the matrix above).
      break;
  }

  return drafts;
}
