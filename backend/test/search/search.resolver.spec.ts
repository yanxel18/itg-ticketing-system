import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SearchResolver } from '../../src/search/search.resolver';
import { ROLE_PERMISSIONS } from '../../src/permissions/permission-keys';

/**
 * The resolver must derive the document-type allow-list from the caller's
 * server-computed effective permissions (V5-17) — the old implementation
 * discarded `req` entirely, which is how a requester could surface user docs.
 */
describe('SearchResolver permission scoping', () => {
  let search: { search: ReturnType<typeof vi.fn> };
  let permissions: { getEffectivePermissions: ReturnType<typeof vi.fn> };
  let resolver: SearchResolver;

  const ctx = (user?: { sub?: string; id?: string }) =>
    user === undefined ? undefined : { user };

  beforeEach(() => {
    vi.clearAllMocks();
    search = { search: vi.fn().mockResolvedValue([]) };
    permissions = { getEffectivePermissions: vi.fn().mockResolvedValue([]) };
    resolver = new SearchResolver(search as any, permissions as any);
  });

  it('passes the admin allow-list for an admin caller', async () => {
    permissions.getEffectivePermissions.mockResolvedValue(ROLE_PERMISSIONS.ADMIN);
    await resolver.searchAll('vpn', 20, ctx({ sub: 'admin-1' }));
    expect(permissions.getEffectivePermissions).toHaveBeenCalledWith('admin-1');
    expect(search.search).toHaveBeenCalledWith('vpn', 20, [
      'ticket',
      'team',
      'macro',
      'reference',
      'routing',
      'audit',
      'user',
    ]);
  });

  it('passes the requester allow-list (no user/audit/routing docs)', async () => {
    permissions.getEffectivePermissions.mockResolvedValue(ROLE_PERMISSIONS.REQUESTER);
    await resolver.searchAll('kenji', undefined, ctx({ sub: 'req-1' }));
    expect(search.search).toHaveBeenCalledWith('kenji', 20, [
      'ticket',
      'team',
      'macro',
      'reference',
    ]);
  });

  it('falls back to user.id when the JWT payload has no sub', async () => {
    permissions.getEffectivePermissions.mockResolvedValue(ROLE_PERMISSIONS.AGENT);
    await resolver.searchAll('x', 5, ctx({ id: 'legacy-1' }));
    expect(permissions.getEffectivePermissions).toHaveBeenCalledWith('legacy-1');
  });

  it('fails closed when no user is resolvable from the context', async () => {
    await resolver.searchAll('vpn', 20, ctx(undefined));
    expect(permissions.getEffectivePermissions).not.toHaveBeenCalled();
    expect(search.search).toHaveBeenCalledWith('vpn', 20, []);
  });

  it('fails closed when the JWT has neither sub nor id', async () => {
    await resolver.searchAll('vpn', 20, ctx({}));
    expect(permissions.getEffectivePermissions).not.toHaveBeenCalled();
    expect(search.search).toHaveBeenCalledWith('vpn', 20, []);
  });

  it('short-circuits an empty query without touching permissions or ES', async () => {
    await resolver.searchAll('   ', 20, ctx({ sub: 'admin-1' }));
    expect(permissions.getEffectivePermissions).not.toHaveBeenCalled();
    expect(search.search).not.toHaveBeenCalled();
  });
});