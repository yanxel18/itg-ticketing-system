import { describe, it, expect, beforeEach } from 'vitest';
import { useTicketStore } from '../../src/store/useTicketStore';
import type { SearchHit } from '../../src/api/modules/search';
import type { EnterpriseTicket, UserProfile } from '../../src/types/ticketing';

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

const makeHit = (over: Partial<SearchHit> = {}): SearchHit => ({
  id: 'doc-1',
  type: 'ticket',
  title: 'VPN disconnects every hour',
  snippet: '',
  ref: 'INC-4101',
  score: 1,
  ...over,
});

const resetStore = () => {
  useTicketStore.setState((s) => {
    s.tickets = [makeTicket()];
    s.users = [];
    s.selectedTicketId = null;
    s.activeView = 'all';
    s.highlightUserId = null;
    s.settingsSubPage = 'general';
    s.toasts = [];
    s.filters = {
      globalSearch: '',
      idSubject: '',
      priority: '',
      category: '',
      environment: '',
      department: '',
      team: '',
      assignee: '',
      base: '',
      statusPills: 'all',
      tagFilters: [],
    };
  });
};

beforeEach(resetStore);

describe('openSearchResult (V5-17 results panel navigation)', () => {
  it('opens the ticket drawer for a ticket hit resolved by server UUID', () => {
    useTicketStore
      .getState()
      .openSearchResult(makeHit({ type: 'ticket', ticketId: 'uuid-4101', ref: 'INC-4101' }));
    expect(useTicketStore.getState().selectedTicketId).toBe('INC-4101');
  });

  it('opens the ticket drawer for a hit resolved by display number only', () => {
    useTicketStore
      .getState()
      .openSearchResult(makeHit({ type: 'ticket', ticketId: null, ref: 'INC-4101' }));
    expect(useTicketStore.getState().selectedTicketId).toBe('INC-4101');
  });

  it('does nothing for a ticket hit outside the visible queue', () => {
    useTicketStore
      .getState()
      .openSearchResult(makeHit({ type: 'ticket', ticketId: 'other-uuid', ref: 'INC-0000' }));
    expect(useTicketStore.getState().selectedTicketId).toBeNull();
  });

  it('opens the drawer for an audit hit via its ticket', () => {
    useTicketStore
      .getState()
      .openSearchResult(
        makeHit({ type: 'audit', id: 'audit-doc', ticketId: 'uuid-4101', ref: 'INC-4101' }),
      );
    expect(useTicketStore.getState().selectedTicketId).toBe('INC-4101');
  });

  it('routes a user hit to User Management with the row highlighted', () => {
    useTicketStore
      .getState()
      .openSearchResult(makeHit({ type: 'user', id: 'user-uuid-1', ref: 'ad0000001' }));
    const s = useTicketStore.getState();
    expect(s.activeView).toBe('users');
    expect(s.highlightUserId).toBe('user-uuid-1');
  });

  it('routes a team hit to the queue with the team filter applied', () => {
    const st = useTicketStore.getState();
    st.setGlobalSearch('network');
    st.openSearchResult(makeHit({ type: 'team', id: 'team-network', ref: 'Network' }));
    const s = useTicketStore.getState();
    expect(s.activeView).toBe('all');
    expect(s.filters.team).toBe('Network');
    // Clearing the query also drops the ES results (TopHeader effect).
    expect(s.filters.globalSearch).toBe('');
  });

  it('routes macro / routing / reference hits into their Settings sub-pages', () => {
    const st = useTicketStore.getState();
    st.openSearchResult(makeHit({ type: 'macro', ref: 'vpn-reset' }));
    expect(useTicketStore.getState().settingsSubPage).toBe('macros');
    expect(useTicketStore.getState().activeView).toBe('settings');

    st.openSearchResult(makeHit({ type: 'routing', ref: 'NETWORK' }));
    expect(useTicketStore.getState().settingsSubPage).toBe('routing');

    st.openSearchResult(makeHit({ type: 'reference', ref: 'PRIORITY:HIGH' }));
    expect(useTicketStore.getState().settingsSubPage).toBe('reference');
  });

  it('ignores an unknown doc type', () => {
    useTicketStore.getState().openSearchResult(makeHit({ type: 'comment' }));
    const s = useTicketStore.getState();
    expect(s.selectedTicketId).toBeNull();
    expect(s.activeView).toBe('all');
    expect(s.highlightUserId).toBeNull();
  });
});

describe('settingsSubPage + highlightUserId lifecycle', () => {
  it('defaults the settings sub-page to general and accepts updates', () => {
    expect(useTicketStore.getState().settingsSubPage).toBe('general');
    useTicketStore.getState().setSettingsSubPage('permissions');
    expect(useTicketStore.getState().settingsSubPage).toBe('permissions');
  });

  it('clears the user highlight on any view change', () => {
    const st = useTicketStore.getState();
    st.openSearchResult(makeHit({ type: 'user', id: 'user-uuid-1' }));
    expect(useTicketStore.getState().highlightUserId).toBe('user-uuid-1');
    // Navigating away (e.g. via the sidebar) drops the one-shot highlight.
    useTicketStore.getState().setActiveView('all');
    expect(useTicketStore.getState().highlightUserId).toBeNull();
  });

  it('wipes both on logout', () => {
    const st = useTicketStore.getState();
    st.openSearchResult(makeHit({ type: 'user', id: 'user-uuid-1' }));
    st.setSettingsSubPage('routing');
    st.logout();
    const s = useTicketStore.getState();
    expect(s.highlightUserId).toBeNull();
    expect(s.settingsSubPage).toBe('general');
  });
});
