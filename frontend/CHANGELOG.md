# Changelog — Frontend

All notable changes to the frontend are documented in this file.
This changelog is also displayed in-app: **Sidebar → Changelog** (data: `src/data/changelog.ts`).

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow Semantic Versioning.

## [2.0.0-dev.46] - 2026-12-11

### Added
- **Real-time survives network blips and backend restarts** (TODO_V6 #V6-5).
  The live connection now reconnects on its own with a tuned backoff: it keeps
  probing for the life of the session and, after a long outage, settles into a
  steady ~31.5 s probe — a restarted backend is noticed within ~33 s with no
  reload and no operator action.
- **Missed changes catch up quietly.** Events emitted while the socket was down
  are not replayed, so on reconnect the app refetches the ticket list, the
  notification inbox and the presence snapshot in one debounced pass. The
  queue, the bell and the online indicators heal themselves with no reload and
  no error noise.

### Changed
- **The degraded state is quieter and better bounded.** When the WebSocket is
  unavailable (a proxy that blocks upgrades, a backend that is down) the app is
  fully usable exactly as before — sign-in, manual refresh and every mutation
  work — with zero error toasts and zero uncaught errors. The retry loop no
  longer floods the console: at most one debug line per stream per failure
  episode (re-armed on each successful reconnect), and 4401/4403 are treated as
  non-retryable. No visible connection indicator is shown — the degraded app is
  functionally identical, so a banner would be noise rather than signal.

## [2.0.0-dev.45] - 2026-12-11

### Changed
- **The notification bell moved to the furthest top-right of the header**
  (owner request). It now sits right of the "New Ticket" button, at the
  header's right corner; the notifications panel still opens flush to the
  right edge under the bell.
- **The header's action group is pinned to the right edge.** The search box
  is capped at `max-w-2xl`, so on wide screens the leftover flex space used
  to strand the bell and the New Ticket button mid-header (~150 px short of
  the edge at 1280 px wide). The group now carries `ml-auto` and sits at
  the right padding; the search keeps its intended cap.

## [2.0.0-dev.44] - 2026-12-11

### Added
- **Online presence indicators** (TODO_V6 #V6-4). User Management now shows
  who is online right now: a summary badge ("Online now: N" /
  「オンライン中: N人」) in the page header and a green dot next to every
  online user's name. The ticket drawer's assignee picker marks online
  agents with a `● ` prefix (a native `<option>` cannot hold HTML, so the
  marker is text).
- **Presence updates live.** The app subscribes to the `presenceEvents`
  stream on the existing real-time socket: when a colleague opens or closes
  the app, the dots and the count change within seconds — no reload. The
  initial state comes from a `usersOnline` snapshot during sign-in; the
  server reference-counts connections, so multiple tabs of one person never
  double-count.
- **Best-effort by design.** If the real-time connection is unavailable,
  presence simply stays as it is — no error toasts, no broken workflow;
  every other real-time feature is unaffected.

## [2.0.0-dev.43] - 2026-12-10

### Added
- **Notification bell + inbox** (TODO_V6 #V6-3). A bell in the header carries
  the unread count and opens a panel with the newest notifications: every row
  has a type icon + colour accent (blue new ticket, violet assignment, sky
  reply, amber status change, orange escalation, emerald resolved, red
  deletion, purple settings), a title, the ticket number, who acted, and a
  relative time (EN + JA). Unread rows are tinted with a dot; **Mark all read**
  clears them and **View all** opens the full history page.
- **Notifications arrive live and survive being offline.** An assignment,
  reply, status change, resolution, escalation or deletion pops a toast
  immediately while you are online and lands in the bell; rows are persisted
  server-side, so what you missed away surfaces at the next sign-in. Clicking
  a row marks it read and opens the ticket — the row is marked read even when
  the ticket is gone (the snapshot outlives the ticket).
- **History page with lazy loading.** The panel previews the newest 8; the
  history page loads 15 at a time with **Load more** (keyset cursor — never a
  full-history fetch), and the session store caps at 200 rows.
- **What you are told about is decided server-side** by one pure policy
  (`notification-recipients.ts`): you are never notified about your own
  actions; requesters hear about resolution / status change / escalation /
  deletion / public replies on their tickets; agents and admins about new
  tickets, assignments, deletions and public replies; internal notes and noisy
  events (tags, subtasks, edits) never notify — live sync already covers them.
  Admins also hear when the org-wide SLA at-risk horizon changes.

## [2.0.0-dev.42] - 2026-12-10

### Added
- **Tickets update live, without a reload** (TODO_V6 #V6-2). While a session
  is active the app listens on the real-time event stream (#V6-1), so an
  agent's reply, a status change, an assignment or a deletion now reaches
  every open surface immediately: the detail drawer you are reading updates
  its conversation and fields, queue rows, kanban cards and the KPI bar
  refresh from the same data. Events arrive over the existing API connection
  and are coalesced, so a burst of changes results in one refresh, not many.
- **Targeted refresh, never stale data.** An event for a ticket you already
  have open refetches that ticket from the server and replaces the row — the
  app never trusts the event payload as data. New tickets and deletions
  refresh the list so membership stays correct; a failed refetch keeps the
  current row rather than dropping it. Live refreshes are intentionally
  quiet: no progress line or skeletons, the content simply updates.
- **Silent when unavailable.** If the real-time stream cannot connect (proxy,
  backend restart), the app keeps working exactly as before — manual refresh
  — with no error popups.

## [2.0.0-dev.41] - 2026-12-10

### Added
- **Grouped global search results** (TODO_V5 #V5-17, frontend half). The
  header search box now opens a results panel while you type: hits are
  grouped by type — Tickets, People, Teams, Macros, Routing rules, Reference
  data, Activity — and a group renders only when the session's permissions
  unlock that type, so a requester never sees a People or Activity group.
  The panel follows the combobox/listbox pattern: the input keeps focus,
  arrow keys move the selection (`aria-activedescendant` announces it), Enter
  opens, Escape closes, and an outside click dismisses. An honest empty state
  ("No matches for …" plus a hint) appears only once a query has settled.
- **Every result kind navigates somewhere.** A ticket opens its detail
  drawer; an activity entry opens the ticket behind it; a person opens User
  Management with that row highlighted (scrolled into view and visually
  marked); a team opens the queue with the team filter applied and the query
  cleared; macros, routing rules and reference values open the matching
  Settings sub-page.

### Changed
- **Degraded search is honest.** The backend now reports an unreachable
  search engine as an explicit error instead of an empty hit list, so the
  panel stays closed and the queue's database filtering takes over —
  previously "search is down" and "nothing matched" were indistinguishable
  to the client.

## [2.0.0-dev.40] - 2026-12-10

### Changed
- **The SLA at-risk horizon is org-wide policy now, not a per-browser
  control** (TODO_V5 #V5-18). The KPI bar's inline minutes editor is gone:
  the card shows the stored value read-only, with a "Manage in Settings"
  link for sessions holding the new `system.settingsManage` permission.
  Administrators edit the horizon on a new card under **Settings →
  General**; the value is fetched at bootstrap and saved through the new
  `systemSettings` / `updateSystemSettings` operations, so every session
  sees the same horizon and it survives a reload. Offline demo mode keeps
  the old sanitizing local edit so the queue stays usable without a
  session.

## [2.0.0-dev.39] - 2026-12-10

### Changed
- **The queue filter bar was rebuilt around dropdowns** (TODO_V5 #V5-16).
  Free text stays only for ID/subject; priority, category, environment,
  department, team, assignee and the requester's base are now labelled
  dropdowns whose option lists are the canonical constants unioned with the
  values actually present on loaded tickets, so legacy data never becomes
  unreachable. The old free-text requester/asset boxes are gone — people
  search keeps working because the offline fallback (and the search index)
  match requester names, now explicitly in the fallback haystack too.
- **Status pills moved into the same bar** as an accessible button group
  (`role="group"` + `aria-pressed` per pill), every control carries a visible
  label (placeholder-only labelling is an anti-pattern), and a **Clear
  filters** button appears only while at least one filter is active. On
  phones the same controls stack in a two-column grid instead of a cramped
  single row.
- The active-filter state is visible on the control itself: a dropdown with a
  value selected gets the `filter-select-active` treatment (indigo border +
  tint), replacing the old full-width text inputs that gave no such cue.

### Added
- New e2e suite `filter-dropdowns.spec.ts`: the labelled-control contract,
  the dropdown filter semantics (priority, the unassigned sentinel, base —
  the end-to-end proof that `GqlUser.base` reaches the queue — and live
  departments), Clear-filters restoration, and the mobile stacked bar. The
  suite files its own tickets from two requesters and deletes them
  afterwards.

## [2.0.0-dev.38] - 2026-12-10

### Changed
- **Role-aware workspace** (TODO_V5 #V5-15): write affordances are gated on
  the session's server-computed effective permissions — the PR #38/#39
  pattern, now with a shared `src/store/permissions.ts` helper — never on a
  hardcoded role list, so per-user grants behave correctly.
  - **Kanban is read-only without `ticket.update`**: the move chevrons and
    the per-column quick-create rows are hidden (a spacer keeps the team
    label centred); cards stay clickable and open the drawer.
  - **The detail drawer renders as a view when writes are missing**: subject
    and description as plain text (`InlineEditableText readOnly`), status and
    priority as the same pills the queue uses, category/assignee/team/asset/
    environment/SLA as plain text, tag add/remove and the subtask controls
    (`subtask.manage`) hidden, resolution notes as text.
  - **Queue bulk actions are gated individually**: the checkbox column only
    appears when the session can use bulk tags (`ticket.update`) or bulk
    notes (`comment.readInternal`), and each input in the bulk bar sits
    behind its own permission.
  - **Conversation thread**: the internal-note tab is hidden without
    `comment.readInternal`, and the edit pencil shows only on your own
    comments (or with `comment.editAny`).
  - **New Ticket stays for every role** — filing a ticket is `ticket.create`,
    which a requester has.
- New e2e suite `role-aware-workspace.spec.ts`: the requester queue scope
  (filed OR assigned, exercised live through the API), the read-only kanban
  and drawer, no permission toast from any offered action, and unchanged
  admin controls. The suite files its own ticket and requester and deletes
  both afterwards.

## [2.0.0-dev.37] - 2026-12-10

### Fixed
- **Hover highlights in dark mode** (TODO_V5 #V5-19). Hovering a sidebar item, a
  table row action or a secondary button painted a **near-white** background
  while the text stayed light — on the account button the text was literally
  invisible. The theme remap in `src/index.css` restates these hover colours
  unscoped, but Tailwind emits its `:hover` utilities *after* the app's own
  rules, so on an all-unlayered stylesheet Tailwind's light values won. The
  restatements are now scoped to `.dark`, which wins on specificity instead of
  source order. Light mode is unchanged — its hovers were already coming from
  Tailwind and look the same.

## [2.0.0-dev.36] - 2026-12-10

### Changed
- **The sidebar avatar is now the account menu** (TODO_V5 #V5-14): it shows your
  name and role and opens **My Profile** and **Sign out**. It stays a single
  button when the sidebar is collapsed and works the same in the mobile drawer.
  It is a real `role="menu"` — the arrow keys move between items, Home/End jump
  to the ends, Escape closes it and returns focus to the trigger, and a click
  anywhere outside dismisses it.
- **The top bar is down to search and New Ticket.** Three demo-era controls are
  gone:
  - **Jump to** — it opened `INC-<digits>` from the already-loaded queue, which
    global search does better (Elasticsearch indexes `ticketNumber`, and the
    client-side fallback matches IDs too).
  - **"acting as" agent selector** — it swapped the session's identity in the
    browser only. Harmless while the data was seeded demo content; with real
    accounts it is a trust hazard ("why can I be someone else?").
  - **Sign In/Sign Out** — the signed-out state is the full-screen sign-in page,
    so the control was redundant, and sign-out belongs with the account rather
    than floating in the toolbar. `SignInControl.tsx` is deleted; the store's
    `setCurrentUser` stays because the offline demo path still uses it.

### Fixed
- `docs/docs/ui/sign-in.md` still said to sign out "at the bottom of the
  sidebar" without saying where; `docs/docs/ui/overview.md` described the header
  as carrying the view title and generic actions. Both now match the new layout,
  and the overview documents the account menu.

## [2.0.0-dev.35] - 2026-12-09

### Changed
- **Username is a visibly required field on the user form** (TODO_V5 #V5-5):
  the Users & Roles form marks it with a red asterisk, sets `required` on the
  input, and blocks submit with a localized toast if it is blank — when
  **creating and when editing**. Sign-in is **by username**, so an account
  without one could never be used; previously a blank was accepted silently and
  the failure only appeared when the person first tried to sign in. The API
  rejects it too (backend 2.0.0-dev.28), so the form cannot offer an edit the
  server would refuse.

### Added
- **"Your first steps" user guide** — `docs/docs/getting-started/first-steps.md`:
  a one-page, non-technical introduction for the pilot group. Where to sign in,
  the username-vs-email distinction, what each sidebar entry does, and a
  field-by-field walk-through of the new-ticket form.
- **Pilot onboarding runbook** — `docs/operations/pilot-onboarding.md`
  (admin-facing; see backend 2.0.0-dev.28).

### Fixed
- `docs/docs/ui/user-management.md` described **email** as the "sign-in
  identity". That stopped being true on 2026-12-09 when sign-in moved to
  username; the page was not in the set updated at the time. It now says email
  is the contact and notification address, and that the username is the
  sign-in identity.

## [2.0.0-dev.34] - 2026-12-09

### Security
- **Search results are scoped to the caller's permissions** (TODO_V5 #V5-17,
  backend half — backend 2.0.0-dev.27): the global search bar can no longer
  surface user or audit records to accounts that lack the matching
  permission. No frontend code change was needed — the queue already filters
  hits by `type === 'ticket'` — so the grouped-results UI (V5-17 frontend
  half) remains open.

## [2.0.0-dev.33] - 2026-12-09

### Added
- **Backup & restore contract for the pilot stack** (TODO_V5 #V5-4):
  `scripts/backup-db.sh` (in-container `pg_dump` + 14-daily/8-weekly
  retention + server `.env` copy) and the operations runbook
  `docs/operations/backups.md` (scheduling, restore procedure, the restore
  test that was performed against a scratch database).

No user-facing UI change, so the in-app changelog is untouched (deployment
infrastructure — same reasoning as dev.32).

## [2.0.0-dev.32] - 2026-12-09

### Changed
- **Hashed assets are cached immutably under any base path** (TODO_V5 #V5-1):
  the nginx template's `/assets/` prefix location became a regex location, so
  a subpath deployment (`/ticket/assets/...`) gets the same
  `Cache-Control: public, max-age=31536000, immutable` treatment the root
  layout always had. Verified through the Traefik overlay simulation.

### Added
- **web container healthcheck**: the image smoke-checks its own base path at
  start (`wget http://127.0.0.1$APP_BASE_PATH`), so `docker compose` now
  reports the web container unhealthy if the app stops being served —
  previously only the api and postgres had healthchecks.

No user-facing UI change, so the in-app changelog is untouched (deployment
infrastructure — same reasoning as dev.31).

## [2.0.0-dev.31] - 2026-12-09

### Changed
- **The Docker image carries no deployment-specific values** (TODO_V5 #V5-13).
  Every `VITE_*` is now a build arg supplied by `docker-compose.yml` from the
  root `.env`, and the nginx configuration moved from a committed
  `nginx.conf` to an **envsubst template** (`nginx/default.conf.template`)
  rendered at container start from `APP_BASE_PATH`, `API_GRAPHQL_PATH`,
  `API_HEALTH_PATH` and `API_PROXY_TARGET`. Serving the app under a subpath
  (`/ticket/`), rebranding the title, or pointing the browser at a different
  API path is now an `.env` change — never a code edit.
- **The Vite dev-server proxy target is configurable** via
  `VITE_DEV_PROXY_TARGET` (dev-only; never read by the bundle), so a backend
  on another host or port needs no config edit.

### Added
- **Environment-completeness guard** (`test/config/env-example.spec.ts`):
  every `VITE_*` read from `src/`, `vite.config.ts` or typed in
  `vite-env.d.ts` must be declared in `.env.example`, or the suite fails.

No user-facing UI change, so the in-app changelog is untouched (an entry for
build packaging would be noise — same reasoning as the docs site in v2 #17).

## [2.0.0-dev.30] - 2026-12-09

### Fixed
- **No more flash of the full menu and ticket data on page refresh.** Until
  now, a refresh briefly rendered the built-in demo state — every sidebar
  module and the seed tickets — before the session's real permissions
  arrived, and then hid what your account is not entitled to. The workspace
  now stays hidden behind a short "Restoring your session…" screen until the
  server confirms who you are, so only your permitted modules and data are
  ever shown. If the session cannot be verified (expired token, API down),
  you are returned to the sign-in screen with an explanatory toast instead of
  an unverified workspace.

## [2.0.0-dev.29] - 2026-12-09

### Changed
- **You now sign in with your username instead of your email.** The login
  screen and the sign-in dialog ask for your username (GID format, e.g.
  `ad0000001` — visible in Settings → User Management). The seeded admin
  account signs in with `ad0000001` / `Passw0rd!`. The sign-in placeholder is
  configurable via `VITE_DEFAULT_LOGIN_USERNAME` (replaces
  `VITE_DEFAULT_LOGIN_EMAIL`).

## [2.0.0-dev.28] - 2026-12-09

### Changed
- **One create-ticket entry point.** The page header and the top bar used to
  both offer a "create ticket" button ("+ Log Incident" and "New Ticket")
  opening the same modal. The in-page duplicate is gone; the header's
  **New Ticket** button — visible on every screen for every signed-in user —
  is now the single way to open the create-ticket form. Its unused
  `shell.logIncident` translation keys (EN + JA) were removed.

### Fixed
- Repaired a mojibake comment in `App.tsx` (a corrupted "⌘K / Ctrl+K" search
  hint, a leftover from an earlier encoding incident). Comment-only change.

## [2.0.0-dev.27] - 2026-12-09

### Fixed
- **REQUESTER sign-in no longer fails with "API bootstrap failed: Missing
  permissions: routing.read".** The bootstrap fired every data fetch in one
  `Promise.all` regardless of role, so the routing-rules fetch (guarded by
  `routing.read`, which the REQUESTER baseline does not hold) rejected the
  whole batch. Permission-scoped fetches are now skipped when the session is
  not granted the permission; core fetches still surface real transport
  errors.

### Changed
- **The sidebar now only shows modules the session can actually use.** Nav
  items are gated on the server-computed effective permissions delivered by
  the auth payload (PR #38), not a client-side role mirror — so per-user
  permission grants are honoured exactly. A REQUESTER now sees the ticket
  views, My Profile and Changelog only; Analytics, User Management, Macros &
  Admin Config, Email Notifications and Settings appear only with the
  matching permission. This is UI gating only: the backend guards were
  already rejecting every forbidden query, so no data was ever exposed.
  Offline/demo sessions (no permission list) are unaffected.

## [Unreleased]

### Changed
- **Internal structure only — no behaviour change.** The three largest source
  files were split into module trees behind barrels: the locale bundles (one
  file per namespace, per language), the seed fixtures (people, teams, macros,
  routing rules and the ticket set separately), and the GraphQL API (one module
  per domain instead of a single 730-line file). The largest resulting file is
  117 lines. Nothing observable changed: same strings, same queries, same data.

## [2.0.0-dev.26] - 2026-12-09

### Fixed
- **Reference Data placeholder rows are read-only.** When the API returns no
  values for a kind (offline session, missing `reference.read`, or an empty
  table), the page shows built-in placeholder rows so it is never empty. Those
  rows are synthetic — their id is `fallback-…`, not a database id — yet the
  Edit/Archive controls were offered to admins, and saving one failed with
  "Update reference value failed: … not found". The controls are now hidden
  for placeholder rows; real rows are unaffected.

## [2.0.0-dev.25] - 2026-12-09

### Changed
- **The interface font is now Poppins**, loaded from the Google Fonts CDN in
  weights 400/500/600/700 — the weights the UI actually uses — replacing Inter.
  The sans stack in `tailwind.config.js` and the base `html` font-family in
  `index.css` were updated to match.
  - Poppins has **no CJK glyphs**: Japanese text falls back to the system font
    per glyph through the existing fallback stack. Both scripts are covered.

## [2.0.0-dev.24] - 2026-12-09

### Added
- **Loading skeletons and a top progress line.** The ticket queue, Kanban
  board and KPI row now render placeholder structure while the first load is
  in flight, and a thin indeterminate line runs across the top of the viewport
  whenever a request is outstanding.
  - The queue placeholder mirrors the real table's seven columns, and the KPI
    placeholder mirrors the real card grid, so content swaps in without the
    page shifting a second time.
  - The progress line is **indeterminate by design**: several independent
    requests run at once, so a percentage would be a promise the app cannot
    keep. It also stays visible for at least 400ms, so a fast response no
    longer flashes a two-pixel line.
  - Placeholders appear on the **first** load only. Navigating back to an
    already-loaded view keeps your rows instead of blanking them.

### Fixed
- **The "no matches" message no longer appears during loading.** It and the
  skeletons could previously be on screen at the same time.

### Accessibility
- Every placeholder is hidden from assistive technology and stops animating
  under `prefers-reduced-motion`. The progress line is likewise decorative —
  the status text is what a screen reader announces, and an unlabelled bar
  with no value is not actionable.

## [2.0.0-dev.23] - 2026-12-09

### Fixed
- **The email Outbox now loads its messages** (found while auditing icons).
  The Outbox query declared its paging argument as a decimal number where the
  server expects a whole number, so the server rejected the request before it
  ran and the tab could only ever show "empty". Verified against the live API.
- **Saving SMTP settings no longer fails on the port.** The same whole-number
  mismatch on the port field meant a save could be rejected outright.

### Changed
- **The internal-note hint uses a proper icon.** The padlock was an emoji
  embedded in the translated sentence, which rendered differently depending on
  the platform's font; it is now the same Lucide icon used elsewhere, so it
  matches the text colour and looks identical everywhere.

## [2.0.0-dev.22] - 2026-12-09

### Fixed
- **The app now reports the correct language to assistive technology**
  (TODO_V4 #V4-2). The page was still labelled as English even after you had
  switched the interface to Japanese, so a screen reader pronounced Japanese
  text with an English voice. The label now follows your language choice,
  including a preference saved from an earlier visit.
- **Routing-rule categories on the Macros screen are fully readable.** Long
  Japanese category names were cut off with no way to see the rest. They now
  wrap onto a second line instead.

### Added
- **An automated Japanese layout audit** now covers every screen in both light
  and dark themes, checking that translated labels fit their space rather than
  overflowing or being silently truncated. All screens pass.

## [2.0.0-dev.21] - 2026-12-09

### Changed
- **Sign-up and user forms now share one set of server-side validation rules**
  (TODO_V4 #V4-5). The same rules had been written out more than once, and they
  had begun to disagree — an invalid email was reported differently depending on
  which form you used. The messages you see are unchanged and still arrive in
  your selected language.

## [2.0.0-dev.20] - 2026-12-08

### Security
- **The API now rate-limits requests** (TODO_V4 #V4-3). Ordinary traffic gets a
  generous per-client ceiling, the login endpoint is capped far tighter against
  brute force, and the health probe is exempt. When a client exceeds its limit
  the API answers with a localized message in the language you have selected
  (EN or 日本語). No UI change was required — the app already renders API error
  messages — and normal use is unaffected.

## [2.0.0-dev.19] - 2026-12-08

### Security
- The API now returns standard security headers (TODO_V4 #V4-4): framing is
  denied, MIME sniffing is blocked, referrers are suppressed, and the API no
  longer advertises its framework. No UI change was needed, and the app was
  re-verified end-to-end in the browser with zero console errors.

### Fixed
- **Resolution statistics are now stable across the 7/30/90-day range**
  (follow-up to #V3-7). They previously varied with the selected window
  because the new SQL applied the range filter; resolution time is a
  lifetime quality metric, so the filter was removed.
- The dashboard no longer risks showing stale ticket counts for up to a minute
  after a concurrent mutation (analytics cache-aside race, fixed with an epoch
  guard).

## [2.0.0-dev.18] - 2026-12-08

### Changed
- **Analytics dashboard now backed by database-side aggregation
  (TODO_V3 #V3-7).** The `analytics` GraphQL query has the same shape, so no
  UI change was required, but the backend now computes the numbers in
  PostgreSQL and caches the range-independent parts. Switching the 7/30/90-day
  range is served from cache instead of re-scanning the ticket table, and the
  dashboard stays responsive as ticket volume grows.
- Resolution-time statistics are now authoritative: they read a real
  `resolvedAt` column instead of inferring resolution from audit-log text, so
  tickets resolved before an audit entry existed are included.

## [2.0.0-dev.17] - 2026-12-08

### Added
- **Elasticsearch full-text search (TODO_V3 #V3-5):** the global search box
  now queries Elasticsearch (via the new `search` GraphQL query) with a 300ms
  debounce, matching across ticket titles, descriptions, tags, ticket
  numbers, requester/assignee names, teams, macros and audit logs — with
  fuzzy matching and relevance ranking. When Elasticsearch is unavailable
  the queue transparently falls back to the previous client-side filter.
  Admins get a "Rebuild search index" button in Settings → General backed by
  the `reindexSearch` mutation. All new strings are localized (EN/JA).

## [2.0.0-dev.16] - 2026-12-08

### Added
- **Reference Data CRUD (TODO_V3 #V3-4):** the Settings → Reference Data page
  is now editable for administrators instead of a read-only mirror of
  code constants. Backed by a new `reference_values` table and GraphQL API
  (`referenceValues` query + `createReferenceValue` / `updateReferenceValue`
  / `archiveReferenceValue` / `restoreReferenceValue` mutations, guarded by
  `reference.read` / `reference.manage` permissions). The page groups values
  by kind (Ticket Status, Priority, Category, Environment), supports adding
  new keys, inline label/sort-order editing, and soft archive/restore with an
  optional "show archived" toggle. All UI strings are localized (EN/JA) and
  mutation results surface as localized toasts. Views fall back to the
  built-in constants for any values the API does not return.

## [2.0.0-dev.15] - 2026-12-08

### Added
- **Internationalization EN/JA (TODO_V3 #V3-1):** full English + Japanese UI
  across every view (queue, kanban, drawer, conversation, analytics, admin,
  settings, email notifications, profile, login) via i18next/react-i18next
  with typed locale bundles (`src/i18n/locales/en.ts` + `ja.ts`) and a
  language switcher in the sidebar footer. The choice persists in
  localStorage and `<html lang>` is kept in sync. Relative timestamps
  ("2 days ago" / "2日前") are locale-aware via date-fns. Demo ticket
  subjects render in the selected language. Backend GraphQL error messages
  are localized too: the API client sends `accept-language` and the server
  resolves messages with an i18next instance on the backend.

## [2.0.0-dev.14] - 2026-12-08

### Added
- **Dark & light theme (TODO_V3 #V3-2):** theme system with Light / Dark /
  System options (default follows the OS), persisted in localStorage and
  applied before first paint to avoid a flash. Toggle lives in the sidebar
  footer. Implemented via semantic CSS-variable tokens that remap the neutral
  Tailwind palette under `.dark`, so no component needed `dark:` variants.
  Charts (recharts) and pastel status tints are theme-aware as well.

## [2.0.0-dev.13] - 2026-12-08

### Added
- **Custom brand mark + favicon (TODO_V3 #V3-3):** new `LogoMark` component
  (indigo tile with a service-desk ticket and health pulse line) rendered in
  the sidebar header (left of the system title, and centered when collapsed)
  and on the login screen. The generic placeholder favicon was replaced with
  the matching custom `favicon.svg`.

## [2.0.0-dev.12] - 2026-12-08

### Added
- **Analytics dashboard (v2 #15b):** new "Analytics Dashboard" sidebar view
  built on recharts — KPI cards (totals, open, resolved, avg resolution), a
  created-vs-resolved trend area chart, SLA-compliance gauge, status &
  priority donut charts, resolution-time stats, category breakdown bars, and
  per-agent workload bars. Selectable 7/30/90-day range. CSAT is omitted
  (not in the data model).

## [2.0.0-dev.11] - 2026-12-07

### Added
- **Settings page (v2 #16):** new "Settings" sidebar view with sub-pages — General (system info + where-to-manage guide), Users & Roles (account overview by role), Permissions (role baseline grants + per-user grant/revoke UI), Reference Data (statuses, priorities, categories, environments, bases), Routing Rules and Macros (read-only mirrors), and Email (embeds the Email Notifications view).

## [2.0.0-dev.10] - 2026-12-07

### Added
- **Email notifications (v2 #9):** new "Email Notifications" sidebar view with three tabs — **SMTP Server** (host/port/TLS/credentials/sender, status banner showing whether notifications are active), **Templates** (edit subject/body with `{{placeholders}}`, enable/disable per event: created, assigned, status change), and **Outbox** (audit log of sent/failed emails). Admin-only actions; the SMTP password is stored encrypted server-side and never displayed.

## [2.0.0-dev.9] - 2026-12-07

### Changed
- **Database audit / query-performance index:** added a `(status, createdAt DESC)` index to the `tickets` table backing the default queue sort. Full audit recorded in the backend changelog — foreign keys complete, indexes cover all hot paths, and DB views/stored procedures were reviewed and intentionally not adopted (logic lives in the Prisma service layer). No frontend behavior changes.

## [2.0.0-dev.8] - 2026-12-07

### Changed
- **Authentication wall** (v2 #12): the workspace now requires sign-in. When signed out, only a full-screen login page is rendered — no tickets, users, macros, or demo data are visible anywhere. Signing in loads the workspace from the API as before.
- **Sign out wipes the session**: logging out clears tickets, agents, users, macros, routing rules, and any open drawer/modal from memory, so no data remains on screen after signing out. The backend API was already protected (every GraphQL operation requires a valid JWT and matching permissions).

## [2.0.0-dev.7] - 2026-12-07

### Added
- **User profile view** (v2 #11): new "My Profile" view (Sidebar) showing the signed-in user's account details (name, email, username, base, role, department) and a change-password form. Available to every signed-in user; the form requires the current password, a minimum-8-character new password, and confirmation. When disconnected the form is replaced with a sign-in notice.
- `apiChangeMyPassword` API function; store action `changeMyPassword` (throws when disconnected, pushes success/error toasts). `apiLogin`/`apiMe` now fetch `username` and `base` so the profile can display them.

## [2.0.0-dev.6] - 2026-12-07

### Added
- **User management** (v2 #10): new "User Management" view (Sidebar) listing all user accounts with username (GID format, e.g. `jt0191340`), base (JTY/CGTY/KKTY/MSTY/CCTY), role, and status. Admins can create users, edit accounts, reset passwords, deactivate/reactivate, and delete accounts — all persisted through the GraphQL API. The view is disabled with a clear notice when disconnected or when the signed-in user is not an admin.
- `apiFetchUsers` / `apiCreateUser` / `apiUpdateUser` / `apiDeleteUser` API functions and `ManagedUser` / `UserUpsertInput` types; store actions `refreshUsers`, `createUser`, `updateUser`, `deleteUser` (bootstrap now refreshes the user list).

## [2.0.0-dev.5] - 2026-12-07

### Changed
- **Data persistence** (v2 #7): every user mutation (create ticket, status/priority/category/environment/asset edits, comments, subtasks, tags, macros, routing rules, bulk actions) now goes through the GraphQL API when connected — data is stored in PostgreSQL and survives refreshes, restarts, and other browsers. Offline (no token) behavior is unchanged: mutations stay local/in-memory.
- `TicketDetailDrawer` routes all field edits through the store's persistence-aware `updateTicketField` action instead of mutating state directly.
- `apiUpdateTicket` supports the `category`, `environment`, and `asset` patch fields.

### Fixed
- Mutations on server-backed tickets now address them by their UUID: the display number (`INC-####`) is kept as the UI id while the server id is carried in `serverId` (found via browser e2e — status changes previously failed with "Ticket not found").

## [2.0.0-dev.4] - 2026-12-07

### Added
- **Subpath deployment** (v2 #6): `VITE_BASE_PATH` env var serves the app under a subpath (currently `/ticketing/`), and `vite.config.ts` derives the dev proxy from `VITE_API_URL` so the GraphQL endpoint follows the backend's `API_PREFIX`. Default values keep the root layout.

## [2.0.0-dev.3] - 2026-12-06

### Added
- **Tailscale / CLI-only access** (v2 #18): the Vite dev server now binds to all interfaces (`server.host: true`), so the app is reachable from any tailnet device at `http://<tailscale-ip>:5173` without docker. Root `start-dev.cmd` launches backend + frontend in one command.

## [2.0.0-dev.2] - 2026-12-06

### Changed
- **Test layout** (v2 #1/#2): all test files moved from `src/` to a top-level `test/` folder that mirrors the source hierarchy (e.g. `test/api/client.spec.ts` ↔ `src/api/client.ts`), so tests are trivial to find. No behavior change; same 94 tests.

## [2.0.0-dev.1] - 2026-12-06

### Added
- **Env-driven configuration** (`src/config/env.ts`, `.env.example`): app title, sidebar subtitle, GraphQL endpoint, and sign-in placeholder email are now set via `VITE_*` variables per deployment — no code changes needed.
- `src/config/env.spec.ts` unit tests (defaults, overrides, whitespace handling).

### Changed
- Sidebar title/subtitle, browser tab title, Apollo endpoint, and sign-in placeholder now read from the env config module instead of hard-coded strings.
- `.dockerignore` excludes `.env*` files so local secrets never enter images.

### Fixed
- Browser tab title had mojibake characters; it is now set cleanly at runtime from `VITE_APP_TITLE`.

## [2.0.0-dev] - 2026-12-06

### Added
- In-app **Changelog page** (Sidebar → Changelog) showing every change with date and release.
- `CHANGELOG.md` for the frontend and backend (this file and `backend/CHANGELOG.md`).
- `TODO_V2.md` — version 2 backlog with the mandatory per-item workflow.

### Changed
- `AGENTS.md` now codifies the mandatory per-task workflow: develop → test → document → changelog → branch → commit → push → PR → self-review → merge.

## [1.1.0] - 2026-12-06

### Fixed
- UI no longer breaks on mobile and small screens; all layouts are dynamic for any size.

### Added
- Off-canvas mobile sidebar drawer with hamburger control and backdrop.
- Mobile ticket card list with its own filter card; unified horizontal filter bar above the desktop table.

### Changed
- Ticket detail drawer, Kanban board, and create-ticket modal stack single-column on narrow viewports.

## [1.0.0] - 2026-12-06

### Added
- Initial release: React 19 + TypeScript + Vite SPA (Apollo Client, Zustand, Tailwind).
- Ticket queue table, Kanban board, detail drawer, create modal, KPI dashboard, macros & admin views.
- JWT sign-in wired to the GraphQL API; Dockerized via nginx container.