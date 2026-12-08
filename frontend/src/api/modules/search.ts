import { gql } from '@apollo/client';
import { apolloClient } from '../client';

// ---- Full-text search via Elasticsearch (v3 V3-5) ----


export interface SearchHit {
  id: string;
  type: string;
  ticketId?: string | null;
  title: string;
  snippet: string;
  ref: string;
  status?: string | null;
  priority?: string | null;
  category?: string | null;
  requesterName?: string | null;
  assigneeName?: string | null;
  score: number;
}

/**
 * ES-backed full-text search. Returns null when Elasticsearch is unavailable
 * or errors, so callers can fall back to DB `contains` filtering.
 */
export async function apiSearch(query: string, size = 20): Promise<SearchHit[] | null> {
  try {
    const result = await apolloClient.query<{ search: SearchHit[] }>({
      query: gql`
        query FullTextSearch($query: String!, $size: Int) {
          search(query: $query, size: $size) {
            id type ticketId title snippet ref status priority category requesterName assigneeName score
          }
        }
      `,
      variables: { query, size },
      fetchPolicy: 'network-only',
    });
    return result.data!.search;
  } catch {
    return null;
  }
}

/** Admin-only: rebuild the Elasticsearch index from Postgres. */
export async function apiReindexSearch(): Promise<number> {
  const result = await apolloClient.mutate<{ reindexSearch: number }>({
    mutation: gql`
      mutation ReindexSearch {
        reindexSearch
      }
    `,
  });
  return result.data!.reindexSearch;
}
