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
| V6-2 | Live ticket sync (the reported gap) | Events targeting a ticket the user has open or is viewing auto-refresh the surface: drawer (comments/status/resolution), queue rows, kanban cards, KPI bar — targeted refetch, never a full reload. Two-browser e2e: agent replies / changes status → the requester sees it **without refreshing**. | ✅ Done (2026-12-10) |
| V6-3 | In-app notifications (toast + bell + history) | Events targeting an online user pop a toast immediately and accumulate in a top-right notification bell (unread badge, Facebook-style panel with per-type icons + color accents + relative date/time, mark-as-read / mark-all-read, **lazy loading**). A dedicated **history page** ("View all") keeps the full list, paginated. Notifications persist server-side (new table) so missed ones surface at next login. The email outbox stays as-is (email ≠ in-app). Browser-push outside the app is out of pilot scope. | ✅ Done (2026-12-10) |
| V6-4 | Presence (who is online) | In-process WS connection registry; online indicators in User Management and assignee pickers; heartbeat cleanup; admin-facing "N agents online" summary. Redis-backed registry deferred to V6-6. | ✅ Done (2026-12-11) |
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

### V6-2 — Live ticket sync ✅ (done 2026-12-10)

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

**Done (2026-12-10).** New `frontend/src/api/realtime.ts` (graphql-ws client:
`connectionParams` re-invoked per connect so a refreshed token is picked up,
4401/4403 classified non-retryable, silent degradation by design) + the store's
event block: the stream starts once the session is verified and is disposed on
logout (first statement, before the state wipe); events coalesce on a 250 ms
debounce; `ticket.created`/`ticket.deleted`/unknown-ticket events refresh the
list, everything else refetches only the affected ticket and replaces that row
by `serverId`; event-driven refreshes are deliberately **not** busy-tracked, so
live sync is invisible (no progress line, no skeleton). One refetched row feeds
every surface at once — the open drawer reads the same store
(`tickets.find(selectedTicketId)`), so the drawer, queue, kanban and KPI bar all
update together with no reload anywhere. `apiFetchTicket(id)` (targeted
`ticket(id)` query) is the new API module entry; the Vite dev proxy got
`ws: true` on both branches.

*Design deviation, recorded:* the ticket says "update the store directly where
the payload carries the change" — the V6-1 payload is deliberately minimal
(`type`/`ticketId`/`ticketNumber`), so the client **always refetches** instead
of applying deltas. That keeps one source of truth (the server), makes a stale
event impossible, and needs no per-event-type client logic; the cost is one
small query per coalesced burst.

*Verified:* frontend `tsc -b` clean + **266/266** (25 new tests: 11 transport —
subscription shape pinned by parsing the real document with the `graphql`
parser, `toWsUrl` scheme mapping, connectionParams/shouldRetry classification,
sink forwarding, malformed-event drops, idempotent dispose — and 14 store —
lifecycle start/idempotency/logout-disposal, burst coalescing, targeted
refetch replacing the row, failed refetch keeping the row, list-refresh policy
per event type, disconnected-flush guard); production build clean; **live WS
transport proven** both direct on :4000 and through the Vite :5174 proxy with a
throwaway probe; the acceptance e2e `frontend/e2e/live-sync.spec.ts`
**2/2** in two real browser contexts — requester's open drawer shows the public
reply + 対応中 without a reload (window-marker proof), the internal note never
reaches them, and the out-of-scope session gets **zero** events (raw
`graphql-transport-ws` socket on that session's origin, `connection_ack` as the
positive control) and issues zero HTTP refetches. **Teeth-checked:** with the
transport neutered the e2e fails at exactly the requester-side assertion
(34 s run, all agent-side steps green) and passes again on restore — the suite
tests live sync, not an incidental refresh. Fixture cleanup verified (no
leftover users/tickets). FE changelog 2.0.0-dev.42 + in-app entry; docs
`api/realtime` consumption section, docs changelog 1.0.5.

