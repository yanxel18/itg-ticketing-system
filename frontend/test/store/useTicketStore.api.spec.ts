import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useTicketStore } from '../../src/store/useTicketStore';
import * as api from '../../src/api/modules';

vi.mock('../../src/api/modules');
vi.mock('../../src/api/client', async () => {
  const { vi } = await import('vitest');
  let token: string | null = null;
  return {
    getToken: vi.fn(() => token),
    setToken: vi.fn((t: string | null) => {
      token = t;
    }),
    apolloClient: {},
  };
});

const ticketFixture = {
  id: 'srv-1',
  ticketNumber: 'INC-9001',
  subject: 'API ticket',
  description: 'd',
  status: 'OPEN' as const,
  priority: 'HIGH' as const,
  category: 'NETWORK_VPN' as const,
  environment: 'PRODUCTION' as const,
  assignedTeam: 'NET',
  asset: 'ASSET-1',
  slaTargetMinutes: 60,
  slaRemainingMinutes: 30,
  resolutionNotes: null,
  tags: ['net'],
  requester: { id: 'r1', name: 'Req User', email: 'r@x.com', role: 'REQUESTER' },
  assignee: { id: 'a1', name: 'Agent One', email: 'a@x.com', role: 'AGENT' },
  comments: [],
  subtasks: [],
  auditLogs: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

beforeEach(async () => {
  vi.clearAllMocks();
  // ensure every test starts disconnected
  const { setToken } = await import('../../src/api/client');
  setToken(null);
  // the store is a module singleton — reset the session gate too, or a
  // previous test's bootstrap leaves it true
  useTicketStore.setState((s) => {
    s.sessionReady = false;
  });
});

describe('store API actions', () => {
  it('bootstrap is a no-op without a token', async () => {
    await useTicketStore.getState().bootstrap();
    expect(api.apiMe).not.toHaveBeenCalled();
  });

  it('bootstrap loads me + data when connected', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiMe).mockResolvedValue({
      id: 'me1',
      name: 'Me',
      email: 'me@x.com',
      role: 'admin',
      department: 'IT',
      avatarInitials: 'ME',
      onlineStatus: 'online',
      permissions: ['ticket.read', 'macro.read', 'routing.read', 'user.manage'],
    });
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    vi.mocked(api.apiFetchMacros).mockResolvedValue([]);
    vi.mocked(api.apiFetchRoutingRules).mockResolvedValue([]);
    vi.mocked(api.apiFetchAgents).mockResolvedValue([]);
    await useTicketStore.getState().bootstrap();
    expect(api.apiMe).toHaveBeenCalledOnce();
    expect(api.apiFetchTickets).toHaveBeenCalledOnce();
    // Permission-scoped fetches run when the session is granted them.
    expect(api.apiFetchRoutingRules).toHaveBeenCalledOnce();
    expect(useTicketStore.getState().currentUser.name).toBe('Me');
    setToken(null);
  });

  it('bootstrap skips permission-scoped fetches the session is not granted', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    // REQUESTER baseline: no routing.read, no user.manage.
    vi.mocked(api.apiMe).mockResolvedValue({
      id: 'me2',
      name: 'Req',
      email: 'req@x.com',
      role: 'requester',
      department: 'Ops',
      avatarInitials: 'RQ',
      onlineStatus: 'online',
      permissions: ['ticket.read', 'macro.read', 'reference.read'],
    });
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    vi.mocked(api.apiFetchMacros).mockResolvedValue([]);
    vi.mocked(api.apiFetchAgents).mockResolvedValue([]);
    await useTicketStore.getState().bootstrap();
    expect(api.apiFetchTickets).toHaveBeenCalledOnce();
    expect(api.apiFetchRoutingRules).not.toHaveBeenCalled();
    expect(api.apiFetchUsers).not.toHaveBeenCalled();
    // No permission denial may surface as a bootstrap error toast.
    expect(
      useTicketStore.getState().toasts.some((t) => t.tone === 'error'),
    ).toBe(false);
    setToken(null);
  });

  it('bootstrap surfaces errors as toasts', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiMe).mockRejectedValue(new Error('boom'));
    await useTicketStore.getState().bootstrap();
    expect(
      useTicketStore.getState().toasts.some((t) => t.message.includes('boom')),
    ).toBe(true);
    setToken(null);
  });

  it('bootstrap keeps the session unready while me is in flight', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    let resolveMe!: (v: unknown) => void;
    vi.mocked(api.apiMe).mockReturnValue(
      new Promise((r) => {
        resolveMe = r as (v: unknown) => void;
      }) as ReturnType<typeof api.apiMe>,
    );
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    vi.mocked(api.apiFetchMacros).mockResolvedValue([]);
    vi.mocked(api.apiFetchAgents).mockResolvedValue([]);
    const done = useTicketStore.getState().bootstrap();
    // Until `me` lands the store still holds the seed demo user — the
    // workspace must not render (App gates on sessionReady).
    expect(useTicketStore.getState().sessionReady).toBe(false);
    resolveMe({
      id: 'x1',
      name: 'X',
      email: 'x@x.com',
      role: 'admin',
      department: 'IT',
      avatarInitials: 'X',
      onlineStatus: 'online',
      permissions: ['ticket.read'],
    });
    await done;
    expect(useTicketStore.getState().sessionReady).toBe(true);
    setToken(null);
  });

  it('bootstrap signs the session out when me cannot be verified', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiMe).mockRejectedValue(new Error('expired'));
    await useTicketStore.getState().bootstrap();
    // An unverifiable session must not fall through to the demo state.
    expect(api.apiLogout).toHaveBeenCalled();
    expect(useTicketStore.getState().sessionReady).toBe(false);
    setToken(null);
  });

  it('login marks the session ready immediately', async () => {
    vi.mocked(api.apiLogin).mockResolvedValue({
      id: 'u2',
      name: 'Ready',
      email: 'r@x.com',
      role: 'agent',
      department: 'SRE',
      avatarInitials: 'RD',
      onlineStatus: 'online',
      permissions: ['ticket.read'],
    });
    vi.mocked(api.apiMe).mockResolvedValue(null);
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    vi.mocked(api.apiFetchMacros).mockResolvedValue([]);
    vi.mocked(api.apiFetchAgents).mockResolvedValue([]);
    await useTicketStore.getState().login('au0000001', 'pw');
    expect(useTicketStore.getState().sessionReady).toBe(true);
  });

  it('login stores the user and bootstraps', async () => {
    vi.mocked(api.apiLogin).mockResolvedValue({
      id: 'u1',
      name: 'Logged In',
      email: 'l@x.com',
      role: 'agent',
      department: 'SRE',
      avatarInitials: 'LI',
      onlineStatus: 'online',
    });
    vi.mocked(api.apiMe).mockResolvedValue(null);
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    vi.mocked(api.apiFetchMacros).mockResolvedValue([]);
    vi.mocked(api.apiFetchRoutingRules).mockResolvedValue([]);
    vi.mocked(api.apiFetchAgents).mockResolvedValue([]);
    await useTicketStore.getState().login('au0000001', 'pw');
    expect(useTicketStore.getState().currentUser.name).toBe('Logged In');
    expect(useTicketStore.getState().currentUser.id).toBe('u1');
  });

  it('login failure pushes an error toast and rethrows', async () => {
    vi.mocked(api.apiLogin).mockRejectedValue(new Error('bad creds'));
    await expect(
      useTicketStore.getState().login('au0000001', 'pw'),
    ).rejects.toThrow('bad creds');
    expect(
      useTicketStore.getState().toasts.some((t) => t.message.includes('bad creds')),
    ).toBe(true);
  });

  it('logout clears the token and wipes session data (v2 #12 auth wall)', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    useTicketStore.setState((s) => {
      s.tickets = [ticketFixture as never];
      s.users = [{ id: 'u1' } as never];
      s.selectedTicketId = 'srv-1';
      s.createModalOpen = true;
    });
    useTicketStore.getState().logout();
    expect(setToken).toHaveBeenCalledWith(null);
    const st = useTicketStore.getState();
    expect(st.tickets).toHaveLength(0);
    expect(st.users).toHaveLength(0);
    expect(st.agents).toHaveLength(0);
    expect(st.macros).toHaveLength(0);
    expect(st.routingRules).toHaveLength(0);
    expect(st.selectedTicketId).toBeNull();
    expect(st.createModalOpen).toBe(false);
    setToken(null);
  });

  it('refreshTickets replaces the ticket list', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiFetchTickets).mockResolvedValue([
      {
        id: 'srv-1',
        subject: 'API ticket',
        description: 'd',
        status: 'open',
        priority: 'high',
        category: 'Network & VPN',
        requester: { id: 'r1', name: 'R', email: '', role: 'requester', department: '', avatarInitials: 'R', onlineStatus: 'online' },
        assigneeId: null,
        assignedTeam: 'NET',
        environment: 'Production',
        affectedAssetId: 'A',
        slaTargetMinutes: 60,
        slaRemainingMinutes: 30,
        tags: [],
        subtasks: [],
        comments: [],
        auditLogs: [],
        resolutionNotes: '',
        createdAt: '',
        updatedAt: '',
      },
    ]);
    await useTicketStore.getState().refreshTickets();
    expect(useTicketStore.getState().tickets).toHaveLength(1);
    expect(useTicketStore.getState().tickets[0].subject).toBe('API ticket');
    setToken(null);
  });

  it('apiCreateTicket calls the API and refreshes', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiCreateTicket).mockResolvedValue(ticketFixture as never);
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    const id = await useTicketStore.getState().apiCreateTicket({
      subject: 's',
      description: 'd',
      requesterName: 'R',
      requesterEmail: 'r@x.com',
      category: 'Network & VPN',
      priority: 'high',
      environment: 'Production',
      affectedAssetId: 'ASSET-1',
      tags: [],
    });
    expect(id).toBe('srv-1');
    expect(api.apiCreateTicket).toHaveBeenCalledWith(
      expect.objectContaining({ asset: 'ASSET-1' }),
    );
    setToken(null);
  });

  it('apiSetTicketStatus maps and refreshes', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiUpdateTicket).mockResolvedValue(ticketFixture as never);
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    await useTicketStore.getState().apiSetTicketStatus('srv-1', 'closed');
    expect(api.apiUpdateTicket).toHaveBeenCalledWith('srv-1', { status: 'closed' });
    setToken(null);
  });

  it('apiUpdateTicketField ignores unsupported fields', async () => {
    await useTicketStore.getState().apiUpdateTicketField('srv-1', 'createdAt', 'x');
    expect(api.apiUpdateTicket).not.toHaveBeenCalled();
  });

  it('apiUpdateTicketField maps every supported field', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiUpdateTicket).mockResolvedValue({} as never);
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    const st = useTicketStore.getState();
    await st.apiUpdateTicketField('srv-1', 'priority', 'low');
    await st.apiUpdateTicketField('srv-1', 'assigneeId', 'a1');
    await st.apiUpdateTicketField('srv-1', 'description', 'd');
    await st.apiUpdateTicketField('srv-1', 'tags', ['x']);
    await st.apiUpdateTicketField('srv-1', 'resolutionNotes', 'done');
    expect(api.apiUpdateTicket).toHaveBeenCalledWith('srv-1', { priority: 'low' });
    expect(api.apiUpdateTicket).toHaveBeenCalledWith('srv-1', { assigneeId: 'a1' });
    expect(api.apiUpdateTicket).toHaveBeenCalledWith('srv-1', { description: 'd' });
    expect(api.apiUpdateTicket).toHaveBeenCalledWith('srv-1', { tags: ['x'] });
    expect(api.apiUpdateTicket).toHaveBeenCalledWith('srv-1', { resolutionNotes: 'done' });
    setToken(null);
  });

  it('apiUpdateTicketField maps supported fields', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiUpdateTicket).mockResolvedValue(ticketFixture as never);
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    await useTicketStore.getState().apiUpdateTicketField('srv-1', 'subject', 'New');
    expect(api.apiUpdateTicket).toHaveBeenCalledWith('srv-1', { subject: 'New' });
    setToken(null);
  });

  it('comment and subtask actions delegate to the API', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiAddComment).mockResolvedValue();
    vi.mocked(api.apiEditComment).mockResolvedValue();
    vi.mocked(api.apiAddSubtask).mockResolvedValue();
    vi.mocked(api.apiToggleSubtask).mockResolvedValue();
    vi.mocked(api.apiRemoveSubtask).mockResolvedValue();
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    const st = useTicketStore.getState();
    await st.apiAddComment('srv-1', 'hi', true);
    await st.apiEditComment('srv-1', 'cm-1', 'edited');
    await st.apiAddSubtask('srv-1', 'task');
    // unknown subtask id 竊・defaults to marking completed
    await st.apiToggleSubtask('srv-1', 'st-unknown');
    await st.apiRemoveSubtask('srv-1', 'st-1');
    expect(api.apiAddComment).toHaveBeenCalledWith('srv-1', 'hi', true);
    expect(api.apiEditComment).toHaveBeenCalledWith('cm-1', 'edited');
    expect(api.apiAddSubtask).toHaveBeenCalledWith('srv-1', 'task');
    expect(api.apiToggleSubtask).toHaveBeenCalledWith('st-unknown', true);
    expect(api.apiRemoveSubtask).toHaveBeenCalledWith('st-1');
    setToken(null);
  });

  it('macro actions create, update, and delete via API', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiCreateMacro).mockResolvedValue();
    vi.mocked(api.apiUpdateMacro).mockResolvedValue();
    vi.mocked(api.apiDeleteMacro).mockResolvedValue();
    vi.mocked(api.apiFetchMacros).mockResolvedValue([]);
    const st = useTicketStore.getState();
    await st.apiUpsertMacro({ title: 'T', shortcut: '/t', bodyTemplate: 'B' });
    expect(api.apiCreateMacro).toHaveBeenCalledWith('T', '/t', 'B');
    await st.apiUpsertMacro({ id: 'm1', title: 'T2', shortcut: '/t2', bodyTemplate: 'B2' });
    expect(api.apiUpdateMacro).toHaveBeenCalledWith('m1', {
      name: 'T2',
      shortcut: '/t2',
      body: 'B2',
    });
    await st.apiDeleteMacro('m1');
    expect(api.apiDeleteMacro).toHaveBeenCalledWith('m1');
    setToken(null);
  });

  it('routing rule update upserts with merged values', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiUpsertRoutingRule).mockResolvedValue();
    vi.mocked(api.apiFetchRoutingRules).mockResolvedValue([]);
    // seed a known routing rule (earlier tests may have emptied the list)
    useTicketStore.setState((s) => {
      s.routingRules = [
        { id: 'rr-1', category: 'Network & VPN', team: 'NET', assigneeId: null, slaTargetMinutes: 60 },
      ];
    });
    const rule = useTicketStore.getState().routingRules[0];
    await useTicketStore.getState().apiUpdateRoutingRule(rule.id, { team: 'New' });
    expect(api.apiUpsertRoutingRule).toHaveBeenCalledWith(
      expect.objectContaining({ team: 'New', category: rule.category }),
    );
    // unknown id is a no-op
    vi.clearAllMocks();
    await useTicketStore.getState().apiUpdateRoutingRule('nope', { team: 'X' });
    expect(api.apiUpsertRoutingRule).not.toHaveBeenCalled();
    setToken(null);
  });

  it('apiToggleSubtask flips a known subtask state', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiToggleSubtask).mockResolvedValue();
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    useTicketStore.setState((s) => {
      s.tickets = [
        {
          id: 'INC-1',
          subject: 's',
          description: 'd',
          status: 'open',
          priority: 'low',
          category: 'Network & VPN',
          requester: { id: 'r', name: 'R', email: '', role: 'requester', department: '', avatarInitials: 'R', onlineStatus: 'online' },
          assigneeId: null,
          assignedTeam: 'T',
          environment: 'Production',
          affectedAssetId: 'A',
          slaTargetMinutes: 10,
          slaRemainingMinutes: 5,
          tags: [],
          subtasks: [{ id: 'st-1', title: 'task', completed: true, assigneeName: 'A' }],
          comments: [],
          auditLogs: [],
          resolutionNotes: '',
          createdAt: '',
          updatedAt: '',
        },
      ];
    });
    await useTicketStore.getState().apiToggleSubtask('INC-1', 'st-1');
    expect(api.apiToggleSubtask).toHaveBeenCalledWith('st-1', false);
    setToken(null);
  });

  it('refresh actions are no-ops without a token', async () => {
    await useTicketStore.getState().refreshMacros();
    await useTicketStore.getState().refreshRoutingRules();
    await useTicketStore.getState().refreshAgents();
    expect(api.apiFetchMacros).not.toHaveBeenCalled();
    expect(api.apiFetchRoutingRules).not.toHaveBeenCalled();
    expect(api.apiFetchAgents).not.toHaveBeenCalled();
  });

  it('in-flight refreshes do not repopulate the store after logout (v2 #12)', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    let resolveFetch: (v: unknown[]) => void = () => {};
    vi.mocked(api.apiFetchTickets).mockReturnValue(new Promise((res) => { resolveFetch = res as never; }) as never);
    const inflight = useTicketStore.getState().refreshTickets();
    // User signs out while the fetch is still pending. (apiLogout is mocked,
    // so clear the token here to mirror the real logout behaviour.)
    useTicketStore.getState().logout();
    setToken(null);
    resolveFetch([ticketFixture as never]);
    await inflight;
    expect(useTicketStore.getState().tickets).toHaveLength(0);
  });
});

