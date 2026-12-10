/**
 * v2 #7 窶・data persistence: every user mutation must go through the API
 * (database-backed) when connected, and fall back to local in-memory
 * behavior only when offline (no token).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useTicketStore } from '../../src/store/useTicketStore';
import * as api from '../../src/api/modules';
import type { EnterpriseTicket, RoutingRule } from '../../src/types/ticketing';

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

const iso = () => new Date().toISOString();

function ticketFixture(over: Partial<EnterpriseTicket> = {}): EnterpriseTicket {
  return {
    id: 'INC-1',
    subject: 'Test ticket',
    description: 'd',
    status: 'open',
    priority: 'medium',
    category: 'Infrastructure & Cloud',
    requester: {
      id: 'r1',
      name: 'Req User',
      email: 'r@x.com',
      role: 'requester',
      department: 'IT',
      avatarInitials: 'RU',
      onlineStatus: 'online',
    },
    assigneeId: null,
    assignedTeam: 'Platform SRE',
    environment: 'Production',
    affectedAssetId: 'ASSET-1',
    slaTargetMinutes: 240,
    slaRemainingMinutes: 120,
    tags: [],
    subtasks: [],
    comments: [],
    auditLogs: [],
    resolutionNotes: '',
    createdAt: iso(),
    updatedAt: iso(),
    ...over,
  };
}

async function setConnected(connected: boolean) {
  const { setToken } = await import('../../src/api/client');
  setToken(connected ? 'tok' : null);
}

beforeEach(async () => {
  vi.clearAllMocks();
  // Keep refresh-after-mutation calls harmless.
  vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
  vi.mocked(api.apiFetchMacros).mockResolvedValue([]);
  vi.mocked(api.apiFetchRoutingRules).mockResolvedValue([]);
  vi.mocked(api.apiFetchAgents).mockResolvedValue([]);
  vi.mocked(api.apiFetchUsers).mockResolvedValue([]);
  useTicketStore.setState({
    tickets: [],
    macros: [],
    routingRules: [],
    users: [],
    bulkSelection: [],
    toasts: [],
  });
});

describe('persistence: mutations are database-backed when connected', () => {
  it('createTicket delegates to the API instead of mutating local state', async () => {
    await setConnected(true);
    vi.mocked(api.apiCreateTicket).mockResolvedValue(ticketFixture());
    const returned = useTicketStore
      .getState()
      .createTicket({
        subject: 'New issue',
        description: 'desc',
        requesterName: 'Req User',
        requesterEmail: 'r@x.com',
        category: 'Network & VPN',
        priority: 'high',
        environment: 'Production',
        affectedAssetId: 'ASSET-9',
        tags: ['net'],
      });
    expect(returned).toBe('');
    await vi.waitFor(() =>
      expect(api.apiCreateTicket).toHaveBeenCalledWith(
        expect.objectContaining({ subject: 'New issue', category: 'Network & VPN' }),
      ),
    );
    await vi.waitFor(() => expect(api.apiFetchTickets).toHaveBeenCalled());
    expect(useTicketStore.getState().tickets).toEqual([]);
  });

  it('createTicket keeps local behavior offline', async () => {
    await setConnected(false);
    const id = useTicketStore.getState().createTicket({
      subject: 'Offline issue',
      description: 'desc',
      requesterName: 'Req User',
      requesterEmail: 'r@x.com',
      category: 'Network & VPN',
      priority: 'high',
      environment: 'Production',
      affectedAssetId: 'ASSET-9',
      tags: [],
    });
    expect(id).toMatch(/^INC-/);
    expect(useTicketStore.getState().tickets.some((t) => t.id === id)).toBe(true);
  });

  it('addComment delegates and refreshes from the server', async () => {
    await setConnected(true);
    vi.mocked(api.apiAddComment).mockResolvedValue({} as never);
    useTicketStore.getState().addComment('INC-1', 'hello', true);
    await vi.waitFor(() =>
      expect(api.apiAddComment).toHaveBeenCalledWith('INC-1', 'hello', true),
    );
    await vi.waitFor(() => expect(api.apiFetchTickets).toHaveBeenCalled());
  });

  it('addComment appends locally offline', async () => {
    await setConnected(false);
    useTicketStore.setState({ tickets: [ticketFixture()] });
    useTicketStore.getState().addComment('INC-1', 'local note', false);
    const t = useTicketStore.getState().tickets[0];
    expect(t.comments.some((c) => c.body === 'local note')).toBe(true);
  });

  it('updateTicketField maps affectedAssetId to the API asset field', async () => {
    await setConnected(true);
    vi.mocked(api.apiUpdateTicket).mockResolvedValue(ticketFixture());
    useTicketStore.getState().updateTicketField('INC-1', 'affectedAssetId', 'ASSET-9');
    await vi.waitFor(() =>
      expect(api.apiUpdateTicket).toHaveBeenCalledWith('INC-1', { asset: 'ASSET-9' }),
    );
  });

  it('updateTicketField maps category and environment for the API', async () => {
    await setConnected(true);
    vi.mocked(api.apiUpdateTicket).mockResolvedValue(ticketFixture());
    useTicketStore.getState().updateTicketField('INC-1', 'category', 'Network & VPN');
    useTicketStore.getState().updateTicketField('INC-1', 'environment', 'Staging');
    await vi.waitFor(() =>
      expect(api.apiUpdateTicket).toHaveBeenCalledWith('INC-1', {
        category: 'Network & VPN',
      }),
    );
    await vi.waitFor(() =>
      expect(api.apiUpdateTicket).toHaveBeenCalledWith('INC-1', {
        environment: 'Staging',
      }),
    );
  });

  it('moveTicketStatus persists the computed next status', async () => {
    await setConnected(true);
    useTicketStore.setState({ tickets: [ticketFixture({ status: 'open' })] });
    vi.mocked(api.apiUpdateTicket).mockResolvedValue(ticketFixture());
    useTicketStore.getState().moveTicketStatus('INC-1', 1, []);
    await vi.waitFor(() =>
      expect(api.apiUpdateTicket).toHaveBeenCalledWith('INC-1', {
        status: 'in_progress',
      }),
    );
  });

  it('toggleSubtask sends the inverted completion flag', async () => {
    await setConnected(true);
    useTicketStore.setState({
      tickets: [
        ticketFixture({
          subtasks: [{ id: 'st-1', title: 'task', completed: false, assigneeName: 'A' }],
        }),
      ],
    });
    vi.mocked(api.apiToggleSubtask).mockResolvedValue({} as never);
    useTicketStore.getState().toggleSubtask('INC-1', 'st-1');
    await vi.waitFor(() =>
      expect(api.apiToggleSubtask).toHaveBeenCalledWith('st-1', true),
    );
  });

  it('addTagToTicket persists the merged tag list', async () => {
    await setConnected(true);
    useTicketStore.setState({
      tickets: [ticketFixture({ tags: ['p1'] })],
    });
    vi.mocked(api.apiUpdateTicket).mockResolvedValue(ticketFixture());
    useTicketStore.getState().addTagToTicket('INC-1', 'Net');
    await vi.waitFor(() =>
      expect(api.apiUpdateTicket).toHaveBeenCalledWith('INC-1', {
        tags: ['p1', 'net'],
      }),
    );
  });

  it('upsertMacro creates or updates through the API', async () => {
    await setConnected(true);
    vi.mocked(api.apiCreateMacro).mockResolvedValue({} as never);
    vi.mocked(api.apiUpdateMacro).mockResolvedValue({} as never);
    useTicketStore.getState().upsertMacro({
      id: '',
      title: 'Greeting',
      shortcut: '/hi',
      bodyTemplate: 'Hello {{ticket.id}}',
    });
    await vi.waitFor(() =>
      expect(api.apiCreateMacro).toHaveBeenCalledWith('Greeting', '/hi', 'Hello {{ticket.id}}'),
    );
    useTicketStore.getState().upsertMacro({
      id: 'mac-1',
      title: 'Greeting v2',
      shortcut: '/hi2',
      bodyTemplate: 'Hi',
    });
    await vi.waitFor(() =>
      expect(api.apiUpdateMacro).toHaveBeenCalledWith('mac-1', {
        name: 'Greeting v2',
        shortcut: '/hi2',
        body: 'Hi',
      }),
    );
  });

  it('deleteMacro delegates to the API', async () => {
    await setConnected(true);
    vi.mocked(api.apiDeleteMacro).mockResolvedValue(undefined as never);
    useTicketStore.getState().deleteMacro('mac-1');
    await vi.waitFor(() => expect(api.apiDeleteMacro).toHaveBeenCalledWith('mac-1'));
  });

  it('updateRoutingRule merges with the current rule and persists', async () => {
    await setConnected(true);
    const rule: RoutingRule = {
      id: 'rr-1',
      category: 'Network & VPN',
      team: 'NET',
      assigneeId: null,
      slaTargetMinutes: 90,
    };
    useTicketStore.setState({ routingRules: [rule] });
    vi.mocked(api.apiUpsertRoutingRule).mockResolvedValue({} as never);
    useTicketStore.getState().updateRoutingRule('rr-1', { team: 'NET-2' });
    await vi.waitFor(() =>
      expect(api.apiUpsertRoutingRule).toHaveBeenCalledWith({
        category: 'Network & VPN',
        team: 'NET-2',
        slaMinutes: 90,
        assigneeId: null,
      }),
    );
  });

  it('bulkApplyTag persists tags for every selected ticket', async () => {
    await setConnected(true);
    useTicketStore.setState({
      tickets: [ticketFixture({ id: 'INC-1', tags: [] }), ticketFixture({ id: 'INC-2', tags: ['net'] })],
      bulkSelection: ['INC-1', 'INC-2'],
    });
    vi.mocked(api.apiUpdateTicket).mockResolvedValue(ticketFixture());
    useTicketStore.getState().bulkApplyTag('net');
    await vi.waitFor(() =>
      expect(api.apiUpdateTicket).toHaveBeenCalledTimes(1),
    );
    expect(api.apiUpdateTicket).toHaveBeenCalledWith('INC-1', { tags: ['net'] });
    await vi.waitFor(() => {
      const toast = useTicketStore
        .getState()
        .toasts.find((t) => t.message.includes('applied to 1'));
      expect(toast).toBeDefined();
    });
  });

  it('resolves the server UUID for mutations when the display id differs', async () => {
    await setConnected(true);
    useTicketStore.setState({
      tickets: [ticketFixture({ id: 'INC-4119', serverId: 'srv-uuid-1' })],
    });
    vi.mocked(api.apiUpdateTicket).mockResolvedValue(ticketFixture());
    vi.mocked(api.apiAddComment).mockResolvedValue({} as never);
    useTicketStore.getState().setTicketStatus('INC-4119', 'closed');
    useTicketStore.getState().addComment('INC-4119', 'note', false);
    await vi.waitFor(() =>
      expect(api.apiUpdateTicket).toHaveBeenCalledWith('srv-uuid-1', { status: 'closed' }),
    );
    await vi.waitFor(() =>
      expect(api.apiAddComment).toHaveBeenCalledWith('srv-uuid-1', 'note', false),
    );
  });

  it('falls back to the display id for locally created tickets', async () => {
    await setConnected(true);
    vi.mocked(api.apiUpdateTicket).mockResolvedValue(ticketFixture());
    useTicketStore.getState().updateTicketField('INC-9999', 'subject', 'x');
    await vi.waitFor(() =>
      expect(api.apiUpdateTicket).toHaveBeenCalledWith('INC-9999', { subject: 'x' }),
    );
  });

  it('setTicketStatus delegates and leaves local state untouched', async () => {
    await setConnected(true);
    useTicketStore.setState({ tickets: [ticketFixture({ status: 'open' })] });
    vi.mocked(api.apiUpdateTicket).mockResolvedValue(ticketFixture());
    useTicketStore.getState().setTicketStatus('INC-1', 'closed');
    await vi.waitFor(() =>
      expect(api.apiUpdateTicket).toHaveBeenCalledWith('INC-1', { status: 'closed' }),
    );
    expect(useTicketStore.getState().tickets[0].status).toBe('open');
  });

  it('editComment delegates to the API', async () => {
    await setConnected(true);
    vi.mocked(api.apiEditComment).mockResolvedValue({} as never);
    useTicketStore.getState().editComment('INC-1', 'cm-1', 'edited');
    await vi.waitFor(() =>
      expect(api.apiEditComment).toHaveBeenCalledWith('cm-1', 'edited'),
    );
  });

  it('addSubtask and removeSubtask delegate to the API', async () => {
    await setConnected(true);
    vi.mocked(api.apiAddSubtask).mockResolvedValue({} as never);
    vi.mocked(api.apiRemoveSubtask).mockResolvedValue({} as never);
    useTicketStore.getState().addSubtask('INC-1', 'task');
    useTicketStore.getState().removeSubtask('INC-1', 'st-1');
    await vi.waitFor(() =>
      expect(api.apiAddSubtask).toHaveBeenCalledWith('INC-1', 'task'),
    );
    await vi.waitFor(() => expect(api.apiRemoveSubtask).toHaveBeenCalledWith('st-1'));
  });

  it('removeTagFromTicket persists the filtered tag list', async () => {
    await setConnected(true);
    useTicketStore.setState({
      tickets: [ticketFixture({ tags: ['net', 'p1'] })],
    });
    vi.mocked(api.apiUpdateTicket).mockResolvedValue(ticketFixture());
    useTicketStore.getState().removeTagFromTicket('INC-1', 'net');
    await vi.waitFor(() =>
      expect(api.apiUpdateTicket).toHaveBeenCalledWith('INC-1', { tags: ['p1'] }),
    );
  });

  it('bulkAddNote adds an internal note for every selected ticket', async () => {
    await setConnected(true);
    useTicketStore.setState({
      tickets: [ticketFixture({ id: 'INC-1' }), ticketFixture({ id: 'INC-2' })],
      bulkSelection: ['INC-1', 'INC-2'],
    });
    vi.mocked(api.apiAddComment).mockResolvedValue({} as never);
    useTicketStore.getState().bulkAddNote('bulk update');
    await vi.waitFor(() =>
      expect(api.apiAddComment).toHaveBeenCalledTimes(2),
    );
    expect(api.apiAddComment).toHaveBeenCalledWith('INC-1', 'bulk update', true);
  });

  it('quickCreateTicket creates through the API then sets the status', async () => {
    await setConnected(true);
    vi.mocked(api.apiCreateTicket).mockResolvedValue(ticketFixture({ id: 'INC-7' }));
    vi.mocked(api.apiUpdateTicket).mockResolvedValue(ticketFixture());
    useTicketStore.getState().quickCreateTicket('Kanban card', 'in_progress');
    await vi.waitFor(() =>
      expect(api.apiCreateTicket).toHaveBeenCalledWith(
        expect.objectContaining({ subject: 'Kanban card' }),
      ),
    );
    await vi.waitFor(() =>
      expect(api.apiUpdateTicket).toHaveBeenCalledWith('INC-7', { status: 'in_progress' }),
    );
  });

  it('apiUpdateTicketField maps assignedTeam and slaRemainingMinutes', async () => {
    await setConnected(true);
    vi.mocked(api.apiUpdateTicket).mockResolvedValue(ticketFixture());
    await useTicketStore.getState().apiUpdateTicketField('INC-1', 'assignedTeam', 'NET-2');
    await useTicketStore
      .getState()
      .apiUpdateTicketField('INC-1', 'slaRemainingMinutes', 45);
    expect(api.apiUpdateTicket).toHaveBeenCalledWith('INC-1', { assignedTeam: 'NET-2' });
    expect(api.apiUpdateTicket).toHaveBeenCalledWith('INC-1', { slaRemainingMinutes: 45 });
  });

  it('surfaces non-Error API failures as generic error toasts', async () => {
    await setConnected(true);
    vi.mocked(api.apiCreateTicket).mockRejectedValue('string failure');
    useTicketStore.getState().createTicket({
      subject: 'Failing issue',
      description: 'desc',
      requesterName: 'Req User',
      requesterEmail: 'r@x.com',
      category: 'Network & VPN',
      priority: 'high',
      environment: 'Production',
      affectedAssetId: 'ASSET-9',
      tags: [],
    });
    await vi.waitFor(() => {
      const toast = useTicketStore
        .getState()
        .toasts.find((t) => t.tone === 'error' && t.message.includes('unknown error'));
      expect(toast).toBeDefined();
    });
  });

  it('surfaces API failures as error toasts', async () => {
    await setConnected(true);
    vi.mocked(api.apiCreateTicket).mockRejectedValue(new Error('boom'));
    useTicketStore.getState().createTicket({
      subject: 'Failing issue',
      description: 'desc',
      requesterName: 'Req User',
      requesterEmail: 'r@x.com',
      category: 'Network & VPN',
      priority: 'high',
      environment: 'Production',
      affectedAssetId: 'ASSET-9',
      tags: [],
    });
    await vi.waitFor(() => {
      const toast = useTicketStore
        .getState()
        .toasts.find((t) => t.tone === 'error' && t.message.includes('boom'));
      expect(toast).toBeDefined();
    });
  });
});

describe('user management (v2 #10)', () => {
  const managedUser = {
    id: 'u1',
    email: 'u@x.com',
    username: 'jt0191340',
    name: 'U',
    title: 'Eng',
    base: 'JTY' as const,
    role: 'agent' as const,
    active: true,
    createdAt: iso(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    vi.mocked(api.apiFetchMacros).mockResolvedValue([]);
    vi.mocked(api.apiFetchRoutingRules).mockResolvedValue([]);
    vi.mocked(api.apiFetchAgents).mockResolvedValue([]);
    vi.mocked(api.apiFetchUsers).mockResolvedValue([]);
    vi.mocked(api.apiChangeMyPassword).mockResolvedValue(true);
    useTicketStore.setState({ tickets: [], users: [], toasts: [] });
  });

  async function setConnected(connected: boolean) {
    const { setToken } = await import('../../src/api/client');
    setToken(connected ? 'tok' : null);
  }

  it('refreshUsers replaces the users list', async () => {
    await setConnected(true);
    vi.mocked(api.apiFetchUsers).mockResolvedValue([managedUser]);
    await useTicketStore.getState().refreshUsers();
    expect(useTicketStore.getState().users).toEqual([managedUser]);
  });

  it('refreshUsers is a no-op when disconnected', async () => {
    await setConnected(false);
    await useTicketStore.getState().refreshUsers();
    expect(api.apiFetchUsers).not.toHaveBeenCalled();
  });

  it('createUser delegates to the API and refreshes the list', async () => {
    await setConnected(true);
    vi.mocked(api.apiCreateUser).mockResolvedValue(managedUser);
    await useTicketStore.getState().createUser({
      email: 'u@x.com',
      name: 'U',
      password: 'password123',
    });
    expect(api.apiCreateUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'u@x.com', password: 'password123' }),
    );
    expect(api.apiFetchUsers).toHaveBeenCalled();
  });

  it('updateUser delegates with the patch and refreshes', async () => {
    await setConnected(true);
    vi.mocked(api.apiUpdateUser).mockResolvedValue(managedUser);
    await useTicketStore.getState().updateUser('u1', { active: false });
    expect(api.apiUpdateUser).toHaveBeenCalledWith('u1', { active: false });
    expect(api.apiFetchUsers).toHaveBeenCalled();
  });

  it('deleteUser delegates and refreshes', async () => {
    await setConnected(true);
    vi.mocked(api.apiDeleteUser).mockResolvedValue(true);
    await useTicketStore.getState().deleteUser('u1');
    expect(api.apiDeleteUser).toHaveBeenCalledWith('u1');
    expect(api.apiFetchUsers).toHaveBeenCalled();
  });

  it('user mutations throw when disconnected', async () => {
    await setConnected(false);
    await expect(
      useTicketStore.getState().createUser({ email: 'u@x.com', name: 'U', password: 'password123' }),
    ).rejects.toThrow(/API connection/);
    await expect(useTicketStore.getState().updateUser('u1', {})).rejects.toThrow(/API connection/);
    await expect(useTicketStore.getState().deleteUser('u1')).rejects.toThrow(/API connection/);
  });

  it('failed user mutations surface error toasts', async () => {
    await setConnected(true);
    vi.mocked(api.apiCreateUser).mockRejectedValue(new Error('Email already registered'));
    await expect(
      useTicketStore.getState().createUser({ email: 'u@x.com', name: 'U', password: 'password123' }),
    ).rejects.toThrow('Email already registered');
    vi.mocked(api.apiUpdateUser).mockRejectedValue(new Error('Username already taken'));
    await expect(useTicketStore.getState().updateUser('u1', { username: 'x' })).rejects.toThrow();
    vi.mocked(api.apiDeleteUser).mockRejectedValue(new Error('related records'));
    await expect(useTicketStore.getState().deleteUser('u1')).rejects.toThrow();
    const errors = useTicketStore
      .getState()
      .toasts.filter((t) => t.tone === 'error');
    expect(errors.map((t) => t.message)).toEqual([
      'Create user failed: Email already registered',
      'Update user failed: Username already taken',
      'Delete user failed: related records',
    ]);
  });
});

describe('profile (v2 #11)', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    vi.mocked(api.apiFetchMacros).mockResolvedValue([]);
    vi.mocked(api.apiFetchRoutingRules).mockResolvedValue([]);
    vi.mocked(api.apiFetchAgents).mockResolvedValue([]);
    vi.mocked(api.apiFetchUsers).mockResolvedValue([]);
    vi.mocked(api.apiChangeMyPassword).mockResolvedValue(true);
    useTicketStore.setState({ tickets: [], users: [], toasts: [] });
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
  });

  it('changeMyPassword delegates and shows a success toast', async () => {
    await useTicketStore.getState().changeMyPassword('old', 'newPass123');
    expect(api.apiChangeMyPassword).toHaveBeenCalledWith('old', 'newPass123');
    const success = useTicketStore.getState().toasts.filter((t) => t.tone === 'success');
    expect(success.map((t) => t.message)).toEqual(['Password changed']);
  });

  it('changeMyPassword surfaces an error toast and rethrows', async () => {
    vi.mocked(api.apiChangeMyPassword).mockRejectedValue(new Error('Current password is incorrect'));
    await expect(useTicketStore.getState().changeMyPassword('wrong', 'newPass123')).rejects.toThrow(
      'Current password is incorrect',
    );
    const errors = useTicketStore.getState().toasts.filter((t) => t.tone === 'error');
    expect(errors.map((t) => t.message)).toEqual([
      'Password change failed: Current password is incorrect',
    ]);
  });

  it('changeMyPassword throws when disconnected', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken(null);
    await expect(useTicketStore.getState().changeMyPassword('old', 'newPass123')).rejects.toThrow(
      /API connection/,
    );
    expect(api.apiChangeMyPassword).not.toHaveBeenCalled();
  });
});

describe('email notifications (v2 #9)', () => {
  const smtpFixture = {
    host: 'smtp.acmecorp.com',
    port: 587,
    secure: false,
    user: 'alerts',
    hasPassword: false,
    fromEmail: 'itsm@acmecorp.com',
    fromName: 'ITSM',
  };
  const templateFixture = {
    id: 'tpl-1',
    eventKey: 'TICKET_CREATED',
    name: 'Ticket created confirmation',
    subject: '[{{ticketNumber}}] received',
    body: 'Hello {{recipientName}}',
    enabled: true,
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    vi.mocked(api.apiFetchMacros).mockResolvedValue([]);
    vi.mocked(api.apiFetchRoutingRules).mockResolvedValue([]);
    vi.mocked(api.apiFetchAgents).mockResolvedValue([]);
    vi.mocked(api.apiFetchUsers).mockResolvedValue([]);
    useTicketStore.setState({
      tickets: [],
      smtpSettings: null,
      emailTemplates: [],
      emailOutbox: [],
      toasts: [],
    });
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
  });

  it('refreshEmailSettings loads SMTP settings and templates', async () => {
    vi.mocked(api.apiFetchSmtpSettings).mockResolvedValue(smtpFixture);
    vi.mocked(api.apiFetchEmailTemplates).mockResolvedValue([templateFixture]);
    await useTicketStore.getState().refreshEmailSettings();
    expect(useTicketStore.getState().smtpSettings).toEqual(smtpFixture);
    expect(useTicketStore.getState().emailTemplates).toEqual([templateFixture]);
  });

  it('refreshEmailSettings is a no-op when disconnected', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken(null);
    await useTicketStore.getState().refreshEmailSettings();
    expect(api.apiFetchSmtpSettings).not.toHaveBeenCalled();
  });

  it('saveSmtpSettings stores the result and toasts', async () => {
    vi.mocked(api.apiUpdateSmtpSettings).mockResolvedValue({ ...smtpFixture, host: 'new.smtp' });
    await useTicketStore.getState().saveSmtpSettings({ host: 'new.smtp' });
    expect(api.apiUpdateSmtpSettings).toHaveBeenCalledWith({ host: 'new.smtp' });
    expect(useTicketStore.getState().smtpSettings?.host).toBe('new.smtp');
    expect(useTicketStore.getState().toasts.map((t) => t.message)).toContain('SMTP settings saved');
  });

  it('saveSmtpSettings throws when disconnected', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken(null);
    await expect(useTicketStore.getState().saveSmtpSettings({ host: 'x' })).rejects.toThrow(
      /API connection/,
    );
  });

  it('saveEmailTemplate updates the template in place', async () => {
    vi.mocked(api.apiFetchEmailTemplates).mockResolvedValue([templateFixture]);
    await useTicketStore.getState().refreshEmailSettings();
    vi.mocked(api.apiUpdateEmailTemplate).mockResolvedValue({
      ...templateFixture,
      subject: 'updated subject',
    });
    await useTicketStore.getState().saveEmailTemplate('tpl-1', { subject: 'updated subject' });
    expect(useTicketStore.getState().emailTemplates[0].subject).toBe('updated subject');
    expect(useTicketStore.getState().toasts.map((t) => t.message)).toContain('Template saved');
  });

  it('saveEmailTemplate throws when disconnected', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken(null);
    await expect(
      useTicketStore.getState().saveEmailTemplate('tpl-1', { subject: 'x' }),
    ).rejects.toThrow(/API connection/);
  });

  it('refreshEmailOutbox loads the outbox', async () => {
    vi.mocked(api.apiFetchEmailOutbox).mockResolvedValue([]);
    await useTicketStore.getState().refreshEmailOutbox();
    expect(api.apiFetchEmailOutbox).toHaveBeenCalled();
    expect(useTicketStore.getState().emailOutbox).toEqual([]);
  });

  it('logout wipes email settings, templates and outbox', async () => {
    useTicketStore.setState({
      smtpSettings: smtpFixture,
      emailTemplates: [templateFixture],
      emailOutbox: [],
    });
    useTicketStore.getState().logout();
    const s = useTicketStore.getState();
    expect(s.smtpSettings).toBeNull();
    expect(s.emailTemplates).toEqual([]);
    expect(s.emailOutbox).toEqual([]);
  });
});

describe('settings page permissions (v2 #16)', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    vi.mocked(api.apiFetchMacros).mockResolvedValue([]);
    vi.mocked(api.apiFetchRoutingRules).mockResolvedValue([]);
    vi.mocked(api.apiFetchAgents).mockResolvedValue([]);
    vi.mocked(api.apiFetchUsers).mockResolvedValue([]);
    useTicketStore.setState({
      tickets: [],
      permissionKeys: [],
      roleGrants: [],
      userGrantOverview: [],
      toasts: [],
    });
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
  });

  it('refreshPermissions loads keys, role grants and user overview', async () => {
    vi.mocked(api.apiFetchPermissionKeys).mockResolvedValue(['ticket.read', 'macro.read']);
    vi.mocked(api.apiFetchRoleGrants).mockResolvedValue([{ role: 'ADMIN', keys: ['ticket.read'] }]);
    vi.mocked(api.apiFetchUserGrantOverview).mockResolvedValue([
      { id: 'u1', name: 'Ana', email: 'a@x.com', role: 'AGENT', active: true, grants: ['macro.read'] },
    ]);
    await useTicketStore.getState().refreshPermissions();
    const s = useTicketStore.getState();
    expect(s.permissionKeys).toEqual(['ticket.read', 'macro.read']);
    expect(s.roleGrants).toHaveLength(1);
    expect(s.userGrantOverview[0].grants).toEqual(['macro.read']);
  });

  it('refreshPermissions is a no-op when disconnected', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken(null);
    await useTicketStore.getState().refreshPermissions();
    expect(api.apiFetchPermissionKeys).not.toHaveBeenCalled();
  });

  it('grantPermission delegates, refreshes and toasts', async () => {
    vi.mocked(api.apiGrantPermission).mockResolvedValue(true);
    vi.mocked(api.apiFetchPermissionKeys).mockResolvedValue([]);
    vi.mocked(api.apiFetchRoleGrants).mockResolvedValue([]);
    vi.mocked(api.apiFetchUserGrantOverview).mockResolvedValue([]);
    await useTicketStore.getState().grantPermission('u1', 'email.outboxRead');
    expect(api.apiGrantPermission).toHaveBeenCalledWith('u1', 'email.outboxRead');
    expect(useTicketStore.getState().toasts.map((t) => t.message)).toContain('Granted email.outboxRead');
  });

  it('grantPermission throws when disconnected', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken(null);
    await expect(
      useTicketStore.getState().grantPermission('u1', 'email.outboxRead'),
    ).rejects.toThrow(/API connection/);
  });

  it('revokePermission surfaces errors as toasts and rethrows', async () => {
    vi.mocked(api.apiRevokePermission).mockRejectedValue(new Error('forbidden'));
    await expect(
      useTicketStore.getState().revokePermission('u1', 'ticket.delete'),
    ).rejects.toThrow('forbidden');
    expect(useTicketStore.getState().toasts.map((t) => t.message)).toContain(
      'Revoke failed: forbidden',
    );
  });

  it('logout wipes permission overview state', async () => {
    useTicketStore.setState({
      permissionKeys: ['ticket.read'],
      roleGrants: [{ role: 'ADMIN', keys: ['ticket.read'] }],
      userGrantOverview: [
        { id: 'u1', name: 'Ana', email: 'a@x.com', role: 'AGENT', active: true, grants: [] },
      ],
    });
    useTicketStore.getState().logout();
    const s = useTicketStore.getState();
    expect(s.permissionKeys).toEqual([]);
    expect(s.roleGrants).toEqual([]);
    expect(s.userGrantOverview).toEqual([]);
  });
});

describe('analytics dashboard (v2 #15b)', () => {
  const analyticsFixture = {
    total: 10,
    open: 3,
    inProgress: 2,
    resolved: 3,
    closed: 2,
    slaMet: 4,
    slaBreached: 1,
    byStatus: [{ key: 'OPEN', count: 3 }],
    byPriority: [{ key: 'HIGH', count: 5 }],
    byCategory: [{ key: 'NETWORK_VPN', count: 4 }],
    trend: [{ day: '2026-12-08', created: 3, resolved: 1 }],
    agentWorkload: [{ agentId: 'a1', name: 'Kenji', open: 2, resolvedOrClosed: 1 }],
    resolution: { averageMinutes: 60, medianMinutes: 55, fastestMinutes: 20, slowestMinutes: 120, samples: 5 },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
    vi.mocked(api.apiFetchMacros).mockResolvedValue([]);
    vi.mocked(api.apiFetchRoutingRules).mockResolvedValue([]);
    vi.mocked(api.apiFetchAgents).mockResolvedValue([]);
    vi.mocked(api.apiFetchUsers).mockResolvedValue([]);
    useTicketStore.setState({ tickets: [], analytics: null, analyticsLoading: false, toasts: [] });
    const { setToken } = await import('../../src/api/client');
    setToken('tok');
  });

  it('refreshAnalytics loads the summary and clears the loading flag', async () => {
    vi.mocked(api.apiFetchAnalytics).mockResolvedValue(analyticsFixture);
    await useTicketStore.getState().refreshAnalytics(30);
    expect(api.apiFetchAnalytics).toHaveBeenCalledWith(30);
    const s = useTicketStore.getState();
    expect(s.analytics).toEqual(analyticsFixture);
    expect(s.analyticsLoading).toBe(false);
  });

  it('refreshAnalytics sets loading true while in flight', async () => {
    let resolveFn: (v: typeof analyticsFixture) => void = () => {};
    vi.mocked(api.apiFetchAnalytics).mockReturnValue(new Promise((res) => { resolveFn = res; }));
    const promise = useTicketStore.getState().refreshAnalytics();
    expect(useTicketStore.getState().analyticsLoading).toBe(true);
    resolveFn(analyticsFixture);
    await promise;
    expect(useTicketStore.getState().analyticsLoading).toBe(false);
  });

  it('refreshAnalytics is a no-op when disconnected', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken(null);
    await useTicketStore.getState().refreshAnalytics();
    expect(api.apiFetchAnalytics).not.toHaveBeenCalled();
  });

  it('refreshAnalytics surfaces failures as toasts', async () => {
    vi.mocked(api.apiFetchAnalytics).mockRejectedValue(new Error('boom'));
    await useTicketStore.getState().refreshAnalytics();
    expect(useTicketStore.getState().toasts.map((t) => t.message)).toContain('Analytics load failed: boom');
    expect(useTicketStore.getState().analyticsLoading).toBe(false);
  });

  it('logout wipes analytics state', async () => {
    useTicketStore.setState({ analytics: analyticsFixture });
    useTicketStore.getState().logout();
    const s = useTicketStore.getState();
    expect(s.analytics).toBeNull();
    expect(s.analyticsLoading).toBe(false);
  });

  it('drops out-of-order responses so the latest range wins', async () => {
    let resolveSlow: (v: typeof analyticsFixture) => void = () => {};
    let resolveFast: (v: typeof analyticsFixture) => void = () => {};
    vi.mocked(api.apiFetchAnalytics)
      .mockImplementationOnce(() => new Promise((res) => { resolveSlow = res; }))
      .mockImplementationOnce(() => new Promise((res) => { resolveFast = res; }));

    // 7-day request first, then a 90-day request that resolves first.
    const slow = useTicketStore.getState().refreshAnalytics(7);
    const fast = useTicketStore.getState().refreshAnalytics(90);

    resolveFast({ ...analyticsFixture, total: 90 });
    await fast;
    resolveSlow({ ...analyticsFixture, total: 7 });
    await slow;

    // The stale 7-day response must not overwrite the newer 90-day data.
    expect(useTicketStore.getState().analytics?.total).toBe(90);
  });
});

describe('system settings (V5-18)', () => {
  it('saveSlaHorizon persists via the API, updates state and toasts', async () => {
    await setConnected(true);
    vi.mocked(api.apiUpdateSystemSettings).mockResolvedValue({ slaAtRiskThresholdMinutes: 45 });
    useTicketStore.setState({ toasts: [] });
    await useTicketStore.getState().saveSlaHorizon(45);
    expect(api.apiUpdateSystemSettings).toHaveBeenCalledWith(45);
    expect(useTicketStore.getState().slaAtRiskThresholdMinutes).toBe(45);
    expect(useTicketStore.getState().toasts.map((t) => t.message)).toContain(
      'SLA at-risk horizon saved',
    );
  });

  it('saveSlaHorizon surfaces API errors as error toasts', async () => {
    await setConnected(true);
    useTicketStore.setState({ toasts: [] });
    vi.mocked(api.apiUpdateSystemSettings).mockRejectedValue(new Error('forbidden'));
    await useTicketStore.getState().saveSlaHorizon(45);
    expect(useTicketStore.getState().toasts.map((t) => t.message)).toContain(
      'Save SLA horizon failed: forbidden',
    );
  });

  it('saveSlaHorizon does not call the API when disconnected', async () => {
    await setConnected(false);
    await useTicketStore.getState().saveSlaHorizon(60);
    expect(api.apiUpdateSystemSettings).not.toHaveBeenCalled();
    expect(useTicketStore.getState().slaAtRiskThresholdMinutes).toBe(60);
  });

  it('refreshSystemSettings adopts the server value', async () => {
    vi.mocked(api.apiFetchSystemSettings).mockResolvedValue({ slaAtRiskThresholdMinutes: 15 });
    await useTicketStore.getState().refreshSystemSettings();
    expect(useTicketStore.getState().slaAtRiskThresholdMinutes).toBe(15);
  });

  it('refreshSystemSettings keeps the current value when the fetch fails', async () => {
    useTicketStore.setState({ slaAtRiskThresholdMinutes: 20, toasts: [] });
    vi.mocked(api.apiFetchSystemSettings).mockRejectedValue(new Error('down'));
    await useTicketStore.getState().refreshSystemSettings();
    expect(useTicketStore.getState().slaAtRiskThresholdMinutes).toBe(20);
    expect(useTicketStore.getState().toasts).toHaveLength(0);
  });

  it('logout resets the horizon to the default', async () => {
    useTicketStore.setState({ slaAtRiskThresholdMinutes: 45 });
    useTicketStore.getState().logout();
    expect(useTicketStore.getState().slaAtRiskThresholdMinutes).toBe(30);
  });
});