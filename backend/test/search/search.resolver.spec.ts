import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { SearchResolver } from '../../src/search/search.resolver';
import { ROLE_PERMISSIONS } from '../../src/permissions/permission-keys';

/**
 * The resolver must derive the document-type allow-list from the caller's
 * server-computed effective permissions (V5-17) — the old implementation
 * discarded `req` entirely, which is how a requester could surface user docs.
 *
 * It must also distinguish "ES unavailable" from "no matches": the former
 * throws ServiceUnavailableException so clients fall back to DB filtering,
 * while [] stays the honest empty-answer (V5-17 frontend half).
 */
describe('SearchResolver permission scoping', () => {
  let search: {
    search: ReturnType<typeof vi.fn>;
    isAvailable: ReturnType<typeof vi.fn>;
  };
  let permissions: { getEffectivePermissions: ReturnType<typeof vi.fn> };
  let resolver: SearchResolver;

  const ctx = (user?: { sub?: string; id?: string }) =>
    user === undefined ? undefined : { user };

  beforeEach(() => {
    vi.clearAllMocks();
    search = {
      search: vi.fn().mockResolvedValue([]),
      isAvailable: vi.fn().mockResolvedValue(true),
    };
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
    // No ES probe for a caller who may see no types — there is nothing to
    // fall back to for them either way.
    expect(search.isAvailable).not.toHaveBeenCalled();
  });

  it('fails closed when the JWT has neither sub nor id', async () => {
    await resolver.searchAll('vpn', 20, ctx({}));
    expect(permissions.getEffectivePermissions).not.toHaveBeenCalled();
    expect(search.search).toHaveBeenCalledWith('vpn', 20, []);
    expect(search.isAvailable).not.toHaveBeenCalled();
  });

  it('short-circuits an empty query without touching permissions or ES', async () => {
    await resolver.searchAll('   ', 20, ctx({ sub: 'admin-1' }));
    expect(permissions.getEffectivePermissions).not.toHaveBeenCalled();
    expect(search.search).not.toHaveBeenCalled();
    expect(search.isAvailable).not.toHaveBeenCalled();
  });

  it('throws ServiceUnavailable when ES is down and the caller may see types', async () => {
    permissions.getEffectivePermissions.mockResolvedValue(ROLE_PERMISSIONS.ADMIN);
    search.isAvailable.mockResolvedValue(false);
    await expect(resolver.searchAll('vpn', 20, ctx({ sub: 'admin-1' }))).rejects.toThrow(
      ServiceUnavailableException,
    );
    // The query itself must not run — [] would be indistinguishable from
    // "no matches" and silently disable the client's DB fallback.
    expect(search.search).not.toHaveBeenCalled();
  });

  it('queries ES normally when it is available', async () => {
    permissions.getEffectivePermissions.mockResolvedValue(ROLE_PERMISSIONS.ADMIN);
    search.isAvailable.mockResolvedValue(true);
    search.search.mockResolvedValue([{ id: 't1', type: 'ticket' }]);
    const hits = await resolver.searchAll('vpn', 20, ctx({ sub: 'admin-1' }));
    expect(hits).toHaveLength(1);
    expect(search.isAvailable).toHaveBeenCalledTimes(1);
  });
});