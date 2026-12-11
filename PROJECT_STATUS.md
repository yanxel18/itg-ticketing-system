# 📋 Project Status — Enterprise ITSM Ticketing System

**Overall progress: 22 / 22 tasks done = 100%** (Phase 1–2 complete)

**➡️ Version 2 in progress — see [TODO_V2.md](./TODO_V2.md) for the v2 backlog and the mandatory per-item workflow (test → document → changelog → branch → PR → self-review → merge).**

**➡️ Version 5 in progress — see [TODO_V5.md](./TODO_V5.md) for the v5 backlog (in-house pilot: Ubuntu deployment, data safety, onboarding) and the mandatory per-item workflow.**

**➡️ Version 6 in progress (5 / 6) — see [TODO_V6.md](./TODO_V6.md) for the v6 backlog (real-time updates & dynamic sync: subscriptions, live ticket sync, in-app notifications, presence, resilience) and the mandatory per-item workflow. V6-1…V6-5 done; V6-6 (Redis scale path) deferred until a second API instance is deployed.**

**📡 v6 #V6-1 — Real-time backbone: DONE (2026-12-10).** The system can now push changes to
signed-in clients. The NestJS GraphQL server also serves a `graphql-ws` WebSocket server on
the **same path** as the HTTP endpoint (subpath/Traefik routing needs no change); new
`backend/src/realtime/` module with an `EventBus` abstract contract + in-process
implementation (the Redis swap seam for V6-6), a 10-event catalog emitted fire-and-forget
from `TicketsService` (a bus failure never fails the write), and the `ticketEvents`
subscription. Three scoping gates: JWT verified at handshake (unauthenticated socket →
close **4403** before ack), `ticket.read` enforced by the existing guards, and per-row
visibility resolved from the caller's effective permissions at subscribe time — `ticket.assign`
holders see all events, everyone else only tickets they filed **or** are assigned to, and
internal-comment events are withheld without `comment.readInternal`. The payload is minimal
(`type`/`ticketId`/`ticketNumber`) — clients refetch rather than trust deltas. One context
factory now serves both transports. Verified: backend **388/388** (`tsc --noEmit` clean),
`src/realtime` 100% statements/functions/lines (98% branches), real-socket e2e **5/5**,
runtime probe against the live backend **12/12** (per-role scoped delivery, internal
withheld, public delivered, probe data cleaned up). Docs: new `api/realtime` page (docs
changelog 1.0.4); BE changelog 2.0.0-dev.33. **No frontend change yet** — live in-app
refresh is V6-2, notifications V6-3.

**📡 v6 #V6-2 — Live ticket sync: DONE (2026-12-10).** The originally reported
gap is closed: an agent's reply or status change now reaches a requester's open
window **without a reload**. New `frontend/src/api/realtime.ts` (graphql-ws
client — subprotocol `graphql-transport-ws`, Bearer token via per-connect
`connectionParams`, 4401/4403 classified non-retryable, silent degradation:
no toasts, no console storms) + store event block: the stream starts once the
session is verified, is disposed on logout, coalesces events on a 250 ms
debounce, then **refetches** — the minimal event payload is a trigger, never
data, so nothing can go stale. Events for a ticket the client holds refetch
only that ticket and replace the row by `serverId`; `ticket.created` /
`ticket.deleted` / unknown-ticket events refresh the list instead; a failed
refetch keeps the row (a failed fetch is not evidence the ticket vanished).
Event-driven refreshes are deliberately **not** busy-tracked — live sync is
invisible, the row simply updates. One refetched row feeds every surface at
once (open drawer reads the same store), and the client applies no scoping of
its own: the three server-side V6-1 gates decide what arrives and every
refetch goes through the normal `ticket(id)` query. Verified: frontend
`tsc -b` clean + **266/266** (25 new tests: 11 transport — subscription shape
pinned by parsing the real document with the `graphql` parser — and 14 store),
production build clean, live WS transport proven direct on :4000 **and**
through the Vite proxy (`ws: true`), and the acceptance e2e
`frontend/e2e/live-sync.spec.ts` **2/2** in two real browser contexts: the
requester's open drawer shows the agent's public reply + 対応中 status with no
reload (window-marker proof), the internal note never reaches them, and an
out-of-scope session gets **zero** events (raw `graphql-transport-ws` socket
with `connection_ack` as the positive control) and zero HTTP refetches.
**Teeth-checked:** neutering the transport fails the suite at exactly the
requester-side assertion; restored → green. FE changelog 2.0.0-dev.42 (+
in-app entry); docs `api/realtime` consumption section (docs changelog 1.0.5).
Next: in-app notifications V6-3.

**🔔 v6 #V6-3 — In-app notifications (bell + history + toasts): DONE (2026-12-10).** A
header **bell** with an unread badge (99+ cap) opens a Facebook-style panel:
per-type icon + colour accent (blue new ticket, violet assignment, sky reply,
amber status, orange escalation, emerald resolved, red deletion, purple
settings), unread rows tinted with a dot, relative time in EN + JA, **Mark all
read** (mounted only while unread > 0) and **View all** into a paginated
history page. Rows are persisted server-side — new `Notification` table +
8-value enum, migration `20261210065906_notifications` (cascade on user
delete, `(userId, createdAt desc)` index) — so notifications missed while
offline surface at next login. The notification matrix is a **pure function**
(`notification-recipients.ts`): never notify the actor, per-user dedupe;
requesters hear about resolution / status change / escalation / deletion /
public replies, the agent/admin pool about new tickets / assignment /
deletion / public replies; internal notes and noisy events (tags, subtasks,
edits, generic updates) stay silent — V6-2 live sync covers them. Rows are
created by the event bus itself (`TicketsService` never learns the module
exists) and re-published on the new **`userEvents`** subscription carrying a
**full snapshot** — no FK to the ticket, so a row outlives a deleted ticket —
which lets an online recipient prepend + badge + toast with **no refetch**.
Cap/pruning: keep 200 rows per user, prune past 225 (hysteresis, so pruning is
not per-write); keyset `(createdAt, id)` paging behind an opaque base64url
cursor, default 15 / max 50; settings changes notify every active admin except
the actor. Clicking a row marks it read and opens the ticket drawer when the
ticket is still visible — and marks read even when it is not. Verified:
backend `tsc --noEmit` clean + **459/459** (35 files); frontend `tsc -b --force`
clean + **314/314** (48 new; `schemaContract` 7/7 against the live schema,
including the two new notification operations); acceptance e2e
`frontend/e2e/notifications.spec.ts` **5/5 in 1.4 m** under ja-JP — live
assignment through the API → JA toast + badge `1` + styled panel row with the
violet-assignment icon and a JA relative-time match; badge survives a reload;
mark-all-read clears badge, dot and tint; an out-of-scope requester gets
**zero** events at three independent levels (raw `graphql-transport-ws` socket
with `connection_ack` positive control, app UI, server-side inbox query);
panel previews exactly 8 of 16 seeded rows, View all shows 15, Load More
reaches 16, then the cursor exhausts; fixture cleanup verified (0 leftovers).
**Traps recorded in `TODO_V6.md`:** `schemaContract`'s default URL assumes the
subpath prefix while this dev backend serves at `/graphql` (empty `API_PREFIX`
— set `GRAPHQL_SCHEMA_URL`); the no-watch dev backend needs an explicit
restart guard in the e2e `beforeAll`; the store's replay guard must precede
both the prepend and the toast or redelivered pushes double-toast; the
pagination test waits for the badge total instead of sleeping. Changelogs BE
2.0.0-dev.34 / FE 2.0.0-dev.43 (+ in-app entry); docs `ui/notifications` page
(docs changelog 1.0.6). Next: presence V6-4.

