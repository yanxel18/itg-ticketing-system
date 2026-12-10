import { describe, it, expect } from 'vitest';
import { NotificationType } from '@prisma/client';
import {
  resolveNotificationRecipients,
  type NotificationDraft,
} from '../../src/in-app-notifications/notification-recipients';
import { REALTIME_EVENTS, RealtimeEvent } from '../../src/realtime/event-bus';

/**
 * The V6-3 notification matrix, pinned as a pure function: no database, no
 * bus, no server. Every branch of the policy the owner asked for —
 * "receiving new ticket, replies, updates, deletions, cancellations, as in
 * anything" — is asserted here, including the two rules that must never be
 * forgotten: the actor is never notified about their own action, and
 * internal notes never notify anyone.
 */

const AGENTS = ['admin-1', 'agent-1', 'agent-2'];

function ev(over: Partial<RealtimeEvent>): RealtimeEvent {
  return {
    type: REALTIME_EVENTS.TICKET_CREATED,
    ticketId: 't-1',
    ticketNumber: 'INC-1',
    ...over,
  };
}

const userIds = (drafts: NotificationDraft[]) => drafts.map((d) => d.userId);

describe('resolveNotificationRecipients — new tickets', () => {
  it('notifies the whole active agent/admin pool about a new ticket', () => {
    const drafts = resolveNotificationRecipients(
      ev({ actorId: 'req-1' }),
      AGENTS,
    );
    expect(drafts).toEqual([
      { userId: 'admin-1', type: NotificationType.TICKET_CREATED, detail: null },
      { userId: 'agent-1', type: NotificationType.TICKET_CREATED, detail: null },
      { userId: 'agent-2', type: NotificationType.TICKET_CREATED, detail: null },
    ]);
  });

  it('never notifies the actor — an agent filing a ticket is not pinged about it', () => {
    const drafts = resolveNotificationRecipients(
      ev({ actorId: 'agent-1' }),
      AGENTS,
    );
    expect(userIds(drafts)).toEqual(['admin-1', 'agent-2']);
  });

  it('notifies everyone when the actor is unknown (no exclusion possible)', () => {
    const drafts = resolveNotificationRecipients(
      ev({ actorId: null }),
      AGENTS,
    );
    expect(userIds(drafts)).toEqual(AGENTS);
  });

  it('notifies nobody when the pool is empty', () => {
    expect(resolveNotificationRecipients(ev({ actorId: 'req-1' }), [])).toEqual([]);
  });
});

describe('resolveNotificationRecipients — assignment', () => {
  it('notifies the new assignee only', () => {
    const drafts = resolveNotificationRecipients(
      ev({
        type: REALTIME_EVENTS.TICKET_ASSIGNED,
        assigneeId: 'agent-2',
        requesterId: 'req-1',
        actorId: 'admin-1',
      }),
      AGENTS,
    );
    expect(drafts).toEqual([
      { userId: 'agent-2', type: NotificationType.TICKET_ASSIGNED, detail: null },
    ]);
  });

  it('self-assignment notifies nobody', () => {
    const drafts = resolveNotificationRecipients(
      ev({
        type: REALTIME_EVENTS.TICKET_ASSIGNED,
        assigneeId: 'agent-1',
        actorId: 'agent-1',
      }),
      AGENTS,
    );
    expect(drafts).toEqual([]);
  });
});

describe('resolveNotificationRecipients — status changes (requester-facing)', () => {
  const status = (over: Partial<RealtimeEvent>) =>
    ev({
      type: REALTIME_EVENTS.TICKET_STATUS_CHANGED,
      requesterId: 'req-1',
      actorId: 'agent-1',
      ...over,
    });

  it.each([
    ['RESOLVED', 'RESOLVED'],
    ['CLOSED', 'CLOSED'],
  ])('a terminal transition to %s notifies the requester as RESOLVED', (_label, next) => {
    const drafts = resolveNotificationRecipients(
      status({ oldStatus: 'IN_PROGRESS', newStatus: next }),
      AGENTS,
    );
    expect(drafts).toEqual([
      { userId: 'req-1', type: NotificationType.RESOLVED, detail: next },
    ]);
  });

  it('an escalation notifies the requester as TICKET_ESCALATED with the previous status', () => {
    const drafts = resolveNotificationRecipients(
      status({ oldStatus: 'OPEN', newStatus: 'ESCALATED' }),
      AGENTS,
    );
    expect(drafts).toEqual([
      {
        userId: 'req-1',
        type: NotificationType.TICKET_ESCALATED,
        detail: 'OPEN',
      },
    ]);
  });

  it('an ordinary transition notifies the requester with an "old → new" detail', () => {
    const drafts = resolveNotificationRecipients(
      status({ oldStatus: 'OPEN', newStatus: 'IN_PROGRESS' }),
      AGENTS,
    );
    expect(drafts).toEqual([
      {
        userId: 'req-1',
        type: NotificationType.STATUS_CHANGED,
        detail: 'OPEN → IN_PROGRESS',
      },
    ]);
  });

  it('a transition with no old status names only the new one', () => {
    const drafts = resolveNotificationRecipients(
      status({ oldStatus: null, newStatus: 'IN_PROGRESS' }),
      AGENTS,
    );
    expect(drafts[0]?.detail).toBe('IN_PROGRESS');
  });

  it('notifies nobody when the event carries no new status', () => {
    expect(resolveNotificationRecipients(status({ newStatus: null }), AGENTS)).toEqual([]);
  });

  it('a requester changing their own ticket is not notified about it', () => {
    const drafts = resolveNotificationRecipients(
      status({ actorId: 'req-1', newStatus: 'IN_PROGRESS' }),
      AGENTS,
    );
    expect(drafts).toEqual([]);
  });

  it('agents are never notified about status changes — the requester owns that view', () => {
    const drafts = resolveNotificationRecipients(
      status({ oldStatus: 'OPEN', newStatus: 'RESOLVED' }),
      AGENTS,
    );
    expect(userIds(drafts)).toEqual(['req-1']);
  });
});

