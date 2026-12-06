import { describe, it, expect, beforeEach, vi } from 'vitest';
import { UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { JwtAuthGuard } from '../../src/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../src/permissions/guards/permissions.guard';
import { PERMISSIONS } from '../../src/permissions/permission-keys';

function httpContext(req: any) {
  return {
    getType: () => 'http',
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => req }),
    getArgs: () => [],
  } as any;
}

function graphqlContext(args: any[]) {
  return {
    getType: () => 'graphql',
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({}),
    getArgs: () => args,
  } as any;
}

describe('JwtAuthGuard', () => {
  const jwtService = { verifyAsync: vi.fn() };
  const reflector = { getAllAndOverride: vi.fn() };
  let guard: JwtAuthGuard;

  beforeEach(() => {
    vi.clearAllMocks();
    guard = new JwtAuthGuard(jwtService as any, reflector as any);
  });

  it('allows public routes', async () => {
    reflector.getAllAndOverride.mockReturnValue(true);
    await expect(guard.canActivate(httpContext({}))).resolves.toBe(true);
  });

  it('rejects requests without a bearer token', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    await expect(
      guard.canActivate(httpContext({ headers: {} })),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('verifies token and attaches user (http)', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verifyAsync.mockResolvedValue({ sub: 'u1', role: 'ADMIN' });
    const req: any = { headers: { authorization: 'Bearer tok' } };
    await expect(guard.canActivate(httpContext(req))).resolves.toBe(true);
    expect(req.user).toEqual({ sub: 'u1', role: 'ADMIN' });
  });

  it('rejects invalid tokens', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verifyAsync.mockRejectedValue(new Error('bad'));
    const req = { headers: { authorization: 'Bearer bad' } };
    await expect(guard.canActivate(httpContext(req))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('extracts token from GraphQL context args', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verifyAsync.mockResolvedValue({ sub: 'u1' });
    const req: any = { headers: { authorization: 'Bearer gql-tok' } };
    const ctx = graphqlContext([{ req }]);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user).toEqual({ sub: 'u1' });
  });

  it('rejects GraphQL context without token', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    await expect(
      guard.canActivate(graphqlContext([{}])),
    ).rejects.toThrow(UnauthorizedException);
  });
});

describe('PermissionsGuard', () => {
  const reflector = { getAllAndOverride: vi.fn() };
  const permissionsService = { getEffectivePermissions: vi.fn() };
  let guard: PermissionsGuard;

  beforeEach(() => {
    vi.clearAllMocks();
    guard = new PermissionsGuard(reflector as any, permissionsService as any);
  });

  it('allows when no permissions required', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    await expect(guard.canActivate(httpContext({}))).resolves.toBe(true);
  });

  it('passes a defined class to the reflector in GraphQL contexts', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    await expect(
      guard.canActivate(graphqlContext([{ req: {} }])),
    ).resolves.toBe(true);
    const targets = reflector.getAllAndOverride.mock.calls[0][1];
    expect(targets[1]).toBeDefined();
  });

  it('allows when user has all required permissions', async () => {
    reflector.getAllAndOverride.mockReturnValue([PERMISSIONS.USER_MANAGE]);
    permissionsService.getEffectivePermissions.mockResolvedValue([
      PERMISSIONS.USER_MANAGE,
    ]);
    const req = { user: { id: 'u1' } };
    await expect(guard.canActivate(httpContext(req))).resolves.toBe(true);
  });

  it('forbids when permissions missing', async () => {
    reflector.getAllAndOverride.mockReturnValue([PERMISSIONS.USER_MANAGE]);
    permissionsService.getEffectivePermissions.mockResolvedValue([]);
    const req = { user: { id: 'u1' } };
    await expect(guard.canActivate(httpContext(req))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('forbids when no user attached', async () => {
    reflector.getAllAndOverride.mockReturnValue([PERMISSIONS.TICKET_READ]);
    await expect(
      guard.canActivate(httpContext({})),
    ).rejects.toThrow(ForbiddenException);
  });

  it('reads user from GraphQL context args', async () => {
    reflector.getAllAndOverride.mockReturnValue([PERMISSIONS.TICKET_READ]);
    permissionsService.getEffectivePermissions.mockResolvedValue([
      PERMISSIONS.TICKET_READ,
    ]);
    const req = { user: { id: 'u1' } };
    await expect(
      guard.canActivate(graphqlContext([{ req }])),
    ).resolves.toBe(true);
  });

  it('resolves the user id from the JWT `sub` claim', async () => {
    reflector.getAllAndOverride.mockReturnValue([PERMISSIONS.TICKET_READ]);
    permissionsService.getEffectivePermissions.mockResolvedValue([
      PERMISSIONS.TICKET_READ,
    ]);
    const req = { user: { sub: 'jwt-user-1', email: 'a@b.c', role: 'ADMIN' } };
    await expect(
      guard.canActivate(graphqlContext([{ req }])),
    ).resolves.toBe(true);
    expect(permissionsService.getEffectivePermissions).toHaveBeenCalledWith(
      'jwt-user-1',
    );
  });
});