**🟢 v6 #V6-4 — Presence (who is online): DONE (2026-12-11).** New
`backend/src/presence/` module: a **reference-counted** in-process registry
(a user is online while they hold at least one WebSocket connection — two
tabs produce one transition per direction, never a duplicate; pure maps with
an injectable clock, the Redis swap seam for V6-6), fed by WS hooks that
register the connection **after** JWT verification and release it on
disconnect (the connection id rides `ctx.extra`, which graphql-ws shares
between both hooks), with protocol-level keep-alive (12 s ping, pong hook)
as liveness and a 30 s sweep over a 45 s stale window strictly as a backstop
for missed closes. GraphQL surface: **`usersOnline`** (the sorted current
set — the client's snapshot) and **`presenceEvents`** (one `{ userId,
online, at }` event per user-level transition). No permission keys: presence
is visible to **every signed-in session** (the documented privacy decision —
the only fact exposed is "this account has an open session"); the JWT
handshake is the gate and an unauthenticated socket is closed 4403 before
the ack, so nothing leaks. No database change, no new dependency. Frontend:
membership-only `onlineUserIds` — a `usersOnline` snapshot in bootstrap plus
live transitions on the same socket, disposed on logout, with a mid-flight
guard that drops a snapshot landing after logout; best-effort and silent by
design (a failed fetch never toasts — presence is decoration, not a
workflow). Surfaces: the User Management summary badge ("Online now: N" /
「オンライン中: N人」) + per-row online dot, and a `● ` text prefix on online
agents in the drawer's assignee picker. **Deviations recorded:** liveness is
graphql-ws's protocol keep-alive rather than a custom ping loop, and the
summary counts **every** online user, not just agents (User Management lists
all accounts). Verified: backend `tsc --noEmit` clean + **512/512** (45 new
presence tests incl. a real-socket e2e — 4403 unauth with no leak, abrupt
dead-tab release); frontend `tsc -b --force` clean + **330/330** (11 new
presence store tests); acceptance e2e `frontend/e2e/presence.spec.ts`
**3/3 in 2.0 m** under ja-JP — two browsers see each other online within
seconds (badge +1, row dot), the closed tab goes offline (badge falls, dot
gone), the assignee select marks `● V6-4 E2E Agent` and drops the mark, and
the unauthenticated raw socket is closed 4403 with an authenticated positive
control; fixture cleanup verified. **Traps recorded in `TODO_V6.md`:** a
`forRootAsync` factory's DI context is the dynamic module — non-global
providers must be in its `imports` (the boot failure that wired this task);
per-view e2e assertions must stay in their own view (the badge unmounts on
navigation, the drawer overlay covers the sidebar); concurrent frontend +
backend suites starve the bcrypt-heavy specs; the `client.spec` first-test
cold import now carries an explicit 20 s cap. Changelogs BE 2.0.0-dev.35 /
FE 2.0.0-dev.44 (+ in-app entry); docs `api/realtime` third-stream section
(docs changelog 1.0.7). Next: reconnect & resilience V6-5.

**🟢 v6 #V6-5 — Reconnect & resilience: DONE (2026-12-11).** Frontend-only;
no backend or schema change. A real-time layer that breaks the app when the
network blips is worse than none, so the client is built to disappear: when
the socket drops the app keeps working exactly as it did before real-time
existed, and when it comes back it quietly catches up on whatever it missed.
`frontend/src/api/realtime.ts` now has one shared `createRealtimeClient`
backing all three streams with a tuned reconnect policy —
`retryAttempts: Infinity` (the graphql-ws default stops at 5, so an ~80 s
outage would kill the stream for the session) and `retryWait` keeps the
library's randomized-exponential shape but **caps at 30 s**, settling a long
outage into a steady ~31.5 s probe so a restarted backend is noticed within
~33 s; 4401/4403 stay non-retryable. Each stream gains an `onReconnected`
hook that fires once per reconnection **episode** (graphql-ws's `wasRetry`
flag — never on first connect), with console discipline of at most one debug
line per stream per failure episode and silence on a clean close. The hook
feeds a debounced (750 ms) `scheduleReconcile` in `useTicketStore.ts` that
refetches tickets + notifications + presence in **one pass** (the three
streams reconnect independently, so the debounce collapses a single flap),
session-guarded at both schedule and fire so a stale pass can never repopulate
state wiped by logout, each refetch fire-and-forget so current rows stay on
screen. **Analytics is deliberately excluded** — its range selector is
component-local and a blind refetch would reset the user's chosen range. No
visible connection indicator (deliberate: the degraded app is functionally
identical, so a banner would be noise). Verified: frontend `tsc -b --force`
clean; unit suite **338/339** with **9 new V6-5 tests green** (the lone
plain-run failure is the environmental `schemaContract` spec, 7/7 with
`GRAPHQL_SCHEMA_URL`); acceptance e2e `frontend/e2e/reconnect.spec.ts`
**2/2 green on consecutive full runs** (ja-JP, serial, real backend) — an
outage is silent and recovery reconciles a ticket created during it with **no
reload** (window marker survives) with zero error toasts, and a
never-connected session stays fully usable while the retry loop churns
silently (bounded console, zero toasts, zero pageerrors); the three realtime
regression suites (live-sync / notifications / presence) all pass — two
timing-sensitive assertions flaked once under a sustained 7.1-minute serial
run and pass in isolation, confirmed not a V6-5 regression. **Traps recorded
in `TODO_V6.md`:** `ws.connectToServer()` is synchronous (no `.catch` chain);
a reconnect e2e must gate on the `ticketEvents` subscribe frame before firing
the event under test (a ticket created before the server registers the
subscription is lost — no first-connect replay); the regression flake is
load-dependent, so isolate before believing a regression. Changelog FE
2.0.0-dev.46 (+ in-app entry); docs `api/realtime` reconnect section +
Traefik WebSocket-upgrade note (docs changelog 1.0.8). **V6 backlog complete
(5/6) — V6-6 (Redis scale path) stays deferred until a second API instance is
actually deployed.**

**📐 v5 #V5-18 — Org-wide SLA at-risk horizon: DONE (2026-12-10).** The horizon is no
longer a per-browser number any user could edit inline on the KPI bar: it is now a
server-persisted org-wide policy — a `SystemSettings` singleton (`system_settings`, fixed
`id = 1`, lazy upsert so a fresh database needs no seed row), added by migration
`20261210025201_system_settings`. `systemSettings` is readable by any signed-in session
(the KPI card, at-risk highlighting and the breach-risk view need it);
`updateSystemSettings` requires the new `system.settingsManage` permission (ADMIN
baseline) and zod-validates whole minutes in 0..10080, failures as the localized
`SLA_HORIZON_INVALID`. The KPI card is read-only with an admin-only **Manage in Settings**
link; Settings → General gained the edit card (Save disabled while the draft equals the
stored value); bootstrap fetches the value and logout resets to the 30-minute default;
offline demo mode still sanitizes local edits. Verified: backend 327/327 + `tsc --noEmit`
clean, frontend 222/222 + `tsc -b` clean (schemaContract 5/5 against the live schema),
live GraphQL probe 12/12 (lazy default, admin update, localized rejection, requester reads
but is denied the write, value survives a real backend restart), headless-Edge CDP UI probe
12/12 including reload persistence; DB left at the 30-minute default. Changelogs BE
2.0.0-dev.31 / FE 2.0.0-dev.40 (+ in-app entry).

**🔽 v5 #V5-16 — Queue filter dropdowns: DONE (2026-12-10).** The queue's free-text
requester/asset boxes are gone: priority, category, environment, department, team,
assignee and the requester's base are labelled dropdowns (new
`frontend/src/components/tickets/QueueFilterBar.tsx` + `frontend/src/store/filterOptions.ts`)
whose options are the canonical constants unioned with live values from loaded tickets,
routing rules and agents — legacy values append rather than hide — with an `unassigned`
sentinel leading the assignee list. Free text stays only for ID/subject; the status pills
moved into the same bar as a `role="group"` / `aria-pressed` button group; a Clear-filters
button appears only while a filter is active; mobile renders the same bar stacked. The
backend ticket-scoped `GqlUser` now returns `base` (BE 2.0.0-dev.30) so the base dropdown
filters end to end, and the offline search fallback matches requester names explicitly
now that the requester box is gone. Verified: frontend 216/216 (schemaContract 5/5 against
the live schema), backend 315/315, `tsc -b` + `vite build` clean, new
`e2e/filter-dropdowns.spec.ts` 3/3 in a real browser (two API-filed tickets from two
requesters exercise priority / unassigned / base CCTY / live department + Clear
restoration + the mobile stacked bar; fixtures cleaned up). Changelogs BE 2.0.0-dev.30 /
FE 2.0.0-dev.39.

**👤 v5 #V5-15 — Role-aware workspace controls: DONE (2026-12-10).** The UI now offers only
what the backend will accept, gated on the session's server-computed effective permissions
(the PR #38/#39 pattern, new `frontend/src/store/permissions.ts` helper — never a hardcoded
role list). Requester kanban is read-only (move chevrons and quick-create rows hidden,
cards still open the drawer); the drawer renders as a view (plain text + the queue's own
status/priority badges instead of controls, tag/subtask/resolution editors hidden); the
queue's bulk checkboxes and bulk tag/note inputs appear only when the session holds
`ticket.update` / `comment.readInternal`; the internal-note tab and other agents' edit
pencils are gone. **New Ticket stays for every role** — filing is `ticket.create`.
Two things the ticket did not file, found while auditing and fixed: the backend read scope
was filed-only (`requesterId = userId`), so tickets *assigned* to a requester were
invisible to them — now filed **OR** assigned, AND-wrapped so it composes with the search
filter — and `TICKET_INCLUDE` shipped every comment to every caller while the write path
already blocked internal notes from non-`comment.readInternal` callers; ticket reads now
filter comments by the caller's visibility. Verified: backend 315/315, frontend 209/209
(schemaContract 5/5 against the live schema), new `e2e/role-aware-workspace.spec.ts` 5/5
in a real browser (OR scope exercised live through the API with a temp ticket + temp
requester, both cleaned up and the DB re-checked empty; read-only kanban/drawer; zero
error toasts; admin controls unchanged). Changelogs BE 2.0.0-dev.29 / FE 2.0.0-dev.38.

**🌙 v5 #V5-19 — Dark-mode hover states: DONE (2026-12-10).** The bug V5-14 filed against
itself is fixed: in dark mode, hovering a sidebar item, a table row action or a secondary
button painted a **near-white** surface under light text — on the account trigger the text
was literally `rgb(241,245,249)` on `rgb(241,245,249)`. Root cause: the theme remap in
`frontend/src/index.css` restates the neutral scale on CSS variables and wins for plain
utilities by **source order**, but Tailwind emits its `:hover` utilities *after* the app's
own rules and the built CSS carries **no `@layer` markers** (Tailwind 3 unwraps them), so
every tie broke on order and Tailwind's light values won. **Fix:** the hover restatements
move into their own block scoped to `.dark` — `.dark .hover\:bg-slate-100:hover` is
specificity (0,3,0) against Tailwind's (0,2,0), so it wins **regardless of order**, with no
`!important` and no dependence on Tailwind's emission sequence. The defect was worse than
filed: the unscoped remap never worked in *either* theme (light hovers were Tailwind's raw
values too — they only looked right because the two coincide in light), so **light mode is
byte-identical after the fix**. Accent hovers are restated only where the *idle* state is
remapped, so a hovered control cannot drop from a light idle colour to a dark accent.
**Verified four ways:** the built CSS shows our rule emitted *first* (28 661) beating
Tailwind's later one (31 690) on specificity — the decisive evidence, since order alone
still favours Tailwind; a new **`e2e/dark-hover.spec.ts`** (20 tests = 10 utilities × 2
themes, synthetic elements, no backend needed) all passing; a **teeth-check** that strips
the `.dark ` prefix and reproduces the bug verbatim (`bg-slate-100` → `rgb(241,245,249)`,
`text-indigo-600` → `rgb(79,70,229)`) while **both light assertions still pass**; and
`tsc -b` + `vite build` clean with 204/205 unit tests (the one failure is the pre-existing
environmental `schemaContract`). **Every `hover:` utility in `frontend/src` was swept** —
36 usages across 15 files resolve to 13 distinct utilities, 11 remapped; the two left
alone are `hover:bg-indigo-700` (its `bg-indigo-600` idle is not remapped either, and a
primary button must not *lighten* on hover) and `hover:shadow-md` (not a colour).
**Traps recorded in `TODO_V5.md`:** the Google Fonts `<link>` stalls the whole navigation on
this desktop because the inline no-flash `<script>` sits *after* it and a classic script
blocks the parser on preceding stylesheets — narrowing `waitUntil` to `domcontentloaded`
changed nothing (~48 s *per test*); aborting the font hosts with `page.route` cut the suite
to 2.8 min. Measuring the built CSS has three traps of its own: `indexOf` finds *our* rule
(it is a substring), `\:` is an escaped colon **inside a class name** so counting `:` toward
specificity makes the two look tied, and **the offsets are not stable** (they moved ~29
bytes when changelog prose was reworded — Tailwind's content scanner reads every source
file). And a build run *before* the last edit proves nothing: an unescaped apostrophe in the
new changelog string broke the module graph and two unrelated-looking e2e failures were
self-inflicted, not environmental. Frontend changelog 2.0.0-dev.37 + in-app entry.

**👤 v5 #V5-14 — Header & account-menu overhaul: DONE (2026-12-10).** The pilot UI's
demo-era chrome is gone. The sidebar avatar is now a real **account menu**
(`components/layout/AccountMenu.tsx`): name + role on the trigger, **My Profile** and
**Sign out** in the panel, rendered in both sidebar widths so the control survives the
collapsed rail, and working inside the mobile drawer. It is keyboard-accessible as a
`role="menu"` — arrow keys cycle, Home/End jump, Escape closes and returns focus to the
trigger, outside `mousedown` dismisses, and opening moves focus to the first item.
`TopHeader.tsx` went **119 → 56 lines**: mobile menu button, debounced global search and
New Ticket, nothing else. Removed with it: the **Jump-to** box (global search already
covers ticket numbers — ES indexes `ticketNumber`), the **"acting as" agent selector**
(`setCurrentUser` swapped the session identity in the browser only — a trust hazard once
real accounts exist; the store action stays for the offline demo path) and
`SignInControl` (**deleted** — the signed-out state is the full-screen login page). Dead
i18n keys pruned from **both** bundles (`header.*` is down to `openNav`; `shell.jumpTo`,
`shell.activeRole` and four `login.*` keys gone) with `shell.accountMenu` /
`accountMenuLabel` added to both; `users.offlineHint` and `profile.offlineHint` reworded
because they pointed at "the top right" for signing in. Docs updated (`ui/sign-in.md`,
`ui/overview.md` + a new "The account menu" section). **Verified:** `tsc -b --force`
clean, 204/205 unit tests (the one failure is the pre-existing `schemaContract` dependency
on a running backend), **7/7** new `e2e/account-menu.spec.ts` tests against the real
backend, JA/EN parity green. **Found while building it, filed as V5-19:** every
`hover:bg-slate-*` control paints the *light* palette under `.dark` — the theme remap in
`index.css` wins by source order for plain utilities but **loses** to Tailwind's `:hover`
utilities, which the build emits after it (measured: remap @28 151, Tailwind @31 343 in a
35 041-byte CSS). Pre-existing and app-wide; the misleading comment that claimed the
opposite is corrected. **Fixed in V5-19 above.** Frontend changelog 2.0.0-dev.36.

**🌍 v5 #V5-13 — Environment-completeness audit: DONE (2026-12-09).** Every deployment-specific value now comes from environment — the user's rule for the Ubuntu/Traefik pilot ("localhost, 127.0.0.1, ports, keys etc. should be on env — front end and backend"). A new **root `.env.example`** is the compose stack's interpolation source (Postgres credentials, `JWT_SECRET`, prefixes, CORS, `SMTP_ENC_KEY`, rate limits, ES node, `VITE_*` build args, nginx runtime vars, `WEB_PORT`), with `${VAR:?…}` **fail-fast** interpolation so `docker compose up` without a filled `.env` errors with instructions instead of booting on defaults. The **web image no longer bakes in paths**: `VITE_*` arrive as build args and runtime nginx vars render through an envsubst template (`frontend/nginx/default.conf.template`, replacing the static `frontend/nginx.conf`). Backend gained a **`CORS_ALLOW_LOCALHOST`** toggle (default `true`; `false` in production closes the localhost-origin exception) and `SMTP_ENC_KEY` documentation; the frontend dev proxy target moved to `VITE_DEV_PROXY_TARGET` (loadEnv-only, never bundled). New **guard specs on both sides** scan the sources for env reads and assert every key is declared in the matching `.env.example` — with teeth-checks so they cannot pass vacuously. Installation + configuration docs rewritten around the three-`.env`-files layout. **Verified:** backend `tsc --noEmit` clean + 282/282; frontend `tsc -b` clean + 205/205 + clean production build; both Docker images build; the compose stack comes up fully healthy; five runtime probes through nginx green (index 200, health reports DB up, login → token + 24 permissions, Bearer `me`, unauthenticated → 401). **Traps recorded in `TODO_V5.md`:** compose healthchecks must probe `127.0.0.1` not `localhost` (busybox wget resolves `::1` first; the API binds IPv4-only — the check failed 13× against a healthy app); a `${VAR:?message}` containing `: ` must be quoted in YAML; `POSTGRES_PASSWORD` applies only at first volume init; and the production image disables GraphQL introspection, so `schemaContract.spec.ts` must point at a dev backend. Changelogs FE 2.0.0-dev.31 / BE 2.0.0-dev.22.

**🗄️ v5 #V5-2 — Prisma migration baseline: DONE (2026-12-09).** The schema now has a real
`prisma/migrations/0_init` baseline (generated via `migrate diff --from-empty`, reviewed
statement by statement — 9 enums, 14 tables, 18 indexes, all FKs). `migrate deploy`
against an empty database produces the full schema and the seed then runs on top of it
(verified end-to-end on a scratch DB); the `db push`-created dev DB was baselined with
`migrate resolve --applied 0_init` and a drift check reports no differences. The api
container **no longer mutates the schema on start** — its CMD was `npx prisma db push
--skip-generate && node …` (a schema change on every reboot, plus an `npx` registry
fetch every start with the CLI pruned); it is now just `node dist/src/main.js`, and
migrations are an explicit one-shot runbook step (`docker compose run --rm api npm run
prisma:migrate`). The `prisma` CLI moved from devDependencies to dependencies so that
step runs inside the image, offline, with the lockfile-pinned version. Verified: image
rebuilt, the one-shot step re-run inside the image against a fresh scratch DB (musl
schema engine) → full schema; recreated api healthy; login through nginx green; backend
`tsc --noEmit` clean + 282/282. Backend changelog 2.0.0-dev.23; no frontend change.

**🚀 v5 #V5-1 — Traefik deployment overlay: DONE (2026-12-09).** New
`docker-compose.traefik.yml` layers the production profile on the base stack: api +
web join Traefik's external network with router/service labels (**Traefik-direct**
routing — `/ticket-api` → api, `/ticket` → web, no double-proxy), publish **no ports**
(`!reset`, Compose v2.24+), pin `TRUST_PROXY=1` on the api so sign-in rate limiting
buckets per real client behind Traefik, and 301 the bare `/ticket` path to `/ticket/`.
Base stack gained a web healthcheck; the nginx template's asset location now serves
immutable cache headers under any base path. **Verified end-to-end in a local Traefik
simulation** (subpath layout on Engine 29.1.3): app + health + login + hashed-asset
probes green, per-client rate-limit buckets proven (one client throttled at attempt 3
with the auth limit at 2/min while a second succeeded in the same window), fail-fast
env guards and port hygiene confirmed; dev stack restored healthy afterwards.
**Traps:** Docker Engine 29 rejects API ≤ v1.41, which kills the Traefik v3.5 docker
provider at boot (3.8.1 works — documented in installation.md); a one-group
redirectregex made `$2` expand to empty and sent `/ticket` to the site root (fixed,
plus the missing `permanent` flag); the overlay's port hygiene drops the Postgres host
port, breaking a host-side CLI backend while it runs. **Server-dependent acceptance
(TLS + reboot on a clean Ubuntu VM) is a user action.** Changelogs BE 2.0.0-dev.24 /
FE 2.0.0-dev.32.

**🌱 v5 #V5-3 — Pilot data strategy & working seed: DONE (2026-12-09).** The seed now has
two profiles behind `SEED_DEMO_DATA`: the **clean pilot profile** (default — permission
catalog, role baselines, reference values, email templates and a bootstrap admin from
`SEED_ADMIN_*`, refusing to create that admin without `SEED_ADMIN_PASSWORD` so no built-in
password reaches a real deployment) and the **demo profile** (the previous full roster).
The seed is testable (`seedDatabase(prisma, options)` + CLI guard, 8 new unit tests) and
**runs inside the production image**: the compiled `dist/prisma/seed.js` was already in the
run stage and all its imports are runtime dependencies, so
`docker compose run --rm api node dist/prisma/seed.js` is the documented one-shot — no
ts-node, no host toolchain. Compose passes `SEED_*` from the root `.env`; the
env-completeness guard now scans `prisma/seed.ts` too. **Verified on scratch databases:**
clean counts `1|24|44|20|3|0|0|0`, no-op re-runs, fail-fast without the password, demo
counts `9|10|4|6` with the documented password, and the in-image + compose-form paths
both create a bcrypt-verifying admin. Changelog BE 2.0.0-dev.25; no FE change.

**🗄️ v5 #V5-4 — Backups & restore runbook: DONE (2026-12-09).**
`scripts/backup-db.sh` writes, per run, an in-container `pg_dump | gzip`
(integrity-checked before it replaces the `.part` file) plus a timestamped copy
of the server `.env` — a DB restore without `JWT_SECRET`/`SMTP_ENC_KEY` is useless.
Retention: newest 14 dumps + newest per ISO week for 8 weeks
(`KEEP_DAILY`/`KEEP_WEEKLY` overridable); `backups/` is gitignored. The restore
runbook lives in the new ops page `docs/operations/backups.md` (schedule via host
cron, stop-api → single-transaction restore → start → verify, all-or-nothing
semantics, pre-upgrade manual backup point). **Acceptance met with a real
restore:** a script-produced dump was restored into a fresh scratch
`postgres:16-alpine` container — row counts identical to the source
(`users=2 admins=1 refs=20 tables=15`), env copy byte-identical; retention
proven separately (30 staged dumps → exactly 9 pruned). Server-side user action:
install the crontab line and point `BACKUP_DIR` off the pgdata volume.
Changelogs BE 2.0.0-dev.26 / FE 2.0.0-dev.33 (no in-app entry — deployment infra).

**🔍 v5 #V5-17 — Permission-scoped search (backend half): DONE (2026-12-09).**
Closes the security gate that blocked the pilot accounts: the `search` query was
guarded only by `ticket.read` while the Elasticsearch index held user, macro and
audit documents, so a REQUESTER's search returned user records. Search hits are
now filtered **in the query** by the caller's effective permissions —
`search-permissions.ts` holds the single doc-type → permission allow-list
(ticket/team → `ticket.read`, macro → `macro.read`, reference → `reference.read`,
routing → `routing.read`, audit → `audit.read`, user → `user.manage`), and
`SearchResolver` resolves the allow-list from `PermissionsService` before calling
the service. An **allow-list** (not a deny-list) so a stale or vestigial doc type
is invisible to everyone; filtering is an ES `terms` filter rather than
post-filtering so `size` still means "top N hits the caller may see"; and it fails
**closed** — an unresolvable caller or an empty allow-list returns `[]` without
touching Elasticsearch. The index also grew three loaders (`loadTeams`,
`loadRoutingRules`, `loadReferenceValues`, all wired into `reindexAll`), and the
vestigial `comment` type was dropped — no loader has emitted it since V3-5.
**Proven at runtime** (throwaway ES 9.2.3 + seeded probe data, 10/10 checks):
one query, `"Ops"`, returned doc types `audit,routing,team,ticket,user` as admin
and `team,ticket` as a temporary REQUESTER — zero user hits; reindex reported 29
docs across all seven types. Verified the 8.15.x bundled client works against a
9.x server. BE 308/308, `tsc --noEmit` clean; search-module coverage 91.25%
(`search-permissions.ts` 100% on every metric). Changelogs BE 2.0.0-dev.27 / FE 2.0.0-dev.34 + in-app.

**🔍 v5 #V5-17 — Universal search, grouped results UI (frontend half): DONE (2026-12-10).**
The header search box became the application's single search surface: a grouped
results panel (Tickets / People / Teams / Macros / Routing rules / Reference
data / Activity) where **empty groups never render** and a row-scoping layer
intersects ticket/audit hits with the tickets the caller can actually open (the
ES allow-list is type-scoped, not row-scoped). Combobox/listbox semantics —
input keeps focus, arrows move, Enter opens, Escape closes, outside click
dismisses — and every result kind navigates: ticket → detail drawer, activity →
its ticket, person → User Management with the row highlighted, team → queue
filtered to that team, admin entries → the matching Settings sub-page. EN + JA
throughout. **Two backend fixes landed with it:** (1) `search` now throws
`ServiceUnavailableException` when ES is unreachable — an empty list is also the
honest "no matches" answer and the two must not be conflated (frontend: panel
stays closed, queue DB filtering takes over); (2) a live probe found **phantom
docs** — accounts deleted days earlier still returned search hits, because
`reindexAll` is a bulk upsert and un-index hooks exist for tickets only; the
rebuild now drops the index first (probe: create → reindex → findable → delete
→ reindex → 0 hits, old phantoms 0). Also fixed: an empty `ELASTICSEARCH_NODE`
(compose `${VAR:-}` interpolation) silently disabled ES via an invalid client
URL. Verified: BE **332/332**, FE 240/241 (one pre-existing parallel-load
flake, passes alone), new `e2e/search-results.spec.ts` **6/6** in a real
browser (grouping, keyboard, requester scoping, team/user navigation, English
locale). Changelogs BE 2.0.0-dev.32 / FE 2.0.0-dev.41 + in-app; docs
`ui/ticket-queue`, `data/search-index`, `ui/overview` + site changelog 1.0.3.

**👥 v5 #V5-5 — Pilot onboarding & accounts: DONE, PROVISIONING IS THE OWNER'S (2026-12-09).**
The provisioning flow and the user guide are written: `docs/operations/pilot-onboarding.md`
(admin runbook — flow, recommended role split, create-account fields, verification
checklist) and `docs/docs/getting-started/first-steps.md` (one-page non-technical guide —
where to sign in, username vs email, the new-ticket form). **An onboarding blocker was found
and fixed rather than documented around:** sign-in is by username, but
`CreateUserInput.username` was optional and a blank normalised to `null`, so an admin could
create an account that could **never authenticate** with nothing said at creation time — the
failure surfaced only at that person's first sign-in as "invalid credentials". Fixed at every
boundary: the input is now `NON_NULL(String)` (**breaking schema change**), a new
`usernameSchema` requires and trims it, the service reads the parsed value so the stored and
clash-checked usernames are the trimmed one, a new `USERNAME_REQUIRED` code is localized
EN+JA, and the create form marks the field required and blocks a blank submit. Update stays
optional — clearing it on an existing account is legitimate. **Two pre-existing documentation
defects fixed on the way:** `ui/user-management.md` still called email the "sign-in identity"
(wrong since the username sign-in change), and `operations/backups.md` was **orphaned from the
sidebar** — V5-4 claimed a renumbered sidebar, but the sidebar is an explicit `items` array so
the frontmatter `sidebar_position` bumps did nothing and the page was URL-only.
**Not built, now settled:** the first-login password change. The owner decided it is **not
required**, and that was verified rather than taken on trust — grepping the frontend for
`firstLogin|mustChange` returns neither, so there is no first-login detection and no
forced-change flag anywhere; the only password path is the voluntary Profile form, which
requires the current password. Nothing happens on first use and nothing will.
Verified: BE `tsc --noEmit` clean + 310/310; FE `tsc -b` + build clean, 205/205; docs build
green with every sidebar id resolving to a doc and a built page and none orphaned; live API
probes 10/10 (create) and 9/9 (update — blank rejected, **the account still signs in
afterwards**, real renames trimmed, partial-patch contract intact), all probe accounts removed.
**Both open decisions settled 2026-12-10:** the role split is the owner's and **every account is
created by hand** (so the runbook's role table is reference material, not a plan), and a
first-login password change is **not required**. The runbook, `TODO_V5.md` and `AGENTS.md` now
record the decisions instead of the questions. What remains — provisioning the accounts on the
Ubuntu server — is entirely the owner's. Changelogs BE 2.0.0-dev.28 / FE 2.0.0-dev.35 + in-app.

**🩹 Refresh flash: FIXED (2026-12-09).** A page refresh briefly rendered the seed demo state (full sidebar + seed tickets) before the session's real permissions arrived — the store is recreated with demo data on every reload, and the sidebar gate treats a missing permissions list as "demo mode, gate nothing". The workspace now stays behind a "Restoring your session…" screen until `login`/`me` confirms the session (`sessionReady`), and an unverifiable session (expired token, API down) returns to the login screen instead of falling through to demo data. Verified live with a 3s API delay: mid-refresh shows zero menu items and zero ticket rows; FE 202/202. Frontend 2.0.0-dev.30.

**🔑 Username sign-in: DONE (2026-12-09).** Login now takes the account's GID-format **username** (admin: `ad0000001`) instead of email — backend `login` mutation arg, lookup, both sign-in surfaces, locales (EN/JA), `VITE_DEFAULT_LOGIN_USERNAME`, and all specs/e2e/docs updated. Breaking GraphQL change: `login(email: …)` is now rejected. Email remains the contact field everywhere else. Verified at API level (6 probes incl. trim + rejection arms) and in a real browser; FE 199/199, BE targeted 68/68. Changelogs FE 2.0.0-dev.29 / BE 2.0.0-dev.21.

**🔐 RBAC UI gating + duplicate create button: DONE (2026-12-09, PRs #38 + #39 + #40).** A requester session saw admin modules in the sidebar and its bootstrap hard-failed with "API bootstrap failed: Missing permissions: routing.read". Three-PR program: **(1) PR #38** — the auth payload (`login`/`register`/`me`) carries the server-computed effective permissions (role baseline + explicit grants), so the client never mirrors the role matrix. **(2) PR #39** — sidebar nav items and the bootstrap's permission-scoped fetches (routing rules, users) are gated on that list; a REQUESTER now sees only the ticket views + profile + changelog and signs in without an error toast (two-arm headless-Edge verification, ALL PASS; frontend 2.0.0-dev.27). UI-layer gating only — backend guards were already rejecting every forbidden query, so no data was ever exposed. **(3) PR #40** — the duplicate in-page "+ Log Incident" button is gone; the header's "New Ticket" (every screen, every role) is the single create-ticket entry point, and the unused `shell.logIncident` keys were pruned from both locales (frontend 2.0.0-dev.28). A committed mojibake comment in `App.tsx` was repaired in the same PR; a repo-wide scan found no other instance.

**🧱 Structure refactor — long files split into modules: DONE (2026-12-09, PRs #32 + #33).** The three largest frontend files are now module trees behind barrels, so a caller changes a specifier rather than a set of names: `i18n/locales/{en,ja}/` (21 namespace files per locale, 460 keys each — unchanged), `data/seed/` (agents, teams, macros, routingRules, time, and `tickets/part1..5`), and `api/modules/` (12 per-domain modules split on the `// ---- X ----` comments already in `ticketingApi.ts`, plus `api/ticketFields.ts` for the shared field selection). Largest resulting file: 117 lines, down from 730. Literals and function bodies were moved verbatim by throwaway codegen scripts rather than retyped. `useTicketStore.ts` (1268 lines) was examined and **deliberately left alone** — 65 `set(` and 156 `get()` calls with local actions delegating to `api*` twins, so the domains are entangled and splitting it would be a refactor dressed as a file move. Every split was verified by *runtime* equivalence (old and new modules imported side by side and deep-compared, then the probe deleted), plus `tsc -b`, 198/198 tests at each step, a clean build, and browser checks. Two findings recorded in `AGENTS.md`: **`tsc --noEmit` at the `frontend` root checks nothing** (`tsconfig.json` has `files: []`), which retroactively weakens the "`tsc --noEmit` clean" claims in several entries above — those runs verified nothing, though each change was separately covered by its test suite and build; and a test that reads a source file by **hardcoded path** (`test/api/schemaContract.spec.ts`) would have passed green while checking zero operations once `ticketingApi.ts` moved, so it now reads the whole module directory and throws if it finds none.

