import { describe, it, expect } from 'vitest';
import {
  SEARCH_DOC_TYPES,
  SEARCH_TYPE_PERMISSIONS,
  allowedSearchTypes,
} from '../../src/search/search-permissions';
import { PERMISSIONS, ROLE_PERMISSIONS } from '../../src/permissions/permission-keys';

/**
 * The search allow-list is the security gate of V5-17: without it a
 * requester's `search` (guarded only by ticket.read) returned user and audit
 * documents. These tests pin the matrix against the canonical permission
 * keys so a renamed key or a new doc type cannot silently widen access.
 */
describe('search permission matrix (V5-17)', () => {
  it('maps every doc type to a real permission key', () => {
    const realKeys = Object.values(PERMISSIONS) as string[];
    expect(Object.keys(SEARCH_TYPE_PERMISSIONS).sort()).toEqual([...SEARCH_DOC_TYPES].sort());
    for (const type of SEARCH_DOC_TYPES) {
      expect(realKeys).toContain(SEARCH_TYPE_PERMISSIONS[type]);
    }
  });

  it('never exposes the vestigial comment type', () => {
    // No loader emits 'comment' anymore; stale docs in old indexes must be
    // invisible because the gate is an allow-list over SEARCH_DOC_TYPES.
    expect(SEARCH_DOC_TYPES).not.toContain('comment');
    expect(allowedSearchTypes(Object.values(PERMISSIONS))).not.toContain('comment' as never);
  });

  it('requester sees tickets, teams, macros and reference values only', () => {
    expect(allowedSearchTypes(ROLE_PERMISSIONS.REQUESTER)).toEqual([
      'ticket',
      'team',
      'macro',
      'reference',
    ]);
  });

  it('agent adds routing and audit but not users', () => {
    const allowed = allowedSearchTypes(ROLE_PERMISSIONS.AGENT);
    expect(allowed).toContain('routing');
    expect(allowed).toContain('audit');
    expect(allowed).not.toContain('user');
  });

  it('admin sees every doc type', () => {
    expect(allowedSearchTypes(ROLE_PERMISSIONS.ADMIN)).toEqual([...SEARCH_DOC_TYPES]);
  });

  it('per-user grants stack on top of the role baseline', () => {
    // A requester explicitly granted audit.read gains audit docs — the gate
    // consumes server-computed effective permissions, never a role mirror.
    const granted = [...ROLE_PERMISSIONS.REQUESTER, PERMISSIONS.AUDIT_READ];
    expect(allowedSearchTypes(granted)).toContain('audit');
    // …but user.manage stays out unless it is granted too.
    expect(allowedSearchTypes(granted)).not.toContain('user');
  });

  it('returns nothing for an empty or unknown permission list', () => {
    expect(allowedSearchTypes([])).toEqual([]);
    expect(allowedSearchTypes(['ticket.readish', 'user.managed'])).toEqual([]);
  });
});