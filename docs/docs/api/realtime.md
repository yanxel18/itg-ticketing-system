---
slug: /api/realtime
title: Real-Time Subscriptions
sidebar_position: 5
---

# Real-Time Subscriptions

The API can push changes to signed-in clients over WebSocket, so an open
browser updates itself when a ticket changes — no manual refresh. This is the
**real-time backbone** (TODO_V6 #V6-1); the web app consumes it since #V6-2
(live ticket sync), which is what closes the originally reported gap: an
agent's reply or status change never reached a requester's open window without
a manual reload. Since #V6-3 the same socket also carries the **in-app
notification inbox** (`userEvents`).

| | |
|---|---|
| Transport | GraphQL subscriptions over WebSocket (`graphql-ws`, subprotocol `graphql-transport-ws`) |
| Endpoint | **the same path as the HTTP GraphQL endpoint** (`/graphql`, or `<API_PREFIX>/graphql` in the subpath layout) |
| Auth | The session JWT, verified at handshake |
| Streams | `ticketEvents` (V6-1), `userEvents` (notifications, V6-3), `presenceEvents` (presence, V6-4) |

There is no second service, no second port and no new protocol: the WebSocket
server is started by the existing Apollo driver on the GraphQL path, so any
proxy that already routes the API also routes subscriptions.

## Connecting

A client opens a WebSocket to the GraphQL path with the
`graphql-transport-ws` subprotocol and sends `connection_init` with the
session token in the payload:

```js
const ws = new WebSocket('wss://host/ticket-api/v1/graphql', 'graphql-transport-ws');

ws.onopen = () => {
  ws.send(JSON.stringify({
    type: 'connection_init',
    payload: { authorization: `Bearer ${accessToken}` },
  }));
};
```

- The `Bearer ` prefix is optional — a bare token is accepted too.
- **The token is verified before the connection is acknowledged.** A missing
  or invalid token closes the socket with code **4403** (Forbidden) and no
  acknowledgment, so an unauthenticated client never reaches a resolver.
- After the server sends `connection_ack`, the client subscribes exactly as it
  would over HTTP:

```js
ws.send(JSON.stringify({
  id: '1',
  type: 'subscribe',
  payload: { query: 'subscription { ticketEvents { type ticketId ticketNumber } }' },
}));
```

Each change the caller is allowed to see arrives as a `next` frame with the
same payload shape:

```json
{ "type": "ticket.status_changed", "ticketId": "…", "ticketNumber": "INC-4104" }
```

The payload is deliberately minimal — enough to identify the ticket and label
a toast, and nothing else. Clients **refetch** the affected ticket rather than
trusting a delta in the event, so an event can never go stale.

## The event catalog

Events are emitted fire-and-forget from the services that own the mutations.
A real-time failure never breaks the write that triggered it — the same rule
the Elasticsearch indexing follows.

| Event | Emitted when |
|---|---|
| `ticket.created` | A ticket is filed (from any surface) |
| `ticket.updated` | Any other field changes (priority, subject, asset, …) |
| `ticket.status_changed` | The status transitions |
| `ticket.assigned` | The assignee changes |
| `ticket.deleted` | A ticket is removed (must leave every viewer's queue) |
| `comment.added` / `comment.edited` / `comment.deleted` | A comment changes |
| `subtask.changed` | A subtask is added, toggled or removed |
| `tags.changed` | The tag list changes |

`macro.applied` is intentionally absent: macros are CRUD-only in this
codebase — there is no server-side "apply macro" operation — so applying one
flows through `ticket.updated` / `comment.added` and is already covered.

## Who receives what — the three gates

A subscriber must never receive an event for data it could not fetch by
query. Every event passes three gates, server-side:

1. **Handshake authentication.** The JWT is verified at `connection_init`
   (above). An unauthenticated socket is rejected before it is acknowledged.
2. **Operation permission.** `ticketEvents` requires `ticket.read`, enforced
   by the same global guards as every HTTP operation — a subscription is not a
   bypass around RBAC.
3. **Per-row visibility.** Each event is filtered against the caller's
   effective permissions (role baseline **plus** per-user grants, resolved at
   subscribe time, so a grant or role change takes effect on the next event):
   - Holders of `ticket.assign` (agents, admins) receive **all** ticket events.
   - Everyone else receives only events for tickets they **filed or are
     assigned to** — the same filed-OR-assigned scope the queue and detail
     drawer use.
   - Events for **internal** comments are withheld from callers without
     `comment.readInternal`, even on a ticket they filed — the read path
     withholds those comments too, so the event stream matches what the UI
     can show.

These rules are pinned by unit tests (the visibility rule is a pure function)
and by an end-to-end test that drives a real WebSocket server: a requester
sees only its own tickets, an internal note never reaches it, and an agent or
admin sees everything.

## Frontend consumption (#V6-2 — live ticket sync)

The web app subscribes while a session is active and turns events into
targeted store updates. There is **no reload anywhere in this path** — an open
drawer, the queue rows, the kanban cards and the KPI bar all read the same
store, so one refetched row updates every surface at once.

How an event becomes an update (`frontend/src/api/realtime.ts` + the store's
event handler):

1. **Lifecycle.** The stream starts once the session is verified (after
   `login`/`me` resolves, alongside the rest of the bootstrap) and is disposed
   on sign-out — a signed-out browser holds no socket.
2. **Coalescing.** Events land in a 250 ms debounce window, so a burst (bulk
   tag, macro applied to several tickets, a queue-wide status change) collapses
   into one refresh instead of one request per event.
3. **Targeted refetch.** An event for a ticket the client already holds
   refetches **that ticket only** (`ticket(id)`) and replaces the row. The
   client never trusts the event payload as data — the same minimal-payload
   contract the server documents above — so an update can never go stale.
4. **List refresh.** `ticket.created`, `ticket.deleted`, or any event for a
   ticket the client does not hold means list membership may have changed, so
   the ticket list refreshes instead. A failed targeted refetch keeps the
   current row — a failed fetch is not evidence the ticket vanished.
5. **Invisible by design.** Event-driven refreshes are not tracked by the busy
   indicator: no progress line, no skeleton — the row simply updates.
6. **Silent degradation.** If the socket cannot connect (proxy blocks upgrades,
   backend down), the app keeps working exactly as before — manual refresh —
   with no error toasts and no console storms. Reconnect tuning and a
   connection indicator are #V6-5's scope.

The client applies **no scoping of its own**: the three server-side gates
decide what arrives, and every refetch goes through the normal `ticket(id)`
query, so the stream can never widen what a session may see. A ticket that
leaves the caller's scope (reassigned away, deleted) disappears on the next
list refresh, exactly as the row-scope rule requires.

**Verified end-to-end** by `frontend/e2e/live-sync.spec.ts`: two real browser
contexts — an agent posts a public reply, an internal note and a status change
while a requester holds the same ticket's drawer open; the requester's drawer
shows the reply and the new status **without a reload** (proven with a
`window` marker a reload would wipe), the internal note never reaches them,
and an out-of-scope session receives **no event at all** (a raw
`graphql-transport-ws` socket on that session's origin gets nothing, with
`connection_ack` as the positive control that the socket was live). Disabling
the transport makes the test fail at exactly the requester-side assertion —
the suite is proven to test live sync, not an incidental refresh.

## The second stream: `userEvents` (in-app notifications, #V6-3)

The notification inbox rides the same socket with its own subscription — but
with the opposite payload philosophy. Where `ticketEvents` carries a minimal
trigger that clients turn into refetches, `userEvents` carries the **complete
rendering snapshot** of one notification row:

```json
{
  "id": "…", "type": "TICKET_ASSIGNED",
  "ticketId": "…", "ticketNumber": "INC-4104",
  "subject": "VPN drops overnight", "actorName": "Sato Rei",
  "detail": null, "read": false, "createdAt": "2026-12-10T05:00:00.000Z"
}
```

so an online recipient can prepend it to the open panel — badge, toast and all
— with **no refetch**. The snapshot is denormalised on purpose: there is no
foreign key from a notification to its ticket, so a deletion notification
still renders after the ticket row is gone.

Scoping is **ownership, not permissions**: the subscription filters
`userId === caller` (the JWT identity) — an equality check, not a guard
lookup. A notification is your own inbox; no permission key widens it, and
the inbox queries (`notifications`, `markNotificationRead`,
`markAllNotificationsRead`) are owner-scoped the same way.

Who receives a row is decided server-side by the notification matrix
(`backend/src/in-app-notifications/notification-recipients.ts`, a pure
function): never the actor; requesters hear about resolution, status changes,
escalations, deletions and public replies on their tickets; the agent/admin
pool about new tickets, assignments, deletions and public replies. Internal
notes and noisy events (tags, subtasks, edits) never notify. Admins also hear
about org-wide settings changes. Rows are **persisted at event time**, so a
recipient who was offline simply finds them at next login — the database is
the durable half, the stream the instant half. The product side (bell, panel,
history page) is documented under [Notifications](../ui/notifications).

## The third stream: `presenceEvents` (presence, #V6-4)

Who is online right now. The payload is a third variant: a one-line
**transition** — `{ userId, online, at }` — against a query that answers the
current state:

```json
{ "userId": "…", "online": true, "at": "2026-12-11T09:00:00.000Z" }
```

- **`usersOnline`** (query) returns the sorted user ids of everyone with at
  least one live WebSocket connection — the client's initial snapshot.
- **`presenceEvents`** (subscription) emits one event per **user-level**
  transition: `online: true` when a user's *first* connection opens,
  `online: false` when their *last* one closes. A user holding two tabs
  produces no event for the second tab and no offline event when one of them
  closes — the registry reference-counts connections, so clients never
  deduplicate.

The registry (`backend/src/presence/presence-registry.ts`) is a pure
in-process map — no database, no timers, no bus of its own — which makes it
the Redis swap seam for multi-instance deployments (#V6-6): the same methods
would sit behind a Redis set of connection keys without touching a resolver.

**Liveness.** graphql-ws keep-alive pings every 12 s and a live peer answers
at the protocol level; a `pong` listener on each socket refreshes its
timestamp. A periodic sweep (every 30 s) drops connections silent for more
than 45 s — strictly a backstop for a close that was somehow missed, since a
graceful close releases the connection immediately through `onDisconnect`
(the acceptance bar, "a closed tab goes offline within the heartbeat
window", is met by the close path itself, not the sweep).

**Privacy — who can see presence.** Presence is visible to **every signed-in
session**: no permission key guards `usersOnline` or `presenceEvents` (the
same reasoning as `systemSettings` and the notification inbox — the only
fact exposed is "this account has an open session", which nothing else in
the product hides). The global JWT guard is the gate: an unauthenticated
socket is closed 4403 at the handshake and can never reach either operation
— pinned by an e2e test with an authenticated positive control proving the
4403 is the auth gate and not a broken proxy.

**Client model.** The web app holds presence as membership-only state
(`onlineUserIds`): a `usersOnline` snapshot during bootstrap, then live
transitions applied on top. It is deliberately **best-effort and silent** —
a failed snapshot fetch leaves the dots as they are and never toasts;
presence is decoration, not a workflow. Surfaces: the online dot and the
"Online now: N" summary badge in User Management, and a `● ` text prefix on
online agents in the assignee pickers (a native `<option>` cannot hold HTML,
so the dot is part of the option text).

Still not here: reconnect reconciliation and a connection indicator (#V6-5).

Two properties are worth knowing for the remaining work:

- **No replay.** Events are delivered to sockets connected at emission time.
  A client that reconnects does not get a backlog; it refetches what it has
  open. That is the documented reconciliation strategy (#V6-5).
- **Single instance.** The event bus is in-process, which matches the pilot's
  single `api` container. The bus sits behind an interface
  (`EventBus`), so a second instance would swap it for a Redis pub/sub
  adapter without touching a resolver or a client (#V6-6, deferred).

## Deployment notes

- **Reverse proxies.** Traefik forwards WebSocket upgrades transparently; the
  subscription route is the existing API route, so the subpath deployment
  (`/ticket-api`) needs no extra rule. Verify from outside with the
  `connection_init` snippet above: an invalid token must close with 4403, and
  a valid one must receive `connection_ack`.
- **Rate limiting.** The GraphQL throttler applies to subscriptions like any
  other operation; `login`-style tight caps do not apply here.
- **Resource profile.** A few MB per running server plus a few KB per
  connected socket — negligible for a pilot group.