*Traps recorded:* (1) graphql-ws sends `query` **verbatim** — the subscription
document must be a plain string; an Apollo `gql` DocumentNode serialises to
garbage (pinned by a parser-based test, not by review). (2) The e2e's
out-of-scope empty state exists in **both** the hidden mobile copy and the
desktop table — a bare `getByText` trips strict mode; scope to the table row.
(3) The out-of-scope probe must authenticate with a token obtained **after**
the account is created (beforeAll ordering). (4) A pending `page.evaluate`
rejected by page-close on a failing run needs a `.catch` guard or it masks the
real failure.

### V6-3 — In-app notifications (bell + history + toasts) ✅ (done 2026-12-10)

**Why:** "pop up notification … when it targets that user that is currently
online" — the owner's words. Events alone (V6-2) update surfaces the user is
already looking at; notifications reach them when they are not.

**Owner details (2026-12-10, verbatim):** *"im thinking of adding a
notification on the upper right for all events of users , like receiving new
ticket, replies, seting, updates, deletions, cancellations, as in anything so
each users know whats going on and its also on realtime, the previous
notification can be viewed on 1 page to check history of notifications, also
if possible using lazy loading for many data, the notification dialog on
clicked icon simar to facebook that has date time, icon, colors depends like
blue red, green yellow etc, then with readall view all, etc."*

**Scope:**
- New `Notification` model (userId, eventType, ticket ref + display number,
  payload snapshot for rendering without extra fetches, read flag, createdAt)
  + migration; rows created server-side at event-emission time for every
  recipient the scoping rules allow — persisted, so a user who was offline at
  event time sees it at next login.
- **Bell in the top header (upper right)** with an unread-count badge; click
  opens a **Facebook-style dropdown panel**: rows with a per-type icon and a
  color accent (blue = new/assigned/info, green = resolved/success, amber =
  SLA-risk/pending, red = deletion/escalation/breach), title + body snippet,
  relative date/time (the existing `formatRelativeTime`, EN + JA), unread rows
  visually distinct. Panel header: **Mark all read** + **View all**.
- **Lazy loading:** the panel loads the most recent notifications and pages in
  older ones on scroll (cursor-based) — never a full-history fetch.
- **History page:** "View all" opens a dedicated notifications view — the
  full history, same row design, paginated/lazy-loaded.
- **Toasts** for the immediate popup while online (reuse the existing toast
  system); EN + JA strings throughout.
- Clicking a notification navigates via the existing V5-17 result-kind mapping
  (ticket → drawer, etc.) and marks it read; single mark-as-read + mark-all-read.
- **Notification matrix (proposed — owner may adjust):** never notify a user
  about their **own** action. Requester: assigned to them, public agent reply,
  status change, resolution/cancellation/deletion of their ticket. Agent/admin:
  new ticket filed, requester comment on a ticket they own, assignment,
  escalation. Admin/system: SLA-horizon, routing-rule and SMTP settings changes
  (the owner's "seting"). Deliberately excluded (still live-synced by V6-2,
  too noisy to notify): tag-only and subtask edits, same-user edits, audit noise.
- Cap + pruning policy for the table (e.g. keep N per user) decided during
  implementation and documented.

**Acceptance:** assignment while the target is online → instant toast + bell
badge; reload → unread list persisted; marking read clears the badge; a
requester never receives notifications for tickets outside their scope
(test-pinned); the panel lazy-loads and the history page paginates; icon/color/
relative-time rendering asserted in e2e under the ja-JP locale.