describe('store reference data actions (v3 V3-4)', () => {
  beforeEach(() => {
    useTicketStore.setState((s) => { s.referenceValues = []; });
  });

  it('refreshReferenceValues stores fetched values', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiFetchReferenceValues).mockResolvedValue([
      { id: 'r1', kind: 'CATEGORY', key: 'NETWORK', label: 'Network', sortOrder: 1, active: true },
    ]);
    await useTicketStore.getState().refreshReferenceValues();
    expect(useTicketStore.getState().referenceValues).toHaveLength(1);
    setToken(null);
  });

  it('refreshReferenceValues swallows fetch errors (fallback constants)', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiFetchReferenceValues).mockRejectedValue(new Error('down'));
    await expect(useTicketStore.getState().refreshReferenceValues()).resolves.toBeUndefined();
    setToken(null);
  });

  it('createReferenceValue appends and toasts', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiCreateReferenceValue).mockResolvedValue({
      id: 'r2', kind: 'ENVIRONMENT', key: 'STAGING', label: '', sortOrder: 3, active: true,
    });
    await useTicketStore.getState().createReferenceValue({ kind: 'ENVIRONMENT', key: 'staging' });
    expect(api.apiCreateReferenceValue).toHaveBeenCalledWith({ kind: 'ENVIRONMENT', key: 'staging' });
    expect(useTicketStore.getState().referenceValues).toHaveLength(1);
    expect(useTicketStore.getState().toasts.some((t) => t.tone === 'success')).toBe(true);
    setToken(null);
  });

  it('createReferenceValue toasts and rethrows on failure', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiCreateReferenceValue).mockRejectedValue(new Error('REF_KEY_EXISTS'));
    await expect(
      useTicketStore.getState().createReferenceValue({ kind: 'CATEGORY', key: 'dup' }),
    ).rejects.toThrow('REF_KEY_EXISTS');
    expect(
      useTicketStore.getState().toasts.some((t) => t.tone === 'error' && t.message.includes('REF_KEY_EXISTS')),
    ).toBe(true);
    setToken(null);
  });

  it('updateReferenceValue replaces the row in place', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    useTicketStore.setState((s) => {
      s.referenceValues = [
        { id: 'r1', kind: 'CATEGORY', key: 'NET', label: 'Network', sortOrder: 1, active: true },
      ];
    });
    vi.mocked(api.apiUpdateReferenceValue).mockResolvedValue({
      id: 'r1', kind: 'CATEGORY', key: 'NET', label: 'Networking', sortOrder: 2, active: true,
    });
    await useTicketStore.getState().updateReferenceValue('r1', { label: 'Networking', sortOrder: 2 });
    const row = useTicketStore.getState().referenceValues[0];
    expect(row.label).toBe('Networking');
    expect(row.sortOrder).toBe(2);
    setToken(null);
  });

  it('archive and restore update the row active flag', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    useTicketStore.setState((s) => {
      s.referenceValues = [
        { id: 'r1', kind: 'CATEGORY', key: 'NET', label: 'Network', sortOrder: 1, active: true },
      ];
    });
    vi.mocked(api.apiArchiveReferenceValue).mockResolvedValue({
      id: 'r1', kind: 'CATEGORY', key: 'NET', label: 'Network', sortOrder: 1, active: false,
    });
    await useTicketStore.getState().archiveReferenceValue('r1');
    expect(useTicketStore.getState().referenceValues[0].active).toBe(false);
    vi.mocked(api.apiRestoreReferenceValue).mockResolvedValue({
      id: 'r1', kind: 'CATEGORY', key: 'NET', label: 'Network', sortOrder: 1, active: true,
    });
    await useTicketStore.getState().restoreReferenceValue('r1');
    expect(useTicketStore.getState().referenceValues[0].active).toBe(true);
    setToken(null);
  });

  it('reference mutations throw without a token', async () => {
    await expect(
      useTicketStore.getState().createReferenceValue({ kind: 'CATEGORY', key: 'X' }),
    ).rejects.toThrow();
    await expect(
      useTicketStore.getState().archiveReferenceValue('r1'),
    ).rejects.toThrow();
  });
});

