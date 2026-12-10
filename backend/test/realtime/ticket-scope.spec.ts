import { describe, it, expect } from 'vitest';
import { canReceiveTicketEvent, TicketEventViewer } from '../../src/realtime/ticket-scope';
import { RealtimeEvent, REALTIME_EVENTS } from '../../src/realtime/event-bus';

/**
 * The V6-1 acceptance criteria, pinned without a socket, a database, or a
 * running server: an authenticated client receives *only* the events it is
 * allowed to see. The three role viewers below mirror what the resolver
 * computes from effective permissions — REQUESTER (no `ticket.assign`, no
 * `comment.readInternal`), AGENT and ADMIN (both).
 */

const REQUESTER: TicketEventViewer = {
  userId: 'req-1',
  canSeeAll: false,
  canSeeInternal: false,
};
const AGENT: TicketEventViewer = {
  userId: 'agent-1',
  canSeeAll: true,
  canSeeInternal: true,
};
const ADMIN: TicketEventViewer = {
  userId: 'admin-1',
  canSeeAll: true,
  canSeeInternal: true,
};

function event(over: Partial<RealtimeEvent> = {}): RealtimeEvent {
  return {
    type: REALTIME_EVENTS.TICKET_UPDATED,
    ticketId: 't-1',
    ticketNumber: 'INC-1',
    requesterId: 'req-1',
    assigneeId: null,
    ...over,
  };
}

describe('canReceiveTicketEvent', () => {
  describe('row scope — filed OR assigned (V5-15)', () => {
    it('a requester receives events for a ticket they filed', () => {
      expect(canReceiveTicketEvent(event({ requesterId: 'req-1', assigneeId: null }), REQUESTER)).toBe(true);
    });

    it('a requester receives events for a ticket assigned to them', () => {
      expect(canReceiveTicketEvent(event({ requesterId: 'someone-else', assigneeId: 'req-1' }), REQUESTER)).toBe(true);
    });

    it('a requester does NOT receive events for an unrelated ticket', () => {
      expect(canReceiveTicketEvent(event({ requesterId: 'other', assigneeId: 'other-2' }), REQUESTER)).toBe(false);
    });

    it('an agent/admin sees every ticket regardless of row scope', () => {
      const other = event({ requesterId: 'other', assigneeId: 'other-2' });
      expect(canReceiveTicketEvent(other, AGENT)).toBe(true);
      expect(canReceiveTicketEvent(other, ADMIN)).toBe(true);
    });
  });

  describe('internal-comment rule', () => {
    it('withholds an internal note from a requester even on their own ticket', () => {
      const internal = event({
        type: REALTIME_EVENTS.COMMENT_ADDED,
        requesterId: 'req-1',
        isInternal: true,
      });
      expect(canReceiveTicketEvent(internal, REQUESTER)).toBe(false);
    });

    it('delivers an internal note to an agent/admin', () => {
      const internal = event({
        type: REALTIME_EVENTS.COMMENT_ADDED,
        requesterId: 'req-1',
        isInternal: true,
      });
      expect(canReceiveTicketEvent(internal, AGENT)).toBe(true);
      expect(canReceiveTicketEvent(internal, ADMIN)).toBe(true);
    });

    it('delivers a public comment to a requester on their own ticket', () => {
      const publicC = event({
        type: REALTIME_EVENTS.COMMENT_ADDED,
        requesterId: 'req-1',
        isInternal: false,
      });
      expect(canReceiveTicketEvent(publicC, REQUESTER)).toBe(true);
    });

    it('an internal note on an unrelated ticket is withheld from an agent without internal access', () => {
      // Models a per-user grant gap: has ticket.assign (sees all tickets) but
      // not comment.readInternal — the internal flag still gates.
      const agentNoInternal: TicketEventViewer = {
        userId: 'agent-x',
        canSeeAll: true,
        canSeeInternal: false,
      };
      const internal = event({ requesterId: 'req-1', isInternal: true });
      expect(canReceiveTicketEvent(internal, agentNoInternal)).toBe(false);
    });
  });

  describe('the internal rule takes precedence over row scope', () => {
    it('is false for an internal event even when the requester is the assignee', () => {
      const internal = event({
        type: REALTIME_EVENTS.COMMENT_DELETED,
        requesterId: 'someone',
        assigneeId: 'req-1',
        isInternal: true,
      });
      expect(canReceiveTicketEvent(internal, REQUESTER)).toBe(false);
    });
  });

  it('treats a missing isInternal as public', () => {
    const e = event({ requesterId: 'req-1' });
    delete e.isInternal;
    expect(canReceiveTicketEvent(e, REQUESTER)).toBe(true);
  });
});
