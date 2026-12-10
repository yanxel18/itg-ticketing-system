---
slug: /api/realtime
title: Real-Time Subscriptions
sidebar_position: 5
---

# Real-Time Subscriptions

The API can push changes to signed-in clients over WebSocket, so an open
browser updates itself when a ticket changes — no manual refresh. This is the
**real-time backbone** (TODO_V6 #V6-1): the event bus, the subscription
transport and the scoping rules every later real-time feature builds on.

| | |
|---|---|
| Transport | GraphQL subscriptions over WebSocket (`graphql-ws`, subprotocol `graphql-transport-ws`) |
| Endpoint | **the same path as the HTTP GraphQL endpoint** (`/graphql`, or `<API_PREFIX>/graphql` in the subpath layout) |
| Auth | The session JWT, verified at handshake |
| Streams | `ticketEvents` (V6-1). `userEvents` (notifications, V6-3) and `presenceEvents` (V6-4) arrive in later tasks |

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

## Scope of V6-1 — and what is not here yet

The backbone ships the bus, the transport, the auth gate and the first
subscription. **The frontend does not consume it yet** — live in-app refresh
and notifications land in TODO_V6 #V6-2 (live ticket sync) and #V6-3 (in-app
notifications), presence in #V6-4. Until then this page documents the API
surface, not a user-visible feature.

Two properties are worth knowing for those later tasks:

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
