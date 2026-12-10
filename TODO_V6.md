# 📋 TODO Version 6 — Real-Time Updates & Dynamic Sync

_Created: 2026-12-10. This file is the authoritative v6 backlog. Track status here._

## Context & user report (2026-12-10)

- **Reported gap (observed while testing V5-17):** when an agent changes a
  ticket's status or replies to the requester, the requester's open browser
  does **not** update — the new comment/status only appears after a manual
  page refresh. Every session today refetches only when *it itself* performed
  a mutation or reloaded; there is **no server→client push of any kind**.
- **User request (verbatim intent):** "we should make our system dynamic on
  every changes on each other so it will dynamically sync" — when a change
  targets a user who is currently online, pop up a notification and
  auto-refetch the new info. Covers **all roles and events**: requesters,
  agents, admins.
- The owner initially floated **Kafka** for the event stream and **Redis** for
  online-user tracking, and explicitly delegated the architecture: *"i leave
  the architecture to you"* — with the constraint that it must **"not eat
  resources or [be] heavy"**. The decision below follows both.

## Architecture decision (owner-delegated, 2026-12-10)

**Chosen: GraphQL Subscriptions over WebSocket (`graphql-ws` + `ws`), an
in-process event bus inside the existing NestJS API, a permission-filtered
event catalog, and connection-registry presence. No new infrastructure.**

### Why not Kafka ❌

- Kafka is a distributed event-streaming backbone: a separate broker
  (~0.5–1 GB+ RAM), topics/partitions, consumer groups, and monitoring — all
  to operate on a single Ubuntu server.
- Every event this system needs is **born and consumed inside one NestJS
  process** (one backend, one database, no second service, no cross-service
  consumers, no replay requirement beyond seconds — the audit-log table
  already serves replay/audit needs).
- Pilot event volume (ticket updates and comments for one group) is a
  rounding error against what Kafka exists for. It would add a permanent
  operational failure mode to a pilot meant to run unattended, with zero
  upside. **Rejected on the owner's own resource constraint.**

### Why not Redis (yet) ⏸️

- Redis pub/sub earns its place only with **multiple API instances** that
  must fan events out between each other, or for durable cross-instance
  presence. The pilot runs a single `api` container.
- Day-one presence is an in-process WebSocket connection registry
  (`Map<userId, sockets>` fed by the `ws` heartbeat) — zero extra services,
  zero extra memory beyond the connections themselves.
- **Documented scale path (V6-6):** when a second API instance ever appears,
  the in-process bus is swapped for Redis pub/sub behind the same `EventBus`
  interface and the presence registry moves to Redis. No resolver or client
  changes — that is why the interface seam matters now.

### Why WebSocket subscriptions ✅

- The stack is already GraphQL + Apollo on both ends; `graphql-ws` is the
  standard subscription transport for it (built-in auto-reconnect with
  backoff). No new protocol, no new service, no new image.
- The server pushes **only to subscribed sessions allowed to see the event** —
  the same server-side filtering philosophy as the V5-17 search allow-list.
- Resource profile inside the existing Node process: a few MB at baseline,
  a few KB per connected client. Tens of pilot users is negligible.
- Rejected alternatives: **polling** (multiplies GraphQL load and still lags);
  **SSE** (a second protocol for one-way events, while presence naturally
  rides the bidirectional WS connection).

### Event scoping — the security invariant

Every real-time event passes the same gates reads already pass:

1. **WS connection auth** — the session JWT is verified at handshake; an
   unauthenticated socket is rejected (same semantics as the HTTP guards).
2. **Per-event permission filter** — feature type → permission mapping, an
   allow-list in the spirit of `search-permissions.ts`.
3. **Per-row visibility** — the event's target is checked against the
   caller's effective read scope (a requester gets events only for tickets
   they filed **or** are assigned to — the V5-15 rule; internal comments are
   filtered for callers without `comment.readInternal`).

A subscriber must never receive an event for data they could not fetch by
query. Pinned by tests (requester vs agent vs admin), not by review alone.

## Mandatory workflow for EVERY v6 item (no exceptions)

> Same protocol as TODO_V2–V5 / `AGENTS.md`: branch `v6/<slug>` off `main` →
> develop → test → document → changelog → commit → push → PR → self-review →
> squash merge → delete branch → sync main → update this file.

## v6 Backlog