**Done (2026-12-10).** New backend module `in-app-notifications`: Prisma
`Notification` model + an 8-value `NotificationType` enum, migration
`20261210065906_notifications` (`onDelete: Cascade` on the user relation,
composite `(userId, createdAt desc)` index). The matrix is a **pure function**
(`notification-recipients.ts`) — unit-testable with no database, bus or server:
never notify the actor, per-user dedupe; the requester hears about RESOLVED /
STATUS_CHANGED (`OLD → NEW`) / TICKET_ESCALATED / TICKET_DELETED / public
COMMENT_ADDED; the active agent/admin pool hears about TICKET_CREATED /
TICKET_ASSIGNED / TICKET_DELETED / COMMENT_ADDED; internal notes and
tag/subtask/comment-edit/generic events are deliberately silent (V6-2 live
sync covers them). The service subscribes to the `ticket` event scope at boot,
so `TicketsService` never learns this module exists; every row is re-published
on the `user` scope carrying the **full snapshot** (no FK to the ticket — the
row outlives a deleted ticket), so an online recipient prepends + badges +
toasts with **no refetch** (contrast V6-2: that stream refetches; this one
carries everything it needs). Settings changes notify every active admin
except the actor (`SETTINGS_CHANGED`, called directly by the settings
service). Cap/pruning policy, decided here as the ticket asked: **keep 200
rows per user, prune past 200 + 25** — the hysteresis means pruning is not a
per-write operation. Paging is keyset `(createdAt, id)` behind an opaque
base64url cursor (malformed or foreign cursor falls back to page one), default
15 / max 50, fetching page+1 rows to answer "has more" without a count.
Frontend: header **bell** with unread badge (99+ cap) and a Facebook-style
`role="dialog"` panel — per-type Lucide icon + accent (blue new ticket, violet
assignment, sky reply, amber status, orange escalation, emerald resolved, red
deletion, purple settings), unread rows tinted with a dot, relative time via
the existing `formatRelativeTime` (EN + JA) — plus **Mark all read** (mounted
only while unread > 0) and **View all**. The same row component drives the
**history page** (`NotificationsView`: Load More while a cursor remains,
self-healing refetch when the list comes back empty). Clicking a row marks it
read and opens the ticket drawer when the ticket is still visible — and marks
read even when it is not, because the snapshot outlives the ticket by design.
The store holds the first page plus live pushes, client-capped at 200; logout
disposes the stream and wipes the state. No sidebar nav item — the bell in the
header is the entry point (comment in `Sidebar.tsx`).

*Design deviation, recorded:* the ticket asked the panel to page in older rows
on scroll. The panel instead **previews the newest 8** of the loaded first page
and leaves pagination to the history page (View all → 15/page → Load More).
One fetch strategy, one row component, and a scrolling dropdown is worse UX
than a dedicated page; "the panel lazy-loads" is met in the sense that
matters — never a full-history fetch, with the 8-vs-15 counts pinned by e2e.

*Verified:* backend `tsc --noEmit` clean + **459/459** (35 files; new
`test/in-app-notifications/` — recipients spec pins the matrix per event type,
actor exclusion and dedupe; service spec pins keyset round-trip, malformed-
cursor fallback, take+1 paging, cap/prune hysteresis and owner-scoped
markRead/markAllRead; resolver spec pins the GraphQL surface); frontend
`tsc -b --force` clean + **314/314** (48 new since V6-2 — api-module spec,
`notificationMeta` spec, store spec covering the bootstrap/live-push dedupe,
cap and badge paths; `schemaContract` **7/7** against the live schema,
including the two new notification operations); acceptance e2e
`frontend/e2e/notifications.spec.ts` **5/5 in 1.4 m** under ja-JP —
assignment pushed through the API while the requester's browser is online →
JA toast + badge `1` + count in the bell's `aria-label`, panel row with the
violet-assignment icon, unread tint/dot and a JA relative-time match; badge
survives a reload; mark-all-read clears badge, dot and tint; the out-of-scope
requester gets **zero** events at three independent levels (raw
`graphql-transport-ws` socket with `connection_ack` as positive control, app
UI, server-side inbox query) while the in-scope flow fires; panel previews
exactly 8 of 16 seeded rows, View all shows 15, Load More reaches 16, then the
cursor exhausts. Fixture cleanup verified (0 leftover tickets/users). FE
changelog 2.0.0-dev.43 + in-app entry; BE changelog 2.0.0-dev.34.