**🔤 Ad-hoc (2026-12-09): Poppins UI font (PR #35) + Reference Data placeholder fix (PR #36) — DONE.** The interface typeface switched from Inter to Poppins, loaded from the Google Fonts CDN in the four weights the UI uses (400/500/600/700); the change is purely the two font-stack declarations (`tailwind.config.js` `sans`, `index.css` base `html`). Poppins has **no CJK glyphs**, so Japanese text falls back to the system font per glyph — verified in a real browser (EN renders Poppins, JA renders the system face, `document.fonts.check('16px Poppins')` true). The Reference Data fix makes the synthetic `fallback-*` placeholder rows read-only: their Edit/Archive controls were gated only on `isAdmin`, so an admin could "edit" a row that has no database id and the save failed with `REF_VALUE_NOT_FOUND` ("Reference value fallback-TICKET_STATUS-OPEN not found"); the controls now hide for placeholder ids while real rows are untouched. Two-arm headless-Edge verification (real rows still editable with a successful edit+save round-trip; intercepted-empty API shows zero controls on placeholders while the admin-only add-card proves `isAdmin` was true). Both changes carry changelog entries (v2.0.0-dev.25 / dev.26) and AGENTS.md task-log entries.

**⭐ v2 #18 — Tailscale access + CLI-only run: DONE (2026-12-06).** The app runs without docker compose via `start-dev.cmd` (repo root) or `npm run dev` in `backend/` + `frontend/`. Reachable from any tailnet device at `http://<tailscale-ip>:5173` (Vite binds all interfaces; API binds `0.0.0.0:4000`; Vite proxies `/graphql`). Database: PostgreSQL on `localhost:5432` (`docker compose up -d postgres` provides only the DB). Verified at runtime: health ok, HTTP 200 via Tailscale IP, GraphQL login returns ADMIN token through the proxy.

**⏳ v2 #13 — Skeleton loaders + top progress line: DONE (2026-12-09).** First loads now show structure instead of a blank pane: `Skeleton`/`SkeletonKpiRow` and a 7-column `TicketQueueSkeleton` that mirrors the real table's grid so swapping placeholders for rows causes no second reflow, plus an indeterminate `TopProgress` line (deliberately not a percentage — several independent GraphQL calls are in flight at once and there is no honest way to report progress across all of them; it holds open 400ms so a fast response does not flicker). The store gained a `trackBusy` in-flight **counter** behind `busy` — a boolean per action would be cleared by whichever refresh finished last while others were still running — plus `ticketsLoading`/`ticketsLoaded`, so placeholders appear on the *first* load only and a returning visit keeps its rows (verified `pulse: 0, rows: 10`). The empty-state row is suppressed while loading so placeholders and "no matches" cannot both show. Every placeholder is `aria-hidden` with `motion-reduce:animate-none`; dark theme comes free from the `index.css` variable overrides and is asserted on *computed* colour (light `rgb(226,232,240)` → dark `rgb(51,65,85)`) because no component uses Tailwind `dark:`. 6 Playwright tests in `e2e/loading-states.spec.ts`, each proven to fail when its feature is removed, covering Japanese layout and dark theme to the V4-2 bar. Frontend 198/198, full Playwright 25/25, backend 277/277, `tsc --noEmit` clean.

**🗄️ v4 #V4-1 — Raw-SQL safety audit: DONE (2026-12-09).** Documentation-only by the user's 2026-12-08 decision (keep raw queries that are *proven* safe). All 5 `$queryRaw`/`$queryRawUnsafe` call sites — confirmed to be the only ones repo-wide — are documented per-query in `TODO_V4.md`: three are literal SQL with no interpolation, the trend binds its date as a tagged-template parameter, and the single `$queryRawUnsafe` interpolates into an identifier position guarded by a `private` method plus a literal union. This **corrected** the audit's own earlier note, which claimed a runtime "fixed allowlist" that does not exist — the real guard is compile-time and a future `as any` would defeat it, so the source comment now says so. Three tests capture the emitted SQL and assert no caller-controlled text reaches it, and both guards were verified to fail by temporarily injecting a value. A standing "no new raw SQL" rule was added to `AGENTS.md`. Backend 277/277.

**🧩 v4 #V4-5 — Zod runtime validation: DONE (2026-12-09).** `backend/src/common/schemas.ts` (zod 4.6.7) is now the single definition of the identity rules that had been duplicated by hand — the `EMAIL_RE` regex (declared in two files), the 8-character password floor (in `assertStrongPassword` *and* inline in `register`), and the 1–100 name bound. The copies had already drifted: `register` rejected a malformed email as `EMAIL_REQUIRED` while `createUser` used `EMAIL_INVALID` for the same input. Failures map onto the existing `ApiErrorCode` catalog so clients receive the same localized `{ code, message }`. Scoped deliberately: ticket/comment/macro/reference inputs already have `class-validator` DTOs enforced by the global `ValidationPipe`, so a second validator there would have duplicated rather than unified. `assertStrongPassword` kept as the single source for password policy. Two caveats worth recording: Nest's global `ValidationPipe` runs *before* the service, so a DTO violation never reaches zod — and that pipe has no `exceptionFactory`, a **pre-existing** defect returning the untranslated `Bad Request Exception` even under `accept-language: ja` (tracked separately, not caused by this change); and padded email input is rejected by `@IsEmail()` on the DTO, so `emailSchema`'s normalization is a guarantee for callers that bypass the DTO rather than something a GraphQL client observes. Backend 274/274 (15 new tests, including ones pinning `ROLES`/`USER_BASES` against `prisma/schema.prisma` and deriving the `ApiErrorCode` whitelist from the catalog so neither can drift); runtime-verified in Japanese for all three rejection paths plus normalization on the happy path.

**🚦 v4 #V4-3 — Rate limiting: DONE (2026-12-08).** `@nestjs/throttler` applied globally through a GraphQL-aware guard (`backend/src/common/graphql-throttler.guard.ts`): 600 req/min default per client, 10/min on `login`, 240/min on `reindexSearch` (the only mutation needing a tighter cap), health probe exempt via `@SkipRateLimit()`. Client identity comes from the left-most `req.ips` entry (falling back to `X-Forwarded-For`) with Express `trust proxy` set from `TRUST_PROXY`, so clients behind a reverse proxy get separate buckets instead of sharing one. Throttling messages are localized (EN/JA) through a new `RATE_LIMITED_REQUESTS` catalog entry. Two documented deviations from the stock library: the `X-RateLimit-*` headers are disabled because `@nestjs/apollo` never exposes the Express response to a GraphQL context (the base guard dereferenced `undefined` and broke every request), and the 429 is reported in the GraphQL payload rather than as the HTTP status because Apollo resets an executed operation's status to 200. Backend 259/259 (12 new tests driving the real guard); runtime-verified — exactly requests 1–11+ behaved as configured across three distinct clients.

**🛡️ v4 #V4-4 — Helmet security headers: DONE (2026-12-08).** `backend/src/security-headers.ts`, installed in `bootstrap()` before any route. Enforced: `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, COOP/CORP, DNS-prefetch off, `X-Powered-By` stripped. A conservative CSP is also emitted but is **defence in depth only** — every response is `application/json` and the API serves no HTML, so browsers ignore it. HSTS and `upgrade-insecure-requests` are production-only so plaintext LAN/Tailscale deploys keep working. Backend 247/247 at the time, 7 tests (3 driving the real middleware).

**🔒 v2 #5 — Security audit: DONE (2026-12-07).** See [SECURITY_AUDIT.md](./SECURITY_AUDIT.md): 12 findings triaged — 7 fixed (fail-fast strong JWT secret + rotation, non-public `register`, CORS allowlist, per-IP login throttling with 429 lockout, `@graphql-tools/utils` override, bcrypt 12, password/email validation) and 5 documented as accepted risks/recommendations. Backend: 129/129 tests, coverage gate met (95.6% stmts / 96.9% lines), runtime-verified (CORS, auth-required register, login via Tailscale proxy).

**📁 v2 #6 — Subpath deployment: DONE (2026-12-07).** Frontend serves at `/ticketing/` (`VITE_BASE_PATH`) and the backend at `/ticketing-api/v1` (`API_PREFIX`: GraphQL at `/ticketing-api/v1/graphql`, health under the prefix) — Traefik-ready and env-driven. The Vite dev proxy derives its rule from `VITE_API_URL`; empty vars keep the root layout, so docker-compose is unaffected. Backend 141/141 tests (coverage gate met), frontend 94/94 + clean build; runtime-verified (prefixed health 200, root health 404, app + assets under `/ticketing/`, login through the subpath proxy).

**💾 v2 #7 — Data persistence: DONE (2026-12-07).** Every user mutation now goes through the GraphQL API when connected (create/edit tickets, comments, subtasks, tags, macros, routing rules, bulk actions); data lives in PostgreSQL and survives refresh/restart. Offline (no token) behavior unchanged. Fixed a latent bug found via browser e2e: server-backed tickets are now mutated by UUID (`serverId`) instead of the display number, and backend ticket input DTOs got `class-validator` decorators so the whitelist `ValidationPipe` no longer strips `category`/`environment`/`asset`. Frontend 121/121 tests + coverage gate met (96.5% stmts / 100% lines), backend 141/141; runtime-verified end-to-end in the browser (create → reload → still there; status edit → persisted in DB).

**🔒 Auth wall hardening: DONE (2026-12-07).** The frontend now requires sign-in: signed-out visitors see only a full-screen login page (no tickets/users/demo data anywhere), and Sign Out wipes all session data from the screen. The backend was already protected — global `JwtAuthGuard` on every GraphQL operation plus per-operation `PermissionsGuard` RBAC; only `login` and `health` are public. Frontend 137/137 tests + coverage gate met; browser-verified (login gate, failed-login toast, workspace load, sign-out wipe).

**🗄️ Database audit: DONE (2026-12-07, 2.0.0-dev.9).** Foreign keys complete (cascade for ticket children, restrict for user references); indexes cover all hot paths — plus a new `tickets(status, createdAt DESC)` index for the default queue sort. DB views/stored procedures reviewed and intentionally not adopted (business logic lives in the Prisma service layer).

**📧 Email notification system (v2 #9): DONE (2026-12-07, 2.0.0-dev.10).** SMTP settings + template manager + auditable outbox in a new admin view. Triggers: ticket created → requester, assigned → assignee, status change up to Resolved → requester. Notifications are skipped entirely until an admin configures SMTP; delivery failures are recorded as FAILED outbox rows and never break ticket operations. SMTP password stored AES-256-GCM encrypted, never exposed.

**⚙️ Settings page (v2 #16): DONE (2026-12-07, 2.0.0-dev.11).** New "Settings" view with sub-pages: General, Users & Roles, Permissions (role baseline grants + per-user grant/revoke), Reference Data, Routing Rules & Macros mirrors, and embedded Email settings. Backend exposes `roleGrants` and `userGrantOverview` queries (admin-guarded).

**📊 Analytics dashboard (v2 #15b): DONE (2026-12-08, 2.0.0-dev.12).** New "Analytics Dashboard" view built on recharts: KPI cards, created-vs-resolved trend, SLA-compliance gauge, status & priority donuts, resolution-time stats, category and per-agent workload charts, with a 7/30/90-day range selector. Backed by an `analytics(rangeDays)` GraphQL query guarded by a new `analytics.read` permission (ADMIN + AGENT). CSAT omitted (not in the data model).

**🔐 V4-4 — HTTP security headers: DONE (2026-12-08, backend 2.0.0-dev.16).** The API set no security headers at all; it now installs `helmet` as the first middleware in `bootstrap()`. New `backend/src/security-headers.ts`. The **enforced** protections are `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy`/`Cross-Origin-Resource-Policy: same-origin`, `X-DNS-Prefetch-Control: off`, `Origin-Agent-Cluster`, `X-Permitted-Cross-Domain-Policies: none`, and the `X-Powered-By` fingerprint stripped. A conservative CSP is also emitted but is **defence in depth only**: every response is `Content-Type: application/json` and the API serves no HTML (no playground), and browsers only evaluate a CSP against a parsed document — so an earlier `connect-src` / `CSP_CONNECT_SRC` configuration was removed as dead code. HSTS and `upgrade-insecure-requests` are **production-only**; helmet enables both by default and either would force the documented plaintext LAN/Tailscale deployments onto HTTPS. Backend 247/247 tests (7 new, 3 of them driving the real middleware), `tsc --noEmit` clean; verified live on `/health` and by signing in end-to-end in the browser with zero console errors.

**🈺 V4-2 — Japanese UI layout audit: DONE (2026-12-09, frontend 2.0.0-dev.22).** Japanese labels are longer than English and CJK has no word breaks, so fixed widths, `truncate` and non-wrapping rows silently clip. jsdom cannot measure any of that, so `frontend/e2e/japanese-layout.spec.ts` drives the real app at 1440×900 under `ja-JP` and asserts on geometry; Playwright is added as a devDependency behind `npm run test:e2e`. 19 tests cover the login screen, the persistent chrome, all 11 nav screens, 4 screens under the **dark** theme, and the ticket table, with screenshots in `frontend/test-results/` for manual review. **The audit is scoped to app-authored chrome, not record data** — the first two drafts flagged truncated ticket titles and descriptions, which is correct behaviour in any language; a clipped value now only counts when the user has no recovery path (no tooltip, no edit). **Two real defects found and fixed:** the document kept `lang="en"` after switching to a stored Japanese preference, so screen readers used an English voice for Japanese text; and a routing-rule category on the macros screen (121px in a 110px box) was truncated with no tooltip and no in-place edit. Frontend vitest 193/193, `tsc --noEmit` clean, Playwright 19/19. Backend untouched.

**🎨 TODO_V2 #12 — Lucide icons everywhere: DONE (2026-12-09, frontend 2.0.0-dev.23).** Audited before assuming work: `lucide-react` was already the only icon source across 18 components, with no other icon library and the single inline `<svg>` being the deliberate AcmeCorp brand mark. The one real gap was a 🔒 emoji embedded in the internal-note hint's translated string (renders differently per platform font, ignores text colour) — replaced with a Lucide `<Lock>` in EN + JA and verified in the drawer (1 `<svg>`, 0 emoji). **Found an unrelated real bug while probing network traffic:** `EmailOutbox($limit: Float)` and `UpdateSmtpSettings($port: Float)` declared decimal types where the backend declares `Int`, so both operations were rejected with `GRAPHQL_VALIDATION_FAILED` before ever running — the email Outbox tab could only ever render "empty". Fixed, and confirmed against live schema introspection. The existing tests missed it because every frontend API test mocks Apollo; added `test/api/schemaContract.spec.ts`, which parses the `$var: Type` declarations out of `ticketingApi.ts` and compares them to the live schema, and verified it fails on the original `Float`. Frontend 198/198.

**✅ Version 4 complete (5/5) — see [TODO_V4.md](./TODO_V4.md) for the v4 backlog.** V4-1 raw-SQL audit ✅, V4-2 Japanese UI audit ✅, V4-3 rate limiting ✅, V4-4 helmet ✅, V4-5 zod validation ✅.

**🧹 Repository state (2026-12-09): one branch, `main`, clean tree, local == origin.** All completed-work branches deleted locally and remotely; 12 stale remote refs pruned. Closed **orphan PR #19** (`v3/v3-5-elasticsearch`), which had been left open after the Elasticsearch work reached `main` through a different PR — `main` was strictly ahead of it, so merging would have reverted later work.

**📚 v2 #17 — Docusaurus documentation site: DONE (2026-12-09).** New `docs/` project (Docusaurus 3.10.2, served at the root path, blog disabled) with **25 pages** across six sections (plus a changelog): an introduction, getting started (architecture + technology), an **11-page UI guide** (one page per screen, each with a real screenshot), the API (endpoint, auth chain, permission model, error envelope), the data model (Prisma schema, every enum, the Elasticsearch index), and operations (installation, configuration, security, development). Every factual claim was grounded in source before writing — resolver `@RequirePermissions` keys, the `permission-keys.ts` role baselines, `prisma/schema.prisma`, the error catalog in `api-messages.ts` — rather than written from impression. The build runs with `onBrokenLinks`, `onBrokenMarkdownImages` and `onDuplicateRoutes` all `'throw'` (`onBrokenMarkdownLinks` stays `'warn'` deliberately — markdown links often point at repository files whose paths legitimately differ from doc slugs), which caught a real dead footer link; Mermaid diagrams need `@docusaurus/theme-mermaid` plus an object-valued mermaid theme or they publish as raw fenced text. Screenshots are a **committed recapture tool** (`docs/screenshots.spec.ts` + `playwright.screenshots.config.ts`, documented in `static/img/screenshots/README.md`) rather than exported images, and all visible data is fictional seed data. **Found and documented, not hidden:** `RoutingRule.slaMinutes` is `Number` (Float) in GraphQL but `Int` in Prisma, so fractional values are silently truncated (verified: `45.7` → `45`, no error). Docs build green; served site verified 27/27 routes and all 12 screenshot assets HTTP 200. The app is untouched, so the frontend/backend changelogs deliberately get no entry — the site keeps its own `docs/docs/CHANGELOG.md`.

**✅ All backlogs complete: `TODO_V2.md` 22/22, `TODO_V3.md` 7/7, `TODO_V4.md` 5/5.** No open backlog tickets remain.

**⚠️ Verified gap — a from-nothing install does not seed (found 2026-12-09).** Answering a user's question by *running* the documented commands showed all of them wrong. `npx prisma db seed` is a **silent no-op** (`package.json` has no `prisma`→`seed` block; it exits 0 and seeds nothing — use `npm run prisma:seed`). `npx prisma migrate deploy` **fails with `P3005`** — there is no `prisma/migrations/` directory and the schema was never baselined, so `prisma db push` is the only working path (confirmed: 14 tables exist, `_prisma_migrations` does not). And the **Docker route cannot seed at all**: the Dockerfile's `npm prune --omit=dev` removes `ts-node`, the seed script's only interpreter (verified against the built image), so its comment claiming seeding happens "via `docker compose exec`" described an impossible command — a from-nothing stack comes up with **zero users**. Docs corrected in `docs/docs/operations/installation.md`, `README.md`, `AGENTS.md` and the Dockerfile comment. **Migration half resolved 2026-12-09 (TODO_V5 #V5-2):** `prisma/migrations/0_init` now exists (generated via `migrate diff --from-empty`, reviewed statement by statement), `migrate deploy` against an empty database produces the full schema and the seed then works (verified end-to-end on a scratch DB), the dev DB is baselined via `migrate resolve --applied 0_init` with a clean drift check, and the api container no longer runs `db push` on every start — migrations are an explicit one-shot runbook step (`docker compose run --rm api npm run prisma:migrate`), with the `prisma` CLI moved to runtime dependencies so the step works inside the image. **Resolved 2026-12-09 (TODO_V5 #V5-3):** the compiled seed ships in the runtime image and the documented one-shot is `docker compose run --rm api node dist/prisma/seed.js` (clean pilot profile by default, `SEED_DEMO_DATA=true` for the demo roster) — see the V5-3 entry above.

**⚡ V3-7 — Analytics DB-side aggregation: DONE (2026-12-08, 2.0.0-dev.15).** The analytics query no longer loads every ticket (and its audit-log rows) into the service to count them in JavaScript. Range-independent aggregates (totals, status/priority/category mix, SLA split, per-agent workload) are grouped SQL cached for 60s and invalidated on ticket writes; the created-vs-resolved trend is `date_trunc`-bucketed in the database; resolution statistics use SQL aggregates plus `PERCENTILE_CONT` for the median. A new `tickets."resolvedAt"` column (with indexes) replaces the fragile audit-text match for resolution time — stamped on first terminal transition, preserved across RESOLVED → CLOSED, cleared on reopen. The GraphQL contract is unchanged, so no frontend work was needed. Verified live against PostgreSQL with every value cross-checked against direct SQL; backend 239/239 tests, frontend 193/193.

> ⚠️ **Pre-existing gap:** the backend 90% coverage gate fails on `main` itself (87.3% statements) because several V3-5 search paths and some resolvers lack tests. V3-7 improved it to 84.6% (analytics: 98.6% statements / 100% lines) and added 10 tests for the untested V3-5 indexer. Clearing the gate is tracked in `TODO_V3.md` → Follow-ups and carried into `TODO_V4.md`.

**🔧 V3-7 follow-up fixes: DONE (2026-12-08).** A review of the analytics rewrite found two defects, both fixed before merge: resolution statistics had become range-filtered (they are a lifetime metric and were all-time before), and a `summary()` computation racing a ticket mutation could write pre-mutation data back into the cache. Resolution stats are now range-independent and cached; cache writes are epoch-guarded. Backend 240/240.

_Last updated: 2026-12-09_

**👤 v2 #11 — User profile view: DONE (2026-12-07).** New "My Profile" view (sidebar, every signed-in user) showing account details (name, email, username, base, role, department) plus a change-password form (current password verified server-side, new password ≥8 chars, confirm-match client check; disconnected → sign-in notice). Backend: new authenticated `changeMyPassword` mutation — `bcrypt.compare` on the current password (401 on mismatch), shared strong-password rules, bcrypt re-hash; `AuthUser` exposes `username`/`base`. Frontend 137/137 tests + coverage gate met (96.4% stmts / 99.8% lines), backend 158/158 + gate met. Runtime-verified: GraphQL cycle (wrong current → 401, correct → true, old password rejected after change) and browser e2e (profile details, mismatch toast, successful change + form clear).

**👥 v2 #10 — User management system: DONE (2026-12-07).** New "User Management" view (sidebar, admin-only) listing all accounts with username (GID format like `jt0191340`, not enforced), base (JTY/CGTY/KKTY/MSTY/CCTY), email, fullname, role, and status; admins can create, edit, reset passwords, deactivate/reactivate, and delete users — all persisted via GraphQL. Backend: `User` model gains `username` (unique) + `base` enum; `createUser`/`updateUser` take validated input objects (`class-validator`, whitelist-pipe-safe) with email/username duplicate checks; seed backfills usernames/bases. Frontend 132/132 tests + coverage gate met (96.3% stmts / 99.8% lines), backend 151/151 + gate met (94.9% stmts); runtime-verified (GraphQL CRUD cycle incl. duplicate-email rejection; browser create → row appears → delete → row gone).

_Last updated: 2026-12-07_

## ✅ Phase 1 — Frontend (10/10 done, 100%)

| # | Task | Status | Notes |
|---|------|--------|-------|
| 1 | Scaffold Vite React-TS project (Tailwind, Zustand, etc.) | ✅ Done | |
| 2 | Types + seed data (10 tickets, 5 agents, 4 macros) | ✅ Done | |
| 3 | Zustand store (CRUD, SLA, comments, subtasks, audit) | ✅ Done | |
| 4 | Common components (InlineEditableText, Toasts) | ✅ Done | |
| 5 | Layout (Sidebar, TopHeader) | ✅ Done | |
| 6 | KPI dashboard bar | ✅ Done | |
| 7 | Ticket views (queue table, kanban, drawer, create modal) | ✅ Done | |
| 8 | Admin view (macros & settings) | ✅ Done | |
| 9 | App assembly + clean build | ✅ Done | |
| 10 | Dockerized (nginx container on :8080, verified in browser) | ✅ Done | |

## 🔧 Phase 2 — Backend & Integration (9/12 done)

| # | Task | Status | Notes |
|---|------|--------|-------|
| 11 | NestJS backend scaffold | ✅ Done | Modules, guards, config all in place |
| 12 | Prisma schema | ✅ Done | 9 models, enums, Prisma 6 client generated |
| 13 | JWT auth | ✅ Done | Login/register/me, dual HTTP+GraphQL guard |
| 14 | RBAC permissions | ✅ Done | 18 permission keys, role baselines, per-user grants |
| 15 | GraphQL resolvers | ✅ Done | Tickets, comments, subtasks, macros, routing, users, permissions |
| 16 | Seed script | ✅ Done | `backend/prisma/seed.ts` — 9 users, 10 tickets, macros, routing rules |
| 17 | **Backend tests (90% coverage)** | ✅ Done | 107 vitest tests, 96.8% stmts / 99% lines coverage, gate enforced in `vitest.config.ts` |
| 18 | Frontend GraphQL client (Apollo) | ✅ Done | `src/api/` — client, mappers, typed operations |
| 19 | Rewire frontend store to API | ✅ Done | API-backed store actions + bootstrap on mount |
| 20 | Frontend tests (90% coverage) | ✅ Done | 91 vitest tests, 96.7% stmts / 100% lines coverage |
| 21 | Full docker-compose (postgres + api + web) | ✅ Done | 3 containers, healthchecks, verified via `docker compose up --build -d` |
| 22 | End-to-end verification | ✅ Done | Login, queries, mutations, RBAC denial, and browser sign-in verified through nginx :8080 |
| 23 | Mobile responsiveness | ✅ Done | Off-canvas drawer + hamburger, stacked detail view, mobile ticket card list + unified filter bar; verified at 375px and 1000–1280px |

## 📊 Progress by area

```
Frontend app        ████████████████████ 100%
Backend code        ████████████████████ 100% (tsc --noEmit clean)
Backend tests       ████████████████████ 100% (109 tests, PermissionsGuard regressions added)
Frontend API wiring ████████████████████ 100% (Apollo + JWT + mappers, login fixed to mutation)
Frontend tests      ████████████████████ 100% (91 tests, 96.7% coverage)
Docker full stack   ████████████████████ 100% (postgres + api + nginx, e2e verified)
─────────────────────────────────────────────
TOTAL               ████████████████████  100%
```

## 🎯 Next steps

All planned tasks are complete (22 + the mobile responsiveness follow-up). The full stack runs with `docker compose up --build -d` and is reachable at `http://localhost:8080` (seed credentials: `admin@acmecorp.com` / `Passw0rd!`). Possible future work:

1. CI pipeline running backend + frontend test suites
2. Automated seed step in the api container startup (currently manual `docker exec`)