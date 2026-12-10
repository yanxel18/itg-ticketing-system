import { describe, it, expect } from 'vitest';
import {
  SEARCH_DOC_TYPES,
  groupSearchHits,
  resolveTicketForHit,
} from '../../src/store/searchResults';
import type { SearchHit } from '../../src/api/modules/search';
import type { EnterpriseTicket, UserProfile } from '../../src/types/ticketing';

const makeHit = (over: Partial<SearchHit> = {}): SearchHit => ({
  id: 'doc-1',
  type: 'ticket',
  title: 'VPN disconnects every hour',
  snippet: 'the VPN client drops…',
  ref: 'INC-4101',
  score: 1,
  ...over,
});

const makeTicket = (over: Partial<EnterpriseTicket> = {}): EnterpriseTicket => ({
  id: 'INC-4101',
  serverId: 'uuid-4101',
  subject: 'VPN disconnects every hour',
  description: 'd',
  status: 'open',
  priority: 'high',
  category: 'Enterprise SaaS',
  requester: {
    id: 'u1',
    name: 'Requester',
    email: 'r@acmecorp.example',
    role: 'requester',
    department: 'IT Operations',
    avatarInitials: 'RQ',
    onlineStatus: 'offline',
  } satisfies UserProfile,
  assigneeId: null,
  assignedTeam: 'Network',
  environment: 'Production',
  affectedAssetId: 'UNASSIGNED',
  slaTargetMinutes: 60,
  slaRemainingMinutes: 30,
  tags: [],
  subtasks: [],
  comments: [],
  auditLogs: [],
  resolutionNotes: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

describe('resolveTicketForHit', () => {
  const tickets = [makeTicket()];

  it('matches by server UUID (ticketId) or display number (ref)', () => {
    expect(
      resolveTicketForHit(makeHit({ ticketId: 'uuid-4101', ref: 'INC-4101' }), tickets),
    ).toBeDefined();
    expect(resolveTicketForHit(makeHit({ ticketId: null, ref: 'INC-4101' }), tickets)).toBeDefined();
    expect(
      resolveTicketForHit(makeHit({ ticketId: 'some-uuid', ref: 'INC-9999' }), tickets),
    ).toBeUndefined();
  });

  it('returns undefined for an empty ticket list', () => {
    expect(resolveTicketForHit(makeHit({ ticketId: 'uuid-4101' }), [])).toBeUndefined();
  });
});

describe('groupSearchHits', () => {
  const tickets = [makeTicket()];

  it('orders groups by SEARCH_DOC_TYPES regardless of hit order', () => {
    const hits = [
      makeHit({ id: 'a', type: 'audit', ticketId: 'uuid-4101', ref: 'INC-4101' }),
      makeHit({ id: 'b', type: 'ticket', ticketId: 'uuid-4101', ref: 'INC-4101' }),
      makeHit({ id: 'c', type: 'user', ref: 'ad0000001' }),
      makeHit({ id: 'd', type: 'team', ref: 'Network' }),
    ];
    const groups = groupSearchHits(hits, tickets);
    expect(groups.map((g) => g.type)).toEqual(['ticket', 'user', 'team', 'audit']);
  });

  it('omits groups with no hits', () => {
    const groups = groupSearchHits([makeHit({ ticketId: 'uuid-4101' })], tickets);
    expect(groups).toHaveLength(1);
    expect(groups[0].type).toBe('ticket');
  });

  it('drops ticket and audit hits that resolve to no visible ticket', () => {
    // ES is type-scoped but not row-scoped: a requester may see the doc type
    // yet not be allowed to open the ticket behind it.
    const hits = [
      makeHit({ id: 'vis', type: 'ticket', ticketId: 'uuid-4101', ref: 'INC-4101' }),
      makeHit({ id: 'hid', type: 'ticket', ticketId: 'other-uuid', ref: 'INC-0000' }),
      makeHit({ id: 'aud-vis', type: 'audit', ticketId: 'uuid-4101', ref: 'INC-4101' }),
      makeHit({ id: 'aud-hid', type: 'audit', ticketId: 'other-uuid', ref: 'INC-0000' }),
    ];
    const groups = groupSearchHits(hits, tickets);
    expect(groups.map((g) => g.type)).toEqual(['ticket', 'audit']);
    expect(groups[0].hits.map((h) => h.id)).toEqual(['vis']);
    expect(groups[1].hits.map((h) => h.id)).toEqual(['aud-vis']);
  });

  it('keeps non-ticket doc types unconditionally', () => {
    const hits = [
      makeHit({ id: 'u', type: 'user', ref: 'ad0000001' }),
      makeHit({ id: 'm', type: 'macro', ref: 'vpn-reset' }),
      makeHit({ id: 'r', type: 'routing', ref: 'NETWORK' }),
      makeHit({ id: 'rv', type: 'reference', ref: 'PRIORITY:HIGH' }),
    ];
    const groups = groupSearchHits(hits, []);
    expect(groups.map((g) => g.type)).toEqual(['user', 'macro', 'routing', 'reference']);
  });

  it('ignores unknown doc types (e.g. the vestigial comment type)', () => {
    const hits = [
      makeHit({ id: 'x', type: 'comment' }),
      makeHit({ id: 'y', type: 'bogus' }),
      makeHit({ id: 'z', type: 'ticket', ticketId: 'uuid-4101' }),
    ];
    const groups = groupSearchHits(hits, tickets);
    expect(groups).toHaveLength(1);
    expect(groups[0].hits.map((h) => h.id)).toEqual(['z']);
  });

  it('covers every declared doc type in the order constant', () => {
    // The panel builds icons/labels from this record; a type added to the
    // union without a label would render as a raw key.
    expect(SEARCH_DOC_TYPES).toEqual([
      'ticket',
      'user',
      'team',
      'macro',
      'routing',
      'reference',
      'audit',
    ]);
  });
});