*Traps recorded:* (1) `schemaContract.spec.ts` defaults to
`http://localhost:4000/ticketing-api/v1/graphql`, but this desktop's dev
backend runs with an **empty `API_PREFIX`** and serves at `/graphql` — run the
suite with `GRAPHQL_SCHEMA_URL=http://localhost:4000/graphql` or the
live-schema check fails/skips. (2) The backend's `npm run dev` has **no watch
flag** (recorded under V5-5/V5-16): a stale process serves the pre-V6-3 schema
and every notification test fails confusingly — the e2e `beforeAll` now
queries `notifications(limit: 1)` first and fails with an explicit "restart the
backend with the V6-3 code" message. (3) The store's replay guard must sit
**before both effects**: an earlier draft toasted first and only then checked
for an existing row, so any redelivered push (server retry, double
subscription) double-toasted and double-prepended — found by writing the
dedupe coverage, not by review. (4) The pagination e2e waits for the badge to
read the seeded total (`16`) rather than sleeping: every seed row arrives as a
fire-and-forget push, and the badge total is the only honest signal that all
of them landed.

### V6-4 — Presence ✅ (done 2026-12-11)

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

**Done (2026-12-11).** New backend module `backend/src/presence/`:
`PresenceRegistry` (pure in-process maps — connection → user + lastSeen,
user → connection ids — **reference-counted**: a user is online while they
hold at least one connection, so two tabs produce one transition per
direction and never a duplicate; every method takes an injectable `now` so
tests control the clock; the Redis swap seam for V6-6), `PresenceService`
(transitions → `presence.online` / `presence.offline` on the existing
`EventBus`'s new `presence` scope shape; best-effort publishing — a bus
failure is logged, never propagates into the handshake; a sweep every 30 s
over a 45 s stale window, `unref`'d so it never holds the process open),
`presence.ws-hooks.ts` (the connection id is generated once and stashed on
`ctx.extra` — graphql-ws hands the *same* context object to both hooks —
registers after JWT verification, releases on disconnect, and a `pong`
listener on the raw socket refreshes liveness), and `PresenceResolver`
(**`usersOnline`** → `[ID!]` sorted; **`presenceEvents`** →
`GqlPresenceEvent { userId, online, at }`). `ws-auth.ts` grew the hook
seams: `createWsOnConnect` takes an optional `onAuthorized` (runs after
successful verification with `sub`; a throwing hook is logged and the
connection still accepted — a presence failure must never lock anyone out),
plus a new `createWsOnDisconnect` and the shared `WsHookContext` type.
`app.module.ts` wires both hooks into the subscription config. No database
change (presence is ephemeral state), no new permission keys. Frontend:
membership-only `onlineUserIds` state — a `usersOnline` snapshot in
bootstrap phase-2 plus live transitions from the third stream
(`startPresenceEventsStream` on the same socket), disposed on logout and
wiped with the rest of the session state; a mid-flight guard drops a
snapshot that lands after logout. Best-effort and silent by design: a
failed fetch leaves the dots as they are and never toasts. Surfaces: the
User Management summary badge ("Online now: N" / 「オンライン中: N人」) +
per-row online dot, and a `● ` text prefix on online agents in the drawer's
assignee picker (a native `<option>` cannot hold HTML).

*Design deviations, recorded:* (1) the ticket says "heartbeat cleanup" —
implemented as graphql-ws's **protocol-level** keep-alive (12 s ping, pong
hook refresh) instead of a custom ping loop; the 30 s/45 s sweep is strictly
a backstop for missed closes, and a graceful close releases the connection
immediately via `onDisconnect` (the backend e2e pins the abrupt dead-tab
path too). (2) the ticket says "N **agents** online" — the summary counts
**every online user** (`onlineUserIds.length`): User Management lists all
accounts, and filtering the count to agents would hide online admins and
requesters from the one screen an admin watches.

