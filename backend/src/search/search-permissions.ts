import { PERMISSIONS } from '../permissions/permission-keys';

/**
 * Search document types and their access gates (TODO_V5 #V5-17).
 *
 * The Elasticsearch index holds documents of several kinds, and the `search`
 * query only requires `ticket.read` — so without an explicit allow-list a
 * requester's search used to return user, audit and (now) routing documents.
 * This module is the single definition of which permission unlocks which
 * document type. It is an **allow-list**: a hit is returned only when the
 * caller's effective permissions contain the mapped key. Types that are not
 * listed here (e.g. stale `comment` documents left in an index built before
 * V5-17 — no loader emits that type anymore) are never returned to anyone.
 *
 * The matrix (baseline roles; per-user grants stack on top):
 *
 * | doc type  | permission        | ADMIN | AGENT | REQUESTER |
 * |-----------|-------------------|-------|-------|-----------|
 * | ticket    | ticket.read       |  ✓    |   ✓   |     ✓     |
 * | team      | ticket.read       |  ✓    |   ✓   |     ✓     |
 * | macro     | macro.read        |  ✓    |   ✓   |     ✓     |
 * | reference | reference.read    |  ✓    |   ✓   |     ✓     |
 * | routing   | routing.read      |  ✓    |   ✓   |     ✗     |
 * | audit     | audit.read        |  ✓    |   ✓   |     ✗     |
 * | user      | user.manage       |  ✓    |   ✗   |     ✗     |
 *
 * Team documents are gated on `ticket.read` because a team is not a separate
 * resource: team names are already visible to every ticket.read holder in the
 * queue (`ticket.assignedTeam`) and in routing rules (`routing.read`). The
 * synthetic doc only aggregates those two sources, so it exposes nothing new.
 */
export const SEARCH_DOC_TYPES = [
  'ticket',
  'team',
  'macro',
  'reference',
  'routing',
  'audit',
  'user',
] as const;

export type SearchDocType = (typeof SEARCH_DOC_TYPES)[number];

/** Allow-list: document type → the permission that makes it visible. */
export const SEARCH_TYPE_PERMISSIONS: Record<SearchDocType, string> = {
  ticket: PERMISSIONS.TICKET_READ,
  team: PERMISSIONS.TICKET_READ,
  macro: PERMISSIONS.MACRO_READ,
  reference: PERMISSIONS.REFERENCE_READ,
  routing: PERMISSIONS.ROUTING_READ,
  audit: PERMISSIONS.AUDIT_READ,
  user: PERMISSIONS.USER_MANAGE,
};

/**
 * The document types a caller may see, given its effective permission list.
 * Pure function — the resolver feeds it the server-computed grants, so the
 * gate can never drift from `permission-keys.ts` baselines or per-user grants.
 */
export function allowedSearchTypes(granted: readonly string[]): SearchDocType[] {
  return SEARCH_DOC_TYPES.filter((type) => granted.includes(SEARCH_TYPE_PERMISSIONS[type]));
}