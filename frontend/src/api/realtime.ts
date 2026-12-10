import { createClient, type Client } from 'graphql-ws';
import { API_URL } from '../config/env';
import { getToken } from './client';

/**
 * The real-time client side of TODO_V6 #V6-2.
 *
 * Subscribes to the backend's single `ticketEvents` stream (V6-1) over
 * graphql-ws and hands each event to the caller. This module is transport
 * only — it knows nothing about the store; the store decides what an event
 * means (targeted refetch vs list refresh) and owns the subscription
 * lifecycle (start on session-ready, dispose on logout).
 *
 * Degradation is deliberate and silent: if the socket cannot connect (proxy
 * blocks upgrades, backend down), the app keeps working exactly as before —
 * manual refresh — with no error toasts. Reconnect tuning and the connection
 * indicator are V6-5's scope.
 */

/** One event from the `ticketEvents` stream; mirrors the backend's `GqlTicketEvent`. */
export interface TicketEvent {
  type: string;
  /** Server-side ticket UUID — matches `EnterpriseTicket.serverId`. */
  ticketId: string;
  /** Display number (INC-####) — matches `EnterpriseTicket.id`; nullable on the wire. */
  ticketNumber: string | null;
}

/**
 * The subscription document. Field names mirror the backend's
 * `GqlTicketEvent` exactly; the payload stays minimal by design (V6-1) —
 * the client refetches rather than trusting a delta.
 *
 * A plain string, not `gql`: graphql-ws sends `query` verbatim on the wire,
 * and Apollo's `gql` returns a DocumentNode AST that would serialise to
 * garbage. `test/api/realtime.spec.ts` parses this with the `graphql`
 * parser to pin the operation shape.
 */
export const TICKET_EVENTS_SUBSCRIPTION = `
  subscription TicketEvents {
    ticketEvents {
      type
      ticketId
      ticketNumber
    }
  }
`;

/**
 * Derives the WebSocket URL for the GraphQL endpoint.
 *
 * The backend binds the subscription to the same path as the HTTP endpoint
 * (`@nestjs/apollo` matches the upgrade exactly), so the WS URL is the API
 * URL with the scheme swapped: `http`→`ws`, `https`→`wss`. Relative API URLs
 * (the dev proxy and same-origin deployments) resolve against the page's own
 * origin and protocol.
 */
export function toWsUrl(apiUrl: string): string {
  const trimmed = apiUrl.trim();
  if (/^https:\/\//i.test(trimmed)) return `wss://${trimmed.slice('https://'.length)}`;
  if (/^http:\/\//i.test(trimmed)) return `ws://${trimmed.slice('http://'.length)}`;
  const protocol =
    typeof location !== 'undefined' && location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = typeof location !== 'undefined' ? location.host : 'localhost';
  return `${protocol}//${host}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

/**
 * Opens the `ticketEvents` subscription and calls `onEvent` for every event
 * the server delivers. Returns a dispose function that ends the subscription
 * and closes the socket — call it on logout (the store does).
 *
 * The connection is authenticated in `connectionParams`, which graphql-ws
 * re-invokes on every (re)connect, so a retry after a token refresh picks the
 * new token up. The backend rejects unauthenticated handshakes with 4403
 * before the ack; that (and 4401) is classified non-retryable here because
 * retrying cannot change the token the app holds.
 */
export function startTicketEventsStream(onEvent: (event: TicketEvent) => void): () => void {
  const client: Client = createClient({
    url: toWsUrl(API_URL),
    connectionParams: () => {
      const token = getToken();
      return token ? { authorization: `Bearer ${token}` } : {};
    },
    shouldRetry: (errOrCloseEvent) => {
      const code = (errOrCloseEvent as { code?: number } | null)?.code;
      return code !== 4401 && code !== 4403;
    },
    on: {
      error: (error) => {
        // Silent by design (see the module header). One debug line keeps the
        // failure discoverable without console spam during retry backoff.
        console.debug('[realtime] ticketEvents stream error:', error);
      },
    },
  });

  const unsubscribe = client.subscribe<{ ticketEvents: TicketEvent }>(
    { query: TICKET_EVENTS_SUBSCRIPTION, operationName: 'TicketEvents' },
    {
      next: (result) => {
        const event = result?.data?.ticketEvents;
        if (event && typeof event.ticketId === 'string') onEvent(event);
      },
      error: (error) => {
        console.debug('[realtime] ticketEvents subscription error:', error);
      },
      complete: () => {
        // The server ended the stream; nothing to clean up beyond what the
        // client already does.
      },
    },
  );

  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    unsubscribe();
    client.dispose();
  };
}
