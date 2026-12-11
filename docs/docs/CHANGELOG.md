# Changelog — documentation site

This changelog tracks the **documentation site** only. Application changes are
recorded in `frontend/CHANGELOG.md` and backend changes in
`backend/CHANGELOG.md` in the repository.

_Relative links to those files are deliberately avoided: this page is served from
the site root (`routeBasePath: '/'`), where the repository's folder layout does
not exist as URLs. `onBrokenLinks: 'throw'` catches it if one is added._

## 1.0.8 — Reconnect & resilience (2026-12-11)

### Added

- **`api/realtime`** — a *Reconnect & resilience* section (#V6-5): the tuned
  graphql-ws reconnect policy (`retryAttempts: Infinity`, backoff capped at
  30 s so a long outage settles into a ~31.5 s probe, 4401/4403 non-retryable),
  the debounced post-reconnect reconciliation (a silent, session-guarded refetch
  of tickets + notifications + presence; analytics deliberately excluded because
  its range selector is component-local state), the silent degraded-state
  contract (no error toasts, no per-attempt console spam — one episode line per
  stream, re-armed on each successful reconnect), and the deliberate decision
  **not** to add a visible connection indicator (the degraded app is
  functionally identical). The deployment notes gained a Traefik
  WebSocket-upgrade bullet; the "still not here" list and the V6-2
  silent-degradation item now point at this section.

## 1.0.7 — Presence (2026-12-11)

### Added

- **`api/realtime`** — a *third stream* section for `presenceEvents`
  (#V6-4): the transition-payload model (`usersOnline` snapshot + one event
  per user-level transition), the reference-counted in-process registry and
  its Redis swap seam (#V6-6), the liveness policy (protocol-level keep-alive
  + pong refresh, 30 s sweep over a 45 s stale window as a backstop only),
  the **privacy decision** (presence is visible to every signed-in session,
  no permission key — the JWT handshake is the gate), the membership-only
  best-effort client model, and the UI surfaces (User Management badge +
  dots, `● ` assignee option prefix). The stream table and the "still not
  here" list updated accordingly.

## 1.0.6 — In-app notifications (2026-12-10)

### Added

- **`ui/notifications`** — new page documenting the notification inbox
  (#V6-3): the header bell and unread badge, the Facebook-style panel (per-type
  icon/colour accents, relative time, mark-all-read, view-all), the paginated
  history page (15/page keyset cursor, 8-row panel preview, 200-row session
  cap), click-to-open behaviour (rows outlive deleted tickets), the
  notification matrix (never the actor; requester vs agent/admin pools;
  internal notes and noisy events deliberately silent), the instant/durable
  split (`userEvents` push + persisted rows), the 200-per-user cap with prune
  hysteresis, and the owner-scoped API surface. Wired into the sidebar after
  *Email notifications*.
- **`api/graphql`** — a *Notifications* operations table (`notifications`,
  `markNotificationRead`, `markAllNotificationsRead`, `userEvents`) with the
  ownership-not-permission scoping note and the keyset-paging contract.
- **`data/enums`** — the `NotificationType` enum (8 values), explicitly
  distinguished from the email outbox's string event keys.
- **`data/schema`** — the `notifications` table: snapshot-not-relation design
  (no FK to `tickets`, so deletion notifications outlive the ticket), user
  cascade, the two supporting indexes, and the application-level cap/prune
  policy. Table count updated 15 → 16.
- **`api/realtime`** — a *second stream* section for `userEvents`: the
  full-snapshot payload philosophy (opposite of `ticketEvents`' minimal
  trigger), ownership equality scoping, the matrix pointer, and the
  durable/instant split. The "still not here" list drops #V6-3.

## 1.0.5 — Live ticket sync (2026-12-10)

### Changed

- **`api/realtime`** — the page now documents **frontend consumption**
  (#V6-2): the stream's lifecycle (starts after the session is verified,
  disposed on sign-out), 250 ms event coalescing, the targeted-refetch
  contract (the minimal event payload is a trigger, never data), list refresh
  on created/deleted/unknown-ticket events, the invisible-by-design refresh
  (no progress line or skeletons) and silent degradation when the socket is
  unavailable. Also records that the client applies no scoping of its own —
  the three server-side gates decide what arrives — and the two-browser e2e
  verification (including the out-of-scope probe with `connection_ack` as its
  positive control). The V6-1 page's "what is not here yet" list is updated
  accordingly; in-app notifications (#V6-3), presence (#V6-4) and reconnect
  reconciliation (#V6-5) remain the documented gaps.

## 1.0.4 — Real-time subscriptions (2026-12-10)

### Added

- **`api/realtime`** — new page documenting the real-time backbone
  (TODO_V6 #V6-1): the `graphql-ws` transport on the GraphQL path, JWT
  handshake authentication (4403 on rejection), the `ticketEvents` stream and
  its minimal payload, the ten-event catalog, and the three scoping gates
  (handshake auth, `ticket.read` operation guard, per-row visibility with the
  internal-comment rule). Also records what is *not* shipped yet (no frontend
  consumption until #V6-2/#V6-3), the no-replay property, the single-instance
  bus with its Redis swap seam, and Traefik verification steps.

## 1.0.3 — Grouped search results (2026-12-10)

### Changed

- **`ui/ticket-queue`** — the Search section now describes the global results
  panel: grouping by type, per-permission group visibility, keyboard
  navigation, and what opening each kind of result does.
- **`data/search-index`** — documents the drop-first rebuild (documents for
  deleted users, macros, routing rules and reference values are pruned
  instead of surviving every rebuild), the explicit "search unavailable"
  error contract, and the empty `ELASTICSEARCH_NODE` case.
- **`ui/overview`** — corrected a stale claim that the sidebar "is not
  filtered by role or permission": nav entries are permission-gated since
  2026-12-09 (PR #39), while the API remains the authorization boundary.

## 1.0.2 — The account menu (2026-12-10)

### Changed

- **`ui/sign-in`** — signing out now goes through the **account menu** at the bottom of
  the sidebar (click the avatar, or your name when the sidebar is expanded). The page
  previously said only "at the bottom of the sidebar", which stopped being a location
  when the control moved.
- **`ui/overview`** — the layout diagram described the header as carrying the view title
  and generic actions; it now says **search, New Ticket**, and the page documents the
  account menu (including its keyboard behaviour) alongside the language and theme
  switchers.

## 1.0.1 — Admonition titles and the V5-5 pages (2026-12-10)

### Fixed

- **Admonition titles rendered as literal text.** Seven `:::info Title` /
  `:::warning Title` blocks across `getting-started/first-steps`,
  `operations/pilot-onboarding` and `ui/user-management` published as visible
  `:::info …` paragraphs instead of styled callouts. The installed
  `micromark-extension-directive` does not parse the space-separated title form;
  all seven now use `:::info[Title]`. Every build had reported SUCCESS throughout,
  so the defect was invisible to the build — see
  [Development workflow](/operations/development) for the check that catches it.
- **Repaired a mojibake comment** in `docusaurus.config.js` (a corrupted em dash
  from an earlier PowerShell write).

### Added

- **`operations/pilot-onboarding`** and **`getting-started/first-steps`** — the
  V5-5 provisioning runbook and end-user guide, plus their `sidebars.js` entries.
  These shipped in the V5-5 commit without a changelog entry; recorded here
  retrospectively.
- **`operations/backups`** added to the sidebar. It had been URL-only since V5-4,
  because the sidebar is an explicit `items` array and frontmatter
  `sidebar_position` does not order it.
- A documented rule for admonition titles in the development-workflow page.

## 1.0.0 — Docusaurus site (TODO_V2 #17)

### Added

- **Docusaurus 3.10.2 site** in `docs/`, served at the root path (`routeBasePath: '/'`).
- **25 documentation pages** across six sections (plus this changelog):
  - **Introduction** — what the system does, who it is for, and what it cannot do
    (no SLA breach notifications, no attachments, no audit log, no REST, one ticket
    category, Japanese-only UI).
    - **Getting started**: architecture (request path, auth chain, data flow, and the
      `searchIndex` write-behind mechanism) and technology choices.
  - **UI guide** (11 pages, each with a real screenshot): overview and navigation,
    sign-in, ticket queue, ticket detail and workflow, kanban board, analytics,
    macros and reference data, admin settings, user management, email notifications,
    profile and changelog.
  - **API**: GraphQL endpoint details, the auth chain, the permission model and
    resolver guards, and the error envelope.
  - **Data**: the Prisma schema with entity relationships, every enum, and the
    Elasticsearch index.
  - **Operations**: installation, environment configuration, the security model, and
    development workflow (including the UTF-8 and Playwright-invocation constraints).
- **11 screenshots** captured from the running application via
  `docs/screenshots.spec.ts` — a committed, repeatable capture tool rather than a
  one-off export. All visible data is fictional seed data.
- **Mermaid diagrams** rendered through `@docusaurus/theme-mermaid` (architecture
  request flow and ticket state machine).

### Changed

- Root `README.md` now documents the `docs/` directory and how to run the site.

### Notes

- Build runs with `onBrokenLinks`, `onDuplicateRoutes` and `onBrokenMarkdownImages`
  set to `'throw'`; `onBrokenMarkdownLinks` stays a warning on purpose, since
  markdown links often point at repository files whose paths legitimately differ
  from documentation slugs. Every content change must build cleanly; this caught
  two genuine broken links during authoring.
- Known type discrepancy, documented rather than papered over: `RoutingRule.slaMinutes`
  is `Number` (Float) in the GraphQL API but `Int` in Prisma, so fractional values are
  silently truncated. See the schema and macros pages.