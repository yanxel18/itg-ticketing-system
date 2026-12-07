import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useTicketStore } from '../../src/store/useTicketStore';
import * as api from '../../src/api/ticketingApi';

vi.mock('../../src/api/ticketingApi');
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
    });
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    vi.mocked(api.apiFetchMacros).mockResolvedValue([]);
    vi.mocked(api.apiFetchRoutingRules).mockResolvedValue([]);
    vi.mocked(api.apiFetchAgents).mockResolvedValue([]);
    await useTicketStore.getState().bootstrap();
    expect(api.apiMe).toHaveBeenCalledOnce();
    expect(api.apiFetchTickets).toHaveBeenCalledOnce();
    expect(useTicketStore.getState().currentUser.name).toBe('Me');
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
    await useTicketStore.getState().login('l@x.com', 'pw');
    expect(useTicketStore.getState().currentUser.name).toBe('Logged In');
    expect(useTicketStore.getState().currentUser.id).toBe('u1');
  });

  it('login failure pushes an error toast and rethrows', async () => {
    vi.mocked(api.apiLogin).mockRejectedValue(new Error('bad creds'));
    await expect(
      useTicketStore.getState().login('l@x.com', 'pw'),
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
    // unknown subtask id ↁEdefaults to marking completed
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