# Changelog — Backend (ticketing-api)

All notable changes to the backend are documented in this file.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow Semantic Versioning.

## [Unreleased]

## [2.0.0-dev.35] - 2026-12-11

### Added
- **Presence — who is online** (TODO_V6 #V6-4). New `src/presence/` module:
  - `PresenceRegistry` — a pure in-process map (connection → user + lastSeen,
    user → connection ids) that **reference-counts**: a user is online while
    they hold at least one connection, so two tabs produce one transition per
    direction and never a duplicate. Deliberately free of bus/database/
    timers and every method takes an injectable `now` — it is the Redis swap
    seam for multi-instance deployments (V6-6).
  - `PresenceService` — turns registry transitions into `presence.online` /
    `presence.offline` events on the existing `EventBus` (new `presence`
    scope shape `PresenceEvent { type, userId, at }` in `ScopeEventMap`);
    publishes are best-effort (a bus failure is logged, never propagates into
    the handshake). Runs a stale-entry sweep every 30 s over a 45 s window
    (`STALE_AFTER_MS`) as a backstop for missed closes — a healthy connection
    cannot go that long without answering the 12 s protocol-level keep-alive
    ping; the timer is `unref`'d so it never holds the process open.
  - `presence.ws-hooks.ts` — `createPresenceWsHooks(service)` returns
    `onAuthorized` / `onDisconnected`: the connection id is generated once
    and stashed on `ctx.extra` (graphql-ws hands the *same* context object to
    both hooks), the connection registers after JWT verification, releases on
    disconnect, and a `pong` listener on the raw socket refreshes liveness.
  - GraphQL surface: **`usersOnline`** query (`[ID!]`, the sorted current
    set — the client's initial snapshot) and **`presenceEvents`**
    subscription (`GqlPresenceEvent { userId, online, at }` — one event per
    user-level transition). No `@RequirePermissions` anywhere: presence is
    visible to **every signed-in session** (the documented privacy decision,
    same reasoning as `systemSettings` / the notification inbox); the global
    JWT guard is the gate and an unauthenticated socket is closed 4403
    before the ack, so nothing leaks.
- `ws-auth.ts`: `createWsOnConnect` accepts an optional `onAuthorized` hook
  (runs after successful verification with the context + `sub`; a throwing
  hook is logged and the connection still accepted — a presence failure must
  never lock anyone out); new `createWsOnDisconnect`; shared `WsHookContext`
  type documenting why `extra` is typed loosely.
- `app.module.ts`: the GraphQL `forRootAsync` factory now imports
  `PresenceModule` and injects `PresenceService` — a non-global provider is
  **not** visible in a dynamic module's factory DI context (only `global:
  true` providers resolve there); the subscription config wires both hooks.

### Changed
- No database change (presence is ephemeral state; the registry is the only
  storage). No new permission keys.

### Tests
- New `test/presence/` — 45 tests: registry (15 — ref-counting, sweep with a
  controlled clock, no-op paths), service (9 — transitions, publish-failure
  isolation, sweep announcements), ws-hooks (9 — id stashing, idempotency,
  unknown-id disconnect, pong refresh), resolver (7 — query/subscription
  shapes, transition mapping) and a real-socket e2e (5 — 4403 unauth with no
  ack and no leak, ack + delivery, abrupt dead-tab release). `ws-auth.spec`
  and `event-bus.spec` extended for the new hook/scope shapes.

## [2.0.0-dev.34] - 2026-12-10

### Added
- **In-app notification inbox** (TODO_V6 #V6-3). Personal, server-persisted
  notifications, distinct from the email outbox (v2 #9 — email ≠ in-app):
  - New `Notification` Prisma model + 8-value `NotificationType` enum
    (TICKET_CREATED, TICKET_ASSIGNED, COMMENT_ADDED, STATUS_CHANGED,
    TICKET_ESCALATED, RESOLVED, TICKET_DELETED, SETTINGS_CHANGED). Migration
    `20261210065906_notifications`: `onDelete: Cascade` on the user relation
    (deleting an account removes its inbox), composite
    `(userId, createdAt desc)` index for the keyset query. Rows carry a full
    rendering snapshot (ticketNumber, subject, actorName, detail) and **no FK
    to the ticket** — a notification outlives a deleted ticket by design.
  - New `src/in-app-notifications/` module. The notification matrix is a
    **pure function** (`notification-recipients.ts`): never notify the actor,
    per-user dedupe; the requester hears about RESOLVED / STATUS_CHANGED
    (`OLD → NEW`) / TICKET_ESCALATED / TICKET_DELETED / public COMMENT_ADDED,
    the active agent/admin pool about TICKET_CREATED / TICKET_ASSIGNED /
    TICKET_DELETED / COMMENT_ADDED. Internal notes and tag/subtask/
    comment-edit/generic events are deliberately silent (V6-2 live sync
    covers them). The service subscribes to the `ticket` event scope at boot,
    so `TicketsService` never learns this module exists.
  - New **`userEvents`** subscription — the second realtime stream. Each
    created row is re-published on the `user` scope carrying the full
    snapshot (`notification.created`), so an online recipient renders it
    immediately (prepend + badge + toast) with **no refetch**. Owner-scoped:
    the subscription filters `userId === caller` — an equality check on the
    JWT identity, not a permission lookup; a notification is never visible to
    anyone else. `EventBus` publish/subscribe became scope-generic
    (`ScopeEventMap`), so a publisher cannot send a user-scope event on the
    ticket scope and handlers are typed per scope.
  - GraphQL: `notifications(limit, cursor)` → keyset-paginated
    `{ items, nextCursor, unreadCount }`, plus `markNotificationRead(id)` and
    `markAllNotificationsRead`. Paging is a `(createdAt, id)` keyset behind an
    opaque base64url cursor (malformed or foreign cursors fall back to page
    one); default page size 15, max 50; the query fetches page+1 rows to
    answer "has more" without a COUNT. `markRead` is scoped by `userId` in
    the where clause, so a guessed id can never touch another user's row.
  - Cap/pruning policy: keep the newest **200 rows per user**, pruning once
    the count exceeds 225 (hysteresis — pruning is not a per-write operation).
  - Org-wide settings changes notify every active admin except the actor:
    updating the SLA at-risk horizon now also raises a `SETTINGS_CHANGED`
    row per admin ("SLA at-risk horizon: 30 → 45 min"), fire-and-forget — a
    notification failure never fails the settings write.
- Tests: new `test/in-app-notifications/` — recipients spec (matrix per event
  type, actor exclusion, dedupe), service spec (keyset round-trip,
  malformed-cursor fallback, take+1 paging, cap/prune hysteresis,
  owner-scoped markRead/markAllRead, snapshot push per row), resolver spec
  (GraphQL surface + owner scoping).

### Changed
- `RealtimeEvent` gained optional V6-3 enrichment fields (`actorId`,
  `subject`, `oldStatus`/`newStatus`, `excerpt`) so the notification listener
  can build rows without a second round-trip to the (possibly already
  deleted) ticket. **The `ticketEvents` wire payload is unchanged** — the
  subscription resolver still maps only `type`/`ticketId`/`ticketNumber`, so
  no existing client sees the extra fields.

## [2.0.0-dev.33] - 2026-12-10

### Added
- **Real-time backbone: GraphQL subscriptions over WebSocket** (TODO_V6
  #V6-1). The Apollo driver now also serves a `graphql-ws` server on the
  GraphQL path (subprotocol `graphql-transport-ws`), so subscriptions ride
  the existing endpoint — no second port, and the subpath/Traefik routing
  needs no change. New `src/realtime/` module:
  - `EventBus` — abstract publish/subscribe contract used as the DI token;
    the in-process implementation is deliberately trivial (the pilot runs a
    single `api` container) and sits behind the interface so a Redis pub/sub
    adapter can replace it at multi-instance scale (#V6-6) without touching
    a publisher or subscriber.
  - Event catalog — `ticket.created/updated/status_changed/assigned/deleted`,
    `comment.added/edited/deleted`, `subtask.changed`, `tags.changed`.
    Emitted fire-and-forget from `TicketsService`: a bus failure never fails
    the write that triggered it (same rule as ES indexing).
    `macro.applied` is intentionally absent — macros are CRUD-only here, so
    applying one flows through the update/comment events.
  - `ticketEvents` subscription — requires `ticket.read` via the standard
    guards, and filters every event through a pure visibility function:
    `ticket.assign` holders see all ticket events; everyone else only events
    for tickets they filed **or** are assigned to (the V5-15 row scope);
    internal-comment events are withheld from callers without
    `comment.readInternal`. Permissions are resolved from the caller's
    effective grants at subscribe time, so a grant change takes effect on
    the next event. Payload is minimal (`type`, `ticketId`, `ticketNumber`) —
    clients refetch rather than trust deltas.
  - WS handshake authentication — `onConnect` verifies the session JWT from
    `connectionParams.authorization` (bare token or `Bearer ` prefix); an
    unauthenticated or invalid socket is closed with **4403** before it is
    acknowledged. The same JWT also feeds a shared GraphQL `context` factory
    that re-exposes the WS connection's token in the shape the global
    `JwtAuthGuard`/`PermissionsGuard` already read, so subscription operations
    pass the existing auth stack unchanged.
- Tests: `src/realtime/` is covered at 100% statements/functions/lines
  (98% branches); a real-socket e2e suite
  (`test/realtime/ticket-events.e2e.spec.ts`, 5 tests) pins handshake
  rejection, ack, requester isolation (own tickets only, internal notes
  withheld) and agent visibility; `TicketsService` gained event-emission
  tests including the bus-failure isolation rule.

### Changed
- `GraphQLModule` context factory is now transport-aware
  (`buildGraphqlContext`): one factory serves both the HTTP and WebSocket
  paths by branching on the first argument. Behaviour for HTTP is unchanged.

## [2.0.0-dev.32] - 2026-12-10

### Changed
- **`search` distinguishes "unavailable" from "no matches"** (TODO_V5
  #V5-17, frontend half). When Elasticsearch is enabled but unreachable, the
  resolver now throws `ServiceUnavailableException` instead of returning `[]`
  — an empty list is also the honest answer for "nothing matched", and the
  two must not be conflated. Clients treat the error as "fall back to
  database `contains` filtering"; the message is an internal degraded-state
  signal and no UI renders it. A caller whose permission allow-list unlocks
  no doc type still gets `[]` without probing Elasticsearch.

### Fixed
- **An empty `ELASTICSEARCH_NODE` no longer disables search silently.**
  Docker Compose interpolates `${ELASTICSEARCH_NODE:-}` to `""` when the
  variable is absent, and `""` reached the ES Client constructor as an
  invalid URL. The value is now trimmed and an empty string counts as unset,
  so the documented default (`http://localhost:9200`) applies.
- **`reindexAll` drops the index before rebuilding** (TODO_V5 #V5-17
  follow-up, found by live probe). A bulk upsert only writes the documents
  its loaders produced, and per-delete un-index hooks exist for tickets
  alone — a user, macro, routing rule or reference value deleted since the
  last rebuild kept its document forever, and the new grouped results panel
  would have offered hits pointing at nothing. The rebuild is now truly
  full; the drop-and-recreate window lasts seconds and is admin-triggered
  only.

## [2.0.0-dev.31] - 2026-12-10

### Added
- **Org-wide SLA at-risk horizon as server-persisted policy** (TODO_V5
  #V5-18). New `SystemSettings` singleton (`system_settings`, migration
  `20261210025201_system_settings`) behind a new `settings` module: the
  `systemSettings` query is open to any signed-in session (the KPI bar and
  the queue's at-risk highlighting need the value), while
  `updateSystemSettings` requires the new `system.settingsManage`
  permission (ADMIN baseline, seeded). The horizon is validated with zod —
  an integer between 0 and 10080 minutes, rejected with the localized
  `SLA_HORIZON_INVALID` message — and replaces the old per-browser inline
  control that let every session diverge from every other.

## [2.0.0-dev.30] - 2026-12-10

### Added
- **`GqlUser` (the ticket-scoped people type) now carries `base`** (TODO_V5
  #V5-16), the requester's business-unit base from the account model. The
  ticket queue filters on it; the field is nullable because historical
  accounts may not have one, and no resolver logic changed — the value was
  always on the user record, the ticket query simply never selected it.

## [2.0.0-dev.29] - 2026-12-10

### Changed
- **The requester read scope is now "tickets filed by OR assigned to me"**
  (TODO_V5 #V5-15). `tickets.findAll` previously narrowed callers without
  `ticket.assign` to `requesterId = userId` alone, so a ticket assigned to a
  requester was invisible to the person it was assigned to. The scope is
  applied as an `AND`-wrapped `OR` so it composes with the search filter's
  `OR` instead of overwriting it, and `findOne` accepts the same two
  relations for the access check.

### Fixed
- **Internal notes no longer leak through the read path.** `TICKET_INCLUDE`
  shipped every comment to every caller while the write path (`addComment`)
  already rejected internal notes from callers without
  `comment.readInternal` — the API handed over exactly what the UI is told to
  withhold. Ticket reads (list, detail and the post-update response) now
  filter comments by the caller's visibility, so callers without
  `comment.readInternal` receive only `PUBLIC` comments.

## [2.0.0-dev.28] - 2026-12-09

### Changed
- **BREAKING: `CreateUserInput.username` is now required.** Sign-in looks
  accounts up **by username**, so an account created without one could never
  authenticate — and nothing said so at creation time. `username` was optional
  in the DTO and `normalizeUsername` turned a blank into `null`, so the failure
  surfaced only when the person first tried to sign in and was told their
  credentials were invalid. The field is `@MinLength(1)` / `NON_NULL(String)`
  on the input, enforced by `usernameSchema` in `common/schemas.ts`, and read
  from the **parsed** value in `UsersService.create` so a padded username is
  stored trimmed rather than storing the raw input.
  Clients sending `createUser` without a username now get
  `GRAPHQL_VALIDATION_FAILED` instead of a silently unusable account.
- **A blank username is also rejected on update.** `UpdateUserInput.username`
  stays `@IsOptional()` — it is a partial patch, so omitting the field leaves
  the username unchanged — but a value that trims to empty is now rejected with
  `USERNAME_REQUIRED` rather than normalized to `null`. Blanking it would lock
  the account out permanently with nothing on screen to explain why;
  deactivating the account is how access is removed. The edit form enforces the
  same rule, so the UI cannot offer an action the API refuses.
- `UsersService.create` checks the username clash against the trimmed value
  from the parsed input, matching what is stored.

### Added
- **`USERNAME_REQUIRED` error code** in the `ApiErrorCode` catalog, with
  English and Japanese copy. Sign-in is by username, so a blank username is a
  hard failure rather than something to normalise away.
- **Pilot onboarding runbook** — `docs/operations/pilot-onboarding.md`: the
  account-provisioning flow, a recommended role split, per-account
  verification steps, and an explicit note that the roster split and the
  first-login-password-change question are **open decisions**, not settled
  policy.

### Fixed
- `docs/sidebars.js` now lists `operations/backups`, which was **orphaned from
  the navigation** since it was added: the sidebar uses an explicit `items`
  array, so the frontmatter `sidebar_position` bumps made in the backups task
  had no effect and the page was reachable only by direct URL. The
  `sidebar_position` values of the Operations pages are corrected to agree with
  the array.

## [2.0.0-dev.27] - 2026-12-09

### Added
- **Server-side permission scoping of search hits (TODO_V5 #V5-17, backend
  half — security).** The `search` query only requires `ticket.read`, but the
  Elasticsearch index also holds user, audit and macro documents, so every
  `ticket.read` holder — including REQUESTERs — could surface user records
  through search. Hits are now filtered against the caller's effective
  permissions through an allow-list (`src/search/search-permissions.ts`):
  `user` requires `user.manage`, `audit` requires `audit.read`, `routing`
  requires `routing.read`, etc. The filter runs **inside Elasticsearch** (a
  `terms` filter on the `type` keyword field), so `size` still means "top N
  hits the caller may see". An unresolvable caller, or one whose permissions
  unlock no type, fails closed with `[]`.
- **New searchable document types (TODO_V5 #V5-17, backend half).** The
  indexer now also builds docs for **teams** (synthetic — one per distinct
  team name from ticket assignments and routing rules; there is no Team
  model), **routing rules** (category, team, assignee, SLA target) and
  **active reference values**. The doc-type × permission matrix is documented
  in `docs/data/search-index.md` and pinned by
  `test/search/search-permissions.spec.ts` against the canonical
  `permission-keys.ts` baselines.

### Changed
- `SearchService.search` takes the allowed-type list as a **required**
  argument, so no caller can issue an unscoped query by omission.
- The vestigial `comment` doc type is removed from the index contract; stale
  comment documents left in older indexes are now invisible to everyone
  (the gate is an allow-list).

## [2.0.0-dev.26] - 2026-12-09

### Added
- **Scheduled database backups with retention and a verified restore
  (TODO_V5 #V5-4).** `scripts/backup-db.sh` runs `pg_dump` inside the
  postgres container (the host never handles credentials), gzip-compresses
  the dump and integrity-checks it (`gzip -t`) before it replaces the
  `.part` file, and keeps a timestamped copy of the server `.env` — a
  database restore without `JWT_SECRET` / `SMTP_ENC_KEY` signs everyone out
  and decrypts nothing. Retention: newest 14 dumps plus the newest per ISO
  week for the last 8 weeks (`KEEP_DAILY` / `KEEP_WEEKLY` overridable).
  Restore runbook and the performed end-to-end restore test:
  `docs/operations/backups.md`.

## [2.0.0-dev.25] - 2026-12-09

### Added
- **Two-profile seed with a fail-fast bootstrap admin (TODO_V5 #V5-3).**
  `prisma/seed.ts` is driven by `SEED_DEMO_DATA`: `false` (default) writes the
  clean pilot profile — permission catalog, role baselines, reference values,
  email templates and a bootstrap admin from `SEED_ADMIN_USERNAME` /
  `SEED_ADMIN_EMAIL` / `SEED_ADMIN_NAME` / `SEED_ADMIN_PASSWORD`, refusing to
  create the admin without the password (no built-in password on a real
  deployment); `true` keeps the full demo roster (9 users, macros, routing
  rules, tickets). The seed is exported as `seedDatabase(prisma, options)` and
  self-executes only as the CLI entry, so the gating is unit-tested without a
  database (`test/prisma/seed.spec.ts`).
- **Seeding runs inside the production image** (`prisma:seed:compiled` →
  `node dist/prisma/seed.js`). The compiled seed already ships in the run
  stage and every module it imports (`@prisma/client`, `bcryptjs`,
  `nodemailer`) is a runtime dependency, so the one-shot
  `docker compose run --rm api node dist/prisma/seed.js` needs no ts-node and
  no host toolchain. Compose passes `SEED_*` from the root `.env` to the api
  service for that run.

### Changed
- Idempotency extended to the bootstrap admin: created only when no ADMIN
  account exists, never reset on re-run. The demo password is printed only in
  the demo profile. `SEED_*` keys documented in `backend/.env.example`, the
  root `.env.example` and `configuration.md`; the env-completeness guard now
  scans `prisma/seed.ts` as well.

## [2.0.0-dev.24] - 2026-12-09

### Added
- **Traefik deployment overlay** (`docker-compose.traefik.yml`, TODO_V5 #V5-1):
  the production compose profile for the Ubuntu server. The api joins
  Traefik's external network with router/service labels and publishes no
  ports; `TRUST_PROXY` is hard-pinned to `1` so sign-in rate limiting buckets
  per real client behind Traefik instead of per Traefik container. Verified
  end-to-end in a local Traefik simulation: subpath routing to the api, the
  bare-path 301, immutable asset caching, and per-client rate-limit buckets
  (one client throttled at attempt 3 with the auth limit at 2/min while a
  second client succeeded in the same window). Also documented: Docker
  Engine 29 rejects API `v1.24` requests, which kills the Traefik v3.5 docker
  provider at boot — Traefik 3.8.1 works on the same engine.

## [2.0.0-dev.23] - 2026-12-09

### Added
- **`prisma/migrations/0_init`** — the first real migration baseline (TODO_V5
  #V5-2), generated from the current `schema.prisma` with
  `prisma migrate diff --from-empty` and reviewed statement by statement: 9
  enums, 14 tables, all unique/composite indexes (including the V3-7 analytics
  indexes) and all foreign keys. `migrate deploy` against an empty database
  now produces the full schema, and the seed then runs on top of it (verified
  end-to-end on a scratch database). The existing dev database was baselined
  with `migrate resolve --applied 0_init`; a `migrate diff --from-url` drift
  check reports no differences.
- **`prisma` moved from devDependencies to dependencies.** The runtime image
  prunes dev dependencies, so the deploy runbook's one-shot migration step
  (`docker compose run --rm api npm run prisma:migrate`) now runs entirely
  inside the image — lockfile-pinned version, no registry download at deploy
  time.

### Changed
- **The api container no longer mutates the schema on start.** The CMD was
  `npx prisma db push --skip-generate && node dist/src/main.js` — a schema
  change attempted on every reboot, and (with the CLI pruned from the image)
  an `npx` registry fetch on every container start. The CMD is now just
  `node dist/src/main.js`. Migrations are an explicit one-shot step in the
  deploy runbook instead, per the TODO_V5 V5-2 recommendation: a bad migration
  applied on every reboot is a self-inflicted outage. Order matters —
  `ReferenceService.onModuleInit` upserts reference values on boot and fails
  to start against an unmigrated database, so the migrate step runs after
  postgres is healthy and before `up`.
- **Docs switched to the migrate workflow:** README, installation guide,
  schema page, AGENTS.md command table and the PROJECT_STATUS gap entry.

### Added
- **`CORS_ALLOW_LOCALHOST`** — the localhost/127.0.0.1 browser-origin exception
  is now a switch (default `true`, the previous behaviour). Set it to `false`
  on a real deployment so a malicious page on a staff member's own machine
  cannot make cross-origin calls to the API.
- **Environment-completeness guard** (`test/config/env-example.spec.ts`,
  TODO_V5 #V5-13): parses every `process.env.*` / `config.get` call site in
  `src/` and fails the suite on any key that `.env.example` does not declare
  — the example file is the deployer's only map of the configuration surface,
  and it has drifted before. The spec asserts its own scan finds a
  non-trivial key set, so a regex that silently stops matching cannot pass
  green while checking nothing.

### Changed
- **`.env.example` documents `SMTP_ENC_KEY`** — the notifications service has
  read it since the email system landed, but the example file never listed it
  (the exact drift the new guard now prevents).

## [2.0.0-dev.21] - 2026-12-09

### Changed
- **Login is by username, not email.** The `login` mutation now takes
  `username: String!` (GID format, e.g. `ad0000001`) and looks the user up by
  their unique `username` column instead of `email`. The input is trimmed, a
  blank username is rejected without a lookup, and the failure message is
  unchanged (no account enumeration). This is a **breaking GraphQL schema
  change** — clients sending `email` get `GRAPHQL_VALIDATION_FAILED`. Email
  remains the account's contact address and is untouched everywhere else
  (registration, user management, notifications).

## [2.0.0-dev.20] - 2026-12-09

### Added
- **The auth payload now carries the server-computed effective permissions.**
  `login`, `register` and `me` return `permissions: [String!]!` — the role
  baseline plus explicit per-user grants, from
  `PermissionsService.getEffectivePermissions`. Purpose: the frontend gates
  navigation and bootstrap fetches on the server's own answer instead of
  mirroring the role matrix client-side (where per-user grants would be
  invisible and the copy could drift). Enforcement is unchanged — the
  guards still check permissions on every operation server-side.

## [2.0.0-dev.19] - 2026-12-09

### Documentation
- **Raw-SQL safety audit (TODO_V4 #V4-1).** No behavioural change — the user
  decided on 2026-12-08 to keep existing raw queries once proven safe. All 5
  `$queryRaw`/`$queryRawUnsafe` call sites in `src/analytics/analytics.service.ts`
  are the only ones in the repository and are now documented per-query.
  - The single `$queryRawUnsafe` interpolates into an **identifier** position,
    where parameters are not possible. Its guard is a `private` method plus the
    literal union `'status' | 'priority' | 'category'` — a **compile-time**
    guarantee. An earlier note in `TODO_V4.md` described a runtime "fixed
    allowlist" that does not exist; the source comment and the table now state
    what is actually true, since an over-stated safety note is worse than none.
  - The trend query binds its date through the tagged template, so it becomes a
    bound parameter rather than spliced text. The other three are literals.

### Tests
- Three tests capture the SQL each call emits and assert that no
  caller-controlled text reaches it: the only quoted identifiers are the three
  enum columns, the trend's dates appear as placeholders, and the remaining
  tagged queries contain no interpolation at all. Both guards were verified to
  fail by temporarily injecting a value. Backend 277/277.

## [2.0.0-dev.18] - 2026-12-09

### Added
- **Zod runtime validation (TODO_V4 #V4-5):** new `src/common/schemas.ts`
  (zod 4.6.7) defining the shared input rules and their TypeScript types.
  - `emailSchema` — the pattern previously declared twice, now with trim and
    lowercase folded in so a value cannot be validated in one form and stored
    in another.
  - `passwordSchema` — the 8-character floor from security audit v2 #5.
  - `nameSchema` — trim, then 1–100.
  - `registerSchema` and `createUserSchema`, the composed inputs the two
    service entry points actually receive.
  - `parseInput`/`parseField`/`throwZodError` — map a failure onto the existing
    `ApiErrorCode` catalog so clients still receive a localized message rather
    than a raw `ZodError`.
  - `ROLES`/`USER_BASES` literals mirroring `prisma/schema.prisma`, pinned by a
    test that reads the schema file so they cannot silently drift. `USER_BASES`
    was previously declared twice; `users.resolver.ts` now imports this one.

### Changed
- `AuthService.register` and `UsersService.create`/`update` now validate through
  the shared schemas. The duplicate `EMAIL_RE` in `auth.service.ts` was removed
  and the hand-rolled checks in `users.service.ts` replaced with `parseField`.
- Removes an observable inconsistency: `register` rejected a malformed email as
  `EMAIL_REQUIRED` while `createUser` used `EMAIL_INVALID` for identical input.
  Each endpoint keeps its previous code so no client-visible behaviour changes.

### Notes
- **Scope is deliberately narrower than the ticket.** Ticket/comment/macro/
  reference inputs already have `class-validator` DTOs enforced by the global
  `ValidationPipe`; adding zod on top would have produced a second validator
  rather than a single one, and the code already carries comments recording that
  a naive second layer strips properties lacking validator metadata.
- `assertStrongPassword` remains the single source for password policy, so a
  partial `updateUser` cannot disagree with `createUser` about the minimum.
- **Gotcha:** zod's `.parse()` throws a raw `ZodError`. Four pre-existing
  `users.service` tests caught it immediately; the shared `parseInput` wrapper
  is the fix and should be used instead of `.parse()` in service code.
- **Ordering caveat:** Nest's global `ValidationPipe` runs before the service, so
  a DTO violation never reaches zod. The pipe has no `exceptionFactory`, which is
  a **pre-existing** defect unrelated to this change: DTO failures return the
  untranslated `Bad Request Exception` even under `accept-language: ja`, while
  the zod path localizes correctly. Fixing it affects every DTO-based resolver
  and is tracked separately.
- Backend 274/274 (was 259), `tsc --noEmit` clean.

### Verified
- `register` with a short password, a blank name, and a malformed email each
  returned the correct **Japanese** message, confirming the localized error path
  survives the change.
- A successful `createUser` with an uppercase email stored `upper@x.com`,
  confirming normalization. Test user deleted afterwards.
- An earlier note claiming *padded* email input is normalized did not survive
  re-testing: padded input is rejected by `@IsEmail()` on the DTO before the
  service is entered. The normalization is a guarantee for callers that bypass
  the DTO.

## [2.0.0-dev.17] - 2026-12-08

### Added
- **Rate limiting (TODO_V4 #V4-3):** a global request throttle backed by
  `@nestjs/throttler@6.8.0`. Previously the only limit was an in-memory
  per-IP failed-login counter in `AuthService`, which did not survive a
  restart and covered nothing but logins.
  - New `src/common/rate-limit.module.ts` — a `default` throttler applied
    globally via `APP_GUARD`.
  - New `src/common/graphql-throttler.guard.ts` — `GraphqlThrottlerGuard`,
    which makes the stock guard work against GraphQL execution contexts.
  - New `src/common/skip-rate-limit.decorator.ts` — `@SkipRateLimit()`, used
    to exempt the health probe from throttling.
  - New `src/trust-proxy.ts` — `resolveTrustProxy()`, wired into
    `bootstrap()` as Express `trust proxy`, so the rate-limit bucket is keyed
    on the real client rather than the reverse proxy.
  - New `RATE_LIMITED_REQUESTS` entry in `common/api-messages.ts` (EN + JA).
  - New env vars: `RATE_LIMIT_DEFAULT` (600/min), `RATE_LIMIT_MUTATION`
    (240/min), `RATE_LIMIT_AUTH` (10/min), `RATE_LIMIT_TTL_MS` (60000) and
    `TRUST_PROXY` (default `loopback`).
  - Per-route caps: `@Throttle({ default: { limit: AUTH_LIMIT } })` on
    `AuthResolver.login`, `@Throttle({ default: { limit: MUTATION_LIMIT } })`
    on `reindexSearch`, and `@SkipRateLimit()` on `HealthController.check()`.
    `MUTATION_LIMIT` is applied to `reindexSearch` only — it is the one
    mutation that scans every table and pushes to Elasticsearch, so repeated
    clicks stack concurrent rebuilds. Ordinary mutations stay on the global
    default; capping each individually would be a large diff for no real gain.

### Notes
- **Two deliberate deviations from the stock library**, both forced by the fact
  that this API is GraphQL-over-a-single-POST:
  - **`X-RateLimit-*` headers are disabled.** `@nestjs/apollo` builds its
    context with `wrapContextResolver()`, which copies *only* `req` — the
    Express response never reaches a resolver or a guard. The base
    `setResponseHeader(res, …)` therefore dereferenced `undefined` and **every
    request failed inside the guard**
    (`TypeError: Cannot read properties of undefined (reading 'header')`). The
    `ExceptionsHandler` swallowed that and answered 200, so the API was not
    throttled at all. `setHeaders: false` plus a GraphQL-aware
    `getRequestResponse()` is the fix; the limit is still enforced.
  - **The 429 is reported in the payload, not the HTTP status.** Apollo's
    `preserveHttpStatusForExecutionErrors` plugin (enabled by default) resets
    the status to 200 for any executed operation carrying a `data` key, and a
    throttled request is a valid operation. The guard signals
    `extensions.status: 429` with a `retryAfterSeconds` hint instead — the same
    channel every other API error in this service already uses, so the frontend
    required no change.
  - `RATE_LIMITED` was left alone for `auth.service.ts`; its copy is about
    *failed logins*, and reusing it here would tell a client that flooded the
    API that it had mistyped its password.
- **Tests:** `backend/test/common/rate-limit.spec.ts` (12 tests) drives the real
  guard through `canActivate()` with a GraphQL-shaped context that deliberately
  carries **no** response object, since that is what caused the original
  crash. An option-object-only test would not have caught it.
- Backend 259/259 (was 247), `tsc --noEmit` clean.

### Verified
- Health returned 200 five times running — `@SkipRateLimit()` works.
- 14 login attempts in one window: requests 1–10 allowed, **11+ refused**,
  first in Japanese (`リクエストが多すぎます。1秒後に再試行してください。`) then in
  English — localization confirmed on the throttle path.
- Three different `X-Forwarded-For` clients each hit the limit at request #11,
  proving per-client buckets rather than one shared bucket.
- Ordinary queries were unaffected, a successful login still returns a token,
  and the backend log is free of the guard error that previously flooded it.

## [2.0.0-dev.16] - 2026-12-08

### Added
- **HTTP security headers (TODO_V4 #V4-4):** the API now sends a full
  security-header set via `helmet`, installed in `bootstrap()` before any
  route is registered. New `src/security-headers.ts` exposes `buildHelmetOptions()`
  and `securityHeaders()`.
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
    `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`,
    `Cross-Origin-Resource-Policy: same-origin`, `X-DNS-Prefetch-Control: off`,
    `Origin-Agent-Cluster: ?1`, `X-Permitted-Cross-Domain-Policies: none`,
    and the `X-Powered-By` fingerprint stripped.
  - A conservative `Content-Security-Policy` (`default-src 'self'`,
    `script-src 'self'`, `object-src 'none'`, `base-uri`/`form-action`/
    `frame-ancestors 'self'`).

### Fixed
- **Analytics correctness (follow-up to #V3-7):**
  - Resolution statistics are no longer filtered by the requested range. The
    DB-side rewrite had added `resolvedAt >= since`, so the
    average/median/fastest/slowest figures changed when the user switched
    between the 7/30/90-day windows. Resolution time is a lifetime quality
    metric and the pre-rewrite implementation always reported all-time
    figures, so the range predicate was removed and the stats are now cached
    alongside the other range-independent aggregates.
  - Cache-aside race: a `summary()` computation that started before a ticket
    mutation could finish after `invalidate()` and write pre-mutation data
    back into the cache, leaving the dashboard stale until the TTL expired.
    Each computation now captures an `epoch` counter on entry and skips its
    cache write if `invalidate()` bumped it in the meantime.

### Notes
- **The CSP on this API is defence in depth, not an active control.** Every
  response is `Content-Type: application/json` (GraphQL POST + the health GET)
  and the API serves no HTML — no playground, no server-rendered page. Browsers
  only evaluate a CSP against a document they parse, so they ignore it here. It
  is still emitted for future HTML surfaces and for proxies/scanners, but no
  `connect-src`/`script-src` value in it can change what the UI is permitted to
  do; that belongs to whatever serves the UI's HTML (Vite dev server, or the
  production web host). The other headers listed above **are** enforced
  regardless of response type.
  - Consequence: the policy is environment-independent except for
    `upgrade-insecure-requests`, which is added only when
    `NODE_ENV=production` — helmet enables it by default and it would force
    plaintext LAN/Tailscale deployments onto HTTPS. HSTS is likewise
    production-only for the same reason.
- **Tests:** `backend/test/security/security-headers.spec.ts` (7 tests). Four
  pin the option objects; three drive the real middleware over a local HTTP
  server and assert the headers a client actually receives, so a helmet
  upgrade that changes serialisation is caught rather than silently trusted.
- Backend 247/247, frontend 193/193, `tsc --noEmit` clean on both.

### Verified
- Live headers on `GET /ticketing-api/v1/health`: `nosniff`, `DENY`,
  `no-referrer`, COOP/CORP, DNS-prefetch off, and the CSP — with **no**
  `Strict-Transport-Security` and **no** `upgrade-insecure-requests` outside
  production.
- `Content-Type: application/json; charset=utf-8` on both `/health` and
  `/graphql`, confirming the CSP finding above.
- Backend 247/247, frontend 193/193, `tsc --noEmit` clean on both.
- GraphQL login + `analytics` unchanged (`total=10`, resolution 3 samples /
  avg 2244.6); UI signed in end-to-end in the browser with zero console errors.

## [2.0.0-dev.15] - 2026-12-08

### Added
- **Analytics DB-side aggregation (TODO_V3 #V3-7):** `AnalyticsService` no
  longer loads every ticket (and its audit-log rows) into the service to
  count them in JavaScript. Aggregation is pushed into PostgreSQL:
  - range-independent aggregates (totals, status/priority/category mix,
    SLA met/breached split, per-agent workload) are computed with grouped
    SQL and **cached for 60s**, so switching the 7/30/90-day range no longer
    re-scans the table;
  - the created-vs-resolved trend is bucketed in SQL with `date_trunc`, so
    only days with activity cross the wire (zero-filled for a continuous axis);
  - resolution statistics use SQL aggregates plus `PERCENTILE_CONT` for the
    median, so individual tickets are never transferred.
- **`Ticket.resolvedAt`** column: set when a ticket first reaches a terminal
  state, preserved across RESOLVED → CLOSED, cleared when reopened. Replaces
  pattern-matching audit-log text (`→ RESOLVED`), which the database could
  not aggregate on. Applied via `backend/prisma/v3-7-analytics.sql` (the
  project has no `prisma/migrations` folder) together with a
  `(status, priority, category)` index and a `resolvedAt DESC` index; the
  created-trend needs no new index because the existing
  `tickets_status_createdAt_idx` already leads with `createdAt`.
- `AnalyticsService.invalidate()` — drops cached aggregates. `AnalyticsModule`
  is now `@Global()` and exports it so `TicketsService` can call it.
- Seed sets `resolvedAt` for terminal seed tickets so a fresh database has
  realistic resolution times.

### Changed
- `TicketsService` create/update/delete/`tickSla` invalidate the analytics
  cache, so the dashboard cannot serve stale aggregates after a mutation.
- `TicketsService` constructor takes an `AnalyticsService`; tests updated
  with an analytics mock.

### Fixed
- Resolution time was derived from audit-log text and therefore missed every
  ticket resolved before the audit entry existed; `resolvedAt` is authoritative.

### Tests
- `backend/test/analytics/analytics.service.spec.ts` rewritten for the
  DB-side implementation (12 tests: grouped mixes, SLA split, workload,
  trend bucketing/zero-fill, percentile stats, rounding, range clamping,
  cache reuse across range switches, invalidation, bigint → number).
- New `backend/test/search/search-indexer.service.spec.ts` (10 tests) covering
  the document mapping and reindex paths that previously had no coverage.
- Backend 239/239 passing; `tsc --noEmit` clean.

### Verified
- Live GraphQL against PostgreSQL: every value cross-checked against direct
  SQL (status/priority mix, SLA 3 met / 1 breached, resolution
  avg 2244.6 / median 2880 / min 310 / max 3543.7 over 3 samples, per-agent
  workload) — all matched exactly.
- Cache: second identical call 59ms → 7ms.
- `resolvedAt` lifecycle verified end-to-end through the API
  (OPEN→RESOLVED stamps, RESOLVED→CLOSED preserves, reopen clears) and the
  analytics cache observed to refresh after mutations without a restart.

## [2.0.0-dev.14] - 2026-12-08

### Added
- **Elasticsearch full-text search (TODO_V3 #V3-5):** new global `SearchModule`
  with a `search(query, size)` query (ticket.read guard) and a
  `reindexSearch` mutation (user.manage guard). Indexes tickets, users,
  macros and audit logs into `ticketing_search_v1` with relevance ranking,
  highlighting and fuzzy matching. On-write indexing hooks into ticket
  create/update/delete (best-effort, fire-and-forget). Configuration via
  `ELASTICSEARCH_NODE` / `ELASTICSEARCH_ENABLED` env vars; when ES is
  unreachable every operation degrades gracefully (no-ops for writes, empty
  result for queries) and the client falls back to DB search.

### Changed
- `TicketsService` constructor takes a `SearchIndexerService` for on-write
  index sync; tests updated with a search mock.

## [2.0.0-dev.13] - 2026-12-08

### Added
- **Reference Data CRUD (TODO_V3 #V3-4):** new `ReferenceValue` model
  (`reference_values` table, unique per kind+key) with a `referenceValues`
  query and `createReferenceValue` / `updateReferenceValue` /
  `archiveReferenceValue` / `restoreReferenceValue` mutations. Reads are
  guarded by the new `reference.read` permission; writes by
  `reference.manage` (ADMIN baseline). The service seeds 20 built-in
  defaults (statuses, priorities, categories, environments) on startup and
  validates keys (`[A-Za-z0-9_]{1,64}`, stored uppercased). Archive is a
  soft delete via the `active` flag. Localized error codes: `REF_KEY_EXISTS`,
  `REF_VALUE_NOT_FOUND`, `REF_KEY_INVALID`.

### Changed
- New `reference.read` / `reference.manage` permission keys added to the
  catalog; seed updated (ADMIN inherits all keys).

## [2.0.0-dev.12] - 2026-12-08

### Added
- **Analytics dashboard backend (v2 #15b):** new `analytics(rangeDays)` query
  guarded by the new `analytics.read` permission (ADMIN + AGENT baseline).
  Aggregates totals, status/priority/category mixes, a continuous
  created-vs-resolved trend, per-agent workload, SLA met/breached counts,
  and resolution-time statistics (derived from audit-log transitions).

### Changed
- New `analytics.read` permission key added to the catalog and AGENT
  baseline (ADMIN inherits all keys). Seed updated accordingly.

## [2.0.0-dev.11] - 2026-12-07

### Added
- **Settings page (v2 #16):** new `roleGrants` query (baseline permission
  keys per role, read from the DB) and `userGrantOverview` query (every user
  with their explicit grant keys), both `permission.manage`-guarded.
  Backed by `PermissionsService.listRoleGrants` / `listUserGrantOverview`.

## [2.0.0-dev.10] - 2026-12-07

### Added
- **Email notification system (v2 #9):** new `notifications` module.
  - **Models:** `SmtpSettings` (singleton; host/port/secure/user, AES-256-GCM
    encrypted `passwordEnc` + bcrypt `passwordHash`, fromEmail/fromName),
    `EmailTemplate` (unique `eventKey`, subject/body with `{{placeholders}}`,
    enabled flag; 3 defaults seeded), `EmailMessage` (auditable outbox of
    SENT/FAILED deliveries with error text).
  - **Triggers (user-confirmed scope):** `TICKET_CREATED` → requester,
    `TICKET_ASSIGNED` → new assignee, `TICKET_STATUS_CHANGED` → requester
    (statuses up to and including `RESOLVED`; `CLOSED` excluded).
  - **Skip semantics:** while SMTP host or from-email is empty, notifications
    are skipped entirely (no outbox rows). Delivery failures are recorded as
    `FAILED` rows and never break the ticket operation (fire-and-forget).
  - **GraphQL:** `smtpSettings` query, `updateSmtpSettings` mutation
    (`email.settingsManage`), `emailTemplates` query + `updateEmailTemplate`
    mutation (`email.settingsManage`), `emailOutbox` query
    (`email.outboxRead`). Passwords are never returned — only `hasPassword`.
- New permissions `email.settingsManage` (ADMIN baseline) and
  `email.outboxRead` (ADMIN baseline); seeded catalog updated.
- Dependency: `nodemailer` (+ `@types/nodemailer` dev).

## [2.0.0-dev.9] - 2026-12-07

### Added
- **Query-performance index:** the `tickets` table gains a composite index on `(status, createdAt DESC)` matching the default queue query (`WHERE status ... ORDER BY createdAt DESC`).

### Decided (database audit)
- Foreign keys: complete — `Comment`/`Subtask`/`AuditLog` cascade-delete with their ticket; user references (requester/author/actor/assignee) use default restrict so accounts with history cannot be hard-deleted.
- Indexes: all hot paths covered — unique constraints on `users.email`, `users.username`, `tickets.ticketNumber`, `macros.shortcut`, `routing_rules.category`, `permissions.key`; explicit indexes on `tickets(status)`, `tickets(assigneeId)`, `comments(ticketId)`, `subtasks(ticketId)`, `audit_logs(ticketId)`, plus the new `tickets(status, createdAt)` index.
- Views / stored procedures / functions: **not adopted.** All business logic lives in the Prisma service layer; Prisma does not manage views or stored routines, and at this scale raw SQL objects would add migration and testing overhead without a measured benefit. Revisit only if a reporting/analytics need appears.

## [2.0.0-dev.7] - 2026-12-07

### Added
- **Self-service password change (v2 #11):** new authenticated `changeMyPassword(currentPassword, newPassword)` mutation. Verifies the current password with `bcrypt.compare` (401 "Current password is incorrect" on mismatch), enforces the shared strong-password rules (`assertStrongPassword` from the users module), and re-hashes with bcrypt. `AuthUser` now exposes `username` and `base`.

## [2.0.0-dev.6] - 2026-12-07

### Added
- **User management (v2 #10):** the `User` model gains `username` (unique,
  GID format like `jt0191340` — format not enforced) and `base` (enum
  `JTY/CGTY/KKTY/MSTY/CCTY`, default `JTY`). `GqlUserAccount` exposes both.
- `createUser` / `updateUser` now take a single validated input object
  (`CreateUserInput` / `UpdateUserInput` with `class-validator` decorators —
  same whitelist-pipe pitfall as v2 #7) supporting email, username, name,
  title, base, role, active, and password. Service-level duplicate checks
  for email and username; email/username are normalized (trimmed,
  lowercased) before uniqueness checks.
- Seed data assigns usernames and bases to all seeded accounts (upsert now
  backfills both fields on existing rows).

## [2.0.0-dev.5] - 2026-12-07

### Fixed
- **Data persistence (v2 #7):** `CreateTicketInput`, `UpdateTicketInput`, and
  `TicketFiltersInput` now carry `class-validator` decorators. The global
  `ValidationPipe` runs with `whitelist: true`, which previously stripped every
  unannotated property — so `updateTicket` silently dropped `category`,
  `environment`, and `asset` (and could reject valid creates). Input DTOs now
  survive validation with explicit type checks.

## [2.0.0-dev.4] - 2026-12-07

### Added
- **Subpath deployment** (v2 #6): new `API_PREFIX` env var relocates the HTTP
  surface — GraphQL moves to `${API_PREFIX}/graphql` and health routes under
  the prefix (Nest `setGlobalPrefix`). Helpers in `src/api-prefix.ts`
  (100% covered); CORS logic extracted to `src/cors.ts` with unit tests.
  Empty `API_PREFIX` (docker-compose default) keeps the root layout.

## [2.0.0-dev.3] - 2026-12-07

### Security
- **Security audit (v2 #5)** — full findings in `SECURITY_AUDIT.md`:
  - **JWT secret:** API now fails fast when `JWT_SECRET` is missing, well-known/weak, or < 32 chars (`src/auth/jwt-secret.ts`); local `.env` rotated to a strong random secret (gitignored, never committed).
  - **Registration:** `register` mutation is no longer public — requires an authenticated session.
  - **CORS:** replaced reflect-any-origin with an allowlist (localhost + `CORS_ORIGINS` env var).
  - **Brute force:** per-IP login throttling — 10 failed attempts trigger a 15-minute block (HTTP 429); identical error messages prevent account enumeration.
  - **Passwords:** bcrypt work factor raised 10 → 12; minimum-8-char password policy + email/name validation on `register`, `createUser`, and password updates.
  - **Dependencies:** `@graphql-tools/utils` prototype pollution (GHSA-c4qx-w738-7hr3) fixed via npm override `^12.1.0`; remaining advisories are the dev-only Prisma CLI chain (accepted, see audit).

## [2.0.0-dev.2] - 2026-12-06

### Changed
- **CLI/Tailscale access** (v2 #18): API now binds explicitly to `0.0.0.0` so it is reachable on the machine's LAN/Tailscale IPs when run directly via `npm run dev` (no docker/nginx). Added `dev` script alias (same as `start:dev`).

## [2.0.0-dev.1] - 2026-12-06

### Changed
- **Module layout** (v2 #3): `macros/`, `routing/`, and `users/` split into one-concern-per-file folders (`*.module.ts`, `*.service.ts`, `*.resolver.ts`, `*.types.ts`). No behavior change; adds 5 routing-service tests (114 total).
- **Test layout** (v2 #1/#2): specs reorganized into `test/` subfolders mirroring the `src/` hierarchy (`test/auth/`, `test/permissions/`, `test/tickets/`, `test/macros/`, `test/users/`, `test/resolvers/`). No behavior change; same 109 tests.

## [2.0.0-dev] - 2026-12-06

### Added
- `CHANGELOG.md` for the backend (this file). Frontend has its own `frontend/CHANGELOG.md`.

### Changed
- Repository restructured: frontend moved into `frontend/`, backend stays in `backend/`; `docker-compose.yml` updated accordingly.

## [1.1.0] - 2026-12-06

### Fixed
- `PermissionsGuard`: `getClass()` now works for GraphQL contexts; guard resolves `user.sub ?? user.id` from the JWT payload.
- `prisma/seed.ts`: routing-rule upsert uses the `assigneeId` relation.

### Added
- Regression tests for the PermissionsGuard fixes (109 backend tests passing).

## [1.0.0] - 2026-12-06

### Added
- Initial release: Node.js GraphQL API (Apollo Server), Prisma ORM with PostgreSQL, JWT auth (HTTP + GraphQL guards), RBAC with 18 permission keys, macros, routing rules, health endpoint, seed script, Docker image.