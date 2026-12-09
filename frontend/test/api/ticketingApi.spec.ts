import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as api from '../../src/api/modules';

const queryMock = vi.fn();
const mutateMock = vi.fn();

vi.mock('../../src/api/client', () => ({
  apolloClient: {
    query: (...args: unknown[]) => queryMock(...args),
    mutate: (...args: unknown[]) => mutateMock(...args),
  },
  setToken: vi.fn(),
  getToken: vi.fn(() => null),
}));

const gqlUser = {
  id: 'u1',
  name: 'U',
  email: 'u@x.com',
  role: 'AGENT',
  title: 'Eng',
  permissions: ['ticket.read', 'routing.read'],
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ticketingApi', () => {
  describe('auth', () => {
    it('apiLogin stores the token and maps the user', async () => {
      mutateMock.mockResolvedValue({
        data: { login: { accessToken: 'tok', user: gqlUser } },
      });
      const user = await api.apiLogin('au0000001', 'pw');
      expect(user.id).toBe('u1');
      expect(mutateMock).toHaveBeenCalledOnce();
      const { setToken } = await import('../../src/api/client');
      expect(setToken).toHaveBeenCalledWith('tok');
    });

    it('apiLogout clears the token', async () => {
      api.apiLogout();
      const { setToken } = await import('../../src/api/client');
      expect(setToken).toHaveBeenCalledWith(null);
    });

    it('apiMe maps the current user', async () => {
      queryMock.mockResolvedValue({ data: { me: gqlUser } });
      const user = await api.apiMe();
      expect(user?.name).toBe('U');
      // Effective permissions pass through unmapped: the UI gates on them
      // exactly as the server computed them.
      expect(user?.permissions).toEqual(['ticket.read', 'routing.read']);
    });

    it('apiMe returns null when unauthenticated', async () => {
      queryMock.mockResolvedValue({ data: { me: null } });
      await expect(api.apiMe()).resolves.toBeNull();
    });
  });

  describe('tickets', () => {
    it('apiFetchTickets maps results', async () => {
      queryMock.mockResolvedValue({ data: { tickets: [] } });
      await expect(api.apiFetchTickets()).resolves.toEqual([]);
    });

    it('apiCreateTicket sends mapped enums', async () => {
      mutateMock.mockResolvedValue({ data: { createTicket: {} } });
      await api.apiCreateTicket({
        subject: 'S',
        description: 'D',
        category: 'Network & VPN',
        priority: 'high',
        environment: 'Production',
        asset: 'A1',
        tags: ['x'],
      });
      const vars = mutateMock.mock.calls[0][0].variables;
      expect(vars.input.category).toBe('NETWORK_VPN');
      expect(vars.input.priority).toBe('HIGH');
      expect(vars.input.environment).toBe('PRODUCTION');
    });

    it('apiCreateTicket defaults tags to an empty list', async () => {
      mutateMock.mockResolvedValue({ data: { createTicket: {} } });
      await api.apiCreateTicket({
        subject: 'S',
        description: 'D',
        category: 'Network & VPN',
        priority: 'low',
        environment: 'Staging',
      });
      const vars = mutateMock.mock.calls[0][0].variables;
      expect(vars.input.tags).toEqual([]);
    });

    it('apiUpdateTicket only sends provided fields', async () => {
      mutateMock.mockResolvedValue({ data: { updateTicket: {} } });
      await api.apiUpdateTicket('srv-1', {
        status: 'closed',
        subject: 'New',
        priority: 'low',
        assigneeId: null,
        assignedTeam: 'NET',
        description: 'd2',
        resolutionNotes: 'done',
        tags: ['t'],
        slaRemainingMinutes: 5,
      });
      const vars = mutateMock.mock.calls[0][0].variables;
      expect(vars.input).toEqual({
        status: 'CLOSED',
        subject: 'New',
        priority: 'LOW',
        assigneeId: null,
        assignedTeam: 'NET',
        description: 'd2',
        resolutionNotes: 'done',
        tags: ['t'],
        slaRemainingMinutes: 5,
      });
    });

    it('apiUpdateTicket maps category, environment, and asset fields', async () => {
      mutateMock.mockResolvedValue({ data: { updateTicket: {} } });
      await api.apiUpdateTicket('srv-1', {
        category: 'Network & VPN',
        environment: 'Production',
        asset: 'A9',
      });
      const vars = mutateMock.mock.calls[0][0].variables;
      expect(vars.input).toEqual({
        category: 'NETWORK_VPN',
        environment: 'PRODUCTION',
        asset: 'A9',
      });
    });

    it('apiBulkUpdateTickets maps enums', async () => {
      mutateMock.mockResolvedValue({ data: { bulkUpdateTickets: true } });
      await api.apiBulkUpdateTickets(['a', 'b'], { status: 'resolved' });
      const vars = mutateMock.mock.calls[0][0].variables;
      expect(vars.ids).toEqual(['a', 'b']);
      expect(vars.input.status).toBe('RESOLVED');
    });

    it('apiBulkUpdateTickets sends only the priority when status is absent', async () => {
      mutateMock.mockResolvedValue({ data: { bulkUpdateTickets: true } });
      await api.apiBulkUpdateTickets(['a'], { priority: 'high' });
      const vars = mutateMock.mock.calls[0][0].variables;
      expect(vars.input).toEqual({ priority: 'HIGH' });
    });
  });

  describe('comments and subtasks', () => {
    it('apiAddComment maps visibility', async () => {
      mutateMock.mockResolvedValue({ data: {} });
      await api.apiAddComment('srv-1', 'body', true);
      expect(mutateMock.mock.calls[0][0].variables.visibility).toBe('INTERNAL');
      await api.apiAddComment('srv-1', 'body', false);
      expect(mutateMock.mock.calls[1][0].variables.visibility).toBe('PUBLIC');
    });

    it('apiEditComment delegates', async () => {
      mutateMock.mockResolvedValue({ data: {} });
      await api.apiEditComment('c1', 'new');
      expect(mutateMock).toHaveBeenCalledOnce();
    });

    it('subtask operations delegate', async () => {
      mutateMock.mockResolvedValue({ data: {} });
      await api.apiAddSubtask('srv-1', 'task');
      await api.apiToggleSubtask('s1', true);
      await api.apiRemoveSubtask('s1');
      expect(mutateMock).toHaveBeenCalledTimes(3);
    });
  });

  describe('macros', () => {
    it('apiFetchMacros maps results', async () => {
      queryMock.mockResolvedValue({
        data: { macros: [{ id: 'm1', name: 'N', shortcut: '/n', body: 'B' }] },
      });
      const macros = await api.apiFetchMacros();
      expect(macros[0].title).toBe('N');
    });

    it('macro mutations delegate', async () => {
      mutateMock.mockResolvedValue({ data: {} });
      await api.apiCreateMacro('N', '/n', 'B');
      await api.apiUpdateMacro('m1', { body: 'B2' });
      await api.apiDeleteMacro('m1');
      expect(mutateMock).toHaveBeenCalledTimes(3);
    });
  });

  describe('routing and agents', () => {
    it('apiFetchRoutingRules maps results', async () => {
      queryMock.mockResolvedValue({ data: { routingRules: [] } });
      await expect(api.apiFetchRoutingRules()).resolves.toEqual([]);
    });

    it('apiUpsertRoutingRule maps category', async () => {
      mutateMock.mockResolvedValue({ data: {} });
      await api.apiUpsertRoutingRule({
        category: 'Identity & IAM',
        team: 'IAM',
        slaMinutes: 45,
      });
      const vars = mutateMock.mock.calls[0][0].variables;
      expect(vars.category).toBe('IDENTITY_IAM');
      expect(vars.assigneeId).toBeNull();
    });

    it('apiFetchAgents maps users', async () => {
      queryMock.mockResolvedValue({ data: { agents: [gqlUser] } });
      const agents = await api.apiFetchAgents();
      expect(agents[0].role).toBe('agent');
    });
  });

  describe('user management', () => {
    const gqlManaged = {
      id: 'u1',
      email: 'u@x.com',
      username: 'jt0191340',
      name: 'U',
      title: 'Eng',
      base: 'CCTY',
      role: 'AGENT',
      active: true,
      createdAt: '2026-12-07T00:00:00.000Z',
    };

    it('apiFetchUsers maps managed users', async () => {
      queryMock.mockResolvedValue({ data: { users: [gqlManaged] } });
      const users = await api.apiFetchUsers();
      expect(users[0].base).toBe('CCTY');
      expect(users[0].role).toBe('agent');
      expect(users[0].username).toBe('jt0191340');
    });

    it('apiCreateUser sends the input with GQL enums and defaults', async () => {
      mutateMock.mockResolvedValue({ data: { createUser: gqlManaged } });
      await api.apiCreateUser({ email: 'u@x.com', name: 'U', password: 'password123', role: 'agent' });
      const vars = mutateMock.mock.calls[0][0].variables;
      expect(vars.input.role).toBe('AGENT');
      expect(vars.input.base).toBe('JTY');
      expect(vars.input.username).toBeNull();
      expect(vars.input.title).toBeNull();
    });

    it('apiUpdateUser only sends provided fields', async () => {
      mutateMock.mockResolvedValue({ data: { updateUser: gqlManaged } });
      await api.apiUpdateUser('u1', { active: false });
      const vars = mutateMock.mock.calls[0][0].variables;
      expect(vars.input).toEqual({ id: 'u1', active: false });
    });

    it('apiUpdateUser maps role changes to GQL enums', async () => {
      mutateMock.mockResolvedValue({ data: { updateUser: gqlManaged } });
      await api.apiUpdateUser('u1', { role: 'admin', base: 'KKTY' });
      const vars = mutateMock.mock.calls[0][0].variables;
      expect(vars.input.role).toBe('ADMIN');
      expect(vars.input.base).toBe('KKTY');
    });

    it('apiDeleteUser delegates', async () => {
      mutateMock.mockResolvedValue({ data: { deleteUser: true } });
      await expect(api.apiDeleteUser('u1')).resolves.toBe(true);
    });
  });

  describe('profile', () => {
    it('apiChangeMyPassword sends current and new passwords', async () => {
      mutateMock.mockResolvedValue({ data: { changeMyPassword: true } });
      await expect(api.apiChangeMyPassword('old', 'newPass123')).resolves.toBe(true);
      expect(mutateMock.mock.calls[0][0].variables).toEqual({
        currentPassword: 'old',
        newPassword: 'newPass123',
      });
    });
  });

  describe('email notifications (v2 #9)', () => {
    it('apiFetchSmtpSettings returns server settings', async () => {
      const smtp = { host: 'smtp.x.com', port: 587, secure: false, user: 'u', hasPassword: true, fromEmail: 'a@b.c', fromName: 'ITSM' };
      queryMock.mockResolvedValue({ data: { smtpSettings: smtp } });
      await expect(api.apiFetchSmtpSettings()).resolves.toEqual(smtp);
    });

    it('apiUpdateSmtpSettings sends all provided fields', async () => {
      const smtp = { host: 'smtp.x.com', port: 465, secure: true, user: 'u', hasPassword: true, fromEmail: 'a@b.c', fromName: 'ITSM' };
      mutateMock.mockResolvedValue({ data: { updateSmtpSettings: smtp } });
      const result = await api.apiUpdateSmtpSettings({ host: 'smtp.x.com', port: 465, secure: true, password: 'pw' });
      expect(result.host).toBe('smtp.x.com');
      const vars = mutateMock.mock.calls[0][0].variables;
      expect(vars.password).toBe('pw');
      expect(vars.port).toBe(465);
    });

    it('apiFetchEmailTemplates returns templates', async () => {
      queryMock.mockResolvedValue({ data: { emailTemplates: [] } });
      await expect(api.apiFetchEmailTemplates()).resolves.toEqual([]);
    });

    it('apiUpdateEmailTemplate sends only provided patch fields', async () => {
      mutateMock.mockResolvedValue({ data: { updateEmailTemplate: { id: 't1' } } });
      await api.apiUpdateEmailTemplate('t1', { enabled: false });
      expect(mutateMock.mock.calls[0][0].variables).toEqual({ id: 't1', enabled: false });
    });

    it('apiFetchEmailOutbox passes the limit', async () => {
      queryMock.mockResolvedValue({ data: { emailOutbox: [] } });
      await api.apiFetchEmailOutbox(10);
      expect(queryMock.mock.calls[0][0].variables).toEqual({ limit: 10 });
    });
  });

  describe('permissions overview (v2 #16)', () => {
    it('apiFetchPermissionKeys maps to plain keys', async () => {
      queryMock.mockResolvedValue({ data: { permissions: [{ key: 'ticket.read' }, { key: 'macro.manage' }] } });
      await expect(api.apiFetchPermissionKeys()).resolves.toEqual(['ticket.read', 'macro.manage']);
    });

    it('apiFetchRoleGrants returns role entries', async () => {
      queryMock.mockResolvedValue({ data: { roleGrants: [{ role: 'ADMIN', keys: ['ticket.read'] }] } });
      await expect(api.apiFetchRoleGrants()).resolves.toEqual([{ role: 'ADMIN', keys: ['ticket.read'] }]);
    });

    it('apiFetchUserGrantOverview returns user rows', async () => {
      queryMock.mockResolvedValue({ data: { userGrantOverview: [] } });
      await expect(api.apiFetchUserGrantOverview()).resolves.toEqual([]);
    });

    it('apiGrantPermission and apiRevokePermission send userId + key', async () => {
      mutateMock.mockResolvedValue({ data: { grantPermission: true, revokePermission: true } });
      await expect(api.apiGrantPermission('u1', 'email.outboxRead')).resolves.toBe(true);
      expect(mutateMock.mock.calls[0][0].variables).toEqual({ userId: 'u1', permissionKey: 'email.outboxRead' });
      await expect(api.apiRevokePermission('u1', 'email.outboxRead')).resolves.toBe(true);
      expect(mutateMock.mock.calls[1][0].variables).toEqual({ userId: 'u1', permissionKey: 'email.outboxRead' });
    });
  });

  describe('analytics (v2 #15b)', () => {
    it('apiFetchAnalytics returns the summary payload', async () => {
      const summary = { total: 5, open: 2, resolution: { samples: 3 } };
      queryMock.mockResolvedValue({ data: { analytics: summary } });
      await expect(api.apiFetchAnalytics()).resolves.toEqual(summary);
    });

    it('apiFetchAnalytics passes the range window as a variable', async () => {
      queryMock.mockResolvedValue({ data: { analytics: { total: 0 } } });
      await api.apiFetchAnalytics(90);
      expect(queryMock.mock.calls[0][0].variables).toEqual({ rangeDays: 90 });
    });
  });
});