describe('resolveNotificationRecipients — deletion', () => {
  it('notifies the requester and the assignee', () => {
    const drafts = resolveNotificationRecipients(
      ev({
        type: REALTIME_EVENTS.TICKET_DELETED,
        requesterId: 'req-1',
        assigneeId: 'agent-1',
        actorId: 'admin-1',
      }),
      AGENTS,
    );
    expect(drafts).toEqual([
      { userId: 'req-1', type: NotificationType.TICKET_DELETED, detail: null },
      { userId: 'agent-1', type: NotificationType.TICKET_DELETED, detail: null },
    ]);
  });

  it('dedupes when the requester is the assignee', () => {
    const drafts = resolveNotificationRecipients(
      ev({
        type: REALTIME_EVENTS.TICKET_DELETED,
        requesterId: 'agent-1',
        assigneeId: 'agent-1',
        actorId: 'admin-1',
      }),
      AGENTS,
    );
    expect(drafts).toEqual([
      { userId: 'agent-1', type: NotificationType.TICKET_DELETED, detail: null },
    ]);
  });

  it('an admin deleting a ticket is not notified about it', () => {
    const drafts = resolveNotificationRecipients(
      ev({
        type: REALTIME_EVENTS.TICKET_DELETED,
        requesterId: 'req-1',
        assigneeId: 'agent-1',
        actorId: 'admin-1',
      }),
      AGENTS,
    );
    expect(userIds(drafts)).not.toContain('admin-1');
  });
});

describe('resolveNotificationRecipients — comments', () => {
  const comment = (over: Partial<RealtimeEvent>) =>
    ev({
      type: REALTIME_EVENTS.COMMENT_ADDED,
      requesterId: 'req-1',
      assigneeId: 'agent-1',
      excerpt: 'Looking into it now',
      ...over,
    });

  it('a public reply from a third party notifies the requester and the assignee with the excerpt', () => {
    const drafts = resolveNotificationRecipients(
      comment({ actorId: 'admin-1' }),
      AGENTS,
    );
    expect(drafts).toEqual([
      {
        userId: 'req-1',
        type: NotificationType.COMMENT_ADDED,
        detail: 'Looking into it now',
      },
      {
        userId: 'agent-1',
        type: NotificationType.COMMENT_ADDED,
        detail: 'Looking into it now',
      },
    ]);
  });

  it('a public reply from the assignee notifies only the requester', () => {
    const drafts = resolveNotificationRecipients(
      comment({ actorId: 'agent-1' }),
      AGENTS,
    );
    expect(drafts).toEqual([
      {
        userId: 'req-1',
        type: NotificationType.COMMENT_ADDED,
        detail: 'Looking into it now',
      },
    ]);
  });

  it('a requester reply notifies the assignee (actor exclusion is symmetric)', () => {
    const drafts = resolveNotificationRecipients(
      comment({ actorId: 'req-1' }),
      AGENTS,
    );
    expect(drafts).toEqual([
      {
        userId: 'agent-1',
        type: NotificationType.COMMENT_ADDED,
        detail: 'Looking into it now',
      },
    ]);
  });

  it('an internal note never notifies anyone', () => {
    const drafts = resolveNotificationRecipients(
      comment({ actorId: 'agent-1', isInternal: true }),
      AGENTS,
    );
    expect(drafts).toEqual([]);
  });

  it('a comment without an excerpt carries a null detail', () => {
    const drafts = resolveNotificationRecipients(
      comment({ actorId: 'agent-1', excerpt: null }),
      AGENTS,
    );
    expect(drafts[0]?.detail).toBeNull();
  });

  it('dedupes when the requester is the assignee', () => {
    const drafts = resolveNotificationRecipients(
      comment({ actorId: 'admin-1', requesterId: 'agent-1', assigneeId: 'agent-1' }),
      AGENTS,
    );
    expect(userIds(drafts)).toEqual(['agent-1']);
  });
});

describe('resolveNotificationRecipients — deliberately silent event types', () => {
  it.each([
    REALTIME_EVENTS.TICKET_UPDATED,
    REALTIME_EVENTS.TAGS_CHANGED,
    REALTIME_EVENTS.SUBTASK_CHANGED,
    REALTIME_EVENTS.COMMENT_EDITED,
    REALTIME_EVENTS.COMMENT_DELETED,
  ])('%s never notifies (live sync covers them)', (type) => {
    expect(
      resolveNotificationRecipients(
        ev({ type, requesterId: 'req-1', assigneeId: 'agent-1', actorId: 'admin-1' }),
        AGENTS,
      ),
    ).toEqual([]);
  });
});
