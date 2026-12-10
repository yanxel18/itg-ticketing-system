import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuthResolver } from '../../src/auth/auth.resolver';
import { TicketsResolver } from '../../src/tickets/tickets.resolver';
import { PermissionsResolver } from '../../src/permissions/permissions.resolver';
import { UsersResolver } from '../../src/users/users.resolver';
import { MacrosResolver } from '../../src/macros/macros.resolver';

const req = { user: { sub: 'u1', email: 'a@b.com', role: 'ADMIN' } };

describe('AuthResolver', () => {
  const authService = {
    login: vi.fn(),
    register: vi.fn(),
    validateUserById: vi.fn(),
  };
  let resolver: AuthResolver;

  beforeEach(() => {
    vi.clearAllMocks();
    resolver = new AuthResolver(authService as any);
  });

  it('login delegates to service and forwards the client IP', async () => {
    authService.login.mockResolvedValue({ accessToken: 't' });
    await expect(
      resolver.login('au0000001', 'p', { ip: '9.9.9.9' }),
    ).resolves.toEqual({ accessToken: 't' });
    expect(authService.login).toHaveBeenCalledWith('au0000001', 'p', '9.9.9.9');
  });

  it('login falls back to unknown IP when no request context', async () => {
    authService.login.mockResolvedValue({ accessToken: 't' });
    await resolver.login('au0000001', 'p');
    expect(authService.login).toHaveBeenCalledWith('au0000001', 'p', 'unknown');
  });

  it('register delegates to service', async () => {
    authService.register.mockResolvedValue({ id: 'u1' });
    await expect(resolver.register('a@b.com', 'A', 'p')).resolves.toEqual({
      id: 'u1',
    });
  });

  it('me returns null without user', async () => {
    await expect(resolver.me({} as any)).resolves.toBeNull();
  });

  it('me validates the token subject', async () => {
    authService.validateUserById.mockResolvedValue({ id: 'u1' });
    await expect(resolver.me(req)).resolves.toEqual({ id: 'u1' });
    expect(authService.validateUserById).toHaveBeenCalledWith('u1');
  });
});

describe('TicketsResolver', () => {
  const ticketsService = {
    findAll: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    bulkUpdate: vi.fn(),
    addComment: vi.fn(),
    editComment: vi.fn(),
    deleteComment: vi.fn(),
    addSubtask: vi.fn(),
    toggleSubtask: vi.fn(),
    removeSubtask: vi.fn(),
  };
  let resolver: TicketsResolver;

  beforeEach(() => {
    vi.clearAllMocks();
    resolver = new TicketsResolver(ticketsService as any);
  });

  it('tickets passes filters and user id', async () => {
    ticketsService.findAll.mockResolvedValue([]);
    await resolver.tickets({ status: 'OPEN' as any }, req);
    expect(ticketsService.findAll).toHaveBeenCalledWith(
      { status: 'OPEN' },
      'u1',
    );
  });

  it('tickets defaults missing filters to {}', async () => {
    ticketsService.findAll.mockResolvedValue([]);
    await resolver.tickets(null, req);
    expect(ticketsService.findAll).toHaveBeenCalledWith({}, 'u1');
  });

  it('ticket fetches by id', async () => {
    ticketsService.findOne.mockResolvedValue({ id: 't1' });
    await expect(resolver.ticket('t1', req)).resolves.toEqual({ id: 't1' });
  });

  it('createTicket delegates input', async () => {
    const input = { subject: 'S', description: 'D', category: 'HARDWARE' as any };
    ticketsService.create.mockResolvedValue({ id: 't1' });
    await resolver.createTicket(input, req);
    expect(ticketsService.create).toHaveBeenCalledWith(input, 'u1');
  });

  it('updateTicket strips undefined fields', async () => {
    ticketsService.update.mockResolvedValue({ id: 't1' });
    await resolver.updateTicket('t1', { status: 'CLOSED' as any, subject: undefined }, req);
    expect(ticketsService.update).toHaveBeenCalledWith(
      't1',
      { status: 'CLOSED' },
      'u1',
    );
  });

  it('deleteTicket delegates with the actor (V6-3)', async () => {
    ticketsService.remove.mockResolvedValue(true);
    await expect(resolver.deleteTicket('t1', req)).resolves.toBe(true);
    expect(ticketsService.remove).toHaveBeenCalledWith('t1', 'u1');
  });

  it('bulkUpdateTickets strips undefined fields', async () => {
    ticketsService.bulkUpdate.mockResolvedValue(true);
    await resolver.bulkUpdateTickets(['t1', 't2'], { priority: 'HIGH' as any }, req);
    expect(ticketsService.bulkUpdate).toHaveBeenCalledWith(
      ['t1', 't2'],
      { priority: 'HIGH' },
      'u1',
    );
  });

  it('addComment delegates', async () => {
    ticketsService.addComment.mockResolvedValue({ id: 'c1' });
    await resolver.addComment('t1', 'body', 'PUBLIC' as any, req);
    expect(ticketsService.addComment).toHaveBeenCalledWith(
      't1',
      'body',
      'PUBLIC',
      'u1',
    );
  });

  it('editComment delegates', async () => {
    ticketsService.editComment.mockResolvedValue({ id: 'c1' });
    await resolver.editComment('c1', 'body', req);
    expect(ticketsService.editComment).toHaveBeenCalledWith('c1', 'body', 'u1');
  });

  it('deleteComment delegates', async () => {
    ticketsService.deleteComment.mockResolvedValue(true);
    await resolver.deleteComment('c1', req);
    expect(ticketsService.deleteComment).toHaveBeenCalledWith('c1', 'u1');
  });

  it('addSubtask delegates', async () => {
    ticketsService.addSubtask.mockResolvedValue({ id: 's1' });
    await resolver.addSubtask('t1', 'task', req);
    expect(ticketsService.addSubtask).toHaveBeenCalledWith('t1', 'task', 'u1');
  });

  it('toggleSubtask delegates', async () => {
    ticketsService.toggleSubtask.mockResolvedValue({ id: 's1' });
    await resolver.toggleSubtask('s1', true, req);
    expect(ticketsService.toggleSubtask).toHaveBeenCalledWith('s1', true, 'u1');
  });

  it('removeSubtask delegates', async () => {
    ticketsService.removeSubtask.mockResolvedValue(true);
    await expect(resolver.removeSubtask('s1')).resolves.toBe(true);
  });
});

