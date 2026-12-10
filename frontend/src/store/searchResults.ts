import type { SearchHit } from '../api/modules/search';
import type { EnterpriseTicket } from '../types/ticketing';

/**
 * Grouping helpers for the global search results panel (V5-17 frontend half).
 *
 * The Elasticsearch index is **type-scoped but not row-scoped** (V5-17
 * backend): the allow-list decides which document *types* a caller may see,
 * but a ticket hit can still reference a ticket outside the caller's queue.
 * The queue has always intersected ES hits with the tickets it can actually
 * render, and the results panel follows the same rule — a ticket/audit hit
 * is only shown when it resolves to a ticket in the store. Rendering a title
 * the caller cannot open would leak it.
 */

/** Document types the panel knows how to render, in display order. */
export const SEARCH_DOC_TYPES = [
  'ticket',
  'user',
  'team',
  'macro',
  'routing',
  'reference',
  'audit',
] as const;

export type SearchDocType = (typeof SEARCH_DOC_TYPES)[number];

export interface SearchHitGroup {
  type: SearchDocType;
  hits: SearchHit[];
}

/**
 * Resolve the store ticket a ticket/audit hit points at, if the caller can
 * see it. Ticket docs carry `ticketId` (server UUID) and `ref` (ticket
 * number); audit docs carry both too. Matching either mirrors
 * `selectFilteredTickets`' existing ES-hit resolution.
 */
export function resolveTicketForHit(
  hit: SearchHit,
  tickets: EnterpriseTicket[],
): EnterpriseTicket | undefined {
  return tickets.find(
    (t) =>
      (hit.ticketId != null && t.serverId === hit.ticketId) || t.id === hit.ref,
  );
}

/**
 * Group ES hits for the results panel: fixed display order, empty groups
 * omitted, unknown types ignored, and ticket/audit hits filtered to those
 * resolving to a visible ticket (see module comment).
 */
export function groupSearchHits(
  hits: SearchHit[],
  tickets: EnterpriseTicket[],
): SearchHitGroup[] {
  const known = SEARCH_DOC_TYPES as readonly string[];
  const groups = new Map<SearchDocType, SearchHit[]>();
  for (const hit of hits) {
    if (!known.includes(hit.type)) continue;
    const type = hit.type as SearchDocType;
    if (
      (type === 'ticket' || type === 'audit') &&
      !resolveTicketForHit(hit, tickets)
    ) {
      continue;
    }
    const list = groups.get(type);
    if (list) list.push(hit);
    else groups.set(type, [hit]);
  }
  return SEARCH_DOC_TYPES.filter((type) => groups.has(type)).map((type) => ({
    type,
    hits: groups.get(type)!,
  }));
}