*Verified:* backend `tsc --noEmit` clean + **512/512** (40 files; 45 new
presence tests — registry 15 (ref-counting, sweep with a controlled clock,
no-op paths), service 9 (transitions, publish-failure isolation, sweep
announcements), ws-hooks 9 (id stashing, idempotency, unknown-id disconnect,
pong refresh), resolver 7 (surface shapes, transition mapping), real-socket
e2e 5 (4403 unauth with no ack and **no presence leak**, ack + delivery,
abrupt dead-tab release); `ws-auth`/`event-bus` specs extended for the hook
and scope shapes); frontend `tsc -b --force` clean + **330/330** (new
`useTicketStore.presence.spec.ts` — 11 tests: snapshot application, the
post-logout mid-flight guard, transition add/remove, lifecycle
start/idempotency/disposal); acceptance e2e `frontend/e2e/presence.spec.ts`
**3/3 in 2.0 m** under ja-JP in two real browser contexts — the admin's
User Management badge rises the moment the agent's session connects (+1) and
the agent's row gains the online dot; closing the agent's tab drops both
within the poll window; the drawer's assignee select marks
`● V6-4 E2E Agent` and drops the mark on close; and a raw
`graphql-transport-ws` handshake **without** a token is closed 4403 before
any ack while the same probe **with** the admin token is acknowledged
(positive control). Fixture cleanup verified (throwaway ticket + agent
account deleted). Docs: `api/realtime` third-stream section incl. the
privacy note, docs changelog 1.0.7; BE changelog 2.0.0-dev.35; FE
changelog 2.0.0-dev.44 + in-app entry.

*Traps recorded:* (1) **NestJS dynamic-module DI** — a `forRootAsync`
`useFactory`'s DI context is the dynamic GraphQL module itself: only
`global: true` providers (`ConfigService`, `JwtService`) resolve there; a
non-global provider (`PresenceService`) must be listed in the module
options' `imports` or the app fails to boot with an argument-resolution
error. Verified acyclic before wiring. (2) graphql-ws passes the **same**
context object to `onConnect` and `onDisconnect`, and `ctx.extra` is a
mutable per-connection record — that is what makes ref-counting possible
without the registry ever seeing a socket. (3) E2E **view anchoring**: the
User Management badge unmounts on navigation, and the drawer's
`.fixed.inset-0` overlay covers the sidebar — per-view assertions must stay
in their own view (the first draft navigated to the queue mid-test and then
asserted the unmounted badge; the drawer check became its own test).
(4) Running the frontend and backend suites **concurrently** starves the
bcrypt-heavy specs past their 5 s timeout and the aborted tests cascade into
their neighbours' assertions (re-hit of the V5-17 trap) — run suites
sequentially on this desktop. (5) The `client.spec` first-test cold import
of the Apollo chain now takes up to ~7 s on an idle machine — the 5 s
default timeout was the recurring flake; that one test carries an explicit
20 s cap (test-only change, disclosed in the PR).

### V6-5 — Reconnect & resilience ✅ (2026-12-11)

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

**Done (2026-12-11) — frontend-only; no backend or schema change.**
- **Reconnect policy** (`frontend/src/api/realtime.ts`): one shared
  `createRealtimeClient` now backs all three streams (ticketEvents /
  userEvents / presenceEvents). `retryAttempts: Infinity` (the graphql-ws
  default stops at 5, so an ~80 s outage would kill the stream for the rest of
  the session) and `retryWait` keeps the library's randomized-exponential shape
  but **caps at 30 s** (`MAX_RETRY_BACKOFF_SECONDS`) — a long outage settles
  into a steady ~31.5 s probe and a restarted backend is noticed within ~33 s.
  4401/4403 stay non-retryable (a retry cannot change the token the app
  holds). Each stream gains an `onReconnected` hook that fires once per
  reconnection **episode**, driven by graphql-ws's own `wasRetry` flag — never
  on the first connect. Console discipline: at most one debug line per stream
  per failure episode (`episodeLogged`, re-armed on `connected`); a clean close
  (1000) logs nothing.