describe('PermissionsResolver', () => {
  const permissionsService = {
    listPermissions: vi.fn(),
    listUserGrants: vi.fn(),
    grant: vi.fn(),
    revoke: vi.fn(),
  };
  let resolver: PermissionsResolver;

  beforeEach(() => {
    vi.clearAllMocks();
    resolver = new PermissionsResolver(permissionsService as any);
  });

  it('permissions maps rows to { key }', async () => {
    permissionsService.listPermissions.mockResolvedValue([
      { key: 'a' },
      { key: 'b' },
    ]);
    await expect(resolver.permissions()).resolves.toEqual([
      { key: 'a' },
      { key: 'b' },
    ]);
  });

  it('userGrants maps keys to { key }', async () => {
    permissionsService.listUserGrants.mockResolvedValue(['x']);
    await expect(resolver.userGrants('u1')).resolves.toEqual([{ key: 'x' }]);
  });

  it('grantPermission returns true', async () => {
    permissionsService.grant.mockResolvedValue({});
    await expect(resolver.grantPermission('u1', 'x.y')).resolves.toBe(true);
  });

  it('revokePermission returns revoked flag', async () => {
    permissionsService.revoke.mockResolvedValue({ revoked: false });
    await expect(resolver.revokePermission('u1', 'x.y')).resolves.toBe(false);
  });
});

describe('UsersResolver', () => {
  const usersService = {
    findAll: vi.fn(),
    findAgents: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  };
  let resolver: UsersResolver;

  beforeEach(() => {
    vi.clearAllMocks();
    resolver = new UsersResolver(usersService as any);
  });

  it('users delegates', async () => {
    usersService.findAll.mockResolvedValue([]);
    await resolver.users();
    expect(usersService.findAll).toHaveBeenCalledOnce();
  });

  it('agents delegates', async () => {
    usersService.findAgents.mockResolvedValue([]);
    await resolver.agents();
    expect(usersService.findAgents).toHaveBeenCalledOnce();
  });

  it('createUser delegates with the input object', async () => {
    usersService.create.mockResolvedValue({ id: 'u1' });
    const input = { email: 'a@b.com', username: 'au0000001', name: 'A', password: 'password123', role: 'AGENT' as any };
    await resolver.createUser(input);
    expect(usersService.create).toHaveBeenCalledWith(input);
  });

  it('updateUser splits id from the payload', async () => {
    usersService.update.mockResolvedValue({ id: 'u1' });
    await resolver.updateUser({ id: 'u1', name: 'New', active: true } as any);
    expect(usersService.update).toHaveBeenCalledWith('u1', {
      name: 'New',
      active: true,
    });
  });

  it('deleteUser delegates', async () => {
    usersService.remove.mockResolvedValue(true);
    await expect(resolver.deleteUser('u1')).resolves.toBe(true);
  });
});

describe('MacrosResolver', () => {
  const macrosService = {
    findAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  };
  let resolver: MacrosResolver;

  beforeEach(() => {
    vi.clearAllMocks();
    resolver = new MacrosResolver(macrosService as any);
  });

  it('macros delegates', async () => {
    macrosService.findAll.mockResolvedValue([]);
    await resolver.macros();
    expect(macrosService.findAll).toHaveBeenCalledOnce();
  });

  it('createMacro delegates', async () => {
    macrosService.create.mockResolvedValue({ id: 'm1' });
    await resolver.createMacro('N', '/s', 'body');
    expect(macrosService.create).toHaveBeenCalledWith('N', '/s', 'body');
  });

  it('updateMacro strips undefined fields', async () => {
    macrosService.update.mockResolvedValue({ id: 'm1' });
    await resolver.updateMacro('m1', 'N', undefined, 'body');
    expect(macrosService.update).toHaveBeenCalledWith('m1', {
      name: 'N',
      body: 'body',
    });
  });

  it('deleteMacro delegates', async () => {
    macrosService.remove.mockResolvedValue(true);
    await expect(resolver.deleteMacro('m1')).resolves.toBe(true);
  });
});