| # | Todo | Scope | Status |
|---|------|-------|--------|
| V6-1 | Real-time backbone (subscriptions + event bus) | `graphql-ws` + `ws` on the NestJS GraphQL server; JWT-authenticated WS connections; `EventBus` interface (in-process implementation first); domain events emitted from services; subscription resolvers scoped by permission **and** row visibility. | ✅ Done (2026-12-10) |
| V6-2 | Live ticket sync (the reported gap) | Events targeting a ticket the user has open or is viewing auto-refresh the surface: drawer (comments/status/resolution), queue rows, kanban cards, KPI bar — targeted refetch, never a full reload. Two-browser e2e: agent replies / changes status → the requester sees it **without refreshing**. | ⬜ Open |
| V6-3 | In-app notifications (toast + bell) | Events targeting an online user pop a toast immediately and accumulate in a notification bell (unread badge, panel, mark-as-read); notifications persist server-side (new table) so missed ones surface at next login. The email outbox stays as-is (email ≠ in-app). Browser-push outside the app is out of pilot scope. | ⬜ Open |
| V6-4 | Presence (who is online) | In-process WS connection registry; online indicators in User Management and assignee pickers; heartbeat cleanup; admin-facing "N agents online" summary. Redis-backed registry deferred to V6-6. | ⬜ Open |
| V6-5 | Reconnect & resilience | `graphql-ws` auto-reconnect with backoff; after a reconnect the client reconciles by refetching open views (missed events are not replayed); when WS is blocked or unavailable (proxy), degrade honestly — the app works exactly as today, with no error storms. | ⬜ Open |
| V6-6 | Scale path: Redis (deferred) | When a second API instance is ever deployed: Redis pub/sub behind the `EventBus` interface + Redis presence registry. Design notes only until then; **not started for the pilot**. | ⬜ Open (deferred) |

## Task details

### V6-1 — Real-time backbone ✅ (done 2026-12-10)

**Why:** nothing can be live until events exist and reach the right sockets.
This is the seam everything else hangs on.

**Scope:**
- Backend: wire `graphql-ws` + `ws` into the existing NestJS GraphQL server
  (Apollo). Verify the exact wiring against the installed NestJS/Apollo
  versions before implementing (source-driven-development; the subscription
  API moved between major versions).
- `EventBus` interface (`publish(event, scope)` / `subscribe(scope, handler)`)
  with an in-process implementation; the interface is the Redis swap point
  (V6-6).
- Event catalog (initial): `ticket.created`, `ticket.updated`,
  `ticket.status_changed`, `ticket.assigned`, `comment.added`,
  `comment.edited`, `comment.deleted`, `subtask.changed`, `tags.changed`,
  `macro.applied`. Emitted fire-and-forget from the services that already
  own the mutations (never breaks the write path — same rule as ES indexing).
- Subscription resolvers: `ticketEvents`, `userEvents` (notifications, V6-3),
  `presenceEvents` (V6-4) — each applying the three scoping gates above
  server-side, per subscription.
- Traefik/compose: the WS upgrade must survive the reverse proxy (the
  `/ticket-api` route already forwards; document the `Connection: upgrade`
  handling in the deployment docs if anything is needed).

**Acceptance:** an authenticated client subscribes and receives only the
events it is allowed to see — pinned by tests for requester vs agent vs admin
(including the internal-comment rule and the filed-OR-assigned row scope); an
unauthenticated handshake is rejected; unit + e2e green.