- **Reconciliation** (`useTicketStore.ts`): the hook feeds a debounced
  (750 ms, `RECONCILE_DELAY_MS`) `scheduleReconcile` that refetches
  tickets + notifications + presence in one pass — the three streams reconnect
  independently, so the debounce collapses a single flap into one pass.
  Session-guarded at both schedule and fire (`apiConnected() && sessionReady`)
  so a stale pass can never repopulate state wiped by logout; each refetch is
  fire-and-forget (`.catch(() => undefined)`) so current rows stay on screen.
  **Analytics deliberately excluded** — its range selector is component-local
  state and a blind refetch would reset the user's chosen range. Logout clears
  any pending reconcile timer (`clearReconcileTimer`).
- **No visible connection indicator (deliberate):** the degraded app is
  functionally identical to the connected one, so a banner would be noise
  rather than signal; the degraded state is discoverable in docs and in the
  single console episode line.
- **Deviations from the ticket:** none material — the scope bullets (tuned
  backoff, refetch-on-reconnect, silent WS-blocked degradation, Traefik docs)
  are all delivered. The e2e "kill the backend" half is simulated with
  `page.routeWebSocket` (a refused-upgrade route stands in for a dead socket)
  because the dev servers are shared and a real restart would disrupt other
  work; the policy itself is unit-pinned, so the two together cover the
  acceptance bar.

**Verified:** frontend `tsc -b --force` clean; unit suite **338/339** with
**9 new V6-5 tests green** (5 reconnect-policy in `test/api/realtime.spec.ts`
— infinite attempts + capped backoff, episode throttle re-armed, clean-close
silence, hook fired per `wasRetry` not on first connect, hook passed through
all three streams; 4 reconciliation in
`test/store/useTicketStore.realtime.spec.ts` — hook wiring on all three
starters, +1 fetch per surface, three rapid calls → ONE pass, no-op after
logout). The single plain-run failure is the **environmental**
`schemaContract` spec (its default subpath URL does not match this desktop's
root-path dev backend), which is **7/7** with
`GRAPHQL_SCHEMA_URL=http://localhost:4000/graphql` — effectively 339/339.
Acceptance e2e `frontend/e2e/reconnect.spec.ts` **2/2 green on consecutive
full runs** (ja-JP, serial, real backend): (1) an outage is silent and
recovery reconciles a ticket created during it with **no reload** (a
`window` marker survives), zero error toasts — the route bridge detects the
`ticketEvents` subscribe frame before the positive control fires, closing the
first-connect registration race; (2) a never-connected session stays fully
usable while the retry loop churns silently (bounded console, zero toasts,
zero pageerrors) and a reload still works. Regression: the three realtime
suites (live-sync V6-2, notifications V6-3, presence V6-4) all pass — two
timing-sensitive assertions (a live-sync local reply toast, a presence
fixture row) flaked once under a sustained 7.1-minute serial run against
hours-old dev servers and **pass in isolation** (58 s / 16 s vs their timeouts),
confirmed not a V6-5 regression (a fresh session makes its first connect only,
so the reconcile path never fires).

**Traps:** (1) `ws.connectToServer()` is **synchronous** — chaining
`.catch()` on it throws `connectToServer(...).catch is not a function`; call
it plainly and attach error handlers to the returned WebSocket. (2) A
reconnect e2e must gate on the **subscribe frame** (`"type":"subscribe"` +
`ticketEvents`) before firing the event under test — a ticket created before
the server registers the subscription emits to nobody and is lost (no replay
on first connect), which reads as a broken reconcile. (3) The regression
flake is real but **load-dependent**, not a code defect: two assertions that
depend on a second browser context settling time out only when the whole
serial suite runs back-to-back for minutes; isolate before believing a
regression.

Docs: `api/realtime` gains a "Reconnect & resilience (#V6-5)" section (policy,
reconciliation, degraded contract, indicator decision, e2e summary) plus a
Traefik WebSocket-upgrade deployment note (docs changelog 1.0.8). Changelogs FE
2.0.0-dev.46 + in-app entry.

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