import { createClient, type Client } from 'graphql-ws';
import { API_URL } from '../config/env';
import { getToken } from './client';
import type { AppNotification } from './modules/notifications';

/**
 * The real-time client side of TODO_V6 #V6-2 (and the notification stream
 * of V6-3).
 *
 * Subscribes to the backend's `ticketEvents` stream (V6-1) and — since
 * V6-3 — its `userEvents` notification stream, and since V6-4 its
 * `presenceEvents` stream, over graphql-ws, handing each payload to the
 * caller. This module is transport only — it knows nothing
 * about the store; the store decides what an event means (targeted refetch
 * vs list refresh vs toast) and owns the subscription lifecycle (start on
 * session-ready, dispose on logout).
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
 * Builds a graphql-ws client with the policy both streams share: the WS URL
 * derived from the API URL, per-connect authentication (graphql-ws
 * re-invokes `connectionParams` on every retry, so a token refresh is
 * picked up), and the retry classification below. `label` only names the
 * stream in debug logs.
 */
function createRealtimeClient(label: string): Client {
  return createClient({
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
        console.debug(`[realtime] ${label} stream error:`, error);
      },
    },
  });
}

/**
 * Opens the `ticketEvents` subscription and calls `onEvent` for every event
 * the server delivers. Returns a dispose function that ends the subscription
 * and closes the socket — call it on logout (the store does).
 *
 * The backend rejects unauthenticated handshakes with 4403 before the ack;
 * that (and 4401) is classified non-retryable in `createRealtimeClient`
 * because retrying cannot change the token the app holds.
 */
export function startTicketEventsStream(onEvent: (event: TicketEvent) => void): () => void {
  const client: Client = createRealtimeClient('ticketEvents');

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

// ---- Notification stream (TODO_V6 #V6-3) ----

/** One payload from the `userEvents` stream; mirrors `GqlUserNotificationEvent`. */
export interface UserNotificationEvent {
  notification: AppNotification;
}

/**
 * The subscription document. Same plain-string rule as
 * `TICKET_EVENTS_SUBSCRIPTION` above: graphql-ws sends `query` verbatim.
 * The payload is the full notification snapshot — the bell renders it
 * directly, no refetch needed (unlike ticket events, which reconcile rows).
 */
export const USER_EVENTS_SUBSCRIPTION = `
  subscription UserEvents {
    userEvents {
      notification {
        id
        type
        ticketId
        ticketNumber
        subject
        actorName
        detail
        read
        createdAt
      }
    }
  }
`;

/**
 * Opens the `userEvents` subscription and calls `onNotification` for every
 * notification the server pushes to this caller. Same dispose contract as
 * `startTicketEventsStream`; the store owns the lifecycle.
 */
export function startUserEventsStream(
  onNotification: (notification: AppNotification) => void,
): () => void {
  const client: Client = createRealtimeClient('userEvents');

  const unsubscribe = client.subscribe<{ userEvents: UserNotificationEvent }>(
    { query: USER_EVENTS_SUBSCRIPTION, operationName: 'UserEvents' },
    {
      next: (result) => {
        const notification = result?.data?.userEvents?.notification;
        if (notification && typeof notification.id === 'string') {
          onNotification(notification);
        }
      },
      error: (error) => {
        console.debug('[realtime] userEvents subscription error:', error);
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

// ---- Presence stream (TODO_V6 #V6-4) ----

/** One payload from the `presenceEvents` stream; mirrors `GqlPresenceEvent`. */
export interface PresenceEvent {
  /** Server-side user UUID — matches `ManagedUser.id` / agent ids. */
  userId: string;
  /** True when the user's FIRST connection opened, false on their LAST close. */
  online: boolean;
  /** ISO timestamp of the transition (string on the wire). */
  at: string;
}

/**
 * The subscription document. Same plain-string rule as the two above:
 * graphql-ws sends `query` verbatim. The server reference-counts a user's
 * connections, so a transition is emitted only when the user's first
 * connection opens or their last one closes — the client never has to
 * deduplicate tabs.
 */
export const PRESENCE_EVENTS_SUBSCRIPTION = `
  subscription PresenceEvents {
    presenceEvents {
      userId
      online
      at
    }
  }
`;

/**
 * Opens the `presenceEvents` subscription and calls `onEvent` for every
 * online/offline transition. Same dispose contract as the other two
 * streams; the store owns the lifecycle.
 */
export function startPresenceEventsStream(
  onEvent: (event: PresenceEvent) => void,
): () => void {
  const client: Client = createRealtimeClient('presenceEvents');

  const unsubscribe = client.subscribe<{ presenceEvents: PresenceEvent }>(
    { query: PRESENCE_EVENTS_SUBSCRIPTION, operationName: 'PresenceEvents' },
    {
      next: (result) => {
        const event = result?.data?.presenceEvents;
        if (event && typeof event.userId === 'string' && typeof event.online === 'boolean') {
          onEvent(event);
        }
      },
      error: (error) => {
        console.debug('[realtime] presenceEvents subscription error:', error);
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