**Done (2026-12-10).** New `backend/src/realtime/` module: `EventBus`
abstract contract + in-process implementation (Redis swap seam for V6-6),
the 10-event catalog (`macro.applied` dropped — macros are CRUD-only here;
`ticket.deleted` added — deletion must leave every viewer's queue), the
`ticketEvents` subscription, and `ws-auth.ts` (handshake JWT verification →
close **4403** before ack, plus one context factory shared by the HTTP and WS
transports that re-exposes the WS token in the shape the existing guards
read). `TicketsService` emits fire-and-forget after every mutation; a bus
failure never fails the write. The WS server rides the GraphQL path (exact-
path upgrade match, Traefik-safe), so subpath routing needs no change.

*Verified:* backend **388/388** (`tsc --noEmit` clean); `src/realtime` at
100% statements/functions/lines (98% branches); real-socket e2e **5/5**
(4403 unauth, 4403 bad token, ack, requester isolation incl. internal-note
withholding, agent sees all); **runtime probe 12/12** against the live dev
backend (scoped delivery per role, internal withheld, public delivered,
cleanup verified). Docs: `api/realtime` page + docs changelog 1.0.4; BE
changelog 2.0.0-dev.33. No frontend change — consumption is V6-2.

*Traps recorded:* the subprotocol is `graphql-transport-ws` (not the package
name) and the operation message type is `subscribe` (not `start`, the legacy
transport's); `graphql-ws`/`ws` arrive via `@nestjs/graphql`'s dependency
tree — no new direct dependency was needed. The global functions-coverage
gate still fails on pre-existing untested resolvers (V5-11 territory), not
on this change.

### V6-2 — Live ticket sync ⬜

**Why:** this is the exact gap the owner reported — the requester's window
going stale until a manual refresh.

**Scope:**
- Frontend subscribes while signed in; on an event for a ticket in view or
  in a loaded list: update the store directly where the payload carries the
  change (status, tags), otherwise refetch that ticket/list — targeted, never
  `window.location.reload()` and never a full bootstrap.
- Surfaces covered: detail drawer (open conversation, fields, SLA), queue
  table rows, kanban cards, KPI bar, My Queue / At-risk views.
- The client-side row-scoping rule from V5-17's `resolveTicketForHit` applies
  to event-driven updates too (a ticket that vanishes from the caller's scope
  disappears from the views).

**Acceptance:** two real browsers (Playwright, two contexts): the agent
posts an internal-vs-external comment and moves the status → the requester's
open drawer shows the new comment and status **without a reload**, and a
requester without scope never sees the event at all.

### V6-3 — In-app notifications ⬜

**Why:** "pop up notification … when it targets that user that is currently
online" — the owner's words. Events alone (V6-2) update surfaces the user is
already looking at; notifications reach them when they are not.

**Scope:**
- New `Notification` model (user, event type, ticket ref, payload, read flag,
  createdAt) + migration; created server-side when an event targets a user
  (assigned, commented-on by an agent, status changed, …) — persisted so a
  user who was offline at event time sees it at next login.
- Bell in the header (unread count badge), panel with the list, mark-as-read
  / mark-all-read, click navigates via the existing `openSearchResult`-style
  mapping (V5-17).
- Toast for the immediate popup while online (reuse the existing toast
  system); EN + JA strings.
- Cap + pruning policy for the table (e.g. keep N per user) decided during
  implementation and documented.

**Acceptance:** assignment while the target is online → instant toast + bell
badge; reload → unread list persisted; marking read clears the badge; a
requester never receives notifications for tickets outside their scope
(test-pinned).

### V6-4 — Presence ⬜

**Why:** the owner asked to know who is online ("redis for users that are
online to check?" — answered with the in-process registry; Redis only at
multi-instance, V6-6).

**Scope:**
- In-process registry fed by WS connect/disconnect + heartbeat (`ws` ping);
  stale entries swept on a timer.
- `presence` subscription + a `usersOnline`-style query for initial state.
- UI: online dot in User Management and on assignee options; admin summary
  ("N agents online"). Privacy note: presence is visible to signed-in users
  only; document who can see it.

**Acceptance:** two signed-in browsers see each other online within seconds;
a closed tab goes offline within the heartbeat window; presence is not
leaked to unauthenticated sockets (test-pinned).

### V6-5 — Reconnect & resilience ⬜

**Why:** a real-time layer that breaks the app when the network blips is
worse than no real-time layer.

**Scope:**
- `graphql-ws` reconnect with backoff (library default tuned, not reinvented).
- Reconnect reconciliation: refetch the open views / open drawer once after
  each reconnect (missed events are not replayed — the refetch is the
  catch-up).
- WS unavailable (proxy blocks upgrades, backend down): the app must work
  exactly as today — manual refresh — with **no** error toasts, no reconnect
  spam in the console, and the degraded state discoverable in docs.
- Deployment docs: Traefik websocket handling + how to verify from outside.

**Acceptance:** kill and restart the backend → connected clients recover
automatically and show current data; with WS blocked at the proxy the app is
fully usable with zero error noise (e2e-pinned where feasible).

### V6-6 — Scale path: Redis ⬜ (deferred — design notes only)

**Why:** documented so the day-1 in-process choices are provably swappable,
and so nobody adds Redis prematurely.

**Scope (when a second API instance exists):** Redis pub/sub adapter behind
the `EventBus` interface; presence registry moved to Redis (set with TTL per
socket); subscription fan-out unchanged for clients. **Not started for the
pilot** — one `api` container stays the deployment shape.

**Acceptance:** when eventually executed — two API instances behind a
load-balancer, an event published on instance A reaches a subscriber on
instance B; no client change.

## Suggested execution order

V6-1 → V6-2 → V6-3 → V6-4 → V6-5. V6-6 stays deferred until a second API
instance is actually deployed.

## Out of scope (recorded so nobody widens these tickets)

- **Kafka or any external broker** (rejected above — do not reintroduce
  without a multi-service, high-throughput requirement that does not exist).
- Event replay / audit streaming — the existing audit-log table serves that.
- Browser push notifications outside the app (in-app toast + bell only).
- Typing indicators, read receipts, collaborative editing.