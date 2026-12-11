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
 * manual refresh — with no error toasts and no per-attempt console noise
 * (V6-5). The reconnect policy lives in `createRealtimeClient` below; the
 * degraded state and its recovery are documented in
 * `docs/docs/api/realtime.md`.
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
 * V6-5 reconnect policy — the library default, tuned, not reinvented.
 *
 * graphql-ws defaults cap out at 5 attempts with an *uncapped* exponential
 * backoff (2^retries seconds + 300–3300 ms jitter): an ~80-second outage
 * kills the stream for the rest of the session, and past ~10 attempts the
 * wait grows to minutes. Both are wrong for a tab that stays open through a
 * working day with rolling deploys. So:
 *
 *  - `retryAttempts: Infinity` — keep probing for the life of the
 *    subscription; the loop only ends when the client is disposed;
 *  - `retryWait` keeps the library's randomized-exponential shape but caps
 *    at 30 s, so a long outage settles into a steady ~31.5 s probe and a
 *    restarted backend is noticed within ~33 s.
 *
 * 4401/4403 stay non-retryable (a retry cannot change the token the app
 * holds); the library already treats them as fatal and the classifier
 * mirrors that.
 */
const MAX_RETRY_BACKOFF_SECONDS = 30;

/**
 * Builds a graphql-ws client with the policy all three streams share: the
 * WS URL derived from the API URL, per-connect authentication (graphql-ws
 * re-invokes `connectionParams` on every retry, so a token refresh is
 * picked up), the retry policy above, and the reconnect hook — `label` only
 * names the stream in debug logs; `onReconnected`, when supplied, fires once
 * per reconnection episode (never on the first connect) so the store can
 * reconcile the events missed while the socket was down.
 */
function createRealtimeClient(label: string, onReconnected?: () => void): Client {
  // Episode throttle: exactly one log line per failure episode (the first
  // error or abnormal close), re-armed on every successful (re)connect.
  // Without it every backoff attempt emits another line — three streams ×
  // N attempts of console noise during an outage, which V6-5 rules out.
  let episodeLogged = false;
  return createClient({
    url: toWsUrl(API_URL),
    connectionParams: () => {
      const token = getToken();
      return token ? { authorization: `Bearer ${token}` } : {};
    },
    retryAttempts: Number.POSITIVE_INFINITY,
    retryWait: async (retries) => {
      // The library's shape (2^retries seconds + 300–3300 ms jitter), capped
      // so the probe interval stays bounded during a long outage.
      const delaySeconds = Math.min(2 ** retries, MAX_RETRY_BACKOFF_SECONDS);
      await new Promise((resolve) =>
        setTimeout(
          resolve,
          delaySeconds * 1000 + Math.floor(Math.random() * (3000 - 300) + 300),
        ),
      );
    },
    shouldRetry: (errOrCloseEvent) => {
      const code = (errOrCloseEvent as { code?: number } | null)?.code;
      return code !== 4401 && code !== 4403;
    },
    on: {
      error: (error) => {
        // Silent by design (see the module header). One debug line per
        // episode keeps the failure discoverable without console spam
        // during retry backoff.
        if (episodeLogged) return;
        episodeLogged = true;
        console.debug(`[realtime] ${label} stream error:`, error);
      },
      closed: (event) => {
        // A clean close (code 1000) is the dispose path or a graceful
        // server shutdown — not worth a line. Abnormal closures are: they
        // cover a killed backend, which fires `closed` without a separate
        // `error`.
        if ((event as { wasClean?: boolean } | null)?.wasClean === true) return;
        if (episodeLogged) return;
        episodeLogged = true;
        console.debug(`[realtime] ${label} stream connection lost`);
      },
      connected: (_socket, _payload, wasRetry) => {
        episodeLogged = false;
        if (!wasRetry) return;
        // `wasRetry` is graphql-ws's own per-episode flag: true when this
        // connection was established after at least one retry attempt.
        console.debug(`[realtime] ${label} stream reconnected`);
        onReconnected?.();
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
 *
 * `onReconnected` (optional, V6-5) fires once per reconnection episode —
 * events emitted while the socket was down are not replayed, so the caller
 * reconciles with its own refetch.
 */
export function startTicketEventsStream(
  onEvent: (event: TicketEvent) => void,
  onReconnected?: () => void,
): () => void {
  const client: Client = createRealtimeClient('ticketEvents', onReconnected);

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
 * `startTicketEventsStream`; the store owns the lifecycle. `onReconnected`
 * fires once per reconnection episode (V6-5) — notification rows persisted
 * while the socket was down surface through the caller's reconcile refetch.
 */
export function startUserEventsStream(
  onNotification: (notification: AppNotification) => void,
  onReconnected?: () => void,
): () => void {
  const client: Client = createRealtimeClient('userEvents', onReconnected);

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
 * streams; the store owns the lifecycle. `onReconnected` fires once per
 * reconnection episode (V6-5) — transitions missed while the socket was
 * down are caught up by the caller's refetch of the online snapshot.
 */
export function startPresenceEventsStream(
  onEvent: (event: PresenceEvent) => void,
  onReconnected?: () => void,
): () => void {
  const client: Client = createRealtimeClient('presenceEvents', onReconnected);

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