describe('store full-text search actions (v3 V3-5)', () => {
  beforeEach(() => {
    useTicketStore.setState((s) => { s.searchResults = null; s.searchLoading = false; });
  });

  it('runSearch stores ES hits', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiSearch).mockResolvedValue([
      { id: 'srv-1', type: 'ticket', title: 'VPN down', snippet: '', ref: 'INC-4106', score: 3 },
    ]);
    await useTicketStore.getState().runSearch('vpn');
    expect(api.apiSearch).toHaveBeenCalledWith('vpn');
    expect(useTicketStore.getState().searchResults).toHaveLength(1);
    expect(useTicketStore.getState().searchLoading).toBe(false);
    setToken(null);
  });

  it('runSearch keeps null results when ES is unavailable (DB fallback)', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiSearch).mockResolvedValue(null);
    await useTicketStore.getState().runSearch('vpn');
    expect(useTicketStore.getState().searchResults).toBeNull();
    setToken(null);
  });

  it('runSearch ignores empty queries and clears results', async () => {
    useTicketStore.setState((s) => { s.searchResults = [{ id: 'x', type: 'ticket', title: 't', snippet: '', ref: '', score: 1 }]; });
    await useTicketStore.getState().runSearch('   ');
    expect(api.apiSearch).not.toHaveBeenCalled();
    expect(useTicketStore.getState().searchResults).toBeNull();
  });

  it('clearSearch resets results', async () => {
    useTicketStore.setState((s) => { s.searchResults = [{ id: 'x', type: 'ticket', title: 't', snippet: '', ref: '', score: 1 }]; });
    useTicketStore.getState().clearSearch();
    expect(useTicketStore.getState().searchResults).toBeNull();
  });

  it('reindexSearch toasts the document count', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
    vi.mocked(api.apiReindexSearch).mockResolvedValue(44);
    await useTicketStore.getState().reindexSearch();
    expect(useTicketStore.getState().toasts.some((t) => t.tone === 'success' && t.message.includes('44'))).toBe(true);
    setToken(null);
  });

  it('reindexSearch throws without a token', async () => {
    await expect(useTicketStore.getState().reindexSearch()).rejects.toThrow();
  });
});