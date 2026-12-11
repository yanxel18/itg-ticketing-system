## Tool Calling Rules
- STRICT TOOL REGISTRY: You MUST ONLY call tools explicitly defined in the `<tools>` list provided in the system prompt.
- NEVER invent or guess tool names like `read`, `write`, `edit`, `bash`, or `grep` unless they are literally listed in `<tools>`.
- Use VS Code's exact tool names (such as `read_file`, `replace_string_in_file`, `run_in_terminal`, `file_search`, `grep_search`) as defined in your available tool schema.
- THIS RUNTIME (Copilot SDK in VS Code): the exact registered tools are
  `view` (files/ranges/directories), `edit`, `create`, `grep`, `glob`,
  `semantic_search`, `powershell`, `sql`, `session_store_sql`, `web_fetch`,
  `web_search`, `ask_user`, `problems`, `task`, and the canvas/browser/GitHub
  tools. There is NO `read`, `write`, `run`, or `bash` tool — never write
  them, not even as text. Reading a file ALWAYS uses `view` (with
  `view_range` for large files); editing ALWAYS uses `edit`/`create`;
  shell ALWAYS uses `powershell`.
- Before every tool call, verify the name exists in the registry above. If
  unsure which tool fits, use `view`/`grep`/`powershell` — nothing else.


# AGENTS.md — Enterprise ITSM Ticketing System

> **RULE FOR ALL AGENTS:** After completing **every task**, update this file's
> "Task Log" section (append a dated entry) and refresh the "Current Status"
> section before finishing the task.

> **🚫 NO SUB-AGENTS:** Do all work directly in the current process. Do not
> spawn agents or delegate to sub-agents. Use Skills to improve development
> quality instead.

> **🚫 NO LEAKED TOOL CALLS:** Never write tool invocations as plain text in a
> response (e.g. `<function=...>`, `read_file(...)`, `{"path": ...}` blocks).
> Tools may ONLY be invoked through the runtime's native tool-calling
> interface, one well-formed call per turn slot. If a response starts to
> contain tool-call syntax as text, stop and re-issue the call properly.
> Leaked calls render as garbage to the user and can execute unintentionally.

## MANDATORY PER-TASK WORKFLOW (v2 — follow strictly, every time)

> Backlog of record: `TODO_V2.md`. Every v2 item goes through this exact loop.
> Steps may NOT be skipped, reordered, or merged.

1. **Branch** — create `v2/<item-slug>` from `main` before touching code.
2. **Develop** — apply the highest coding standards; use relevant Skills
   (spec-driven-development, incremental-implementation, test-driven-development,
   api-and-interface-design, frontend-ui-engineering, security-and-hardening…).
3. **Test** — run builds + full test suites (frontend & backend as affected);
   coverage gates must pass; verify behavior at runtime (browser/API) when the
   change is user-facing. "Seems right" is never sufficient.
4. **Document** — update `AGENTS.md` (Task Log + Current Status),
   `PROJECT_STATUS.md`, and any affected docs.
5. **Changelog** — append to `frontend/CHANGELOG.md` and/or `backend/CHANGELOG.md`
   (date + release + Added/Changed/Fixed/Security items). Frontend user-facing
   changes MUST also update `frontend/src/data/changelog.ts` (in-app Changelog
   page: Sidebar → Changelog).
6. **Commit** — full detailed message: what, why, how, files touched, test
   evidence. Include the Co-authored-by trailer.
7. **Push** the branch to `origin` (github.com/yanxel18/itg-ticketing-system).
8. **Pull Request** — open a detailed PR (summary, changes per file area, test
   evidence, changelog reference, checklist).
9. **Self review** — review the full diff against the PR checklist and coding
   standards; fix findings and push again; re-verify tests.
10. **Merge** to `main` only when everything is green; delete the branch.
11. **Update `TODO_V2.md`** status for the item, then proceed to the next item.

## Standing code rules

- **No new raw SQL.** Use the typed Prisma client (`findMany`, `groupBy`,
  `aggregate`) instead of `$queryRaw`/`$queryRawUnsafe`. The 5 existing call
  sites in `backend/src/analytics/analytics.service.ts` are retained under the
  user's 2026-12-08 decision, audited for injection safety and pinned by tests
  — see the table in `TODO_V4.md`. A new raw query must carry a comment proving
  its inputs are not caller-controlled plus an interpolation test.

## Project Overview

Enterprise ITSM Ticketing System — a full-stack helpdesk/ticketing app.

- **Frontend:** Vite + React + TypeScript + Tailwind + Zustand (`frontend/`)
- **Backend:** NestJS + GraphQL (Apollo) + Prisma + PostgreSQL (`backend/`)
- **Auth:** JWT (HTTP + GraphQL guards), RBAC with 18 permission keys and per-user grants
- **Infra:** Docker (nginx web container on :8080; full compose stack pending)

## Key Commands

| What | Command | Where |
|------|---------|-------|
| Frontend dev | `npm run dev` | `frontend/` |
| Frontend build | `npm run build` | `frontend/` |
| Frontend tests | `npm test` (vitest) | `frontend/` |
| Backend type-check | `npx tsc --noEmit` | `backend/` |
| Backend tests | `npm test` (vitest) | `backend/` |
| Backend coverage | `npm run test:cov` (90% gate) | `backend/` |
| DB schema | `npx prisma migrate deploy` (baseline `0_init`; `migrate dev` for new changes) | `backend/` |
| DB seed (host, dev) | `npm run prisma:seed` (**not** `prisma db seed` — it is a no-op) | `backend/` |
| DB seed (image, one-shot) | `docker compose run --rm api node dist/prisma/seed.js` (profile per `SEED_DEMO_DATA`) | repo root |

## Current Status

**Progress: 22 / 22 v2 tasks done = 100%** (see `PROJECT_STATUS.md` for the full table)

**Ad-hoc (2026-12-09):** Poppins UI font (PR #35) and the Reference Data
placeholder read-only fix (PR #36) — both reviewed, merged to `main` and the
branches deleted. `gh` CLI is now authenticated on this desktop, so PRs are
opened from the CLI like any other repo step.

**Ad-hoc (2026-12-09): RBAC UI gating + duplicate create button — COMPLETE.**
A requester session saw admin modules and its bootstrap failed on
`routing.read`. Three-PR program, all merged: (1) PR #38 — auth payload
carries the server-computed effective permissions; (2) PR #39 — frontend
gates sidebar nav and bootstrap fetches on them (a REQUESTER now sees only
the ticket views + profile + changelog and signs in without an error toast);
(3) PR #40 — the duplicate in-page create-ticket button is gone; the header's
"New Ticket" is the single entry point. See Task Log.

**Ad-hoc (2026-12-09): username sign-in — DONE.** Login takes the account's
GID-format username (admin: `ad0000001`) instead of email, on both sign-in
surfaces and the GraphQL `login` mutation (breaking schema change; email stays
the contact field everywhere else). Changelogs FE 2.0.0-dev.29 / BE
2.0.0-dev.21. See Task Log.

**Ad-hoc (2026-12-09): refresh flash — FIXED.** A refresh briefly showed the
demo state (full menu + seed tickets) before the real permissions arrived;
the workspace now stays behind a "Restoring your session…" screen until
`login`/`me` confirms the session, and an unverifiable session returns to the
login screen instead of falling through to demo data. FE 2.0.0-dev.30.
See Task Log.

**➡️ Phase: Version 6 — in progress (5/6).** Backlog and workflow: `TODO_V6.md`
(2026-12-10). The system gains **real-time updates & dynamic sync** — the reported
gap was that an agent's status change or reply never reached a requester's open
window without a manual refresh. Owner-delegated architecture (constraint: "not
heavy"): GraphQL subscriptions over WebSocket (`graphql-ws`) on the existing
NestJS Apollo server, an in-process `EventBus` behind an interface (Redis swap
seam for multi-instance, deferred V6-6), connection-registry presence (V6-4,
done).
**Kafka and Redis rejected** for the single-container pilot — rationale recorded
in `TODO_V6.md`. **V6-1 real-time backbone DONE (2026-12-10):** `ticketEvents`
subscription with three scoping gates (JWT-verified WS handshake → close 4403
before ack; `ticket.read` via the existing guards; per-row visibility from
effective permissions — filed-OR-assigned scope, internal comments withheld
without `comment.readInternal`), a 10-event catalog emitted fire-and-forget
from `TicketsService`, and one context factory serving both transports.
**V6-2 live ticket sync DONE (2026-12-10) — the reported gap is closed:** the
frontend subscribes while a session is active (disposed on logout), coalesces
events on a 250 ms debounce, and **refetches** — targeted `ticket(id)` per
known ticket, list refresh for created/deleted/unknown — so nothing is ever
stale and no reload appears anywhere; live refreshes are invisible (not
busy-tracked) and degrade silently. Verified: frontend 266/266, two-browser
acceptance e2e 2/2 (requester's open drawer updates with no reload, internal
notes never leak, out-of-scope session gets zero events), teeth-checked.
**V6-3 in-app notifications DONE (2026-12-10):** header bell + unread badge,
a Facebook-style panel (per-type icon/colour accents, relative time,
mark-all-read, view-all) and a paginated history page; rows persisted
server-side (new `Notification` table + 8-type enum, migration
`20261210065906_notifications`) so events missed while offline surface at
next login; the matrix is a **pure function** (never notify the actor;
requester vs agent/admin pools; internal notes and noisy events silent);
rows ride the new `userEvents` subscription as **full snapshots** (no FK —
they outlive deleted tickets), so online recipients get toast + badge +
prepend with **no refetch**; 200-rows-per-user cap with prune hysteresis;
keyset `(createdAt, id)` cursor paging. Verified: backend 459/459, frontend
314/314 (schemaContract 7/7 against the live schema), acceptance e2e 5/5
under ja-JP (live assignment → toast + badge + styled row; out-of-scope
requester gets zero events at three independent levels; 8/15/16 lazy-load +
pagination counts). Changelogs BE 2.0.0-dev.34 / FE 2.0.0-dev.43.
**V6-4 presence DONE (2026-12-11):** a reference-counted in-process registry
(a user is online while they hold ≥1 WS connection — two tabs = one
transition per direction), fed by WS hooks that register after JWT
verification and release on disconnect (connection id rides `ctx.extra`,
shared by both hooks), protocol-level keep-alive (pong hook) as liveness and
a 30 s/45 s sweep strictly as a missed-close backstop; `usersOnline` query +
`presenceEvents` subscription (one `{ userId, online, at }` per user-level
transition); **no permission keys** — visible to every signed-in session
(documented privacy decision), the JWT handshake is the gate (unauth socket →
4403 before ack, e2e-pinned with a positive control). Frontend:
membership-only `onlineUserIds` (bootstrap snapshot + live transitions,
disposed on logout, mid-flight guard), best-effort and silent (never toasts);
User Management summary badge + per-row dot, `● ` prefix on online agents in
the assignee picker. No DB change. Deviations recorded: protocol keep-alive
instead of a custom ping loop; the summary counts every online user, not just
agents. Verified: backend 512/512 (45 new presence tests incl. real-socket
e2e — 4403 unauth with no leak, dead-tab release), frontend 330/330 (11 new
store tests), acceptance e2e 3/3 under ja-JP (two browsers see each other
online within seconds; closed tab goes offline; assignee mark/drop; unauth
socket 4403 + authenticated control). Changelogs BE 2.0.0-dev.35 / FE
2.0.0-dev.44; docs `api/realtime` third-stream section (docs changelog 1.0.7).
**V6-5 reconnect & resilience DONE (2026-12-11) — frontend-only, no backend or
schema change:** a real-time layer that breaks the app when the network blips
is worse than none, so the client is built to disappear. One shared
`createRealtimeClient` (`frontend/src/api/realtime.ts`) backs all three
streams with a tuned policy — `retryAttempts: Infinity` (the graphql-ws
default stops at 5, killing the stream after an ~80 s outage) and `retryWait`
capped at 30 s, so a long outage settles into a steady ~31.5 s probe and a
restarted backend is noticed within ~33 s; 4401/4403 stay non-retryable. Each
stream gains an `onReconnected` hook firing once per reconnection **episode**
(graphql-ws's `wasRetry` — never on first connect), with at most one console
line per stream per failure episode and silence on a clean close. The hook
feeds a debounced (750 ms) `scheduleReconcile` in `useTicketStore.ts` that
refetches tickets + notifications + presence in **one pass** (the three
streams reconnect independently, so the debounce collapses a flap),
session-guarded at schedule and fire so a stale pass can never repopulate
state wiped by logout, each refetch fire-and-forget so current rows stay on
screen; **analytics deliberately excluded** (its range selector is
component-local and a blind refetch would reset the user's range). No visible
connection indicator (deliberate — the degraded app is functionally identical,
so a banner would be noise). Verified: frontend `tsc -b --force` clean; unit
suite 338/339 with **9 new V6-5 tests green** (the lone plain-run failure is
the environmental `schemaContract` spec, 7/7 with `GRAPHQL_SCHEMA_URL`);
acceptance e2e `frontend/e2e/reconnect.spec.ts` **2/2 on consecutive full
runs** (ja-JP, serial, real backend — an outage is silent and recovery
reconciles a ticket created during it with **no reload**, window marker
survives, zero error toasts; a never-connected session stays fully usable
while the retry loop churns silently). Regression: the three realtime suites
(live-sync / notifications / presence) all pass — two timing-sensitive
assertions flaked once under a sustained 7.1-min serial run and pass in
isolation, confirmed not a V6-5 regression. Traps recorded in `TODO_V6.md`:
`ws.connectToServer()` is synchronous (no `.catch` chain); a reconnect e2e
must gate on the `ticketEvents` subscribe frame before firing the event under
test (no first-connect replay); the regression flake is load-dependent, so
isolate before believing a regression. Changelog FE 2.0.0-dev.46 (+ in-app
entry); docs `api/realtime` reconnect section + Traefik WebSocket-upgrade note
(docs changelog 1.0.8).
Remaining: V6-6 (multi-instance / Redis scale path, deferred until a second
API instance is deployed). See Task Log.

**➡️ Phase: Version 5 — in progress (12/18).** Backlog and workflow: `TODO_V5.md`
(2026-12-09). The project shifts from demo to an **in-house pilot on an Ubuntu server
behind Traefik** (frontend `/ticket`, backend `/ticket-api`, TLS at Traefik; Tailscale
goes dormant — docs-only). **V5-18 org-wide SLA horizon DONE (2026-12-10):** the at-risk
threshold moved from a per-browser inline KPI-bar editor to a server-persisted
`SystemSettings` singleton — readable by every signed-in session, editable only with the
new `system.settingsManage` permission (ADMIN) in Settings → General; the KPI card is
read-only with a manage link. See Task Log. **V5-16 queue filter dropdowns DONE (2026-12-10):** the
enumerated queue filters are labelled dropdowns (canonical constants unioned with live
values), free text stays only for ID/subject, the status pills sit in the same bar as an
accessible button group and mobile stacks the bar; `GqlUser` now returns the requester's
`base` so the base dropdown filters end to end. See Task Log. **V5-13 env-completeness
audit DONE (2026-12-09):** root
`.env.example` with fail-fast `${VAR:?…}` secrets, envsubst nginx template (no baked-in
paths in the web image), `CORS_ALLOW_LOCALHOST` production toggle, env-completeness guard
specs on both sides; compose stack verified healthy end-to-end with five runtime probes.
See Task Log. **V5-2 migration baseline DONE (2026-12-09):** `prisma/migrations/0_init`
— `migrate deploy` on an empty DB produces the full schema (verified through the seed),
the dev DB is baselined via `migrate resolve` with a clean drift check, and the api
container no longer mutates the schema on start (one-shot runbook step instead; the
`prisma` CLI moved to runtime dependencies). See Task Log. **V5-1 Traefik deploy
overlay DONE (2026-12-09):** `docker-compose.traefik.yml` — Traefik-direct subpath
routing, no published ports, `TRUST_PROXY=1` pin, bare-path 301, fail-fast env guards
— plus a web healthcheck and immutable asset caching under any base path; verified
end-to-end in a local Traefik simulation (incl. per-client rate-limit buckets); the
server deploy itself (TLS + reboot on a clean Ubuntu VM) is a user action. See Task
Log. **V5-3 pilot seed strategy DONE (2026-12-09):** two-profile seed (`SEED_DEMO_DATA`)
with a fail-fast bootstrap admin (`SEED_ADMIN_PASSWORD` required — no built-in password
on a real deployment); the compiled seed runs inside the production image, so
`docker compose run --rm api node dist/prisma/seed.js` is the documented one-shot;
verified on scratch databases (clean/demo/no-op/fail-fast/in-image/compose form).
See Task Log. **V5-4 backups DONE (2026-12-09):** `scripts/backup-db.sh` —
in-container `pg_dump | gzip` with integrity check, timestamped `.env` copy, 14-daily +
8-weekly retention; restore runbook in `docs/operations/backups.md` and one real restore
performed into a scratch postgres (counts identical). See Task Log.
**V5-15 role-aware workspace DONE (2026-12-10):** write affordances are gated on the
session's server-computed permissions (new `frontend/src/store/permissions.ts`), never a
role list — read-only kanban and drawer for requesters, individually gated bulk actions
and internal-note/edit surfaces, New Ticket kept for every role. Two audit findings fixed
in the same task: the backend read scope was filed-only (now filed **OR** assigned) and
ticket reads leaked internal comments to callers without `comment.readInternal` (reads now
filter by visibility). Verified: BE 315/315, FE 209/209, new e2e suite 5/5 in a real
browser. See Task Log.
**V5-17 universal access-scoped search DONE (backend 2026-12-09, frontend
2026-12-10):** the security gate below is cleared — search hits are filtered
**inside the Elasticsearch query** by the caller's effective permissions via the
`SEARCH_TYPE_PERMISSIONS` allow-list, so a requester can no longer surface user
or audit records; three new doc loaders (teams / routing rules / reference
values) joined the index and the vestigial `comment` type was removed. The
frontend half lands the grouped results panel (Tickets / People / Teams /
Macros / Routing rules / Reference data / Activity — empty groups never render,
ticket/audit hits are intersected with the caller's visible tickets, arrows /
Enter / Escape, and every result kind navigates: drawer, highlighted user row,
team-filtered queue, Settings sub-page) in EN + JA. Two backend fixes landed
with it: `search` throws `ServiceUnavailableException` when ES is unreachable
("no matches" must not be conflated with "search is down"), and `reindexAll`
**drops the index first** — a live probe found phantom docs for deleted users
surviving every rebuild (bulk upsert can't delete; un-index hooks are
tickets-only), which the new panel would have turned into clickable dead links.
See Task Log. **V5-5 pilot onboarding DONE-but-OPEN (2026-12-09):**
the provisioning runbook (`docs/operations/pilot-onboarding.md`) and the non-technical user
guide (`docs/docs/getting-started/first-steps.md`) are written, and a real blocker was fixed
along the way — an account created **without a username** could never sign in (login is by
username; the field was optional and a blank became `null`), so `CreateUserInput.username` is
now `NON_NULL` (**breaking**) with a localized `USERNAME_REQUIRED` code and a required form
field. Two pre-existing doc defects fixed on the way: `ui/user-management.md` still called
email the sign-in identity, and `operations/backups.md` was **orphaned from the sidebar** (the
sidebar is an explicit `items` array, so V5-4's frontmatter renumbering did nothing).
**Both decisions settled 2026-12-10:** the owner decides the role split and **creates every
account by hand**, and a first-login password change is **not required** (nothing enforces it,
nothing will — there is no first-login detection and no `mustChangePassword` flag in the
codebase). What remains is the provisioning itself on the server, which is now entirely the
owner's; the mechanics, verification checklist and troubleshooting are written. See Task Log.
**V5-14 header & account menu DONE (2026-12-10):** the sidebar avatar is now a keyboard-
accessible `role="menu"` (My Profile / Sign out) that survives the collapsed rail and the
mobile drawer; `TopHeader` is 119 → 56 lines (search + New Ticket only) and the demo-era
Jump-to box, "acting as" agent selector and `SignInControl` are gone, with their i18n keys
pruned from both bundles. **Found while building it → V5-19 filed:** every `hover:bg-slate-*`
control paints the *light* palette under `.dark`, because the theme remap in `index.css`
wins by source order for plain utilities but loses to Tailwind's `:hover` utilities (which
the build emits after it) — pre-existing and app-wide, and the comment that claimed the
opposite is corrected. **Fixed in V5-19 below.** See Task Log.
**V5-19 dark-mode hover states DONE (2026-12-10):** the hover restatements in
`frontend/src/index.css` move out of the unscoped remap block into a `.dark`-scoped one —
`.dark .hover\:bg-slate-100:hover` is specificity (0,3,0) vs Tailwind's (0,2,0), so it wins
**regardless of source order**, no `!important` and no dependence on Tailwind's emission
sequence. The bug was worse than filed (the unscoped remap never worked in *either* theme;
the dark account trigger hovered to `rgb(241,245,249)` on `rgb(241,245,249)` text), and
**light mode is unchanged** — its hovers were already Tailwind's. New
`e2e/dark-hover.spec.ts` (20 tests, 10 utilities × 2 themes, synthetic elements, no backend)
passes; a teeth-check stripping the `.dark ` prefix reproduces the bug verbatim while both
light assertions still pass; the built CSS shows our rule emitted *first* (28 632) beating
Tailwind's later one (31 661) on specificity. See Task Log.
18 tasks: deployment half (env-completeness audit, migration
baseline, Ubuntu/Traefik deploy, data/seed strategy, backups, ops runbook, docs, bundle
split, coverage gate, localized DTO errors) and pilot-UX half (header/account-menu
overhaul, role-aware workspace incl. requester-scoped read-only kanban, filter dropdowns,
universal access-scoped search, SLA at-risk horizon → Settings). **Security finding
scoped into V5-17 — backend fixed 2026-12-09:** the ES search index holds
users/macros/audit docs but `search` needs only `ticket.read`, so a requester's search
returned user records. The backend permission-filter has landed (allow-list + ES
`terms` filter, fail-closed); pilot accounts may now be created. The grouped-results UI
(frontend half of V5-17) landed 2026-12-10 — **V5-17 is fully done.**

**➡️ Phase: Version 4 — complete (5/5).** Backlog and workflow: `TODO_V4.md`.
Version 3 is complete (7/7). V4 items:
⭐ **#V4-1 No raw SQL in Prisma: DONE** · ⭐ **#V4-2 Japanese UI layout audit: DONE** ·
⭐ **#V4-3 Rate limiting: DONE** · ⭐ **#V4-4 Helmet security headers: DONE** · ⭐ **#V4-5 Zod validation: DONE**.

Returning to `TODO_V2.md`: #12 Lucide icons DONE (2026-12-09),
#13 skeleton loaders + top progress line DONE (2026-12-09),
#17 Docusaurus documentation site DONE (2026-12-09).
**No open backlog items remain in `TODO_V2.md`, `TODO_V3.md` or `TODO_V4.md`.**
Known pre-existing follow-ups (not backlog tickets): backend branch coverage
~87% against a 90% gate, and the untranslated `Bad Request Exception` returned by
the global `ValidationPipe` (no `exceptionFactory`).

**Structure refactor (2026-12-09, PRs #32 + #33):** the three largest frontend
files are now module trees behind barrels — `i18n/locales/{en,ja}/` (21
namespaces each), `data/seed/` (agents/teams/macros/routingRules/time/tickets),
and `api/modules/` (12 per-domain modules + `api/ticketFields.ts`). Behaviour
unchanged; 198/198 tests before and after. `useTicketStore.ts` (1268 lines) was
examined and deliberately left alone — see the Task Log entry for why.

**Two traps recorded so they are not re-hit:** `tsc --noEmit` at the
`frontend` root checks nothing (`tsconfig.json` has `files: []` — use `tsc -b`),
and a test that reads a source file by hardcoded path will pass green while
checking nothing once that file moves.

**✅ #V4-5 Zod runtime validation** — `backend/src/common/schemas.ts` (zod 4.6.7) is now the
single definition of the identity rules that were duplicated by hand: the `EMAIL_RE` regex
(declared in two files), the 8-character password floor (in `assertStrongPassword` *and* an
inline check in `register`), and the 1–100 name bound. The copies had already drifted —
`register` rejected a bad email as `EMAIL_REQUIRED` while `createUser` used `EMAIL_INVALID`
for the same input. Failures route through the existing `ApiErrorCode` catalog, so clients
get the same localized `{ code, message }` they always did.
*Scoped narrower than the ticket:* ticket/comment/macro/reference inputs already have
`class-validator` DTOs enforced by the global `ValidationPipe`, so adding zod there would
have been a second validator, not a single one. `assertStrongPassword` was kept as the
single source for password policy so partial updates cannot disagree with creates.
**Gotcha:** zod's `.parse()` throws a raw `ZodError`, not a localized `BadRequestException` —
4 pre-existing tests caught it. Use `parseInput`/`parseField`.
**Ordering caveat:** Nest's global `ValidationPipe` runs *before* the service, so a
`createUser` DTO violation never reaches zod. Verified live that the zod path localizes
correctly and the DTO path does **not** — the pipe has no `exceptionFactory`, so DTO
failures return the untranslated string `Bad Request Exception` even under
`accept-language: ja`. Pre-existing, affects every DTO-based resolver; left as a
follow-up rather than widening this PR.

**✅ #V4-3 Rate limiting** — `backend/src/common/rate-limit.module.ts` registers a global
`GraphqlThrottlerGuard`; `common/skip-rate-limit.decorator.ts` opts routes out; `src/trust-proxy.ts`
resolves the client IP behind a reverse proxy. Limits (env-overridable): **600/min** default,
**10/min** on `login`, **240/min** on `reindexSearch` (the only mutation needing a tighter
cap — it scans every table and pushes to Elasticsearch); the health probe is exempt. Verified live:
exactly the 11th login in a window is refused, with a localized EN/JA message, and two
different `X-Forwarded-For` clients get independent buckets.
*Two deliberate deviations from the stock library, both forced by this API's shape:*
the `X-RateLimit-*` headers are **disabled** (`@nestjs/apollo` never exposes the Express
response to a GraphQL context, so the base guard dereferences `undefined` and every request
dies in the guard), and the **429 is reported in the GraphQL payload** (`extensions.status`)
rather than as the HTTP status, because Apollo resets an executed operation's status to 200.
The frontend needed no change: it already renders `errors[0].message`.

**✅ #V4-4 Helmet security headers** — `backend/src/security-headers.ts` builds the
policy and `bootstrap()` installs it before any route. The **enforced** protections are
`nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, COOP/CORP,
DNS-prefetch off and the `X-Powered-By` strip. A conservative CSP is also emitted, but
**it is defence in depth, not an active control**: every response is
`Content-Type: application/json` and the API serves no HTML (no playground), and browsers
only evaluate a CSP against a document they parse. HSTS and `upgrade-insecure-requests`
are **production-only** — helmet enables both by default, which would force plaintext
LAN/Tailscale deployments onto HTTPS and break them.

**Decisions recorded in `TODO_V4.md` (2026-12-08):**
- **V4-1:** existing raw queries in `analytics.service.ts` are **retained** if
  proven injection-safe; new code must prefer `groupBy`/`aggregate`/`findMany`.
- **V4-2:** Playwright may be added — jsdom cannot measure layout, which the
  Japanese overflow audit needs.

> Earlier phases remain complete: see `PROJECT_STATUS.md`, `TODO_V3.md` and
> `TODO_V2.md` (v2 items #5–#18 all done, v3 items #V3-1–#V3-7 done).

**⚠️ Outstanding (pre-existing):** the backend coverage gate fails on `main`
(87.3% statements vs the 90% threshold) because several V3-5 search paths and
some resolvers have no tests. V3-7 raised it to 84.6%; closing the gap is
tracked as follow-up work, not a V3-7 regression.

- ✅ Phase 1 — Frontend UI: complete (10/10)
- ✅ Backend: scaffold, Prisma schema, JWT auth, RBAC, GraphQL resolvers, seed
- ✅ **Backend tests: 109 tests passing** (PermissionsGuard regression tests added)
- ✅ **Frontend: 91 tests passing, 96.7% statements / 100% lines coverage**
- ✅ **Full docker-compose verified: postgres + api + nginx web on :8080, all healthy**
- ✅ **E2E verified: login, queries, mutations, RBAC denial, browser sign-in flow**
- ✅ **Responsive UI: mobile drawer, stacked layouts, scrollable queue — verified at 375px and 1280px**
- Stack runs with `docker compose up --build -d`; seed via `docker exec ticketing-api node dist/prisma/seed.js`; sign-in credentials: username `ad0000001` / `Passw0rd!` (login is by **username**, not email, since 2026-12-09)

## Conventions

- **Tests live in a top-level `test/` folder in each project, mirroring the
  source hierarchy** (v2 #1/#2): `frontend/test/api/client.spec.ts` tests
  `frontend/src/api/client.ts`; `backend/test/auth/auth.service.spec.ts` tests
  `backend/src/auth/auth.service.ts`. Shared helpers live at
  `backend/test/helpers.ts`, frontend setup at `frontend/test/setup.ts`.
- Coverage config + 90% gate: `frontend/vitest.config.ts`, `backend/vitest.config.ts`.
- Permission keys are canonical in `backend/src/permissions/permission-keys.ts`.
- GraphQL resolvers are thin; business logic lives in services.

## Conventions

- **🚫 NO LEAKED TOOL CALLS — ZERO TOLERANCE.** Never write tool
  invocations as text in a response (`<function=...>`, `<tool_call>`,
  `read(...)`, JSON tool blobs, etc.) — not even as illustration, not even
  when quoting. Tools are invoked ONLY through the native tool-calling
  interface. If you notice yourself about to type tool syntax, stop and
  emit nothing instead. Violations here destroy user trust.
- **Use the correct tool for the job.** Reading files/ranges/directories →
  `view` (with `view_range` for large files). Never `read`/`cat`/`type`
  prose-stand-ins or shell dumps for files the `view` tool can serve.

## Task Log

<!-- Append one entry per completed task, newest first. Format: -->
<!-- ### YYYY-MM-DD — Task title -->
<!-- - What was done, files touched, test/verification results. -->

### 2026-12-11 — TODO_V6 #V6-5: reconnect & resilience ✅
- **What:** the owner's "a real-time layer that breaks when the network blips
  is worse than none" closed with a frontend-only change — no backend, no
  schema, no DB. A real-time client is now built to disappear: when the socket
  drops the app keeps working exactly as it did before real-time existed, and
  when it comes back it quietly catches up on whatever it missed.
  - **`frontend/src/api/realtime.ts`** — one shared `createRealtimeClient`
    now backs all three streams (`ticketEvents` / `userEvents` /
    `presenceEvents`). Reconnect policy tuned off the graphql-ws defaults:
    `retryAttempts: Number.POSITIVE_INFINITY` (the library default stops at 5,
    so an ~80 s outage would kill the stream for the rest of the session) and
    `retryWait` keeps the library's randomized-exponential shape but **caps at
    `MAX_RETRY_BACKOFF_SECONDS = 30`** — a long outage settles into a steady
    ~31.5 s probe and a restarted backend is noticed within ~33 s. 4401/4403
    stay non-retryable (a retry cannot change the token the app holds). Each
    stream factory takes an `onReconnected` hook that fires once per
    reconnection **episode**, driven by graphql-ws's own `wasRetry` flag —
    never on the first connect. Console discipline: at most one debug line per
    stream per failure episode (`episodeLogged`, re-armed on `connected`); a
    clean close (1000) logs nothing.
  - **`frontend/src/store/useTicketStore.ts`** — the hook feeds a debounced
    (`RECONCILE_DELAY_MS = 750`) `scheduleReconcile` that refetches tickets +
    notifications + presence in **one pass** (the three streams reconnect
    independently, so the debounce collapses a single flap into one pass).
    Session-guarded at both schedule and fire (`apiConnected() && sessionReady`)
    so a stale pass can never repopulate state wiped by logout; each refetch is
    fire-and-forget (`.catch(() => undefined)`) so current rows stay on screen.
    **Analytics deliberately excluded** — its range selector is component-local
    state and a blind refetch would reset the user's chosen range. `logout()`
    calls `clearReconcileTimer()`.
  - **No visible connection indicator (deliberate):** the degraded app is
    functionally identical to the connected one, so a banner would be noise
    rather than signal; the degraded state is discoverable in docs and in the
    single console episode line.
- **Deviations from the ticket:** none material — all four scope bullets
  (tuned backoff, refetch-on-reconnect reconciliation, silent WS-blocked
  degradation, Traefik docs) are delivered. The e2e "kill the backend" half is
  **simulated** with `page.routeWebSocket` (a refused-upgrade route stands in
  for a dead socket) because the dev servers are shared and a real restart
  would disrupt other work; the policy itself is unit-pinned, so the two
  together cover the acceptance bar.
- **Verified:** frontend `tsc -b --force` clean; unit suite **338/339** with
  **9 new V6-5 tests green** — 5 reconnect-policy (`test/api/realtime.spec.ts`:
  infinite attempts + capped backoff, episode throttle re-armed, clean-close
  silence, hook fired per `wasRetry` not on first connect, hook passed through
  all three streams) and 4 reconciliation
  (`test/store/useTicketStore.realtime.spec.ts`: hook wiring on all three
  starters, +1 fetch per surface, three rapid calls → ONE pass, no-op after
  logout). The single plain-run failure is the **environmental**
  `schemaContract` spec (its default subpath URL does not match this desktop's
  root-path dev backend), which is **7/7** with
  `GRAPHQL_SCHEMA_URL=http://localhost:4000/graphql` — effectively 339/339.
  Acceptance e2e `frontend/e2e/reconnect.spec.ts` **2/2 green on consecutive
  full runs** (ja-JP, serial, real backend): (1) an outage is silent and
  recovery reconciles a ticket created during it with **no reload** (a
  `window` marker survives), zero error toasts — the route bridge detects the
  `ticketEvents` subscribe frame before the positive control fires, closing
  the first-connect registration race; (2) a never-connected session stays
  fully usable while the retry loop churns silently (bounded console, zero
  toasts, zero pageerrors) and a reload still works. Regression: the three
  realtime suites (live-sync V6-2, notifications V6-3, presence V6-4) all
  pass — two timing-sensitive assertions (a live-sync local reply toast, a
  presence fixture row) flaked once under a sustained 7.1-minute serial run
  against hours-old dev servers and **pass in isolation** (58 s / 16 s vs
  their timeouts), confirmed not a V6-5 regression (a fresh session makes its
  first connect only, so the reconcile path never fires).
- **Traps:** (1) `ws.connectToServer()` is **synchronous** — chaining
  `.catch()` on it throws `connectToServer(...).catch is not a function`; call
  it plainly and attach error handlers to the returned WebSocket. (2) A
  reconnect e2e must gate on the **subscribe frame** (`"type":"subscribe"` +
  `ticketEvents`) before firing the event under test — a ticket created before
  the server registers the subscription emits to nobody and is lost (no replay
  on first connect), which reads as a broken reconcile. (3) The regression
  flake is real but **load-dependent**, not a code defect: two assertions that
  depend on a second browser context settling time out only when the whole
  serial suite runs back-to-back for minutes; isolate before believing a
  regression. (4) Re-recorded: the backend `npm run dev` has no watch flag and
  the frontend e2e runs against :5174 (5173 belongs to another project).
- **Docs:** `docs/docs/api/realtime.md` gains a "Reconnect & resilience
  (#V6-5)" section (policy, reconciliation, degraded contract, indicator
  decision, e2e summary) plus a Traefik WebSocket-upgrade deployment note;
  docs changelog **1.0.8**. Changelog FE **2.0.0-dev.46** + in-app
  `changelog.ts`. No backend change, so no backend changelog entry.
- **Next:** V6-6 (Redis scale path) stays **deferred** until a second API
  instance is actually deployed — design notes only, do not start it.

### 2026-12-11 — TODO_V6 #V6-4: presence (who is online) ✅
- **What:** the owner's "check who is online" landed with the in-process
  registry — Redis stays deferred to V6-6 (multi-instance). New backend
  module `backend/src/presence/`: `PresenceRegistry` (pure maps,
  **reference-counted** — a user is online while they hold ≥1 connection, so
  two tabs produce one transition per direction; injectable `now` for test
  clocks; the V6-6 Redis swap seam), `PresenceService` (transitions → the
  `EventBus`'s new `presence` scope; best-effort publishing — a bus failure
  is logged, never propagates into the handshake; 30 s sweep over a 45 s
  stale window, `unref`'d), `presence.ws-hooks.ts` (connection id generated
  once and stashed on `ctx.extra` — graphql-ws hands the *same* context
  object to both hooks; register after JWT verification, release on
  disconnect, `pong` listener refreshes liveness), `PresenceResolver`
  (**`usersOnline`** → sorted `[ID!]`; **`presenceEvents`** →
  `{ userId, online, at }`). `ws-auth.ts` grew the hook seams —
  `createWsOnConnect` takes an optional `onAuthorized` (a throwing hook is
  logged and the connection still accepted: a presence failure must never
  lock anyone out), plus `createWsOnDisconnect` and the shared
  `WsHookContext`; `app.module.ts` wires both into the subscription config.
  **No DB change, no permission keys** — presence is visible to every
  signed-in session (documented privacy decision; the JWT handshake is the
  gate, unauthenticated sockets are closed 4403 before ack). Frontend:
  membership-only `onlineUserIds` (bootstrap `usersOnline` snapshot + live
  transitions on the same socket, disposed on logout, mid-flight guard drops
  a late snapshot), best-effort and silent (never toasts — presence is
  decoration, not a workflow); User Management summary badge + per-row dot,
  `● ` text prefix on online agents in the drawer's assignee picker (a
  native `<option>` cannot hold HTML).
- **Deviations recorded:** protocol-level keep-alive (graphql-ws 12 s ping,
  pong hook) instead of a custom ping loop — the sweep is strictly a
  missed-close backstop and a graceful close releases immediately; the
  summary counts **every online user**, not just agents (User Management
  lists all accounts; an agent-only count would hide online admins and
  requesters from the one screen an admin watches).
- **Verified:** backend `tsc --noEmit` clean + **512/512** (45 new presence
  tests — registry 15, service 9, ws-hooks 9, resolver 7, real-socket e2e 5
  incl. 4403-unauth with no ack and **no presence leak** + abrupt dead-tab
  release; ws-auth/event-bus specs extended); frontend `tsc -b --force`
  clean + **330/330** (11 new store tests: snapshot application,
  post-logout mid-flight guard, transition add/remove, lifecycle);
  acceptance e2e `frontend/e2e/presence.spec.ts` **3/3 in 2.0 m** under
  ja-JP in two real browser contexts — badge +1 the moment the agent
  connects, row dot appears, both drop on tab close, assignee select marks
  and drops, raw handshake without a token closed 4403 while the same probe
  with the admin token is acknowledged (positive control); fixture cleanup
  verified (throwaway ticket + agent deleted). Docs: `api/realtime`
  third-stream section + privacy note (docs changelog 1.0.7), BE
  2.0.0-dev.35, FE 2.0.0-dev.44 + in-app entry; Docusaurus build green.
- **Traps:** (1) **NestJS dynamic-module DI** — a `forRootAsync`
  `useFactory`'s DI context is the dynamic module: only `global: true`
  providers resolve there; `PresenceService` (non-global) must be in the
  module options' `imports` or boot fails with an argument-resolution error.
  (2) graphql-ws passes the **same** context object to `onConnect` and
  `onDisconnect` — `ctx.extra` is what makes ref-counting possible without
  the registry ever seeing a socket. (3) E2E **view anchoring** — the
  User Management badge unmounts on navigation and the drawer's
  `.fixed.inset-0` overlay covers the sidebar; per-view assertions must
  stay in their own view (first draft navigated mid-test and asserted the
  unmounted badge). (4) Running FE+BE suites **concurrently** starves the
  bcrypt-heavy specs past 5 s and aborted tests cascade into neighbours
  (V5-17 trap re-hit) — run suites sequentially on this desktop. (5) The
  `client.spec` first-test cold Apollo-chain import takes up to ~7 s — its
  5 s default was the recurring flake; that one test now carries an explicit
  20 s cap (test-only, disclosed in the PR).
- **Next:** V6-5 reconnect & resilience.

### 2026-12-10 — TODO_V6 #V6-3: in-app notifications (bell + history + toasts) ✅
- **What:** the owner's "notification on the upper right for all events …
  similar to facebook" landed end to end. **Backend:** new
  `in-app-notifications` module — Prisma `Notification` model + 8-value
  `NotificationType` enum (migration `20261210065906_notifications`; cascade
  on user delete, `(userId, createdAt desc)` index). The notification matrix
  is a **pure function** (`notification-recipients.ts` — testable with no DB,
  bus or server): never notify the actor, per-user dedupe; the requester
  hears about RESOLVED / STATUS_CHANGED (`OLD → NEW`) / TICKET_ESCALATED /
  TICKET_DELETED / public COMMENT_ADDED; the active agent/admin pool about
  TICKET_CREATED / TICKET_ASSIGNED / TICKET_DELETED / COMMENT_ADDED; internal
  notes and tag/subtask/comment-edit/generic events stay silent (V6-2 live
  sync covers them). The service subscribes to the `ticket` event scope at
  boot — `TicketsService` never learns the module exists — and re-publishes
  every row on the new **`userEvents`** subscription carrying a **full
  snapshot** (no FK to the ticket: the row outlives a deleted ticket), so an
  online recipient prepends + badges + toasts with **no refetch** (V6-2's
  stream refetches; this one carries everything it needs). Cap/pruning policy
  decided here as the ticket asked: keep 200 rows per user, prune past 225
  (hysteresis — pruning is not a per-write operation). Keyset
  `(createdAt, id)` paging behind an opaque base64url cursor (malformed or
  foreign → page one), default 15 / max 50, fetching page+1 rows to answer
  "has more" without a count. Settings changes (`SETTINGS_CHANGED`) go to
  every active admin except the actor, called directly by the settings
  service. GraphQL surface: `notifications(limit, cursor)` →
  `{ items, nextCursor, unreadCount }`, `markNotificationRead(id)`,
  `markAllNotificationsRead`, subscription `userEvents` — owner-scoped by
  design (no permission key; it is your own inbox), markRead scoped by userId
  in the where clause so a guessed id can never touch another user's row.
  **Frontend:** header bell with unread badge (99+ cap) + `role="dialog"`
  panel — per-type Lucide icon + accent (blue new ticket, violet assignment,
  sky reply, amber status, orange escalation, emerald resolved, red deletion,
  purple settings), unread rows tinted with a dot, relative time via the
  existing `formatRelativeTime` (EN + JA), mark-all mounted only while
  unread > 0, View all; the shared row component also drives the **history
  page** (`NotificationsView`: Load More while a cursor remains, self-healing
  refetch when the list comes back empty). Row click marks read and opens the
  ticket drawer when the ticket is still visible — and marks read even when
  it is not (the snapshot outlives the ticket). Store slice client-capped at
  200 with a replay guard; logout disposes the stream and wipes the state; no
  sidebar nav item — the bell is the entry point (comment in `Sidebar.tsx`).
  EN + JA throughout.
- **Verified:** backend `tsc --noEmit` clean + **459/459** (35 files; new
  recipients/service/resolver specs — matrix per event type, actor exclusion,
  dedupe, keyset round-trip + malformed-cursor fallback, take+1 paging,
  cap/prune hysteresis, owner-scoped markRead/markAllRead); frontend
  `tsc -b --force` clean + **314/314** (48 new since V6-2; `schemaContract`
  **7/7** against the live schema including the two new notification
  operations); acceptance e2e `frontend/e2e/notifications.spec.ts` **5/5 in
  1.4 m** under ja-JP — assignment pushed through the API while the
  requester's browser is online → JA toast + badge `1` + count in the bell's
  `aria-label`, panel row with the violet-assignment icon, unread tint/dot
  and a JA relative-time match; badge survives a reload; mark-all-read clears
  badge, dot and tint; the out-of-scope requester gets **zero** events at
  three independent levels (raw `graphql-transport-ws` socket with
  `connection_ack` as positive control, app UI, server-side inbox query)
  while the in-scope flow fires; panel previews exactly 8 of 16 seeded rows,
  View all shows 15, Load More reaches 16, then the cursor exhausts. Fixture
  cleanup verified (0 leftover tickets/users). Changelogs BE 2.0.0-dev.34 /
  FE 2.0.0-dev.43 + in-app entry; docs `ui/notifications` page + `api/realtime`
  userEvents section + `data/schema` Notification model (docs changelog
  1.0.6).
- **Traps:** (1) `schemaContract.spec.ts` defaults to the subpath-prefixed
  URL, but this desktop's dev backend runs with an **empty `API_PREFIX`** and
  serves at `/graphql` — set `GRAPHQL_SCHEMA_URL=http://localhost:4000/graphql`
  or the live-schema check fails/skips. (2) The backend `npm run dev` has no
  watch flag (re-recorded under V5-5/V5-16): a stale process serves the
  pre-V6-3 schema and every notification test fails confusingly — the e2e
  `beforeAll` now queries `notifications(limit: 1)` first and fails with an
  explicit "restart the backend with the V6-3 code" message. (3) The store's
  replay guard must sit **before both effects** — an earlier draft toasted
  before checking for an existing row, so any redelivered push (server retry,
  double subscription) double-toasted and double-prepended; found by writing
  the dedupe coverage, not by review. (4) The pagination e2e waits for the
  badge to read the seeded total (`16`) instead of sleeping — seed rows
  arrive as fire-and-forget pushes and the badge total is the only honest
  "all landed" signal. (5) Inline `node -e` probes with nested JSON break in
  cmd.exe — write the probe to a file and run it (re-confirmed).

### 2026-12-10 — TODO_V6 #V6-2: live ticket sync (frontend real-time consumption) ✅
- **What:** the originally reported gap is closed — an agent's reply or status
  change now reaches a requester's open window **without a reload**. New
  `frontend/src/api/realtime.ts`: a `graphql-ws` client on the GraphQL path
  (subprotocol `graphql-transport-ws`, same path the HTTP API uses, so the
  subpath/Traefik layout needs no change) with Bearer auth via
  `connectionParams` (re-invoked per connect, so a refreshed token is picked
  up), `shouldRetry` classifying 4401/4403 as non-retryable auth failures, and
  **silent degradation** — a socket that cannot connect leaves the app exactly
  as before (manual refresh), no toasts, no console storms. The Vite dev proxy
  got `ws: true` on both branches. Store block in `useTicketStore.ts`: the
  stream starts once the session is verified (alongside bootstrap), is disposed
  as the **first** action on logout, coalesces events on a 250 ms debounce, and
  then — the key design — **refetches rather than trusts the payload**: the
  V6-1 event payload is deliberately minimal (`type`/`ticketId`/`ticketNumber`),
  so an event for a known ticket refetches only that ticket (`apiFetchTicket`,
  the new targeted `ticket(id)` API entry) and replaces the row by `serverId`;
  `ticket.created`/`ticket.deleted`/unknown-ticket events refresh the list
  instead (membership may have changed); a failed refetch **keeps** the row —
  a failed fetch is not evidence the ticket vanished. Event-driven refreshes
  are deliberately **not** busy-tracked (no progress line, no skeletons — live
  sync is invisible); one refetched row feeds every surface at once because the
  open drawer reads the same store. The client applies **no scoping of its
  own** — the three server-side V6-1 gates decide what arrives and every
  refetch goes through the normal `ticket(id)` query.
- **Verified:** frontend `tsc -b` clean + **266/266** (25 new tests: 11
  transport — subscription shape pinned by parsing the real document with the
  `graphql` parser, `toWsUrl` scheme mapping, connectionParams/shouldRetry
  classification, sink forwarding, malformed-event drops, idempotent dispose —
  and 14 store — lifecycle start/idempotency/logout-disposal, burst
  coalescing, targeted replace, failed-refetch keeps row, list-refresh policy
  per event type, disconnected-flush guard); production build clean; live WS
  transport proven **both** direct on :4000 and through the Vite :5174 proxy
  with a throwaway probe; acceptance e2e `frontend/e2e/live-sync.spec.ts`
  **2/2 green twice** (46.6 s / 57.5 s, serial, 120 s timeout) in two real
  browser contexts — an agent posts a public reply, an internal note and a
  status change while a requester holds the drawer open: the requester sees
  the reply + 対応中 with **no reload** (a `window` marker set before the
  agent acts and a reload would wipe proves it), the internal note never
  reaches them, and an out-of-scope session receives **zero** events (a raw
  `graphql-transport-ws` socket on that session's own origin gets nothing,
  with `connection_ack` as the positive control that the socket was live) and
  issues zero HTTP refetches (`page.on('request')` monitor). **Teeth-checked:**
  with the transport neutered the suite fails at exactly the requester-side
  assertion (`getByText('V6-2 live public reply …')` timeout, all agent-side
  steps green) and passes again on restore. Fixture cleanup verified (0
  leftover users/tickets; the pre-existing INC-4109 was identified and left
  untouched). JA/EN: no new UI strings (the feature is invisible by design;
  toasts reuse existing keys).
- **Traps:** (1) graphql-ws sends `query` **verbatim** — the subscription
  document must be a plain string; an Apollo `gql` DocumentNode serialises to
  garbage on the wire (pinned by a parser-based test, not by review).
  (2) The e2e's out-of-scope empty state exists in **both** the hidden mobile
  copy and the desktop table — a bare `getByText` trips strict mode; scope to
  the table row. (3) The out-of-scope probe must log in **after** the temp
  account is created (beforeAll ordering — caught by reading the spec before
  the first run). (4) A pending `page.evaluate` rejected by page-close on a
  failing run needs a `.catch` guard or it masks the real failure.
  (5) E2E runs against :5174, never :5173 (a different project owns it — the
  standing rule from V5-14; `APP_URL` override).
- **Docs:** `docs/docs/api/realtime.md` — new "Frontend consumption (#V6-2)"
  section replacing the V6-1 "what is not here yet" list (lifecycle,
  coalescing, targeted refetch, invisible-by-design, silent degradation,
  no-client-scoping, e2e summary); docs changelog **1.0.5**.
- Changelogs: FE **2.0.0-dev.42** + in-app `changelog.ts` ("Tickets update
  themselves live"). No backend change.

### 2026-12-10 — TODO_V6 #V6-1: real-time backbone (GraphQL WS subscriptions) ✅
- **What:** the system can push changes to signed-in clients. New
  `backend/src/realtime/` module — `event-bus.ts` (abstract `EventBus`
  contract used as the DI token + `InProcessEventBus`, the deliberate Redis
  swap seam for V6-6), `ws-auth.ts` (handshake JWT gate + the shared
  transport-aware context factory), `ticket-scope.ts` (the pure visibility
  rule), `event-stream.ts` (bus → async-iterable adapter with teardown),
  `ticket-events.resolver.ts` (`ticketEvents`), `realtime.module.ts`.
  `TicketsService` emits all ten catalog events fire-and-forget after every
  mutation; `app.module.ts` starts the `graphql-ws` server on the GraphQL
  path and registers `RealtimeModule`.
- **The three scoping gates (the acceptance invariant):** (1) `onConnect`
  verifies the session JWT from `connectionParams.authorization` (bare token
  or `Bearer ` prefix) — a missing/invalid token closes with **4403 before
  the ack**, so an unauthenticated socket never reaches a resolver; (2)
  `ticketEvents` requires `ticket.read` through the *existing* global guards —
  `buildGraphqlContext` re-exposes the WS connection's token in the exact
  `{ req: { headers: { authorization } } }` shape `JwtAuthGuard`/
  `PermissionsGuard` already read, so subscriptions ride the normal auth
  stack with no subscription-specific guard logic; (3) per-row visibility —
  `ticket.assign` holders see all ticket events, everyone else only tickets
  they **filed or are assigned to** (the V5-15 scope), and internal-comment
  events are withheld without `comment.readInternal`. Permissions are resolved
  from effective grants **at subscribe time**, so a grant/role change takes
  effect on the next event exactly as it would on the next queue refresh.
- **Design decisions worth keeping:** the event payload is minimal
  (`type`/`ticketId`/`ticketNumber`) — clients refetch the ticket rather than
  trust a delta, so an event can never go stale and the schema stays stable.
  Emission never breaks the write (same rule as ES indexing); one broken
  subscriber can't break the publish or the write. Catalog deviations from
  the ticket: `macro.applied` **dropped** (macros are CRUD-only here — no
  server-side apply mutation — so applying one flows through
  `ticket.updated`/`comment.added`) and `ticket.deleted` **added** (a deleted
  ticket must leave every viewer's queue; V6-2 needs it). No replay by
  design — reconnect reconciliation is a refetch (V6-5).
- **Verified four ways:** backend `tsc --noEmit` clean + **388/388** (32
  files); `src/realtime` coverage **100% statements/functions/lines, 98%
  branches** (read per file, not in aggregate); real-socket e2e **5/5**
  (4403 unauth, 4403 bad token, ack, requester isolation incl. internal-note
  withholding, agent sees all); **runtime probe 12/12** against the live dev
  backend — admin files nothing for the temp requester, the temp requester
  receives its own `ticket.created` + public comment, receives **nothing** for
  an admin-filed ticket or its status change, never receives the internal
  note, admin receives all of them; unauthenticated and invalid-token
  handshakes both close 4403; probe data (2 tickets + temp user) deleted and
  re-verified gone. The global functions-coverage gate still fails on
  pre-existing untested resolvers (reference/settings/health — V5-11
  territory); `src/realtime` is not part of that gap.
- **Traps (all cost real time):** (1) the subprotocol is
  **`graphql-transport-ws`** — not the package name `graphql-ws`; without it
  the server closes 4406 *before* `onConnect` runs, which reads like an auth
  failure. (2) The operation message type is **`subscribe`** — `start` is the
  legacy `subscriptions-transport-ws` type and is silently ignored (no frames,
  no error). (3) `@nestjs/apollo`'s subscription service binds
  `httpServer.on('upgrade')` with an **exact path match** — the WS endpoint is
  the configured GraphQL path, which is why the subpath/Traefik layout needs
  no extra routing. (4) The runtime probe initially hit a **stale pre-V6-1
  backend** still running on :4000 (introspection showed
  `subscriptionType: null`); killed and restarted it — a runtime probe
  against a server you did not restart tests the last build, not your change
  (same lesson as V5-5). (5) `vi.clearAllMocks()` clears calls but **not
  implementations** — a throwing `mockImplementation` leaked into later tests;
  use `mockImplementationOnce`. (6) `graphql-ws`/`ws` were already resolvable
  via `@nestjs/graphql`'s dependency tree — no new direct dependency was
  needed (verified with `npm ls` before committing).
- **Changelogs/docs:** BE **2.0.0-dev.33**; **no FE changelog entry** (zero
  frontend change — consumption is V6-2); docs site **1.0.4** with the new
  `api/realtime` page (sidebar-wired, position 5); `TODO_V6.md` V6-1 → ✅ +
  Done block; `PROJECT_STATUS.md` V6 phase + V6-1 block.
- **Next:** V6-2 live ticket sync — the frontend subscribes while signed in
  and refreshes open surfaces per event (the owner's reported gap).

### 2026-12-10 — TODO_V5 #V5-17 (frontend half): grouped search-results UI ✅ (+ two backend fixes)
- **What:** the header search box became the application's single search
  surface. New `frontend/src/components/layout/SearchResultsPanel.tsx` +
  `frontend/src/store/searchResults.ts`: hits are grouped in fixed display
  order (Tickets / People / Teams / Macros / Routing rules / Reference data /
  Activity, labels in `i18n/locales/{en,ja}/search.ts`, kept in sync with
  `SEARCH_DOC_TYPES`), **empty groups never render**, and a **row-scoping
  layer** intersects ticket/audit hits with the tickets the caller can
  actually open (`resolveTicketForHit`) — the ES allow-list is type-scoped but
  not row-scoped, and surfacing a title the caller cannot open would leak it.
  The panel follows the combobox/listbox pattern: the input keeps focus
  (`aria-expanded`/`aria-controls`/`aria-activedescendant` in `TopHeader`),
  arrows move, Enter opens, Escape closes, an outside **mousedown** dismisses
  (not click — the V5-14 lesson), and an honest empty state ("No matches for
  …" + hint) only appears after the query settles. `openSearchResult` maps
  every kind: ticket → drawer; audit → the ticket behind it; user → User
  Management with `highlightUserId` set (row scrolled into view and marked);
  team → queue with the team filter applied and the query cleared;
  macro/routing/reference → the matching Settings sub-page (SettingsView's
  local sub-page state moved into the store so search can deep-link it; the
  highlight clears on view change).
- **Backend fixes landed with it (both pinned by tests, BE 2.0.0-dev.32):**
  1. **`search` throws `ServiceUnavailableException` when ES is unreachable.**
     `[]` is also the honest "no matches" answer — the two must not be
     conflated. A caller whose allow-list unlocks no type still gets `[]`
     without probing ES. The frontend maps any search error to `null` → panel
     stays closed → the queue's DB `contains` filtering takes over.
  2. **Phantom docs — a real bug found by live probe, invisible to every test.**
     With the database clean, `search("v517probe")` still returned three user
     hits for accounts deleted days earlier: `reindexAll` is a bulk **upsert**
     and per-delete un-index hooks exist for **tickets only**, so a deleted
     user/macro/routing-rule/reference-value kept its ES doc forever. Before
     this task the phantoms were inert (the queue filtered to
     `type === 'ticket'`); the new panel would have made every one a clickable
     dead link. Fix: `reindexAll` **drops the index first** (exists → delete →
     ensureIndex) before bulk writing; the rebuild window is seconds and
     admin-triggered only. Two regression tests pin delete-before-bulk
     ordering and the no-index path.
  Also in the diff: an empty `ELASTICSEARCH_NODE` (compose `${VAR:-}`
  interpolation to `""`) reached the ES Client constructor as an invalid URL
  and silently disabled search even when enabled — the value is now trimmed
  and empty counts as unset.
- **Verified:** backend `tsc --noEmit` clean + **332/332** (search suites
  44/44); frontend `tsc -b` clean + **240/241** — the one failure is the
  pre-existing `client.spec` 5 s-timeout flake under parallel load (passes in
  isolation, 2.4 s); new `test/store/searchResults.spec.ts` +
  `test/store/searchNavigation.spec.ts`; new `e2e/search-results.spec.ts`
  **6/6** in a real browser, **four consecutive green runs** (8.5/7.2/9.0/6.5/
  6.5/6.8 s on the final run) — admin grouping + empty-group absence +
  outside-click dismissal, Escape/arrows/Enter → drawer, requester scoping
  (no People/Activity groups; another requester's ticket never rendered) +
  honest empty state, team → queue filter, user → highlighted row
  (computed-style assertion, not class names), English locale incl. the
  English empty state. **Runtime prune probe** against the live stack: create
  user → reindex (26 docs) → its doc findable → delete → reindex (25 docs) →
  0 hits for the deleted user **and** 0 for the three old phantoms — PRUNE
  VERIFIED.
- **Traps:** (1) A fresh Playwright context has empty localStorage, so i18n
  falls through to `navigator.language` — under the config's ja-JP default an
  "English strings" test would silently test the fallback, not the bundle; the
  nested `test.use({ locale: 'en-US' })` describe is what makes it real.
  (2) The stale-docs bug passed every unit test and every e2e run because
  fixtures are created and cleaned up **within one session** — only a probe
  searching for a **deleted** account's name found it. Clean-up verification
  must check the index, not just the DB. (3) The e2e outside-click probe
  clicks 4 px into the header's left padding — inert at 1440 px (the mobile
  menu button is `md:hidden`) and the only spot guaranteed outside the panel
  and not on another control.
- Changelogs: BE **2.0.0-dev.32**, FE **2.0.0-dev.41** + in-app `changelog.ts`;
  docs `ui/ticket-queue` (Search rewritten), `data/search-index` (drop-first
  rebuild, unavailable-error contract, empty-node case, row-scoping note),
  `ui/overview` (**stale claim corrected** — "the sidebar is not filtered by
  role or permission" has been wrong since PR #39 landed nav gating; docs
  site changelog **1.0.3**).

### 2026-12-10 — TODO_V5 #V5-18: org-wide SLA at-risk horizon ✅
- **What:** the SLA at-risk horizon (`slaAtRiskThresholdMinutes`, default 30) was a
  per-browser number edited inline on the KPI bar by any user and lost on logout. It is now
  an org-wide, server-persisted policy: new `SystemSettings` singleton (`system_settings`,
  fixed `id = 1`, lazy upsert on first read so a fresh database needs no seed row and a
  restart can never leave it missing) added by migration `20261210025201_system_settings`
  (which also brought the `migration_lock.toml` Prisma expects under version control).
  New `backend/src/settings/` module: `systemSettings` query open to **any signed-in
  session** (the KPI card, at-risk highlighting and the breach-risk view need it; the
  global JWT guard still applies), `updateSystemSettings` mutation behind the new
  `system.settingsManage` permission (ADMIN baseline), zod-validated whole minutes in
  0..10080 with the localized `SLA_HORIZON_INVALID` on failure.
- **Frontend:** the KPI card is read-only with an admin-only **Manage in Settings** link
  (gated on `system.settingsManage`, opens Settings → General); the new General card edits
  the horizon with a Save button disabled while the draft equals the stored value;
  bootstrap fetches it via `refreshSystemSettings` (keeps the last known value on a failed
  fetch); logout resets to 30; offline demo mode still sanitizes a local edit. The inline
  editor and `setSlaThreshold`'s free-edit path are gone. EN + JA strings throughout.
- **Verified:** backend `tsc --noEmit` clean + 327/327; frontend `tsc -b` + 222/222
  (schemaContract 5/5 against the live schema); live GraphQL probe 12/12 — lazy default
  read, admin update, negative value rejected with the localized message, temp requester
  reads but is denied the write (RBAC), cleanup, plus a 3-check pass after a real backend
  restart (the value persists; then reset to 30); headless-Edge CDP UI probe 12/12 —
  read-only KPI card + manage link, settings card, save disabled-when-clean /
  enables-on-dirty, success toast, resync, KPI reflects 45m, **persists across a full
  reload**, reset to 30. DB left at the 30-minute default. All 8 hand-written new source
  files were missing their trailing newline (repo convention) and were fixed before commit.
- **Traps (probe harness, not the app):** (1) `login()` marks the session ready before
  bootstrap's phase-2 fetches flip `ticketsLoading`, so the KPI bar briefly renders
  zero-value cards and then skeletons — probes must settle ~2.5 s and wait for the exact
  value, not the first truthy read (after a reload it briefly shows the 30 default until
  `refreshSystemSettings` resolves). (2) A long-running Vite on this loaded box served
  HTML + HMR but aborted every app script request (`net::ERR_ABORTED`, React never
  mounted) — killed it, cleared `node_modules/.vite`, relaunched. (3) The CDP harness must
  match the app target strictly: Edge exposes an `about:blank` target before the
  launch-URL navigation registers, and a `pages[0]` fallback binds the session to that
  blank tab forever.
- Changelogs: BE 2.0.0-dev.31, FE 2.0.0-dev.40 (+ in-app `changelog.ts`); docs
  `ui/ticket-queue.md`, `ui/admin-settings.md`, `api/permissions.md`, `api/graphql.md`,
  `data/schema.md`, `operations/installation.md`.

### 2026-12-10 — TODO_V5 #V5-16: queue filter dropdowns ✅
- **What:** the queue's free-text requester/asset boxes are gone. The seven enumerated
  fields (priority, category, environment, department, team, assignee, base) are now
  labelled native `<select>` dropdowns in a new `frontend/src/components/tickets/
  QueueFilterBar.tsx`, rendered twice (desktop table header + mobile card list, the
  mobile copy stacked in a two-column grid). Options come from
  `frontend/src/store/filterOptions.ts`: canonical constants (`PRIORITIES`, `CATEGORIES`,
  `ENVIRONMENTS`, `USER_BASES`) unioned with live values from loaded tickets, routing
  rules and agents, so legacy values append instead of hiding; the assignee list leads
  with an `unassigned` sentinel. Free text stays only for ID/subject. The status pills
  moved into the same bar as a `role="group"` / `aria-pressed` button group; every
  control carries a visible label; a Clear-filters button appears only while a filter is
  active and resets the bar without touching pinned tags or the header search.
- **Backend:** the ticket-scoped `GqlUser` type gained `base: GqlUserBase (nullable)`
  and `TICKET_FIELDS` selects it, so the base dropdown filters end to end; the frontend
  mapper already tolerated the field, so no mapper change was needed. The offline search
  fallback haystack now matches requester names explicitly — the requester free-text box
  that used to cover people search is gone (the ES index already covered them).
- **Verified:** frontend 216/216 (schemaContract 5/5 against the live schema), backend
  315/315, `tsc -b` + `vite build` clean, and the new `frontend/e2e/filter-dropdowns
  .spec.ts` 3/3 in a real browser under ja-JP: labelled-control contract (8 labels,
  7 selects, 1 text box, 5-pill group), filter semantics for priority / unassigned
  sentinel / base CCTY / live department against two API-filed tickets from two
  requesters (both cleaned up in `afterAll`), Clear restoration, and the mobile stacked
  bar at 375px.
- **Traps:** (1) `backend`'s `npm run dev` is plain `ts-node src/main.ts` — **no watch
  flag**, so schema edits never reload; the live introspection still showed the old
  `GqlUser` until the process was killed and restarted. (2) The Google Fonts stall
  recorded under V5-19 hit this suite's first runs too (~25 s per navigation; the
  inline no-flash script after the `<link>` blocks the parser on the stylesheet, so
  narrowing `waitUntil` changes nothing) — the spec aborts the font hosts with
  `page.route`, the documented mitigation, and runs went from a 60 s timeout to ~11 s.
  (3) The first e2e draft failed on a missing `password` in its own `createUser` input —
  the fixture, not the app.
- Changelogs: BE 2.0.0-dev.30, FE 2.0.0-dev.39 (+ in-app `changelog.ts`); docs
  `ui/ticket-queue.md` Filtering section rewritten for the new bar.

### 2026-12-10 — TODO_V5 #V5-15: role-aware workspace controls ✅
- **Principle:** the UI offers only what the backend will accept. Every write affordance
  is gated on the session's server-computed effective permissions via a new
  `frontend/src/store/permissions.ts` helper (`hasPermission`; a missing grant list gates
  nothing — the demo/offline semantics the sidebar nav already uses), never a hardcoded
  role list, so per-user grants behave correctly.
- **Backend (`tickets.service.ts`):** the requester read scope was filed-only
  (`requesterId = userId`), so a ticket *assigned* to a requester was invisible to them —
  now filed **OR** assigned, AND-wrapped so it composes with the search filter's `OR`
  instead of overwriting it; `findOne` accepts the same two relations. **Read-path leak
  fixed:** `TICKET_INCLUDE` shipped every comment to every caller while `addComment`
  already rejected internal notes from callers without `comment.readInternal` — reads now
  filter comments by the caller's visibility (`includeFor`).
- **Frontend:** kanban move chevrons + quick-create rows hidden without `ticket.update`
  (spacer keeps the layout; cards stay clickable); queue checkbox column and the bulk
  tag/note inputs gated individually (`ticket.update` / `comment.readInternal`); drawer
  read-only mode — `InlineEditableText readOnly` for subject/description, the queue's own
  status/priority badges, plain text for category/assignee/team/asset/environment/SLA,
  tag + subtask + resolution editors hidden; ConversationThread internal tab gated on
  `comment.readInternal`, edit pencil on authorship or `comment.editAny`. **New Ticket
  stays ungated** (`ticket.create`). Presentation per the mandated `ui-ux-pro-max` review
  (no database match — stated explicitly; verified rules `read-only-distinction` /
  `disabled-states` applied): hide never-executable actions, render read-only values as
  text/badges, never disabled controls.
- **Verified:** backend 315/315, frontend 209/209 (`tsc -b` clean; schemaContract 5/5
  against the live schema), new `frontend/e2e/role-aware-workspace.spec.ts` **5/5** in a
  real browser against :5174 — OR scope exercised live through the API (temp ticket
  assigned to a temp requester created and deleted by the suite; DB re-checked empty
  afterwards), read-only kanban/drawer assertions, zero error toasts from offered actions,
  admin controls unchanged.
- **Traps:** the seeded requester roster no longer exists in the dev DB (2026-12-09 demo
  wipe) and `tb0191346`-style usernames from older notes log in nowhere — the suite
  creates its own requester; the tickets table is also empty, so it files its own ticket.
  `deleteUser` after `deleteTicket` only — the assignee FK restricts.
- Changelogs: BE 2.0.0-dev.29, FE 2.0.0-dev.38 + in-app entry.

### 2026-12-10 — TODO_V5 #V5-19: dark-mode hover states ✅
- **Filed by V5-14 against itself, then measured rather than reasoned about.** In dark mode
  every `hover:bg-slate-*` control painted the *light* palette; on the new account trigger
  the hover was `rgb(241,245,249)` behind `rgb(241,245,249)` text — white on white.
- **Root cause.** `frontend/src/index.css` remaps Tailwind's neutral scale onto CSS
  variables so components need no `dark:` variants. That remap wins by **source order**, and
  the built stylesheet has **no `@layer` markers at all** (Tailwind 3 unwraps its layers), so
  every specificity tie breaks on order. The plain utilities are emitted *before* the app's
  rules (remap wins ✅); the `:hover` variants are emitted **after** them (Tailwind wins ❌).
  The old comment claiming "unlayered rules always win over @tailwind's layered utilities
  regardless of source order" was false and is now corrected.
- **Worse than filed:** the unscoped remap never worked in *either* theme. Light hovers were
  also Tailwind's raw values — they only looked right because the token values coincide in
  light. So the fix could not regress light mode without being visible.
- **Fix:** the hover restatements move out of the unscoped block into their own block scoped
  to `.dark`. `.dark .hover\:bg-slate-100:hover` is **(0,3,0)** against Tailwind's
  **(0,2,0)**, so it wins **regardless of order** — no `!important`, and nothing depends on
  where Tailwind happens to emit the variant, which is exactly what broke it the first time.
  Rejected alternatives: `!important` on the whole remap (turns every future override into a
  fight) and moving the remap after Tailwind's last block (re-breaks on the next Tailwind
  upgrade). Accent hovers are restated **only where the idle state is remapped**, so a
  hovered control cannot drop from a light idle colour to a dark accent; hand-written
  `.btn-*` hovers were never affected and are untouched.
- **Verified four ways.**
  1. **Built CSS** (`dist/assets/index-ClW1nvGD.css`, 35 388 bytes, 0 `@layer` markers): our
     rule is emitted **first** at 28 661 and beats Tailwind's at **31 690** on specificity —
     the decisive evidence, because order alone still favours Tailwind. Same shape for
     `hover:text-indigo-600` (29 075 vs 32 052) and `hover:bg-red-50` (28 938 vs 31 591).
  2. **New `frontend/e2e/dark-hover.spec.ts` — 20 tests, all passing** (10 utilities × 2
     themes). It hovers **synthetic** `<button>` elements rather than app controls: the
     defect is in the stylesheet, the pilot queue may legitimately be empty, and a synthetic
     element keeps the assertion about CSS instead of about whichever record is loaded. No
     sign-in, no backend.
  3. **Teeth-checked.** Stripping the `.dark ` prefix (the pre-fix form) fails the dark
     assertions with exactly the buggy values — `bg-slate-100` expected `rgb(51,65,85)` got
     `rgb(241,245,249)`; `text-indigo-600` expected `rgb(165,180,252)` got `rgb(79,70,229)`
     — while **both light-mode assertions still pass**, the independent proof that light was
     never governed by these rules.
  4. `tsc -b` + `vite build` clean; frontend unit suite **204/205**.
- **Sweep (the task's scope bullet):** every `hover:` utility in `frontend/src` — 36 usages
  across 15 files, 13 distinct utilities. 11 are remapped. Deliberately not: `hover:bg-indigo-700`
  (its `bg-indigo-600` idle is not remapped either, and remapping only the hover would make a
  primary button *lighten* on hover in dark mode) and `hover:shadow-md` (not a colour).
- **Traps worth keeping.**
  - **The Google Fonts `<link>` stalls the entire navigation on this desktop.** `index.html`
    loads Poppins from the CDN and the inline no-flash `<script>` sits *after* that link — a
    classic script blocks the HTML parser until every preceding stylesheet settles, so
    `DOMContentLoaded` waits it out too. Narrowing `waitUntil` from `load` to
    `domcontentloaded` changed **nothing**: ~48 s *per test*, 16 min for the file. Aborting
    `fonts.googleapis.com` / `fonts.gstatic.com` with `page.route` cut it to **2.8 min** and
    made the suite hermetic. (The older e2e suites still pay ~30 s/test for the same reason.)
  - **Three ways to misread the built CSS.** `indexOf('.hover\:bg-slate-100:hover')` finds
    *our* rule, because that string is a substring of `.dark .hover\:bg-slate-100:hover`;
    `\:` is an escaped colon **inside a class name**, so counting `:` toward specificity
    inflates Tailwind's selector to (0,3,0) and makes the two look tied; and **the offsets
    are not stable** — they moved ~29 bytes when the in-app changelog prose was reworded,
    because Tailwind's content scanner reads every source file. The first two produced a
    confidently wrong answer each.
  - **A build run *before* the last edit proves nothing, and it cost a false alarm here.**
    An unescaped apostrophe in the new `changelog.ts` string (`the dark theme's`) terminated
    the single-quoted literal; Vite's parse error replaced the whole app with its error
    overlay, so `account-menu` test 4 and the first `japanese-layout` test failed with
    symptoms that read as unrelated flakiness. `tsc -b` would have caught it — the build had
    simply already run. **Re-run the build after the final edit**, and when several e2e
    suites fail at once with *different* symptoms, suspect one broken module in the graph
    before suspecting the change under test.
  - **`schemaContract.spec.ts` fails environmentally here, not from this change.** It reports
    "no GraphQL schema reachable"; the process on `:4000` answers **403 through the corporate
    proxy** and **404 direct**, so whatever is bound there is not the expected endpoint —
    while the browser reaches the same backend fine (the e2e suites sign in). A CSS-only
    change cannot affect GraphQL variable types.
  - **The cached `japanese-layout` session is never refreshed, and it cost two red runs.**
    `ensureSession()` returns early when `e2e/.auth/ja-admin.json` exists, so a dead JWT is
    replayed forever and every signed-in test bounces back to the login screen ("login
    screen not visible"). Delete `frontend/e2e/.auth/*.json` to force a re-sign-in.
  - **The analytics screen's blind 1500 ms settle wait is a race, and its guard was
    hardened.** Under serial-suite load the analytics data query can outlast the wait, so the
    one-shot `main *` count caught the ~10-element loading placeholder and reported a false
    "nothing rendered" — while the error-context snapshot, taken moments later, showed the
    loaded dashboard, and the test passes in isolation. The one-shot count is now a bounded
    `expect.poll` (15 s) that still fails on a genuinely blank screen. Pre-existing flake,
    **not** a V5-19 regression: the hover fix is dark-only CSS and this test runs in light
    mode, so it cannot affect element counts.
- **Docs:** `TODO_V5.md` (row ✅ + a Done block), `PROJECT_STATUS.md`, this file;
  `frontend/CHANGELOG.md` **2.0.0-dev.37** + the in-app `changelog.ts` entry (user-facing:
  dark-mode hovers were white-on-white).

### 2026-12-10 — TODO_V5 #V5-14: header & account-menu overhaul ✅
- **What:** the pilot UI's demo-era chrome is gone and account actions have a home.
  - **New `frontend/src/components/layout/AccountMenu.tsx`** — a real `role="menu"` on the
    sidebar avatar: name + role on the trigger, **My Profile** and **Sign out** in the panel.
    Rendered in *both* sidebar widths, so the control survives the collapsed rail (avatar
    only, with an `aria-label`, because the visible name is gone) and works in the mobile
    drawer. Arrow keys cycle, Home/End jump, Escape closes and refocuses the trigger, an
    outside `mousedown` dismisses (not `click` — the menu is gone before the click can land
    underneath), and opening moves focus to the first item. `Tab` closes rather than trapping.
  - **`TopHeader.tsx` 119 → 56 lines:** mobile menu button, debounced global search, New
    Ticket. Removed the **Jump-to** box, the **"acting as" agent selector** and
    `SignInControl`; **`SignInControl.tsx` deleted** (nothing else imported it). The store's
    `setCurrentUser` stays — the offline demo path still uses it.
  - **i18n:** `header.*` reduced to `openNav`; `shell.jumpTo`/`shell.activeRole` and four
    `login.*` keys removed from **both** bundles; `shell.accountMenu`/`accountMenuLabel`
    added to both. `users.offlineHint` and `profile.offlineHint` reworded — they told people
    to sign in "at the top right", which no longer exists. `settings.signedInAs` and
    `store.signedInAs` kept (still used).
  - **Docs:** `ui/sign-in.md` (sign out lives in the account menu) and `ui/overview.md`
    (header described correctly + a new "The account menu" section); docs-site changelog 1.0.2.
- **Why the removals are safe, not just tidy:** ticket-number lookup is already covered by
  global search (ES indexes `ticketNumber`; the client-side fallback matches IDs too), and
  the agent selector only ever changed what the browser displayed — with real accounts that
  is a trust hazard rather than a convenience.
- **Verified:** `tsc -b --force` clean; **7/7** `e2e/account-menu.spec.ts` against the real
  backend (header contents, menu open/focus/dismiss, Profile navigation, collapsed rail,
  sign-out wipe, Japanese labels); 204/205 unit tests — the one failure is the pre-existing
  `schemaContract` dependency on a running backend; JA/EN parity green.
- **Two traps worth keeping.**
  1. **A Playwright `storageState` capture must be a `test`, not a `beforeAll`.** A
     `beforeAll`'s raw `chromium.launch()` browser does not see the per-describe
     `test.use({ storageState })` option, so `context.storageState({ path })` read a file
     that did not exist yet → `ENOENT` in every downstream describe. The working shape is a
     real first test with `test.skip(existsSync(authFile))` + `mode: 'serial'`.
  2. **Port 5173 on this desktop is another project** (`mojiste-checktool-react`, a Keycloak
     login page). `playwright.config.ts` hardcodes `baseURL …5173/ticketing/`, so the run
     silently drove someone else's app until the error-context snapshot showed a Japanese
     Keycloak form. Run the ITSM frontend on a free port and override with
     `APP_URL=http://localhost:5174/`.
- **⚠️ Finding filed as V5-19 (not fixed here):** the account trigger's dark-mode hover is
  near-white on near-white text. Root-caused rather than guessed — in the 35 041-byte
  production CSS the token remap sits at byte **28 151** while Tailwind's own
  `.hover\:bg-slate-100:hover` sits at **31 343**, so Tailwind wins; the *plain* utilities
  (`.bg-white` @19 323) come before the remap and lose, which is why dark mode looks correct
  everywhere except on hover. Tailwind 3 unwraps its `@layer`s, so every rule is unlayered
  and ties break on source order — the `index.css` comment claiming "unlayered rules always
  win … regardless of source order" was wrong and is corrected. Measured live:
  `My Assigned Queue` idle `rgba(0,0,0,0)` → hover `rgb(241,245,249)`. App-wide, so it
  belongs in its own task with a browser check in both themes.
- Changelogs: frontend **2.0.0-dev.36** + in-app entry; docs site 1.0.2. No backend change.

### 2026-12-09 — TODO_V5 #V5-5: pilot onboarding & accounts (docs + a real blocker) 🔶
- **Scope:** document the provisioning flow, decide initial-password handling, and write a
  one-page guide for a group that is non-technical for this tool. The two decisions that are
  genuinely the user's (roster split, first-login password change) were **prepared and flagged,
  never guessed** — the runbook records the recommendation and says explicitly that it is a
  recommendation, not a decision.
- **The blocker found while grounding the task.** Sign-in looks accounts up **by username**
  (the 2026-12-09 change), but `CreateUserInput.username` was **optional** and
  `normalizeUsername` turned a blank into `null`. So an admin could create an account that
  could **never authenticate**, with nothing said at creation time — the failure surfaced only
  when that person first tried to sign in and was told their credentials were invalid. On a
  pilot where the admin provisions accounts for people who are not looking at the admin panel,
  that is the single most likely way to lose a day. Fixed at every boundary rather than
  documented around:

  | Layer | Change |
  |---|---|
  | `users.resolver.ts` | `CreateUserInput.username` → `@MinLength(1)` / `NON_NULL` — **breaking schema change** |
  | `common/schemas.ts` | new `usernameSchema` (required + trimmed) wired into `createUserSchema` |
  | `users.service.ts` | `create` reads the **parsed** username, so the stored value and the clash check are both trimmed |
  | `api-messages.ts` | new `USERNAME_REQUIRED` code, EN + JA |
  | `UserManagementView.tsx` | create-only required marker + `required` + a blocking localized toast |
  | locales en/ja | `users.usernameRequired` |

  **Self-review found the same hole in `update`, and it was closed in the same pass.**
  `UpdateUserInput.username` stays `@IsOptional()` — it is a partial patch, so omitting the
  field leaves the username unchanged — but a value trimming to empty is now rejected rather
  than normalized to `null`, because blanking an existing account's username locks that person
  out permanently with nothing on screen to explain it. The frontend's create-only guard was
  widened to cover edit as well, so the form cannot offer an action the API refuses. An
  existing test, `'clears the username when blank'`, **asserted the old behaviour** — it was
  written when username was genuinely optional, and replacing it was the point, not an
  obstacle. `normalizeUsername` became dead code and was deleted; leaving a helper whose doc
  comment says "blank username is treated as null" would have invited the bug straight back.
  This is the case for the self-review step being a real step: the create-side fix looked
  complete, and only reading the *whole* diff against the invariant it claims ("no route can
  produce an unusable account") showed the second door open.
- **Self-review then found a third door — and the honest response was to document it, not to
  widen the PR.** `auth.service.register` creates an account from
  `{ email, name, passwordHash }`, with no username, so it produces the same unusable account.
  It is unreachable from the interface and needs an already-authenticated session, so it is
  not a pilot risk; closing it means a breaking change to a mutation nobody calls, or removing
  it. Both are larger than this ticket, so it is recorded as follow-up instead. What *was*
  simply wrong and is now corrected is the runbook's own claim that "an unusable account
  cannot be created by any route" — an overstatement my own change had not yet earned. It now
  names `register` as the exception, warns against provisioning through it, and adds the
  matching troubleshooting row. **A doc that overstates a safety property is worse than no
  doc**: the next person trusts it, and trusts it exactly where it is wrong.
- **Two pre-existing documentation defects found while surveying, both fixed:**
  1. `docs/docs/ui/user-management.md` described **email** as the "sign-in identity". Wrong
     since sign-in moved to username; that page was simply not in the set updated at the time.
  2. `docs/docs/operations/backups.md` was **orphaned from the sidebar**. V5-4's commit message
     and its AGENTS entry both claimed a renumbered sidebar, but `git log -- docs/sidebars.js`
     showed the file's last change was PR #28 — and because `sidebars.js` uses an explicit
     `items` array, the frontmatter `sidebar_position` bumps **did nothing**. The page built
     fine and was in the sitemap, but was reachable only by direct URL. A plausible-looking
     claim in a commit message is not evidence that the change was made.
- **New pages:** `docs/docs/operations/pilot-onboarding.md` (admin runbook: provisioning flow,
  recommended role split, create-account field table, username conventions, a 5-step
  per-account verification checklist, change/disable/delete, troubleshooting) and
  `docs/docs/getting-started/first-steps.md` (user guide: where to sign in, username vs email,
  sidebar, field-by-field new-ticket walk-through verified against `CreateTicketModal.tsx`,
  troubleshooting). Both wired into `sidebars.js`; `intro.md` and `user-management.md`
  cross-link them.
- **Verification:** backend `tsc --noEmit` clean + **310/310**; frontend `tsc -b` + `vite build`
  clean, **205/205** (5/5 `schemaContract` against the live schema); docs `npm run build`
  green. A throwaway probe confirmed all 29 docs are reachable from the sidebar, no doc is
  orphaned, and every sidebar id resolves to both a source doc and a built page. Two live API
  probes: **10/10** on create (`NON_NULL(String)`, missing and blank both rejected with the
  **Japanese** message, account created + signs in as REQUESTER, username stored trimmed) and
  **9/9** on update (blank rejected with the same message, **the account still signs in
  afterwards** — that is the lockout the fix prevents — a real rename is accepted and trimmed,
  and omitting the field leaves it unchanged, so the partial-patch contract survives).
- **Trap: a runtime probe against a server you did not restart tests the last build, not your
  change.** The first update-probe run came back 6/9 with "NO ERROR — the hole is still open",
  which read like the fix had failed. It had not: `npm run start:dev` in this repo is
  `ts-node src/main.ts` **without `--watch`**, so the dev backend was still running the code
  from before the edit. Restart → 9/9. Worth recording because the failure looked exactly like
  a real defect and the instinct would have been to go debugging source that was already
  correct. The stale run also left an orphan probe account behind — its `deleteUser` passed
  `$id: ID!` where the schema declares `String!` — removed by a cleanup pass; the users table
  is back to its 2-row baseline.
- **Three probe bugs of my own, all caught before they became conclusions.** (1) The first
  sidebar check matched *any* quoted lowercase string, so it reported `type: 'category'` and
  `type: 'doc'` as unresolved doc ids. (2) The rewrite matched only `id:` values and reported 24
  of 29 docs — the real sidebar uses **bare strings** (`'ui/kanban'`) with `id:` only on
  category links, so five same-line array entries looked orphaned. (3) The disk-side path
  comparison carried a leading separator, so *everything* looked orphaned. A check that reports
  a catastrophic result is more often wrong about itself than right about the repo; each of
  these was resolved by reading `sidebars.js` directly.
- **Docs verification, correctly done.** Docusaurus emits **flat** files
  (`build/operations/backups.html`, not a directory), the minifier strips quotes from hrefs
  (`href=/operations/pilot-onboarding`), and the sidebar renders **client-side** — so grepping
  `build/index.html` for route strings finds nothing and looks like total breakage. What
  actually proves it: the built `.html` files exist, all three slugs are in `sitemap.xml`, the
  body links resolve, and the build's own `onBrokenLinks: 'throw'` / `onDuplicateRoutes: 'throw'`
  mean an unresolved sidebar id fails the build rather than shipping.
- Changelogs: BE `2.0.0-dev.28`, FE `2.0.0-dev.35` + in-app `changelog.ts`.
- **Trap found after the merge: admonition titles shipped as literal text.** Seven
  `:::info Title` / `:::warning Title` blocks across the three new/edited docs pages rendered
  as visible `:::info …` paragraphs on the published site — the opener and closer each became
  an ordinary paragraph and the body rendered as normal markdown. `micromark-extension-directive`
  3.0.2 does **not** parse the space-separated title form Docusaurus's own docs use; it needs
  `:::info[Title]`. Isolated with a 5-case probe against `mdast-util-from-markdown` directly:
  `:::note`, `:::mydir` and `:::note[t]` all produce a `containerDirective`, while
  `:::info Title` produces paragraphs — so it is the *title syntax*, not the directive. CRLF,
  `@docusaurus/faster` (all its defaults are `false`) and a per-file frontmatter `format: mdx`
  override were each tested and ruled out; a site-wide `markdown.format` change was not tried.
  Fixed by bracketing all seven titles; verified in the built HTML (0 literal `:::`, 7
  `theme-admonition` blocks, inline `<code>`/`<strong>` inside titles intact). **The lesson is
  the verification, not the syntax:** every one of those builds reported SUCCESS. A green build
  proves links and routing resolve; it says nothing about whether a directive was understood.
  Recorded in `docs/operations/development.md` with the one-line built-HTML check.
- **Decided 2026-12-10, after the PR merged.** The owner answered both open questions: the
  role split is theirs and they will **create every account by hand**, and a first-login
  password change is **not required**. The second was verified rather than taken on trust —
  searching the frontend for `firstLogin|mustChange` returns **neither**, so there is no
  first-login detection and no forced-change flag anywhere; the only password path is the
  voluntary Profile form, which requires the current password. The runbook's "this is a
  recommendation, not a decision" note is replaced with the decision, and the end-user tip
  ("change your password straight away") is left as advice since it never claimed enforcement.
  Provisioning on the server is now entirely the owner's; nothing further is needed from
  development.
- **Remaining acceptance item:** ≥1 admin, ≥1 agent and ≥N requesters provisioned and signing
  in **on the server** — needs the Ubuntu box from V5-1, and is the owner's to perform.

### 2026-12-09 — TODO_V5 #V5-17 (backend half): permission-scoped search ✅
- **Why it was a hard gate:** the `search` query carried only
  `@RequirePermissions(TICKET_READ)` and its resolver did `void req` — yet the
  Elasticsearch index has held `user`, `macro` and `audit` documents since V3-5. Every
  `ticket.read` holder, REQUESTER included, could therefore surface user records through
  the global search bar. TODO_V5 flagged this as a blocker before pilot accounts exist;
  it is now cleared.
- **Design — one allow-list, not a deny-list.** New
  `backend/src/search/search-permissions.ts` maps each doc type to the permission that
  authorises it (`ticket`/`team` → `ticket.read`, `macro` → `macro.read`,
  `reference` → `reference.read`, `routing` → `routing.read`, `audit` → `audit.read`,
  `user` → `user.manage`) and exposes `allowedSearchTypes(granted)`. Baseline outcome:
  **REQUESTER** → ticket + team + macro + reference; **AGENT** adds routing + audit;
  **ADMIN** gets all seven. An allow-list means a *stale* doc type is invisible to
  everyone rather than visible to everyone who happens not to be named — which is what
  let the vestigial `comment` type (present in the old `SearchDoc` union, emitted by no
  loader since V3-5) simply disappear without a data migration.
- **Filtering happens in the query, not afterwards.** `SearchService.search` takes the
  allow-list as a required third argument and adds a `terms` filter alongside the
  `multi_match`. Post-filtering results would have made `size` mean "top N, then drop
  whatever the caller may not see" and returned short pages; this way `size` means "top
  N hits you are allowed to see". Two tests pin that choice so it cannot silently
  regress into the weaker version.
- **Fail closed.** The resolver resolves the caller's effective permissions the same way
  `PermissionsGuard` does (`user.sub ?? user.id` — JWT payloads use `sub`) and passes the
  allow-list down. An unresolvable caller yields an empty allow-list, and an empty
  allow-list returns `[]` **without calling Elasticsearch at all**. `PermissionsModule`
  is not global, so `SearchModule` had to import it.
- **The index grew.** Three loaders join `reindexAll` (4 → 7): `loadTeams` (synthetic —
  there is no `Team` model, teams are string fields on tickets and routing rules, so the
  loader dedupes them and records which service categories each one handles),
  `loadRoutingRules`, `loadReferenceValues` (active values only). `SearchDoc.type` is now
  the shared union and `createdAt` is optional, because routing rules have none.
- **Teams are gated on `ticket.read`, deliberately.** Team names are already visible to
  every ticket reader in the queue, so the synthetic doc exposes nothing new; requiring
  a permission nobody holds would have hidden data the caller can already see. This
  reasoning is written into both the module header and the docs, because "why is this
  one not behind `user.manage`?" is the question a reviewer will ask.
- **Frontend needed no change for the fix.** `selectFilteredTickets` already keeps only
  `hits.filter((h) => h.type === 'ticket')`, so the new doc types cause no UI regression
  and the security fix needed no UI work. The grouped-results UI stays open as the
  frontend half of V5-17.
- **Verification.** 18 new/updated tests → backend **308/308**, `tsc --noEmit` clean,
  24/24 files. `search-permissions.ts` is at **100% on all four metrics**; the search
  module moved 88.75% → **91.25%** statements (the global gate still fails at 89.12% —
  pre-existing on `main` at 87.3%, and that gap is V5-11's job, not this change's).
  Coverage was read **per file**, not accepted in aggregate.
- **Proven at runtime, not just in unit tests.** Spun up a throwaway
  `elasticsearch:9.2.3`, ran a host backend against it with `ELASTICSEARCH_ENABLED=true`,
  seeded probe data (2 routing rules, ticket INC-4109, a temporary REQUESTER
  `no9999999`), and ran a 10-check probe: **one query, `"Ops"`, returned doc types
  `audit,routing,team,ticket,user` as admin and `team,ticket` as the requester — zero
  user hits**; `reindexAll` reported 29 docs, proving all three new loaders fire. That
  also confirmed the bundled **8.15.x client works against a 9.2.x server**. Everything
  was then removed: probe rows SQL-deleted (counts back to baseline), index `DELETE`d,
  container removed, probe script deleted, backend stopped.
- **Two traps worth keeping.**
  1. **A heavy container booting next to a bcrypt-heavy suite starves it.** Four tests in
     files this task never touched failed on the first `test:cov` run — two with
     `Test timed out in 5000ms` (both bcrypt-bound) and two assertion failures that were
     cascade contamination from the aborted ones. Re-ran those specs alone (44/44) and
     then the full suite with Elasticsearch settled (**308/308**). Diagnosis: environmental,
     and it would have looked exactly like a real regression.
  2. **A system-reminder that re-embeds a file does not satisfy read state.** Three edits
     this session were rejected with "has not been read in this session" because the file
     had only appeared in a context reminder. `read_file` — even a partial window — is
     required before `edit`.
- Changelogs: BE `2.0.0-dev.27`, FE `2.0.0-dev.34` + in-app `changelog.ts`
  ("Search respects your access"); docs `data/search-index.md` gained the 7-type index
  table and a new **Access scoping** section with the role × type matrix.

### 2026-12-09 — TODO_V5 #V5-4: Backups & restore runbook ✅
- **What:** `scripts/backup-db.sh` (new, root `scripts/`): `pg_dump` runs **inside the
  postgres container** via `docker compose exec -T` — the host never handles credentials —
  and the dump is gzipped and `gzip -t`-checked before it replaces the `.part` file, so a
  failed pipe never leaves a half dump. Each run also copies the root `.env`
  (`JWT_SECRET`, `SMTP_ENC_KEY`, DB password) to `env/server.env-<stamp>`: a DB restore
  without them signs everyone out and decrypts nothing. Dir `700` / files `600`;
  `backups/` added to `.gitignore` (dumps + env copies are real data and secrets).
- **Retention:** newest `KEEP_DAILY` (14) dumps plus the newest per ISO week for
  `KEEP_WEEKLY` (8) weeks — a dump survives if it is in the daily window or the newest of
  a kept week; pruning logs every removed file. The scope's "confirm" on the numbers is
  resolved by making them env-overridable with documented defaults.
- **Scheduling:** host cron (daily 02:15) documented in the runbook; the cron log is the
  alerting surface (the script exits non-zero on any failure). Manual runs supported —
  that is the pre-upgrade backup point.
- **Docs:** new ops page `docs/docs/operations/backups.md` (sidebar 3; security → 4,
  development → 5): what one run saves, retention, scheduling, the restore runbook
  (stop api → `gunzip -c … | psql --single-transaction -v ON_ERROR_STOP=1` → start →
  verify), all-or-nothing semantics, same-major-version caveat, ES not backed up
  (rebuild via `reindexSearch`), meta-backup note. Cross-linked from configuration.md
  Secrets.
- **Restore test performed (acceptance):** a script-produced dump restored into a fresh
  scratch `postgres:16-alpine` on :55432 — row counts identical to the source
  (`users=2 admins=1 refs=20 tables=15`), env copy byte-identical; scratch removed after.
- **Retention proven:** 30 dumps staged (13 ISO weeks + same-day overflow) → one re-run
  pruned exactly the 9 outside `14 daily + 8 weekly`, kept 21 (asserted per-file).
- **Server-side user actions:** install the crontab line on the Ubuntu server; set
  `BACKUP_DIR` off the pgdata volume (same category as V5-1's TLS/reboot acceptance).
- Changelogs: BE `2.0.0-dev.26` / FE `2.0.0-dev.33` (no in-app entry — deployment
  infra). No application code changed; verification was the script's own runtime runs.

### 2026-12-09 — TODO_V5 #V5-3: Pilot data strategy & working seed ✅
- **What:** the seed is now two-profile and env-driven. `SEED_DEMO_DATA=false` (default)
  seeds the **clean pilot profile**: permission catalog (24), role baselines (24/14/6 =
  44 grants), 20 reference values, 3 email templates, and a bootstrap admin built from
  `SEED_ADMIN_USERNAME` / `SEED_ADMIN_EMAIL` / `SEED_ADMIN_NAME` /
  `SEED_ADMIN_PASSWORD`. `SEED_DEMO_DATA=true` adds the demo roster (9 users incl.
  `ad0000001` / `Passw0rd!`, 4 macros, 6 routing rules, 10 tickets) on top — routing
  rules reference demo agent ids, so they gate with the demo profile.
- **Fail-fast admin:** the clean seed **refuses to create the bootstrap admin without
  `SEED_ADMIN_PASSWORD`** (exit 1 + instruction) — no built-in password on a real
  deployment. The admin is created only when no ADMIN account exists; re-runs never
  reset an existing admin's password.
- **Production seeding path proven:** `seedDatabase()` / `optionsFromEnv()` are exported
  (self-execution only under `require.main === module`), and the compiled
  `dist/prisma/seed.js` already ships in the runtime image — its imports (`@prisma/client`,
  `bcryptjs`, `nodemailer`, `@nestjs/common`) are all runtime dependencies, so the
  one-shot needs **no ts-node** (which `npm prune --omit=dev` removes). Documented
  command: `docker compose run --rm api node dist/prisma/seed.js`; npm alias
  `prisma:seed:compiled`.
- **Env surface:** `SEED_DEMO_DATA` + the four `SEED_ADMIN_*` keys added to
  `backend/.env.example`, the root `.env.example`, `docker-compose.yml` (api passthrough,
  one-shot use only) and the docs; the V5-13 env-completeness guard now also scans
  `prisma/seed.ts` — the seed reads via an `env` parameter, so the guard got a seed-only
  `env.X` pattern plus a teeth-check on `SEED_DEMO_DATA`.
- **Verified:** backend `tsc --noEmit` clean + **290/290** (new
  `test/prisma/seed.spec.ts`, 8 tests). Scratch postgres:16 on :55432 — clean seed
  `1|24|44|20|3|0|0|0`, clean re-run no-op, stored hash verifies against
  `SEED_ADMIN_PASSWORD` via bcrypt, missing-password run exits 1 with the refusal
  message, demo profile `9|10|4|6` with the `ad0000001` hash verifying, in-image run on
  the rebuilt pruned image (create → no-op → bcrypt true), and the compose form
  (`docker compose run --no-deps … api node dist/prisma/seed.js`) creating the admin.
- **Traps:** Docker Desktop recycled mid-verification (scratch container Exited 255; an
  orphaned buildkit worker hung the in-image tsc ~20 min — client kill +
  `docker builder prune -f` recovered); inside a `compose run` container `localhost` is
  the container itself (use `host.docker.internal` for a host-published scratch DB); a
  `package.json` change invalidates the Dockerfile `npm ci` layer cache (V5-2 trap,
  re-hit).
- **Docs:** installation.md (step 5 profiles + Docker-route one-shot + deploy order +
  troubleshooting row), configuration.md (backend + compose tables), BE changelog
  `2.0.0-dev.25`, TODO_V5.md, PROJECT_STATUS.md, AGENTS.md command table.

### 2026-12-09 — TODO_V5 #V5-2: Prisma migration baseline ✅
- **What:** replaced `db push`-only schema management with a real migration baseline.
  `backend/prisma/migrations/0_init/migration.sql` (new, 305 lines) generated with
  `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script`
  and reviewed statement by statement: 9 enums, 14 tables, 18 indexes (including the
  V3-7 analytics indexes), all FKs with their intended `ON DELETE` behaviour. The
  existing dev DB (created by `db push`) was baselined with `migrate resolve --applied
  0_init`; `migrate status` is up to date and a `migrate diff --from-url` drift check is
  empty.
- **Dockerfile CMD** changed from `npx prisma db push --skip-generate && node
  dist/src/main.js` to `node dist/src/main.js`. The old CMD attempted a schema change on
  every container start and — with the CLI pruned from the image — made `npx` fetch
  prisma from the registry on every start. Migrations are now an explicit one-shot
  runbook step (`docker compose run --rm api npm run prisma:migrate`), per the TODO_V5
  V5-2 recommendation: a bad migration applied on every reboot is a self-inflicted
  outage. Order matters — `ReferenceService.onModuleInit` fails to boot against an
  unmigrated DB, so: postgres healthy → migrate → `up`.
- **`prisma` moved devDependency → dependency** (lockfile updated) so the one-shot step
  runs inside the image with the lockfile-pinned CLI — offline, no registry download at
  deploy time.
- **Docs** switched to the migrate workflow: README (database + backend dev sections),
  `installation.md` (CLI + Docker routes rewritten, P3005 troubleshooting row),
  `schema.md` (new Migrations section), AGENTS.md command table, PROJECT_STATUS gap
  entry. Backend changelog 2.0.0-dev.23. No frontend change, so no FE changelog entry.
- **Verification:** empty scratch DB → `migrate deploy` → 15 tables +
  `_prisma_migrations` → `npm run prisma:seed` → 9 users / 10 tickets / 24 permissions /
  6 routing rules / 4 macros / 3 templates. Image rebuilt with the new Dockerfile; the
  one-shot step re-run **inside the image** against a second fresh scratch DB (musl
  schema engine) → same result; scratch dropped. Recreated `ticketing-api` on the new
  image → healthy; login through nginx returns an ADMIN `accessToken`. Backend
  `tsc --noEmit` clean + **282/282**.
- **Trap:** moving `prisma` between dependency sections changes `package*.json`, which
  invalidates the Dockerfile `npm ci` layer cache — the next build re-downloads all
  ~350 packages; the first attempt on this desktop died with a transient corporate-proxy
  `ETIMEDOUT` (retry succeeded in 68.7s).

### 2026-12-09 — TODO_V5 #V5-1: Ubuntu/Traefik deployment overlay ✅
- **What:** new `docker-compose.traefik.yml` — the production overlay on the base
  stack (never used alone). api + web join Traefik's external network with
  router/service labels and routing is **Traefik-direct** (`PathPrefix(API_PREFIX)`
  → api, `PathPrefix(TRAEFIK_WEB_PATH)` → web; the web container's nginx API-proxy
  locations go unused — no double-proxy). `ports: !reset []` on postgres + web
  (Compose v2.24+) publishes nothing; `TRUST_PROXY: "1"` is hard-pinned on the api
  (Traefik arrives over the docker network, not loopback — the `loopback` default
  would make every client share one rate-limit bucket); bare `/ticket` → 301
  `/ticket/` via a redirectregex middleware; fail-fast `${VAR:?…}` on `API_PREFIX`,
  `TRAEFIK_NETWORK`, `TRAEFIK_WEB_PATH`. Base stack: **web healthcheck** added
  (smoke-probes its own base path — the container was the only one without one).
  nginx template: the `/assets/` prefix location became a regex location so
  subpath assets get the same immutable cache headers the root layout had.
  `.env.example`, installation.md and configuration.md document the overlay, the
  deploy order (postgres → one-shot migrate → accounts → `up -d --build`) and the
  server `.env` values.
- **Verified in a local Traefik simulation** (subpath layout `/ticket` +
  `/ticket-api`, Docker Desktop / Engine 29.1.3): `/ticket/` 200 · bare `/ticket`
  301 → `/ticket/` · `/ticket-api/health` 200 with the DB up · login mutation →
  accessToken · hashed asset 200 + `Cache-Control: …immutable` · **per-client
  rate-limit buckets** with the auth limit at 2/min (client A throttled on its 3rd
  attempt while client B signed in successfully in the same window — proves the
  `TRUST_PROXY` pin through Traefik) · router + middleware labels render correctly
  at runtime (Traefik API dump) · the fail-fast guard aborts compose on a missing
  `API_PREFIX` · the overlay publishes no ports. Dev stack restored afterwards
  (root layout, all containers healthy).
- **Traps:** (1) **Docker Engine 29 rejects API ≤ v1.41** while the Traefik v3.5
  docker client pins v1.24 → the provider dies at boot with "API returned a 400"
  and zero routers; **Traefik 3.8.1 works** and `DOCKER_API_VERSION` is ignored by
  the client — documented in installation.md's troubleshooting table. (2) The
  redirectregex replacement referenced `$2` against a one-group regex: `$2` expands
  to the empty string, so `/ticket` went to the site **root** — fixed with two
  capture groups, plus the missing `redirectregex.permanent: "true"` (302 → 301).
  The simulation is what caught both. (3) The overlay's port hygiene drops the
  Postgres host port — a CLI dev backend on the host loses `localhost:5432` while
  an overlay stack runs (hit mid-task; re-added via a temporary compose override,
  then removed). (4) Docker Desktop's socket proxy rejects label filters on
  `/containers/json` — a simulation-only artifact while diagnosing trap 1; real
  Ubuntu docker-ce is unaffected.
- **Server-dependent acceptance (user action):** clean Ubuntu VM → sign in at
  `https://<local-domain>/ticket/` over TLS; survives `reboot`. TLS/ACME issuance
  and reboot survival cannot be verified locally.
- Changelogs: BE 2.0.0-dev.24, FE 2.0.0-dev.32 (no in-app entry — deployment
  infrastructure, same reasoning as dev.31).

### 2026-12-09 — TODO_V5 #V5-13: Environment-completeness audit (FE + BE) ✅
- **User rule:** *"if there are variables that should be in env like using localhost,
  127.0.0.1 or ports, keys etc, should be on env — front end and backend should have
  that."* Deployment moves to an Ubuntu server behind Traefik, so any dev default baked
  into code or committed config becomes a production bug or a leaked secret.
- **Sweep:** both codebases checked for deployment-specific literals. Real gaps:
  `docker-compose.yml` hardcoded `JWT_SECRET: "change-me-in-production"` and
  `ticketing/ticketing` DB credentials; `frontend/nginx.conf` hardcoded the proxy paths;
  the web image had no way to inject `VITE_*` at build time; the Vite dev proxy target was
  hardcoded. Everything else already read from env (`src/config/env.ts`, `ConfigService`);
  remaining localhost literals classified as documented dev defaults, the CORS localhost
  exception (now toggleable), or the intentional `0.0.0.0` bind.
- **Changes (16 files):**
  - **New root `.env.example`** — the compose stack's interpolation source; secrets use
    `${VAR:?…}` fail-fast interpolation so `up` without a filled `.env` errors with
    instructions. Local `.env` (gitignored) created with generated secrets.
  - **`docker-compose.yml`** — every value env-driven; api healthcheck probes
    `127.0.0.1` (trap 1 below); web gets `VITE_*` build args + four nginx runtime vars.
  - **New `frontend/nginx/default.conf.template`** (envsubst; replaces the deleted static
    `frontend/nginx.conf`); `frontend/Dockerfile` gained ARG/ENV for the five `VITE_*`
    build-time vars and the runtime nginx vars.
  - **`backend/src/cors.ts`** — new `CORS_ALLOW_LOCALHOST` toggle (default `true`;
    `false` in production closes the localhost-origin exception); `backend/.env.example`
    documents it and `SMTP_ENC_KEY`.
  - **`frontend/vite.config.ts`** — dev proxy target is `VITE_DEV_PROXY_TARGET`
    (loadEnv-only, never bundled into the app).
  - **New guard specs** `backend/test/config/env-example.spec.ts` +
    `frontend/test/config/env-example.spec.ts` — scan the sources for env reads and
    assert every key is declared in the matching `.env.example`, with teeth-checks
    (minimum read counts, `JWT_SECRET` presence, typed-key coverage) so they cannot pass
    vacuously.
  - **Docs** — `installation.md` ("the root `.env` is mandatory" section, fail-fast
    behaviour, `POSTGRES_PASSWORD` first-init caveat, envsubst explanation, VITE_* rebuild
    note); `configuration.md` (three-`.env`-files overview, new variables, Docker Compose
    section); changelogs FE 2.0.0-dev.31 / BE 2.0.0-dev.22; `TODO_V5.md` +
    `PROJECT_STATUS.md`.
- **Verification:** backend `tsc --noEmit` clean + **282/282**; frontend `tsc -b` clean +
  **205/205** (`schemaContract` needs `GRAPHQL_SCHEMA_URL` → a *dev* backend, trap 5) +
  clean production build; both Docker images build; the compose stack comes up fully
  healthy; five runtime probes through nginx green (index 200, `/health` reports the DB
  up, login → token + 24 permissions, Bearer `me`, unauthenticated → 401).
- **Traps (all recorded in `TODO_V5.md`):** (1) busybox wget resolves `localhost` → `::1`
  first while the API binds IPv4-only — healthchecks must use `127.0.0.1` (the check
  failed 13× against a perfectly healthy app); (2) a `${VAR:?message}` whose message
  contains `: ` must be quoted in the compose YAML or the file fails to parse; (3)
  `POSTGRES_PASSWORD` applies only at first volume init — existing volumes keep the old
  credentials; (4) the Qwen tool shell injects the project `.env` into its environment,
  so shell-based compose-interpolation probes are unreliable — verified the fail-fast
  behaviour with a clean temp-directory compose file instead; (5) the production image
  runs `NODE_ENV=production`, where Apollo Server disables GraphQL introspection, so
  `schemaContract.spec.ts` must point at a dev backend (noted in that spec's header).
- **Carried into V5-1:** `POSTGRES_PORT` exposure on a real server and the Traefik
  subpath values — the env surface now supports both with zero code changes.

### 2026-12-09 — TODO_V5: in-house pilot backlog created ✅
- **Trigger:** the user plans to test the system with their group as an in-house
  ticketing system, deploying on an **Ubuntu server behind Traefik** (frontend subpath
  `/ticket`, backend `/ticket-api`, TLS + local domain terminated by Traefik). Tailscale
  was only used to check on agent work from home → **dormant, not removed** (no code
  change needed; dev servers already bind all interfaces).
- **Wrote `TODO_V5.md` — 18 tasks.** Deployment half: V5-13 env-completeness audit (all
  hosts/ports/keys/paths env-driven, FE+BE — user rule), V5-2 Prisma migration baseline
  (no `migrations/` dir exists; `db push` only), V5-1 Ubuntu/Traefik deployment (secrets
  out of compose — `JWT_SECRET: "change-me-in-production"` is currently hardcoded there),
  V5-3 pilot data strategy + working seed (the production image **cannot seed**:
  `npm prune --omit=dev` removes ts-node), V5-4 backups + verified restore, V5-12 ops
  runbook, V5-9 Tailscale-dormancy docs, V5-10 bundle splitting, V5-11 coverage gate
  (~87% vs 90%), V5-7 localized DTO errors (carried from V4-5), V5-8 search-mode decision.
- **Pilot-UX half (user request):** V5-14 header/account-menu overhaul — avatar becomes
  the account menu (Profile/Sign out); removes the top Sign Out control, the demo
  "acting as" agent selector (`setCurrentUser` identity swap), and the Jump-to box
  (user confirmed removal; global search already covers ticket numbers via the ES
  `ticketNumber` index). V5-15 role-aware workspace — requester kanban shows **only their
  own tickets** and is **read-only**. V5-16 queue filter dropdowns for enumerated fields
  (reference-data-fed). V5-17 universal access-scoped search. V5-18 SLA at-risk horizon
  (default 30 min, currently an inline KPI-bar box **any user can change, per-browser
  only**) moves to Settings → General, admin-only, server-persisted.
- **⚠️ Security finding scoped into V5-17 while grounding the tasks:** the V3-5
  Elasticsearch index contains **users, macros and audit docs**, but the `search` query is
  guarded only by `ticket.read` — a requester's search returns user records and audit
  entries today. Backend permission-filtering of hits is a **hard gate before V5-5**
  (pilot accounts), independent of the new grouped-results UI.
- Documentation-only task: no app code, no changelog entries (same convention as the
  TODO_V4 backlog creation). User reviews the backlog before execution begins.

### 2026-12-09 — Refresh flash: workspace hidden until the session is verified ✅
- **Reported:** on page refresh, all menus + ticket info appeared for a
  millisecond, then the unpermitted parts were hidden. The user's framing
  ("getting it then hiding on the front end?") was right to challenge — the
  real mechanism was simpler: **the store is recreated with the seed demo
  state on every reload** (`currentUser = CURRENT_USER`, no `permissions`
  list; `tickets = SEED_TICKETS`), and the persisted token made
  `apiConnected()` true, so the workspace rendered immediately. The sidebar
  gate saw `permissions === undefined` → demo mode → gated nothing; ~300ms
  later `bootstrap`'s `me` landed and the admin items vanished.
- **Fix:** new store flag `sessionReady` (false at init, false after logout).
  `login` sets it with the login payload (which already carries the profile +
  permissions); `bootstrap` sets it only after `me` resolves. `App.tsx`
  renders a neutral "Restoring your session…" screen (LogoMark + `TopProgress`
  + `login.restoring`, EN/JA) while connected but not ready — no menu, no
  data, nothing to un-see.
- **Hardened the failure path while there:** `bootstrap` now separates
  identity from data. If `apiMe` throws (expired token, API down) the token
  is cleared and the user lands on the login screen with a
  "Session could not be restored" toast — previously the catch wrapped the
  whole `Promise.all`, so an unverifiable session fell through to the demo
  state with a generic toast (the flash, but permanent). Data-fetch failures
  still toast without signing anyone out.
- **Tests:** 3 new specs (unready while `me` in flight; sign-out on
  unverifiable session; login marks ready immediately) + a `beforeEach`
  singleton reset — the first run of the new specs failed on leaked
  `sessionReady: true` from a previous test, which is exactly what the reset
  is for. Frontend **202/202**, `tsc -b` + `vite build` clean.
- **Verified live:** with every GraphQL response delayed 3s, a requester
  refresh shows ONLY the restoring screen mid-flight (0 nav buttons, 0 ticket
  rows, no admin-module text) and settles on exactly the 6 permitted modules
  with no error toasts — ALL PASS (temporary requester account deleted
  after; the seeded requester roster no longer exists post data-wipe, and
  the user's own `jt123456` account was deliberately not touched).
- Changelog: frontend `2.0.0-dev.30` + in-app `changelog.ts`.

### 2026-12-09 — Username sign-in (replaces email) ✅
- **User request:** "change the login to username instead of email." Every
  seeded account already carries a GID-format `username` (admin =
  `ad0000001`), so no data migration was needed. Scope kept exact: email
  remains the account's contact field everywhere else (register, user
  management, notifications) — only the login path changed.
- **Backend:** `login` mutation arg `email` → `username`; `AuthService.login`
  looks up `findUnique({ where: { username } })` with trim-only normalization
  (matching `createUser`'s `normalizeUsername`), blank username rejected
  without a lookup. Failure behaviour unchanged (one message, no account
  enumeration; brute-force throttle untouched). **Breaking GraphQL schema
  change** — `login(email: …)` now fails `GRAPHQL_VALIDATION_FAILED`.
- **Frontend:** `apiLogin(username, …)`; LoginScreen and the SignInControl
  dialog now have username fields (`#login-username`, type text, `UserRound`
  icon); locales gained `login.usernameLabel`/`usernamePlaceholder` and the
  invalid-credentials copy says "username" (EN + JA); `DEFAULT_LOGIN_EMAIL`
  → `DEFAULT_LOGIN_USERNAME` (default `ad0000001`) across `env.ts`,
  `vite-env.d.ts`, `.env.example` and the docs configuration table.
- **Tests/e2e updated:** backend auth + resolver specs now log in as
  `au0000001`; frontend env/api/store specs; Playwright specs
  (`loading-states`, `japanese-layout`, `docs/screenshots.spec.ts`) sign in
  with the admin username via `#login-username`.
- **Verified:** backend `tsc --noEmit` clean + 68/68 targeted; frontend
  `tsc -b` clean + **199/199**; backend restarted on the new schema; API probe
  ALL PASS (username login ok, trim ok, old email arg rejected by the schema,
  unknown/blank usernames rejected); headless-Edge browser check ALL PASS
  (no email field, Username label + placeholder, full sign-in as `ad0000001`,
  workspace loads, no error toast). One initial "failure" was the check's own
  bug (placeholder text is not in `innerText`), fixed in the throwaway script.
- Docs: sign-in.md, authentication.md, configuration.md, installation.md;
  changelogs FE `2.0.0-dev.29` + in-app, BE `2.0.0-dev.21`.

### 2026-12-09 — RBAC gating (3/3) + duplicate create-button removal ✅
- **Reported:** "New Ticket" and "+ Log Incident" looked like the same
  function — confirmed: both called `setCreateModalOpen(true)`, opening the
  identical `CreateTicketModal`. Kept the header's **New Ticket** (visible on
  every screen, every role — so REQUESTERs can still file tickets) and removed
  the in-page duplicate from `App.tsx`, along with its now-unused
  `shell.logIncident` keys in both locale bundles (the parity test guards
  both sides).
- **Bonus fix:** `App.tsx` carried a committed mojibake comment (a corrupted
  "⌘K / Ctrl+K" search-hint line — a leftover of the earlier Set-Content
  encoding incidents). Repaired; a repo-wide scan for the known mojibake
  signatures found no other real instance (only the incident records in docs).
- **Verified:** `tsc -b` clean, full suite **199/199** (schemaContract 5/5
  with `GRAPHQL_SCHEMA_URL` set), `vite build` clean, and a headless-Edge
  check: zero "Log Incident" text, exactly one `button[title="New Ticket"]`,
  clicking it opens the modal.
- Changelog: frontend `2.0.0-dev.28` + in-app `changelog.ts`. **The
  three-part RBAC/create-button program is complete.**

### 2026-12-09 — RBAC gating (2/3): sidebar nav + bootstrap gated on permissions ✅
- **What:** the frontend now consumes the `permissions` list added to the auth
  payload in (1/3):
  - `Sidebar.tsx`: each `NAV_ITEMS` entry carries an optional `perms` list
    (any-of) and is filtered against `currentUser.permissions`; `profile` and
    `changelog` are ungated. A session with no permission list (offline/demo
    seed) gates nothing — demo mode is unchanged.
  - `useTicketStore.bootstrap()`: the routing-rules and users fetches are
    skipped when the session lacks `routing.read` / `user.manage`, so a
    REQUESTER no longer gets "API bootstrap failed: Missing permissions:
    routing.read". Core fetches (tickets/macros/agents/reference) remain
    uncaught so real transport errors still toast.
  - Plumbing: `UserProfile.permissions?` (optional — absent = demo), `GqlUser
  .permissions` required, `mapUser` passes it through, `login`/`me` selections
    fetch it.
- **Design note:** gating uses the **server-computed** effective permissions,
  not a client-side role mirror, so per-user grants work and the mapping
  cannot drift from `permission-keys.ts`. This is UI gating only — the
  backend guards were already rejecting every forbidden query.
- **Verified** with a two-arm headless-Edge script (temp requester account,
  deleted afterwards): Arm A admin sees exactly the 11 modules; Arm B requester
  sees exactly the 6 permitted (ticket views + profile + changelog), with zero
  `bootstrap failed` / `Missing permissions` toasts and all admin modules
  absent — ALL PASS. `tsc -b` clean, affected specs 68/68, full-suite failures
  limited to the known environmental `schemaContract` (5/5 with
  `GRAPHQL_SCHEMA_URL` set).
- Changelog: frontend `2.0.0-dev.27` + in-app `changelog.ts`.

### 2026-12-09 — RBAC gating (1/3): auth payload carries effective permissions ✅
- **Why:** a requester session saw the admin modules in the sidebar and its
  bootstrap hard-failed with `Missing permissions: routing.read`. Audit:
  `NAV_ITEMS` has **no** role/permission gating at all (the server still 403s
  every underlying query, so this is a UI-layer leak, not a data leak), and
  the frontend had no way to know a session's effective permissions without
  mirroring the role matrix client-side — which per-user grants would defeat.
- **What:** `AuthUser` gains `permissions: [String!]!`, populated on `login`,
  `register` and `me` from `PermissionsService.getEffectivePermissions`
  (role baseline + explicit grants); `AuthModule` imports `PermissionsModule`.
  Enforcement unchanged — guards still check every operation server-side.
- **Verified:** backend 277/277, `tsc --noEmit` clean; live login as admin
  returns all 24 keys in the payload. Frontend consumption follows in the
  next two entries (nav/bootstrap gating, create-button dedupe).

### 2026-12-09 — Reference Data: placeholder rows read-only + post-wipe re-seed ✅
- **Reported:** "Update reference value failed: Reference value
  fallback-TICKET_STATUS-OPEN not found" from Settings → Reference Data.
- **Root cause, two layers.** (1) The 2026-12-09 demo-data wipe deleted the
  `reference_values` rows *after* the backend had already booted; the built-in
  defaults are seeded in `ReferenceService.onModuleInit`, so the running process
  never re-seeded and the API returned `[]`. (2) On an empty kind the page shows
  synthetic `fallback-*` placeholder rows, but their Edit/Archive controls were
  gated only on `isAdmin` — so an admin could "edit" a row that has no database
  id, and the update failed with `REF_VALUE_NOT_FOUND`.
- **Fix:** restarted the backend (the seeder restored the 20 defaults — they are
  configuration data, not demo data), and gated the row controls on
  `!v.id.startsWith('fallback-')` so placeholder rows stay read-only.
- **Verified** with headless Edge, both arms: real rows render with 20 Edit
  controls and an edit+save round-trip succeeds with the success toast and no
  error toast; with the `ReferenceValues` GraphQL response intercepted to `[]`
  (and `isAdmin` proven true via the admin-only add-card), the placeholder rows
  render with **zero** Edit/Archive controls. Build clean; 198/198 effectively
  (4 full-run failures are the pre-existing environmental ones documented in the
  Poppins entry).

### 2026-12-09 — Poppins UI font (user request) ✅
- **What:** the interface typeface changed from Inter to Poppins, loaded from
  the Google Fonts CDN in the four weights the UI actually uses (400/500/600/700).
  `index.html` gained preconnect + stylesheet links; the sans stack in
  `tailwind.config.js` and the base `html` font-family in `index.css` match.
- **CJK:** Poppins has no CJK glyphs, so Japanese text falls back to the system
  font per glyph — verified visually (EN renders Poppins, JA renders the system
  face) and via `document.fonts.check('16px Poppins')` in a real browser.
- **Verified:** `tsc -b` + `vite build` clean; headless-Edge load shows the font
  actually downloading (4 CDN 200s, real woff2 bodies). The vitest failures in
  the full-suite run are pre-existing/environmental: `schemaContract` needs
  `GRAPHQL_SCHEMA_URL` against the root-path dev backend (5/5 with it set), and
  `client.spec`'s first dynamic import of the Apollo chain sits at 4.0–5.4s
  against the 5s `testTimeout` — a borderline flake that file does not import
  anything this change touched.

### 2026-12-09 — Refactor: breaking long files into modules (PRs #32, #33) ✅
- **Triggered by "some codes are long and should be broken down into smaller
  file codes. inspect it and break it down".** Measured every file in
  `frontend/src` + `backend/src` at ≥250 lines: 17 files, largest
  `useTicketStore.ts` at 1268.
- **Three files split, each behind a barrel** so callers change a specifier
  rather than a set of names:
  - `i18n/locales/{en,ja}.ts` (539/518) → 21 namespace files per locale +
    `index.ts`. 460 keys per locale before and after.
  - `data/seedData.ts` (551) → `data/seed/` (agents, teams, macros,
    routingRules, time, and `tickets/part1..5`). Largest part 117 lines.
  - `api/ticketingApi.ts` (730, 29 operations) → 12 per-domain modules under
    `api/modules/` on the `// ---- X ----` comments already in the file, plus
    `api/ticketFields.ts`. Largest module 115 lines.
- **Method: codegen, not retyping.** A throwaway `.mjs` script moved every
  literal and function body verbatim, then was deleted. Retyping ~520 lines of
  CJK or 730 lines of GraphQL by hand is how characters and query text get lost.
  Node scripts parsing these files must normalise `\r\n` → `\n` or `^...$`
  anchors never match; and PowerShell mangles `\"` inside double-quoted
  `node -e` strings, so the scripts had to be files.

#### The findings worth keeping

- **`tsc --noEmit` at the `frontend` root checks nothing.** `tsconfig.json` is
  `{"files": [], "references": [...]}`, so the command exits 0 without
  examining a single file. Only `tsc -b` — what `npm run build` runs — does
  real work. Every "tsc clean" claim made earlier in this project using
  `--noEmit` was vacuous.
- **Excess-property checking only applies to fresh object literals.** The
  `TranslationResources` mapped type rejects an extra key on a literal but not
  when the value flows through a variable, so `export const ja:
  TranslationResources = bundle` catches *missing* keys and never *extra* ones.
  The comments written around it overclaimed; corrected, and
  `test/i18n/i18n.spec.ts` is now the real guard (names the diverged locale and
  keys; verified against an injected probe key).
- **A hardcoded path in a test is a false-green waiting to happen.**
  `test/api/schemaContract.spec.ts` parsed GraphQL variable declarations out of
  `src/api/ticketingApi.ts` by literal path. Deleting that file would have left
  the spec parsing an empty string: zero operations found, zero assertions,
  green. It now reads every module under `src/api/modules/` and throws if it
  finds none. **Proved still load-bearing** by re-injecting the original
  `limit: Float` bug — it failed with its own intended message, then was
  restored (confirmed against git that the original said `Int`).
- **`minutesAgo()` stamps `Date.now()` at module load**, so two copies of a seed
  fixture can never deep-compare equal. 38 ticket fields "diverged" on the first
  run, all by 13ms. Normalising instants proved real equivalence.
- **A failed search is evidence about the query, not the codebase.** A regex key
  count reported 481 → 460 and looked like 21 lost keys; the regex was matching
  namespace names as leaf keys. Counting through real evaluated modules gave
  460 → 460.
- **Vite's dev server 404s a deleted module until it restarts** — hit twice
  (locale split, API split). Also: the app is served under the `/ticketing/`
  base path, so probing `/src/...` directly 404s for *every* module and looks
  like a total breakage.
- **Committed once straight to `main`.** Caught before pushing, moved to a
  branch, reset `main`, opened PR #33. Recorded because the workflow exists for
  a reason and the slip was mine.

#### Deliberately not split

- `useTicketStore.ts` (1268) — 65 `set(` and 156 `get()` calls, with local
  actions delegating to `api*` twins. Domains are entangled; splitting would be
  a refactor dressed as a file move.
- Components at 270–545 lines (`SettingsView`, `TicketDetailDrawer`,
  `UserManagementView`, `TicketQueueTable`, `AnalyticsView`, `Sidebar`, ...) —
  cohesive and readable as-is; splitting fragments JSX without reducing
  complexity.

#### Verification

Each split was checked by **runtime equivalence, not by reading**: throwaway
specs imported the old and new modules side by side and deep-compared them, then
were deleted. Plus `tsc -b` clean, 198/198 tests at every step (matching the
pre-refactor baseline), `npm run build` green, `oxlint` exit 0, and browser
checks that all 10 seeded tickets, the detail drawer and every Analytics panel
render from live data with no console errors.

### 2026-12-09 — Git workflow: branch/PR cleanup, and an orphan PR found ✅
- **Triggered by a request to "do the git workflow"** with nothing uncommitted —
  so the work was auditing the repository state, not making changes.
- **`main` was already correct**: tree clean, `HEAD == origin/main` (`3f67b66`).
  Everything from the three backlogs had landed.
- **An orphan pull request: #19 (`v3/v3-5-elasticsearch`) was still OPEN** even
  though the Elasticsearch feature was long since on `main`. It had been merged
  through a *different* PR — the indexer first appears on `main` in `df56b52`
  (V3-7 analytics) — so the original PR was never closed.
  - Verified it was safe to close before touching it: `main` is **strictly ahead**
    of that branch for the search files (+224 lines, including the whole
    `search-indexer.service.spec.ts`). Merging it would have *reverted* later work.
    Closed with a note rather than merged.
  - **This is the kind of thing that silently rots**: an open PR whose branch is
    behind `main` invites someone to merge it and undo a week of work.
- **Branch hygiene.** 10 local and 6 remote branches remained from completed work.
  `git branch --no-merged main` listed 7 as "not merged", which **looks** alarming
  but is a squash-merge artifact — squashing rewrites commits, so the originals
  can never be ancestors of `main` even though their content is all there.
  - Verified by content, not ancestry: confirmed the distinctive files of each
    branch exist on `main` (`common/Skeleton.tsx`, `common/schemas.ts`,
    `rate-limit.module.ts`, `japanese-layout.spec.ts`,
    `test/api/schemaContract.spec.ts` — the contract test re-run, 5/5 passing —
    `src/search/*`, `src/notifications/*`).
  - Deleted all of them; `git remote prune origin` cleared 12 stale refs.
  - Repository now holds exactly one branch, `main`, on both sides.
- **Two false alarms from my own checking, both caught by not concluding:**
  - A `glob` for `**/schemaContract.spec.ts` returned nothing and `grep` for
    `schemaContract` found no matches, so I briefly believed a merged test had
    gone missing. The file is there and passing; the search was wrong, not the
    repo. Re-checked with a directory listing and `git ls-files --error-unmatch`.
  - `Skeleton.tsx` reported MISSING because I guessed `components/tickets/` and
    it actually lives in `components/common/`.
  - Lesson: a failed search is evidence about my query, not about the codebase.
- Also removed the `seeder_test` database used to verify schema creation.

### 2026-12-09 — Audit: from-nothing install/seeding is broken, and my own docs said otherwise ✅
- **Triggered by a user question** ("is the seeding there if I install from
  nothing?"). Answered by **running the commands** instead of reading them, which
  is the only reason the real state came to light — every one of these paths was
  already documented, and every one of those documents was wrong.
- **`npx prisma db seed` is a silent no-op.** `backend/package.json` declares no
  `prisma` → `seed` block, so Prisma has no seed command to run: it exits **0**
  and prints nothing. The working command is the npm script `npm run
  prisma:seed` (`ts-node prisma/seed.ts`), which was verified to run and to be
  idempotent — it printed `Tickets already present; skipping ticket seed` on a
  populated database and left the row counts unchanged (13 users / 10 tickets /
  6 routing rules).
- **`npx prisma migrate deploy` fails outright** with `P3005 — No migration found
  in prisma/migrations`. There is **no `prisma/migrations/` directory** and the
  schema was never baselined. Confirmed against the live database: all 14 tables
  exist, but **`_prisma_migrations` does not** — the schema got there via
  `prisma db push`, which is the only command that works today.
- **The Docker path cannot seed at all.** `backend/Dockerfile` runs
  `npm prune --omit=dev`, and `ts-node` is a **devDependency**, so the seed script
  has no interpreter in the run stage. Verified against the built image:
  `docker run --rm --entrypoint sh <api image>` reports `ts-node ABSENT`. The
  Dockerfile's own comment — "seed is run manually via `docker compose exec`" —
  therefore documented a command that cannot succeed. A from-nothing
  `docker compose up --build` comes up with **zero users** and no sign-in.
- **Files corrected** — all of which had been actively misleading:
  - `docs/docs/operations/installation.md`: step 5 rewritten for both routes,
    with the `P3005` and no-op-seed facts and a new "Docker route" section giving
    the working host-side seed procedure; troubleshooting table fixed (it told
    people to run the broken command).
  - `README.md`: the database snippet ran `npx prisma db seed`.
  - `AGENTS.md`: the command table listed `npx prisma db seed` as authoritative,
    and now also names the schema command with its caveat.
  - `backend/Dockerfile`: corrected the false comment; no behaviour change.
- **Lesson:** a documented command is not a working command. Three of these
  commands had been carried in the repo's own reference material, and one of them
  (the Dockerfile comment) had been written by me in an earlier task. Running
  each one took under a minute each.
- **Left as a real gap, not papered over:** the project still has no migration
  baseline and no automated seeding, so a from-nothing deploy needs the manual
  steps documented above. Tracked as a follow-up in `PROJECT_STATUS.md`.
- Docs build re-verified green after the corrections.

### 2026-12-09 — TODO_V2 #17: Docusaurus documentation site ✅
- **New `docs/` project** — Docusaurus 3.10.2, `routeBasePath: '/'` so the docs
  are the site root, blog disabled (this repo's release notes live in the app's
  changelog view, not a blog). `npm run build` is green and the built site was
  served and checked page-by-page: **27/27 routes HTTP 200**, every screenshot
  and the logo 200.
- **25 content pages** in six sections (intro, getting-started ×2, ui ×11,
  api ×4, data ×3, operations ×4) plus a changelog. Every factual claim was
  grounded in source
  before writing, not written from impression: the resolver/permission tables came
  from reading all 10 resolvers' `@RequirePermissions` keys, the enum and schema
  pages from `prisma/schema.prisma`, the role baselines from `permission-keys.ts`,
  and the error catalog from `api-messages.ts`.
- **The strict link settings earned their keep.** `onBrokenLinks`,
  `onBrokenMarkdownImages` and `onDuplicateRoutes` are all `'throw'`, and the build
  caught a real footer link to `/architecture` that had never existed
  (`/getting-started/architecture` is the actual page). Three config mistakes were
  also caught this way — `sitemap.lastVersion` and a top-level
  `onBrokenMarkdownImages` are not valid Docusaurus keys, and Prism ships **no
  `prisma` grammar**, so `additionalLanguages: ['prisma']` fails the build.
  - `onBrokenMarkdownLinks` is deliberately left at `'warn'`: markdown links often
    point at repository *files*, whose paths legitimately differ from documentation
    slugs, and failing the build on those would push people to relax the setting
    wholesale.
- **Mermaid renders nothing without the official theme.** Two diagrams were
  published as raw fenced text and looked fine in the source. Docusaurus does not
  bundle Mermaid; it needs `@docusaurus/theme-mermaid` in `themes`,
  `markdown.mermaid: true`, and `themeConfig.mermaid.theme` as an **object**
  (`{ light: 'neutral', dark: 'dark' }` — a plain string is silently ignored).
  Two wrong config guesses were made before reading the official docs; confirmed
  rendered in a real browser afterwards, which is the only check that counts.
- **Screenshots are a committed tool, not exported images.**
  `docs/screenshots.spec.ts` + `playwright.screenshots.config.ts` recapture all 11
  from the running app, and `static/img/screenshots/README.md` records the
  invocation and that all visible data is fictional seed data. Three constraints
  were found the hard way and are documented rather than worked around:
  - it must run **from `frontend/`** with `NODE_PATH` set — from anywhere else the
    dual `@playwright/test` resolution fails with "test() did not expect test()
    to be called here";
  - output paths must be absolute (`__dirname`), because Playwright resolves
    relative screenshot paths against the runner cwd, which follows the
    invocation directory (this produced stray `frontend/docs/` and
    `frontend/static/` copies before it was fixed);
  - one test per screen — a single loop hit the 120s timeout, and nav buttons
    carry count badges, so `button:has-text()` matched ancestor nodes; use
    `getByRole('button', { name: /^label/ })`.
- **A real schema/API discrepancy found while writing, documented not hidden.**
  `RoutingRule.slaMinutes` is `Number` (Float) in GraphQL but `Int` in Prisma.
  Probing a rule with `45.7` showed the value **silently truncated to `45`** with
  no error. That probe overwrote all six routing rules' thresholds as a side
  effect; the exact seed values (60/45/90/30/240/480) were restored and the full
  record state (teams + assignees) re-verified against `prisma/seed.ts`.
- **Second mojibake incident, same root cause.** Rewriting the site config through
  PowerShell `Set-Content` turned the footer's `©` into `ﾂｩ`. Fixed with the edit
  tool, then all 37 docs files were scanned (clean; 9 Japanese labels and 59 em
  dashes intact). Both hazards are now written into
  `docs/docs/operations/development.md`: never write source through a PowerShell
  redirect, and always scan after one.
- **Changelog scope decision:** the app is untouched by #17, so
  `frontend/CHANGELOG.md` and `frontend/src/data/changelog.ts` get **no** entry —
  an in-app changelog entry for a docs site would be noise. The site keeps its own
  `docs/docs/CHANGELOG.md`, linked from the Operations section of the sidebar.
  Root `README.md` gained a Documentation section.
  - **Two build failures from that changelog page, both self-inflicted and both
    caught by the strict settings.** Placing it at `docs/CHANGELOG.md` gave it no
    doc id (Docusaurus derives ids from the `docs/` content folder), and its
    relative links to `../../frontend/CHANGELOG.md` are dead *in the built site*:
    with `routeBasePath: '/'` the repository's folder layout is not a URL
    namespace. Those files are now named as plain paths.
- Verified: docs build SUCCESS; served build checked **27/27 routes HTTP 200**
  plus all 12 screenshot assets 200, and the sidebar link to the changelog
  confirmed in the served HTML; frontend `tsc` clean and **198/198**
  (unaffected, re-run anyway). `.gitignore` confirmed to exclude
  `docs/node_modules`, `docs/build` and `docs/.docusaurus`.

### 2026-12-09 — TODO_V2 #13: skeleton loaders + top progress line ✅
- **New components.** `common/Skeleton.tsx` (`Skeleton`, `SkeletonKpiRow`),
  `common/TopProgress.tsx`, `tickets/TicketQueueSkeleton.tsx` (7 columns
  matching the real table's grid, so swapping placeholders for rows causes no
  second reflow). `SkeletonKpiRow` mirrors `KpiOverviewBar`'s
  `grid-cols-2 … xl:grid-cols-5` for the same reason.
- **Indeterminate, on purpose.** The top line is a sweeping bar, not a
  percentage: the app fires several independent GraphQL calls at once and
  there is no way to know how far along any of them is, so a percentage would
  be a promise the code cannot keep. It holds open for `MIN_VISIBLE_MS = 400`
  so a fast response does not flicker a 2px line.
- **First load only.** The store gained `busy` (backed by a `trackBusy`
  in-flight *counter*), `ticketsLoading` and `ticketsLoaded`. A counter rather
  than a boolean per action because bootstrap fires several refreshes at once —
  the last to finish must not clear the indicator while others are still
  running. Decrementing in `finally` makes it self-correcting on rejection.
  Skeletons are gated on `!ticketsLoaded`, so a returning visit keeps its rows.
  Verified: a returning visit renders `pulse: 0, rows: 10`.
- **Empty state suppressed while loading** — placeholders and "no matches"
  could otherwise both be on screen at once.
- **Accessibility + theme.** Every placeholder is `aria-hidden` with
  `motion-reduce:animate-none`; the progress line too (an unlabelled bar with
  no value is not actionable — the store's status text is the SR surface).
  Dark theme comes free from the `index.css` variable overrides; the test
  asserts *computed* colour, since no component uses Tailwind `dark:`.
  Confirmed discriminating by printing both: light `rgb(226,232,240)` →
  dark `rgb(51,65,85)`.
- **6 Playwright tests** (`e2e/loading-states.spec.ts`), each proven to fail
  when its feature is removed (drop `SkeletonKpiRow` → KPI test fails; drop
  `TicketQueueSkeleton` → queue test fails; drop `<TopProgress />` → poll
  fails). Plus Japanese layout and dark-theme conformance, per the V4-2 bar.
- **Two traps worth recording, both of which produced false greens:**
  - **Throttle ordering.** Registering the `page.route` throttle before the
    first navigation delays that navigation's own boot call, so the login form
    has not rendered when the test reaches for it — and the test then depends
    on whether an earlier test already signed in. The shared
    `startSignedOutLoad` encodes navigate → clear token → sign in → throttle.
  - **A reload does not re-enter the loading state.** `ticketsLoading` only
    goes true inside `bootstrap()`, which a reload does not re-run without a
    fresh session. Signing in is what drives it, for real rather than
    simulated. An early probe reported 96 pulsing nodes *after* load; chasing
    that instead of dismissing it exposed both facts.
  - Also: `page.addInitScript` runs against a document with no storage origin,
    so a `localStorage.setItem` there throws `SecurityError`. The dark
    preference is now passed into `startSignedOutLoad` and seeded before boot.
- **A selector that spelled out an implementation detail broke on refactor.**
  The progress-line assertion selected
  `.animate-\[topprogress_1\.1s_ease-in-out_infinite\]`, so replacing the
  arbitrary value with the named `animate-topprogress` utility failed the
  test even though the bar was correct. It now asserts on position and role
  (`.fixed.top-0 > div`) — checking that the bar exists rather than how the
  class was written. Verified it still fails when `<TopProgress />` is
  removed. The Tailwind config's `topprogress` keyframe is now actually
  consumed, instead of being dead config beside an inline arbitrary value.
- **Verification method note:** the first teeth-check here used
  `git checkout -- src/App.tsx` to revert, which discarded the whole
  uncommitted change rather than just the stub. Reapplied from the diff and
  switched to a temp backup/restore instead — do not use `git checkout` to
  undo a scratch edit to a file whose real changes are uncommitted.
- **Tooling incident:** a bulk PowerShell `Set-Content` edit re-encoded UTF-8
  as ANSI and corrupted `→` into `ↁE` across `useTicketStore.ts`. Caught by
  diffing, reverted with `git checkout --`, redone with the edit tool, and
  confirmed by a repo-wide mojibake scan. Use the edit tool for source files.
- **Verification:** frontend vitest 198/198, backend 277/277, full Playwright
  25/25, `tsc --noEmit` clean on the frontend.

### 2026-12-09 — TODO_V2 #12: Lucide icons everywhere ✅
- **Audited first; the ticket was largely already satisfied.** `lucide-react`
  is the only icon source across 18 components; no `react-icons`/heroicons/
  font-awesome anywhere; the one inline `<svg>` is the deliberate AcmeCorp
  brand mark (`common/Logo.tsx`), not a stand-in icon. Verified by rendering
  every screen and counting SVGs — none collapsed to zero size.
- **The real gap was one emoji.** The internal-note hint embedded 🔒 in the
  translated string; emoji render differently per platform font and ignore the
  text colour. Replaced with a Lucide `<Lock>` in EN + JA. Runtime-verified in
  the drawer: exactly 1 lock `<svg>`, 0 emoji.
- **Found an unrelated real bug while probing network traffic:** a 400 on the
  GraphQL endpoint. `EmailOutbox($limit: Float)` and
  `UpdateSmtpSettings($port: Float)` declared decimal types where the backend
  declares `Int`, so **both operations were rejected as
  `GRAPHQL_VALIDATION_FAILED` before ever running** — the email Outbox tab could
  only ever render "empty", and saving SMTP settings could fail outright.
  Confirmed against a live schema introspection (`port: Int`, `limit: Int`,
  `slaMinutes: Float`) and verified fixed (both return 200).
- **Why the tests never caught it:** every frontend API test mocks the Apollo
  client, so a query the server rejects on arrival is indistinguishable from a
  working one. Added `test/api/schemaContract.spec.ts`, which parses the
  `$var: Type` declarations straight out of `ticketingApi.ts` and compares them
  to the live schema. Confirmed it fails on the original `Float`.
- **Three false greens caught in that new test file before it was trusted:**
  (1) it silently skipped when no backend was reachable and still reported
  green — now one always-run assertion fails loudly with the URL; (2) it read
  `import.meta.url`, which has no `file:` scheme under jsdom; (3) it populated
  its fixture in `beforeAll` while a `for` loop iterated it at *collection*
  time, so the checks registered zero tests. The declarations are parsed
  synchronously rather than restated in a table, so they cannot drift.
- Frontend 198/198, `tsc --noEmit` clean.

### 2026-12-09 — TODO_V4 #V4-2: Japanese UI layout audit ✅
- **Method:** jsdom cannot measure layout, so `frontend/e2e/japanese-layout.spec.ts`
  drives the running app at 1440×900 / `ja-JP` and asserts on geometry. Playwright
  added as a devDependency; `npm run test:e2e`. Expects the dev servers already
  running; boots nothing itself. 19 tests, all passing.
- **Scope lesson (two rejected drafts, recorded in the spec header).** Flagging
  every overflowing element produced a wall of false positives from seeded English
  ticket titles; excluding only `title`-bearing elements still flagged every
  truncated ticket *description*. Both are **record data**, and truncating a long
  title in a table is correct in any language. The audit is therefore scoped to
  **app-authored chrome** via `RECORD_SELECTORS`, and a clip only counts when the
  user has no recovery path.
- **Two real defects fixed.** (1) `index.html` ships `lang="en"` and only
  `setLanguage()` updated it, so a *stored* JA preference left the document
  claiming English — screen readers used an English voice. `src/i18n/index.ts`
  now mirrors the resolved language at init and on `languageChanged`.
  (2) A routing-rule category on the macros screen (121px in a 110px box) was
  `truncate`d with no tooltip and no in-place edit; now `break-words`.
- **Every guard verified to fail.** A geometry audit that stops matching still
  passes, so each check asserts its region is populated. The macros test was
  confirmed to fail on the original `truncate`, and the dark-theme tests fail
  when `ThemeToggle` is hidden. An earlier version of that fix was
  **self-defeating**: adding a `title` made the element invisible to a guard that
  skips `title`-bearing elements, so it passed with the bug restored.
- **Dark theme is driven through the real radiogroup** (`テーマ` / `ダーク`), not
  `localStorage` + reload — a reload re-runs the store init, which restores the
  light preference baked into the persisted session state, so that version
  quietly re-checked the light layout and reported green.
- **One sign-in for the whole file** (`mode: 'serial'` + persisted
  `storageState`): signing in per test tripped the V4-3 login throttle and later
  tests failed on a stuck login screen. 1.4m with failures → ~39s.
- `frontend/e2e/.auth/` and `test-results/` gitignored — the former holds a live
  token. Frontend vitest 193/193, `tsc --noEmit` clean. Backend untouched.

### 2026-12-09 — TODO_V4 #V4-1: Raw-SQL safety audit ✅
- **Task shape:** documentation-only by the user's 2026-12-08 decision — prove
  the existing raw queries safe rather than rewrite them.
- **Audit:** confirmed exactly 5 call sites, all in
  `backend/src/analytics/analytics.service.ts`; a repo-wide search for
  `queryRaw`/`executeRaw`/`Prisma.sql`/`Prisma.raw` found no others. Each is
  documented per-query in `TODO_V4.md`. Three are literal SQL with no
  interpolation; the trend binds its date as a tagged-template parameter; the
  grouped count is the only `$queryRawUnsafe`, and it interpolates into an
  *identifier* position where parameters are impossible.
- **Corrected a wrong claim already written in `TODO_V4.md`.** The grouped-count
  row said the column was checked against a "fixed allowlist". There is no
  runtime allowlist — the guarantee is a `private` method plus the literal union
  `'status' | 'priority' | 'category'`, i.e. a **compile-time** guard that a
  future `as any` would defeat silently. The comment in the source and the table
  now say so, because an over-stated safety note is worse than none.
- **Made the audit checkable.** Three new tests in
  `test/analytics/analytics.service.spec.ts` capture the SQL each call actually
  emits and assert (a) the only quoted identifiers are the three enum columns,
  (b) the trend's dates arrive as placeholders, not spliced text, and (c) the
  remaining tagged queries contain no interpolation at all.
- **Verified both guards can fail.** Temporarily injected a fourth identifier
  into the grouped-count SQL — failed with `expected [ 'INJECTED' ] to deeply
  equal []`. Then injected a bound value into the SLA query — the third test
  failed. Both passed again on revert. A safety test that cannot fail would
  have been decoration.
- **Added a standing rule** to this file's new "Standing code rules" section so
  "no new raw SQL" survives beyond this task.
- **Tests total:** backend **277/277** (was 274). `tsc --noEmit` clean.

### 2026-12-09 — TODO_V4 #V4-5: Zod runtime validation ✅
- **Problem:** the same validation rules were written by hand in several places
  and had already drifted. `EMAIL_RE` was declared in both `auth.service.ts`
  and `users.service.ts`; the 8-character password floor lived in
  `assertStrongPassword` *and* inline in `register()`; the name bound was a bare
  `length` comparison. The drift was observable: `register` rejected a malformed
  email with `EMAIL_REQUIRED` while `createUser` used `EMAIL_INVALID` for the
  identical input.
- **Implementation:** installed `zod@4.6.7`. New `backend/src/common/schemas.ts`
  with `emailSchema` (trim + lowercase folded in), `passwordSchema`,
  `nameSchema`, `registerSchema`, `createUserSchema`, and the
  `parseInput`/`parseField`/`throwZodError` helpers that map a failure onto
  the existing `ApiErrorCode` catalog. Wired into `AuthService.register` and
  `UsersService.create`/`update`; `EMAIL_RE` deleted from `auth.service.ts`.
- **Scope narrowed on purpose.** The ticket asked for ticket/comment/user/
  reference/macro/settings inputs. Those already have `class-validator` DTOs
  enforced by the global `ValidationPipe`, and the code carries two comments
  recording that a second validator strips properties lacking metadata — so
  zod was applied where duplication actually existed rather than everywhere.
  `assertStrongPassword` was also kept as the single source for password policy
  so a partial `updateUser` cannot disagree with `createUser`.
- **Two bugs my own change introduced, caught by the existing tests:**
  1. `createUserSchema…parse()` threw a raw `ZodError` instead of the localized
     `BadRequestException` callers expect — 4 `users.service` tests failed.
     Switched to `parseInput`, which routes through `throwZodError`.
  2. Emails stopped being lowercased, because `.trim()` was used without a
     `.toLowerCase()` transform. Folded both into `emailSchema` so a value
     cannot be validated in one form and stored in another.
  Both were pre-existing tests doing their job; neither was caught by reading
  the diff.
- **Tests:** new `backend/test/common/schemas.spec.ts` (15 tests) covering the
  rules, the localized-failure contract, one that pins `ROLES`/`USER_BASES`
  against `prisma/schema.prisma` so the hand-copied enums cannot drift, and one
  that derives the `ApiErrorCode` whitelist from `API_ERROR_MESSAGES` so it
  cannot drift either.
- **Self-review found three defects in my own work** (committed as a follow-up
  on the same branch):
  1. `loginSchema`, `changePasswordSchema` and three `z.infer` aliases were
     written but wired to nothing — dead code. Deleted.
  2. `createUserSchema` declared `base`/`role` enums the service never read, so
     the schema claimed a guarantee it did not make. Narrowed it to the three
     fields the service actually consumes; the DTO's `@IsIn` already constrains
     the enums. Also removed the duplicate `USER_BASES` declaration by having
     `users.resolver.ts` import the pinned one.
  3. `isApiErrorCode` was a hand-written list of five codes. It compiles and
     then silently degrades to `GENERIC_ERROR` when a code is added, so it now
     derives from `Object.keys(API_ERROR_MESSAGES)` (a `Record<ApiErrorCode, …>`,
     so the keys *are* the union).
- **Runtime verification:** login ok; `register` with a short password, a blank
  name and a malformed email each returned the correct **Japanese** message
  (`パスワードは8文字以上である必要があります`, `氏名を入力してください`,
  `有効なメールアドレスが必要です`). `createUser` with an uppercase email stored
  `upper@x.com` (lowercased) and the test user was deleted afterwards.
- **A verification claim of mine did not survive re-testing.** I had recorded
  that a *padded* email is normalized. Re-running it, padded input is rejected
  before the service is entered — the stack trace shows Nest's global
  `ValidationPipe.exceptionFactory`, i.e. `@IsEmail()` on the DTO. The same
  run exposed a **pre-existing bug**: the global pipe has no `exceptionFactory`,
  so DTO violations return the untranslated `Bad Request Exception` even under
  `accept-language: ja`, while the zod path localizes correctly. Left unfixed —
  it affects every DTO-based resolver and would widen this PR well beyond zod.
- **Tests total:** backend **274/274** (was 259). `tsc --noEmit` clean.
- **Docs:** `AGENTS.md`, `TODO_V4.md`, `PROJECT_STATUS.md`,
  `backend/CHANGELOG.md`, `frontend/CHANGELOG.md`,
  `frontend/src/data/changelog.ts`.

### 2026-12-08 — TODO_V4 #V4-3: Rate limiting ✅
- **Problem:** the only throttle was an in-memory per-IP failed-login counter in
  `auth.service.ts`. It did not survive a restart and covered nothing else —
  GraphQL queries, mutations, search and reindex were unbounded.
- **Implementation:** installed `@nestjs/throttler@6.8.0` (matches the Nest 12
  line). New `common/rate-limit.module.ts` (named `default` throttler,
  env-overridable limits), `common/graphql-throttler.guard.ts`
  (`GraphqlThrottlerGuard`), `common/skip-rate-limit.decorator.ts`
  (`@SkipRateLimit()`) and `src/trust-proxy.ts` (`resolveTrustProxy`).
  `RateLimitModule` is imported by `app.module.ts`; `main.ts` switched to
  `NestExpressApplication` and sets `trust proxy`. `@SkipRateLimit()` on
  `HealthController.check()`, `@Throttle({default:{limit:AUTH_LIMIT}})` on
  `AuthResolver.login`. New `RATE_LIMITED_REQUESTS` message catalog entry.
- **Three defects found at runtime, not by reading the docs:**
  1. *Every request crashed in the guard.* `@nestjs/apollo`'s
     `wrapContextResolver()` copies **only `req`** onto the Apollo context, so
     the base `setResponseHeader(res, …)` hit `undefined.header` →
     `TypeError: Cannot read properties of undefined (reading 'header')`. The
     `ExceptionsHandler` swallowed it and returned 200, so **nothing was ever
     throttled and no rate-limit headers appeared at all**. Fixed by overriding
     `getRequestResponse()` for GraphQL contexts and setting `setHeaders: false`.
  2. *A thrown 429 cannot be the HTTP status.* Apollo's
     `preserveHttpStatusForExecutionErrors` plugin (on by default) resets the
     status to 200 for any executed operation carrying a `data` key. The throttle
     is therefore signalled in the payload (`extensions.status`), which is also
     how every other API error already reaches the browser — so the frontend
     needed no change.
  3. *`RATE_LIMITED` was the wrong message* — its copy is about *failed logins*.
     Reusing it would tell a client that flooded the API that it had mistyped
     its password, so a separate `RATE_LIMITED_REQUESTS` entry was added and the
     original left for `auth.service.ts`.
- **Tests:** new `backend/test/common/rate-limit.spec.ts`, **12 tests**, driving
  the real guard through `canActivate()` with a GraphQL-shaped context that
  deliberately carries **no** response object — an option-object-only test would
  not have caught defect 1. Covers the EN/JA 429 payloads, per-client bucket
  isolation via `req.ips` and the `X-Forwarded-For` fallback, `@SkipRateLimit()`,
  plain-HTTP routes, a `req`-less subscription context, and that
  `setResponseHeader` is never called. One test initially asserted a throw from
  `resolveTrustProxy` that was never implemented; the pass-through behaviour is
  correct (Express validates and logs), so the test was corrected instead.
- **Runtime verification:** backend boots with `ThrottlerModule` +
  `RateLimitModule` initialized and a clean log. Health returned 200 five times
  running (exempt). 14 login attempts → **exactly requests 1–10 allowed, 11+
  refused**, first in JA (`リクエストが多すぎます。1秒後に再試行してください。`) and
  then in EN. Three separate `X-Forwarded-For` clients each throttled at
  request #11, proving the buckets are per-client. Ordinary `{__typename}`
  queries were unaffected. The pre-existing per-IP login lockout still layers
  underneath.
- **Tests total:** backend **259/259** (was 247). `tsc --noEmit` clean.
- **Docs:** `AGENTS.md` (this log + Current Status), `TODO_V4.md` (V4-3 ✅ plus a
  "what the throttler's defaults could not do here" section),
  `backend/.env.example` (`RATE_LIMIT_*`, `RATE_LIMIT_TTL_MS`, `TRUST_PROXY`),
  `backend/CHANGELOG.md`, `frontend/CHANGELOG.md`,
  `frontend/src/data/changelog.ts`.

### 2026-12-08 — TODO_V4 #V4-4: HTTP security headers (helmet) ✅
- **Problem:** `main.ts` set no security headers at all — no CSP, no framing
  protection, no MIME-sniffing guard, and Express advertised itself via
  `X-Powered-By`.
- **Implementation:** new `backend/src/security-headers.ts` exposing
  `buildHelmetOptions()` and `securityHeaders()`, wired in via
  `app.use(securityHeaders())` as the first statement of `bootstrap()`, before
  any route is registered. Adding `helmet@^8.3.0` to the backend dependencies.
  Enforced on every response: `nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer`, COOP/CORP `same-origin`, DNS-prefetch off,
  `Origin-Agent-Cluster`, `X-Permitted-Cross-Domain-Policies: none`, and the
  `X-Powered-By` strip.
- **Two deliberate deviations from helmet's defaults**, both because they would
  break this project's documented plaintext-HTTP deployments (reached directly
  on LAN/Tailscale IPs with no TLS terminator):
  - `useDefaults: false`, with the directive list written out explicitly.
    Helmet's default set includes `upgrade-insecure-requests`, which makes the
    browser rewrite every `http://` subrequest to `https://` — fatal here. It
    is therefore re-added only when `NODE_ENV=production`.
  - HSTS is likewise production-only; pinning HTTPS against a plaintext origin
    is harmful.
- **The CSP is defence in depth, not an active control** (found in review —
  see below). It is emitted anyway, for a future HTML surface and because
  proxies/scanners read it; no `style-src` allowance is granted, since nothing
  enforces it today.
- **Config:** an earlier iteration added a `CSP_CONNECT_SRC` env var and dev-origin
  `connect-src` entries; **both were removed after review** — see the CSP finding
  below. Nothing in the API's CSP can influence what the UI may fetch.
- **Tests:** new `backend/test/security/security-headers.spec.ts` (7 tests).
  Four pin the option objects; three drive the real middleware over a local HTTP
  server and assert the headers a client actually receives, so a helmet upgrade
  that changes serialisation is caught rather than silently trusted. Backend
  **247/247** passing; `tsc --noEmit` clean. Helmet exports only
  `HelmetOptions`, so the CSP-directive record type is derived from it rather
  than imported (there is no `@types/helmet`).
- **Verified live:** `GET /ticketing-api/v1/health` returns `nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, COOP/CORP,
  `Origin-Agent-Cluster: ?1`, `X-DNS-Prefetch-Control: off` and the CSP, with
  **no** `Strict-Transport-Security` and **no** `upgrade-insecure-requests`.
  GraphQL login + `analytics` still work (`total=10`, resolution 3 samples /
  avg 2244.6). The UI was signed in end-to-end in the browser with **zero
  console errors**.
- **Review findings, both fixed:**
  1. **The CSP is inert on this API.** Every response is
     `Content-Type: application/json` (confirmed on `/health` and `/graphql`) and
     there is no HTML surface — no GraphQL playground, no server-rendered page.
     Browsers only evaluate a CSP against a parsed document, so the header is
     never enforced here, and the `connect-src` rationale was backwards:
     cross-origin fetches from the UI are governed by the *UI's* CSP and the
     API's CORS headers. Kept the header (defence in depth for a future HTML
     surface, and proxies/scanners read it) but **removed the dead
     `CSP_CONNECT_SRC` config and the dev-origin `connect-src` entries**, and
     documented the limitation in the module header, `TODO_V4.md` and
     `AGENTS.md` rather than shipping configuration that silently does nothing.
  2. **Tests never exercised the middleware** — they only asserted builder
     output, which a browser never consumes. Added real-response tests.
  An earlier `useDefaults: true` iteration was also caught on the wire and
  reverted: helmet's default set includes `upgrade-insecure-requests`, which
  would have forced plaintext LAN/Tailscale access onto HTTPS.
- **Docs:** `AGENTS.md` (this log + Current Status), `TODO_V4.md`,
  `backend/.env.example`, `backend/CHANGELOG.md` (2.0.0-dev.16),
  `frontend/CHANGELOG.md` (2.0.0-dev.19), `frontend/src/data/changelog.ts`.

### 2026-12-08 — TODO_V4: backlog created ✅
- **What:** wrote `TODO_V4.md` with five items — V4-1 no raw SQL in Prisma,
  V4-2 Japanese UI layout audit, V4-3 rate limiting, V4-4 helmet security
  headers, V4-5 zod runtime validation — plus the mandatory per-task workflow,
  a suggested execution order, and the carried-over backend coverage-gate
  follow-up from v3.
- **User decisions recorded:** V4-1 keeps existing raw queries if they are
  proven injection-safe (audit + document instead of rewrite) and requires
  non-raw Prisma for new code; Playwright is approved for V4-2 since jsdom
  cannot measure layout.
- Session todo board populated with the five items and their dependencies.

### 2026-12-08 — TODO_V3 #V3-7: Analytics DB-side aggregation ✅
- **Problem:** `AnalyticsService.summary()` loaded **every** ticket plus one
  audit-log row each (`findMany` with a nested `auditLogs` filter) and counted
  everything in JavaScript on every dashboard load and every range switch.
- **Database:** new `tickets."resolvedAt"` column — the timestamp a ticket
  first reached a terminal state. Added with a `(status, priority, category)`
  index and a `resolvedAt DESC` index via
  `backend/prisma/v3-7-analytics.sql` (no `prisma/migrations` folder in this
  project, so DDL is applied by hand) and backfilled from the audit trail.
  No index was added for the created-trend: the existing
  `tickets_status_createdAt_idx` already leads with `createdAt`.
  This replaces the fragile audit-text match (`→ RESOLVED`, case-insensitive),
  which the database cannot aggregate on.
- **Service:** aggregation now happens in PostgreSQL.
  - Range-independent aggregates (totals, status/priority/category mix, SLA
    split, per-agent workload) → grouped SQL, **cached 60s**
    (`CACHE_TTL_MS`), because they ignore `rangeDays`.
  - Created/resolved trend → `date_trunc('day', …)` buckets in SQL; only days
    with activity cross the wire, zero-filled for a continuous axis.
  - Resolution stats → SQL aggregates + `PERCENTILE_CONT(0.5)` for the median.
  - `invalidate()` clears the caches; `AnalyticsModule` became `@Global()` and
    exports it so `TicketsService` (create/update/delete/`tickSla`) can call it.
- **Write path:** `TicketsService.update()` stamps `resolvedAt` on the first
  transition into a terminal status, **preserves** it across RESOLVED →
  CLOSED, and **clears** it on reopen. `prisma/seed.ts` sets it for terminal
  seed tickets.
- **Tests:** `test/analytics/analytics.service.spec.ts` rewritten for the
  DB-side implementation (12 tests — grouped mixes, SLA split, workload,
  trend bucketing/zero-fill, percentile stats, rounding, range clamping,
  cache reuse across range switches, invalidation, bigint → number).
  New `test/search/search-indexer.service.spec.ts` (10 tests) covering the
  previously untested V3-5 indexer. `test/helpers.ts` gained `$queryRaw` /
  `$queryRawUnsafe` mocks. Backend **239/239** passing; `tsc --noEmit` clean;
  frontend 193/193 (no frontend change needed — the GraphQL contract is
  unchanged).
- **Verified at runtime** against live PostgreSQL, every number cross-checked
  with direct SQL: status/priority/category mix, SLA 3 met / 1 breached,
  resolution avg 2244.6 / median 2880 / min 310 / max 3543.7 (3 samples),
  per-agent workload — all exact. Cache: repeat call 59ms → 7ms. `resolvedAt`
  lifecycle driven through the API (stamp / preserve / clear) and the cache
  confirmed to refresh after mutations without a restart. Browser: the
  Analytics Dashboard renders all cards from the new payload.
- **⚠️ Known pre-existing issue (not caused by this change):** the backend
  coverage gate (`vitest.config.ts`, 90%) fails on `main` itself — measured
  87.30% statements / 88.68% lines on `main`, 82.19% at the V3-5 commit.
  This change *improves* it to 84.55% statements / 86.35% lines (analytics is
  at 98.6% statements / 100% lines). Closing the remaining gap needs the
  V3-5 `search.service.ts` and several resolvers covered; tracked separately.

### 2026-12-08 — TODO_V3 #V3-5: Elasticsearch full-text search ✅
- **Infrastructure:** Elasticsearch 8.15.3 runs as a local Docker container
  (`ticketing-elasticsearch`, port 9200, single-node, security disabled for
  dev). Env-driven: `ELASTICSEARCH_NODE` / `ELASTICSEARCH_ENABLED` in
  backend `.env` + `.env.example`.
- **Backend:** new global `backend/src/search/` module — `SearchService`
  (client with 15s-cached ping, index `ticketing_search_v1`, best-effort
  indexDoc/unindex, multi_match search with fuzziness AUTO + highlighting,
  bulk reindexAll), `SearchIndexerService` (doc loaders for tickets/users/
  macros/audit + `indexTicket`), `search(query, size)` query (ticket.read)
  and `reindexSearch` mutation (user.manage). On-write hooks in
  TicketsService create/update/remove (fire-and-forget, never breaks writes).
- **Frontend:** TopHeader debounces global search (300ms) → `runSearch` store
  action → `apiSearch` (returns null on error → DB fallback).
  `selectFilteredTickets` prefers ES ticket hits (matched via `ref`/
  `serverId`) when results are present, else the old client-side filter.
  Settings → General gets an admin-only "Rebuild search index" card.
  EN/JA keys for toasts + settings.
- **Gotchas:** `multi_match` does NOT accept `fuzzy: {max_edits}` — use
  `fuzziness: 'AUTO'`. Nest global guards (JwtAuthGuard/PermissionsGuard via
  APP_GUARD) apply to all resolvers — no per-resolver @UseGuards needed.
- **Tests:** backend 226/226 (new `test/search/search.service.spec.ts` with
  mocked ES Client + 3 new TicketsService sync tests); frontend 193/193
  (6 new search store tests). Live-verified: backfill indexed 44 docs;
  `search("vpn")` ranks macro > ticket; browser search "vpn" → 2 rows,
  "kernel panic" → description match INC-4104 (client-side filter would
  miss it), clear restores all 10.

### 2026-12-08 — TODO_V3 #V3-4: Reference Data CRUD ✅
- **Backend:** new `reference/` module (types/service/resolver). Prisma
  `ReferenceValue` model (`reference_values` table, `@@unique([kind, key])`)
  + `ReferenceKind` enum. ⚠️ No `backend/prisma/migrations` folder exists —
  `prisma migrate dev` demands a reset; DDL was applied manually via
  `docker exec ticketing-postgres psql`. `prisma generate` fails with EPERM
  while the backend dev server runs — stop it first. Nest GraphQL
  ObjectTypes need `@Field()` on every property (boot fails otherwise).
- **API:** `referenceValues(kind?)` query (`reference.read` guard) +
  create/update/archive/restore mutations (`reference.manage` guard, ADMIN
  baseline). Service seeds 20 built-in defaults on startup (upsert by
  compound unique `kind_key`); keys validated `[A-Za-z0-9_]{1,64}` and
  stored uppercased; archive is a soft delete via `active`. Localized error
  codes REF_KEY_EXISTS / REF_VALUE_NOT_FOUND / REF_KEY_INVALID.
- **Frontend:** `GqlReferenceValue` + 5 api functions in `ticketingApi.ts`;
  `referenceValues` store slice in useTicketStore (fetched in bootstrap,
  wiped on logout, localized toasts); `ReferenceDataSubPage` in SettingsView
  rewritten as full CRUD — add form (kind/key/label), inline label/sort
  editing, archive/restore, show-archived toggle; admin-only controls;
  falls back to built-in constants when the API is unreachable. EN/JA keys
  added to both bundles (`settings.ref*`, `store.ref*`).
- **Tests:** backend 213/213 (new `test/reference/reference.service.spec.ts`
  + referenceValue in test helpers mock); frontend `tsc -b` clean, 187/187
  (7 new store spec cases). Browser-verified live in JA: create → archive →
  show-archived → restore → inline edit (label + sort order), with localized
  toasts at each step.
- **Review fix (PR #18):** non-admin users saw an empty page — added a
  built-in `FALLBACK_REFERENCE` constants fallback in ReferenceDataSubPage
  (read-only rows when the API returns nothing) and granted `reference.read`
  to the AGENT/REQUESTER baselines (`ROLE_PERMISSIONS` in code + seed +
  live DB).

### 2026-12-08 — TODO_V3 #V3-1: Internationalization (EN/JA) ✅
- **Frontend:** i18next + react-i18next (`src/i18n/`), typed locale bundles
  `locales/en.ts` + `locales/ja.ts` (ja typed against en so missing keys fail
  tsc). Language toggle (EN / 日本語) in the sidebar footer; persisted in
  localStorage (`itsm-lang`); `<html lang>` kept in sync.
- **Coverage:** every view translated — Sidebar, TopHeader (incl. `header.*`
  keys), LoginScreen/SignInControl, TicketQueueTable, TicketDetailDrawer,
  ConversationThread, TicketKanbanBoard, CreateTicketModal, KpiOverviewBar,
  AnalyticsView (status/priority/category label helpers for UPPERCASE API
  slice keys), UserManagementView, ProfileView, SettingsView,
  SettingsAndMacrosView, EmailNotificationsView, InlineEditableText, App view
  titles. Store toasts localized via direct `i18n.t()` in useTicketStore.
  ChangelogView intentionally stays English (historical release data).
- **API localization:** api client sends `accept-language`; backend resolves
  GraphQL error messages with a server-side i18next instance (backend part
  shipped earlier the same day and verified with curl).
- **Dates:** `formatRelativeTime()` helper in `src/i18n/index.ts` wraps
  date-fns `formatDistanceToNow` with the ja locale; used by drawer + thread.
  Gotcha: importing `ja` from `date-fns/locale` into `i18n/index.ts` shadowed
  the app `ja` bundle in `init({resources})` — always alias it
  (`ja as dateFnsJa`).
- **Tests:** `frontend/test/i18n/i18n.spec.ts` (bundle-level key parity,
  interpolation, persistence). `npx tsc -b --force` clean; 180/180 tests
  pass (9 files). Browser-verified EN↔JA across queue, drawer, analytics
  (incl. JA category labels), sidebar, header.
- **Gotcha (repeat offender):** stale Vite module cache after large refactors
  serves old modules and silently breaks HMR — clear `node_modules/.vite` and
  restart the dev server before trusting browser verification.

### 2026-12-08 — TODO_V3 #V3-2: Dark & light theme ✅
- **Architecture:** semantic CSS-variable tokens (`--c-page`, `--c-card`,
  `--c-ink`, …) in `frontend/src/index.css`; the neutral Tailwind slate/white
  utilities are remapped onto those tokens (unlayered rules), and the dark
  palette is defined once under `.dark` — so **no component needed `dark:`
  variants**. `tailwind.config.js` sets `darkMode: 'class'`.
- **Store:** new `frontend/src/store/useThemeStore.ts` (zustand) —
  Light/Dark/System preference, default `system`, persisted to localStorage
  (`itsm-theme`), follows OS changes via `matchMedia`.
- **No flash:** inline script in `index.html` applies the persisted theme
  before first paint; store imported in `main.tsx`.
- **UI:** theme segmented control (Light/Dark/System) in the sidebar footer.
- **Charts:** recharts grid/ticks/tooltips/gauge track read theme chrome
  colors; AnalyticsView subscribes to the theme store to re-render.
- **Pastel tints:** `*-50/-100` accent pills get translucent tints + lighter
  text under `.dark` for legibility.
- **Tests:** 174/174 (new `test/store/useThemeStore.spec.ts`, 5 tests);
  `tsc -b` clean.
- **Verified in browser:** Dark applied site-wide (screenshot), persisted
  across reload (`itsm-theme=dark`, dark body bg), Light restored, analytics
  charts render correctly in dark.
- Docs: CHANGELOG + in-app `changelog.ts` (`2.0.0-dev.14`); TODO_V3 #V3-2 ✅.

### 2026-12-08 — TODO_V3 #V3-3: Custom SVG icon + favicon ✅
- **Design:** new `LogoMark` component (`frontend/src/components/common/Logo.tsx`)
  — indigo gradient tile with a notched service-desk ticket and a health
  pulse line ("IT service ticket"). Rendered inline as SVG so it scales and
  theme-inherits.
- **Wiring:** sidebar header shows the mark left of the system title (centered
  when collapsed); login screen uses it above the title (replacing the generic
  LifeBuoy tile) and the title is now env-driven (`APP_TITLE`). Custom
  `public/favicon.svg` replaces the placeholder bolt.
- **Tests:** frontend 169/169; build OK.
- **Verified in browser:** logo renders in sidebar + login; favicon served
  (200, gradient present); signed out/in round-trip clean.
- Docs: CHANGELOG + in-app `changelog.ts` (`2.0.0-dev.13`); TODO_V3 #V3-3 ✅.

### 2026-12-08 — v2 #15b: Analytics dashboard ✅
- **Backend:** new `analytics` module. `AnalyticsService.summary(rangeDays)`
  aggregates totals + status/priority/category mixes, a continuous
  created-vs-resolved trend (resolution derived from audit-log `→ Resolved`
  transitions), per-agent workload, SLA met/breached, and resolution-time
  stats. New `analytics(rangeDays)` GraphQL query guarded by a new
  `analytics.read` permission (ADMIN + AGENT baseline; seed updated).
- **Frontend:** new "Analytics Dashboard" view (`AnalyticsView.tsx`) built
  on **recharts** — KPI cards, trend area chart, SLA gauge, status &
  priority donuts, resolution-time stats, category bars, per-agent workload
  bars, 7/30/90-day range selector. Store state `analytics` +
  `refreshAnalytics`; logout wipes it. CSAT omitted (not in data model).
- **Tests:** backend 202/202 (94.9% stmts), frontend 168/168 (94.6% stmts)
  — gates met; frontend build OK.
- **Runtime-verified:** GraphQL — admin gets full summary (10 tickets,
  mixes, trend, workload, resolution 310m); requester blocked
  (`Missing permissions: analytics.read`); agent allowed. Browser — nav item
  present, all charts render with live data, range switch 7/30/90 works,
  screenshot confirms visual layout.
- Docs: CHANGELOGs + in-app `changelog.ts` (`2.0.0-dev.12`); TODO_V2 #15b ✅.

### 2026-12-07 — v2 #16: Settings page ✅
- **Backend:** `PermissionsService.listRoleGrants` (DB-read baseline grants
  per role) + `listUserGrantOverview` (users with explicit grant keys);
  new `roleGrants` / `userGrantOverview` GraphQL queries
  (`permission.manage`-guarded). +2 service tests.
- **Frontend:** new "Settings" sidebar view with sub-pages: General (system
  info + where-to-manage guide), Users & Roles, Permissions (role baselines
  + per-user grant/revoke UI wired to existing `grantPermission`/
  `revokePermission` mutations), Reference Data (statuses/priorities/
  categories/environments/bases), Routing Rules + Macros (read-only
  mirrors), Email (embeds `EmailNotificationsView`). New API functions +
  store actions (`refreshPermissions`, `grantPermission`,
  `revokePermission`); logout wipes permission state.
- **Tests:** backend 193/193 (94.33% stmts), frontend 161/161 (94.59%
  stmts) — both coverage gates met; build OK.
- **Runtime-verified:** GraphQL — admin sees 21 permissions + role grants
  (ADMIN=21/AGENT=12/REQUESTER=5) + 9 user rows; grant/revoke round-trip on
  Kenji verified and reverted; requester gets 403. Browser — Settings view
  renders, all 7 sub-pages work, UI grant → toast "Granted email.outboxRead"
  → row appears → revoke → toast, Email sub-page embeds the notifications
  view.
- Docs: CHANGELOGs + in-app `changelog.ts` (`2.0.0-dev.11`); TODO_V2 #16 ✅.

### 2026-12-07 — v2 #9: Email notification system ✅
- **Scope (user-confirmed):** created → requester; assigned → new assignee;
  status change up to RESOLVED → requester (CLOSED excluded). **Skip entirely
  until SMTP is configured** (no outbox rows while unconfigured).
- **Backend:** new `notifications` module — `SmtpSettings` (singleton; SMTP
  password AES-256-GCM encrypted via `SMTP_ENC_KEY` env or dev fallback key,
  never exposed via API — only `hasPassword`), `EmailTemplate` (3 seeded
  defaults with `{{placeholders}}` rendering), `EmailMessage` (SENT/FAILED
  audit outbox). Nodemailer transport built per-send. Dispatch is
  fire-and-forget and never breaks ticket operations. New permissions
  `email.settingsManage` / `email.outboxRead` (ADMIN baseline, seeded).
  Triggers wired into `tickets.service.ts` create/update.
- **Frontend:** new "Email Notifications" sidebar view (SMTP Server /
  Templates / Outbox tabs) with status banner; API functions + store actions
  (`refreshEmailSettings`, `saveSmtpSettings`, `saveEmailTemplate`,
  `refreshEmailOutbox`); logout wipes email state.
- **Tests:** backend 188/188 (notifications service + trigger tests,
  coverage 94.71% stmts / 97% lines), frontend 151/151 (95.16% stmts, gate
  met), build OK.
- **Runtime-verified:** GraphQL — admin queries smtpSettings/templates/
  outbox; requester gets 403 `email.settingsManage`; ticket creation while
  unconfigured produces NO outbox row; with bogus SMTP configured, creation
  records a FAILED row (ECONNREFUSED); verify tickets + outbox rows cleaned
  up after. Browser — view renders, tabs work, templates list (3), outbox
  empty-state, status banner toggles.
- Docs: CHANGELOGs + in-app `changelog.ts` (`2.0.0-dev.10`); TODO_V2 #9 ✅.

### 2026-12-07 — Database audit + query-performance index ✅
- **Audit scope:** `backend/prisma/schema.prisma` (indexes, foreign keys) and
  query patterns in `tickets.service.ts`.
- **Foreign keys:** complete — `Comment`/`Subtask`/`AuditLog` cascade with
  their ticket; user references (requester/author/actor/assignee) restrict, so
  accounts with history can't be hard-deleted (service guards `P2003`).
- **Indexes:** all hot paths already covered (unique constraints on
  `users.email`/`users.username`/`tickets.ticketNumber`/`macros.shortcut`/
  `routing_rules.category`/`permissions.key`; explicit indexes on
  `tickets(status)`, `tickets(assigneeId)`, child-table `ticketId`s).
- **Added:** composite `@@index([status, createdAt(sort: Desc)])` on `tickets`
  matching the default queue query (`WHERE status ... ORDER BY createdAt
  DESC`); applied with `prisma db push` and verified in `pg_indexes`
  (`tickets_status_createdAt_idx`).
- **Views/stored procedures/functions: deliberately not adopted** — all
  business logic lives in the Prisma service layer, Prisma doesn't manage
  views/routines, and at this scale raw SQL objects would add migration and
  testing overhead without measured benefit. Revisit if reporting/analytics
  needs appear.
- Backend tests **158/158** pass; no behavior change. Docs: backend + frontend
  CHANGELOGs (`2.0.0-dev.9`) and in-app `changelog.ts`.

### 2026-12-07 — Auth wall hardening (sign-in required) ✅
- **Why:** the backend API was already fully guarded (global `JwtAuthGuard` +
  per-operation `PermissionsGuard`; only `login`/`health` are `@Public()`), but
  the frontend rendered the full demo dataset (seed tickets/users) to signed-out
  visitors and kept data on screen after sign out.
- **Frontend:** new `LoginScreen` (full-screen email/password gate); `App.tsx`
  renders only the login screen (+ toasts) when no token exists. Store `logout`
  now wipes tickets/agents/users/macros/routing rules and closes any open
  drawer/modal so nothing remains after signing out.
- **Tests:** logout test extended to assert the data wipe — frontend
  **137/137**, coverage gate met (96.45% stmts / 99.79% lines). No backend
  changes needed.
- **Runtime-verified (browser):** signed-out → only login screen (no tickets,
  no sidebar); wrong password → error toast, stays on login; correct
  credentials → workspace with API data; Sign Out → login screen with zero
  ticket/user data on screen.
- Docs: FE CHANGELOG (`2.0.0-dev.8`) + in-app `changelog.ts`; PROJECT_STATUS
  updated.

### 2026-12-07 — v2 #11: User profile view ✅
- **Backend:** new authenticated `changeMyPassword(currentPassword, newPassword)`
  mutation (`auth.service.ts` + `auth.resolver.ts`). Verifies the current
  password with `bcrypt.compare` (401 "Current password is incorrect" on
  mismatch), reuses `assertStrongPassword` from the users module, re-hashes
  with bcrypt. `AuthUser` now exposes `username` and `base`. +4 service tests.
- **Frontend:** new `ProfileView` (Sidebar → "My Profile", every signed-in
  user): account-details card (name, email, username, base, role, department)
  + change-password form (current + new ≥8 chars + confirm, client-side match
  check, busy state, form clears on success). Disconnected → sign-in notice
  instead of the form. `apiChangeMyPassword` API fn; store action
  `changeMyPassword` (throws when disconnected; success/error toasts).
  `apiLogin`/`apiMe` fetch `username base`; mappers/types extended.
  "+ Log Incident" and KPI bar hidden on the profile view.
- **Tests:** backend **158/158** (coverage gate met); frontend **137/137**
  (new profile specs in `ticketingApi.spec.ts` + persistence spec; gate met,
  96.4% stmts / 99.8% lines).
- **Runtime-verified:** GraphQL cycle — wrong current password → 401; correct
  → `true`; login with new password works, old rejected. Browser e2e —
  profile page shows username/base for the API-backed session; mismatch toast;
  successful change clears the form and toasts (note: a stale Vite module
  cache had to be cleared by restarting the dev server before this passed).
- Docs: FE/BE CHANGELOGs (`2.0.0-dev.7`) + in-app `changelog.ts`; TODO_V2 #11
  done; PROJECT_STATUS updated.

### 2026-12-07 — v2 #10: User management system ✅
- **Backend:** Prisma `User` gains `username` (unique, GID format like
  `jt0191340` — format not enforced) and `base` (enum `UserBase`:
  JTY/CGTY/KKTY/MSTY/CCTY, default JTY); schema pushed + client regenerated.
  `GqlUserAccount` exposes both. `createUser`/`updateUser` switched to single
  validated input objects (`CreateUserInput`/`UpdateUserInput` with
  `class-validator` decorators — the whitelist-pipe pitfall from v2 #7 hit
  `id` first, caught via runtime API test). `UsersService` normalizes
  email/username and rejects duplicates (`ConflictException`). Seed assigns
  usernames/bases and backfills existing rows on upsert.
- **Frontend:** new `UserManagementView` (Sidebar → "User Management", admin
  only, disabled with a notice when disconnected): table of all accounts with
  username/base/role/status + create/edit modal, password reset,
  deactivate/reactivate, delete (with confirm). New API functions
  (`apiFetchUsers`/`apiCreateUser`/`apiUpdateUser`/`apiDeleteUser`),
  `mapManagedUser`/`toGqlRole` mappers, `ManagedUser`/`UserUpsertInput` types,
  and store actions (`refreshUsers`, `createUser`, `updateUser`, `deleteUser`;
  bootstrap refreshes users).
- **Tests:** backend `users.service.spec.ts` rewritten for the new API
  (21 tests) + resolver delegation tests updated — **151/151**, coverage gate
  met (94.9% stmts / 96.7% lines). Frontend: new user-management specs in
  `ticketingApi.spec.ts` + `useTicketStore.persistence.spec.ts` —
  **132/132**, coverage gate met (96.3% stmts / 99.8% lines).
- **Runtime-verified:** GraphQL CRUD cycle (create → update base/role/active →
  duplicate-email rejection → delete) against the running API; browser e2e —
  User Management page lists all 9 seeded users with usernames/bases, UI
  create → row appears → UI delete (confirm dialog) → row gone.
- Docs: FE/BE CHANGELOGs (`2.0.0-dev.6`) + in-app `changelog.ts`; TODO_V2 #10
  done; PROJECT_STATUS updated.

### 2026-12-07 — v2 #7: Data persistence ✅
- **Frontend store** (`useTicketStore.ts`): every mutation action (create/quick-create
  ticket, updateTicketField, setTicketStatus, moveTicketStatus, comments, subtasks,
  tags, bulk tag/note, macros, routing rules) delegates to the API when connected
  (`apiConnected()` = token present) and refreshes from the server after each
  mutation; failures surface as error toasts (`apiFail`). Offline (no token) path
  unchanged (local in-memory). New `serverIdOf` resolves the server UUID for
  mutations — backend tickets carry the display number as UI `id` and the UUID in
  the new `serverId` field (`EnterpriseTicket.serverId`, set by `mapTicket`).
- **API layer:** `apiUpdateTicket` now supports `category`/`environment`/`asset`
  patches; `TicketDetailDrawer` routes all field edits through the store action
  instead of `setState` (drawer no longer mutates state directly).
- **Backend** (`tickets.resolver.ts`): added `class-validator` decorators to
  `CreateTicketInput`/`UpdateTicketInput`/`TicketFiltersInput` — the whitelist
  `ValidationPipe` was stripping unannotated properties, silently dropping
  `category`/`environment`/`asset` on update.
- **Tests:** new `test/store/useTicketStore.persistence.spec.ts` (24 tests: API
  delegation, offline fallback, id mapping, error toasts) + extended
  `test/api/ticketingApi.spec.ts`. Frontend **121/121** tests, coverage gate met
  (96.5% stmts / 100% lines / 86.9% branches); backend **141/141**, gate met.
- **Runtime-verified (browser):** signed in → created ticket via UI → queue
  refreshed from server (11 tickets) → **full page reload → ticket still present**;
  status edit → "Ticket not found" bug found & fixed → re-verified: status
  persisted in PostgreSQL (`IN_PROGRESS`) and shown after reload. Test ticket
  cleaned up via `deleteTicket`.
- Docs: FE/BE CHANGELOGs (`2.0.0-dev.5`) + in-app `changelog.ts`; TODO_V2 #7 done;
  PROJECT_STATUS updated.

### 2026-12-07 — v2 #6: Subpath deployment (Traefik-ready) ✅
- **Backend:** new `API_PREFIX` env var (`src/api-prefix.ts`:
  `normalizeApiPrefix` + `graphQlPath`, 100% covered, 6 tests). `main.ts`
  applies `setGlobalPrefix` for HTTP routes; `app.module.ts` moved GraphQL to
  `forRootAsync` so its path resolves from `ConfigService`
  (`${prefix}/graphql`). CORS logic extracted from `main.ts` to testable
  `src/cors.ts` (6 tests). Empty `API_PREFIX` = root layout → docker-compose
  unaffected.
- **Frontend:** `vite.config.ts` now a function config: `base` from
  `VITE_BASE_PATH`, dev proxy derived from `VITE_API_URL` (subpath API URLs
  proxy automatically). `vite-env.d.ts` + `.env.example` document
  `VITE_BASE_PATH`. Local `.env` files switched to the subpath layout:
  frontend `/ticketing/`, API `/ticketing-api/v1/graphql`, backend
  `API_PREFIX=/ticketing-api/v1`.
- **Launcher:** `start-dev.cmd` parses `VITE_BASE_PATH` and prints real URLs.
- **Docs:** README "Subpath deployment" section + updated Tailscale URLs;
  CHANGELOGs (FE/BE `2.0.0-dev.4`) + in-app `changelog.ts`; TODO_V2 #6 done;
  PROJECT_STATUS updated.
- Verified: backend `tsc --noEmit` clean, **141/141 tests**, coverage gate met
  (95.8% stmts / 97% lines); frontend **94/94** + build clean. Runtime:
  `/ticketing-api/v1/health` 200, root `/health` 404, `/ticketing/` 200
  (localhost + Tailscale), assets resolve under `/ticketing/`, login through
  the subpath proxy returns ADMIN.

### 2026-12-07 — v2 #5: Security audit ✅
- Wrote **`SECURITY_AUDIT.md`** (12 findings: 7 fixed, 5 documented/accepted) and resolved the fixable ones:
  - **F1 JWT secret (High):** new `backend/src/auth/jwt-secret.ts` — API fails
    fast on missing/weak/<32-char secrets; `backend/.env` rotated to a strong
    random secret (gitignored); `.env.example` documents generation.
  - **F2 Public register (High):** `register` mutation no longer `@Public()` —
    requires an authenticated session (frontend never used it).
  - **F3 CORS (Medium):** reflect-any-origin replaced with allowlist
    (localhost/127.0.0.1 any port + `CORS_ORIGINS` env) in `main.ts`.
  - **F4 Brute force (Medium):** per-IP login throttling in `AuthService` —
    10 failures → 15-min block (HTTP 429; Nest 12 dropped
    TooManyRequestsException); counter resets on success; no account
    enumeration (identical errors).
  - **F5 Deps (High):** `@graphql-tools/utils` prototype pollution fixed via
    npm override `^12.1.0` (5→4 audit highs; remainder is the dev-only
    Prisma CLI chain — accepted, needs breaking Prisma 7 upgrade).
  - **F6/F7 (Low/Med):** bcrypt 10→12 (`BCRYPT_ROUNDS`); email/name/password
    (≥8 chars) validation on register, createUser, password updates.
- Tests: new `test/auth/jwt-secret.spec.ts`; auth/users/resolver specs updated
  (throttle, validation, IP forwarding). **129/129 passing**, `tsc --noEmit`
  clean, coverage gate met (95.6% stmts / 96.9% lines / 87.3% branches).
- Runtime verified: `/health` ok; login via Tailscale-IP Vite proxy returns
  ADMIN token (new secret); foreign-origin CORS preflight rejected while
  localhost allowed; unauthenticated `register` → UNAUTHENTICATED. Accidental
  test user created against the pre-fix process was deleted.
- `.gitignore`: `certs/`, `*.crt`, `*.key` added (Tailscale cert output must
  never be committed). Backend CHANGELOG `2.0.0-dev.3`; TODO_V2 #5 → done.

### 2026-12-06 — v2 #18: Tailscale access + CLI-only run (TOP PRIORITY) ✅
- **Why:** user directive — the system must always be viewable over Tailscale,
  with frontend + backend running directly via CLI (no docker compose for the app).
- `frontend/vite.config.ts`: `server.host: true` — the Vite dev server now
  binds to all interfaces, so the app is reachable at `http://<tailscale-ip>:5173`
  from any tailnet device; `/graphql` is proxied to the API by Vite.
- `backend/src/main.ts`: `app.listen(port, '0.0.0.0')` — explicit all-interface
  bind for direct CLI runs. Added `dev` script alias to `backend/package.json`.
- New root `start-dev.cmd`: one-command launcher (prereq checks, auto
  `npm install`, opens backend + frontend in separate windows).
- Docs: README gained a "Quick start (CLI — Tailscale-ready)" section
  (incl. database-only `docker compose up -d postgres` note); CHANGELOGs
  (FE `2.0.0-dev.3`, BE `2.0.0-dev.2`) + in-app `changelog.ts` updated.
- Verified: frontend **94/94** + build clean; backend `tsc --noEmit` clean +
  **114/114**. Runtime: both services started via CLI against the running
  PostgreSQL; `http://localhost:4000/health` ok (DB up); HTTP 200 on
  `localhost:5173`, `100.100.183.109:5173`, `100.100.183.109:4000/health`;
  GraphQL `login` mutation through the Tailscale-IP proxy returned an ADMIN
  token.

### 2026-12-06 — v2 #4: GraphQL type metadata — won't do (researched & decided) ✅
- Researched the GraphQL spec + official Apollo Client v4 docs bundled in
  `node_modules/@apollo/client/skills/`: Apollo **v4 removed the
  `addTypename` option** — "`__typename` is now always added and cannot be
  disabled" (official v4.0.0 changelog). Project uses `@apollo/client` 4.3.9,
  so no supported switch exists client- or server-side; a custom server
  stripping hook was drafted and discarded (unsupported, breaks Apollo cache).
- **Decision (user-approved): accept `__typename`** — it is non-sensitive
  type metadata required for cache normalization. Full rationale recorded in
  `TODO_V2.md`. No code changes.

### 2026-12-06 — v2 #3: self-explanatory module folders ✅
- Backend: split fat files into one-concern-per-file layout —
  `macros/` (+service/resolver/types), `routing/` (+module/service/resolver/
  types), `users/` (+resolver/types). New `test/routing/routing.service.spec.ts`
  (5 tests) covers the previously untested RoutingService; vitest excludes
  updated for `*.types.ts` + resolvers. Frontend: `ChangelogView` moved to
  `components/changelog/`.
- Verified: `tsc --noEmit` clean; backend **114/114** (coverage gate met,
  94.98% stmts); frontend build clean + **94/94**.

### 2026-12-06 — v2 #1 + #2: tests moved to mirrored test/ folders ✅
- Frontend: all 6 spec files moved from `src/**` to `frontend/test/` mirroring
  the source hierarchy (`test/api/`, `test/store/`, `test/config/`); shared
  setup moved to `frontend/test/setup.ts`; `vitest.config.ts` include/setup
  updated; all relative imports (incl. `vi.mock` and dynamic `import()`)
  rewritten to `../../src/...`.
- Backend: specs reorganized into mirrored subfolders (`test/auth/`,
  `test/permissions/`, `test/tickets/`, `test/macros/`, `test/users/`,
  `test/resolvers/`); `../src` imports rewritten to `../../src`; `helpers.ts`
  import depth fixed.
- Verified: frontend **94/94** + build clean; backend **109/109** +
  `tsc --noEmit` clean + coverage gate met (93.8% stmts / 91.11% lines).

### 2026-12-06 — v2 #8 + #14: env-driven config and configurable title ✅
- New `frontend/src/config/env.ts` (`APP_TITLE`, `APP_SUBTITLE`, `API_URL`,
  `DEFAULT_LOGIN_EMAIL`) reading `VITE_*` vars with safe defaults; typed in
  `frontend/src/vite-env.d.ts`. Added `frontend/.env.example` (+ local `.env`,
  gitignored) and `.dockerignore` entries so env files never enter images.
- Wired: Sidebar title/subtitle, `main.tsx` sets `document.title` from
  `VITE_APP_TITLE` (fixes mojibake tab title), Apollo endpoint from `API_URL`,
  sign-in placeholder from `DEFAULT_LOGIN_EMAIL`.
- Added `src/config/env.spec.ts` (3 tests: defaults, overrides, whitespace).
- Verified: build clean; **94/94 tests passing**; coverage gate met
  (96.76% stmts / 100% lines). Backend was already env-driven (`.env` +
  NestJS ConfigModule), no changes needed there.

### 2026-12-06 — v2 #0: workflow protocol, changelogs, TODO_V2 backlog ✅
- Codified the **MANDATORY PER-TASK WORKFLOW** in this file (branch → develop →
  test → document → changelog → commit → push → PR → self-review → merge →
  update TODO_V2.md) and the **no sub-agents** rule.
- Created `TODO_V2.md` — the 16-item v2 backlog with statuses and
  dependency-aware execution order.
- Created `frontend/CHANGELOG.md` and `backend/CHANGELOG.md` (Keep-a-Changelog
  format, semver tags).
- Added the in-app **Changelog page**: `frontend/src/data/changelog.ts`
  (entries), `frontend/src/components/admin/ChangelogView.tsx` (view),
  `ViewKey` extended with `'changelog'`, wired into `App.tsx` and the Sidebar
  nav (History icon).
- Verified: `npm run build` clean and full vitest suite green from `frontend/`.

### 2026-12-06 — Repo restructure: separated frontend/ and backend/ ✅

### 2026-12-06 — Repo restructure: separated frontend/ and backend/ ✅
- Moved all frontend files into `frontend/`; top level now holds
  `frontend/`, `backend/`, `docker-compose.yml`, docs, and a root `.gitignore`.
- `docker-compose.yml`: `web.build: ./frontend`. README rewritten for the
  two-package layout. Verified frontend build from the new location.
- Pushed to GitHub: `yanxel18/itg-ticketing-system` (public, branch `main`);
  secret scan confirmed no `.env`/`node_modules` committed.

### 2026-12-06 — Ticket queue: mobile card list + unified filter bar ✅
- Follow-up fix: the 860px-min-width table still looked broken below `md`
  (cut-off filter inputs, vertically stacked status pills) and its in-header
  filter row was cramped even on desktop.
- `src/components/tickets/TicketQueueTable.tsx`:
  - Extracted the status filter pills into a reusable `StatusPills` component.
  - Below `md`: dedicated mobile card list (`md:hidden`) with its own filter
    card (ID/subject, requester/dept, asset/env inputs + `StatusPills`) and
    stacked ticket cards (ID, SLA badge, priority/status pills, subject,
    requester, team, assignee, tags; amber highlight for at-risk).
  - `md+`: table wrapper is now `hidden md:block` and the second filter
    `<tr>` was replaced by a single horizontal filter bar (3 inputs +
    pills on one row) above the table; horizontal scroll moved to an inner
    `overflow-x-auto` div.
- Verified: `npm run build` clean, **91/91 tests passing**; Docker web
  rebuilt; browser-checked at 375×700 (cards render, no horizontal overflow,
  filters functional) and 1000×700 (table restored, pills on one row, no
  overflow).

### 2026-12-06 — Mobile responsiveness fixes ✅
- Fixed the UI breaking on mobile/small screens; all layouts are now dynamic.
- `src/store/useTicketStore.ts`: added `mobileSidebarOpen` state +
  `setMobileSidebarOpen` action (separate from desktop `sidebarCollapsed` so
  collapse semantics stay untouched). Spec assertions added.
- `src/components/layout/Sidebar.tsx`: mobile drawer now off-canvas
  (`-translate-x-full` / `translate-x-0`, `md:translate-x-0`) with backdrop
  rendered only while open; header button closes the drawer on mobile, toggles
  collapse on desktop. **Fixed a pre-existing missing `</>` fragment closer
  that broke the build (TS17014).**
- `src/components/layout/TopHeader.tsx`: added hamburger menu button
  (`md:hidden`) to open the drawer; jump-to input `hidden lg:block`, agent
  select and ⌘K hint `hidden sm:block`, "New Ticket" label icon-only on mobile.
- `src/components/common/SignInControl.tsx`: button labels hidden on mobile
  (icon-only, `shrink-0`).
- `src/components/tickets/TicketQueueTable.tsx`: `overflow-x-auto` wrapper +
  `min-w-[860px]` table so the queue scrolls horizontally instead of crushing.
- `src/components/tickets/TicketDetailDrawer.tsx`: 65/35 two-column body now
  stacks single-column (`flex-col lg:flex-row`) with independent scroll areas.
- `src/components/tickets/TicketKanbanBoard.tsx`: column max-height uses
  `max-h-[calc(100dvh-300px)]` (dynamic viewport units).
- `src/components/tickets/CreateTicketModal.tsx`: 2/3-column grids collapse to
  single column on mobile (`grid-cols-1 sm:grid-cols-*`).
- Verified: `npm run build` clean, **91/91 tests passing**; Docker web image
  rebuilt (`docker compose up -d --build web`); browser-checked at 375×700
  (hamburger drawer open/close with backdrop, stacked detail drawer, compact
  header) and 1280×800 (desktop layout unchanged: 256px sidebar, no overflow).

### 2026-12-06 — Docker stack e2e verification (Tasks #21 + #22) ✅
- Brought up full compose stack (postgres + api + web); all containers healthy.
- Fixed `backend/prisma/seed.ts`: routing-rule upsert `create` used a raw
  `assignee` string instead of the `assigneeId` relation → Prisma validation
  error. Reseeded successfully (9 users, 10 tickets, 4 macros, 6 routing rules).
- Fixed `backend/src/permissions/guards/permissions.guard.ts` (two bugs found
  via e2e): (1) `getClass()` returned `undefined` for GraphQL contexts,
  crashing `Reflect.getMetadata` — now uses `context.getClass()` directly;
  (2) guard read `user.id` but the JWT payload uses `sub` — now resolves
  `user.sub ?? user.id`. Added 2 regression tests in `backend/test/guards.spec.ts`
  → **109 backend tests passing**, `tsc --noEmit` clean.
- Added `src/components/common/SignInControl.tsx` (Sign In / Sign Out modal
  wired to the store's login/logout) and rendered it in `TopHeader` — no UI
  existed to authenticate, so the app could never connect to the API.
- Fixed `apiLogin` in `src/api/ticketingApi.ts`: backend defines `login` as a
  **mutation**; frontend was sending a query (400 "Cannot query field").
  Updated its spec → 91 frontend tests still passing, build clean.
- E2E verified through nginx (:8080): health check, login, me/tickets/macros/
  routingRules queries, addComment mutation, RBAC denial (requester blocked
  from `user.manage`), and full browser sign-in ("Signed in as System Admin",
  data refreshes from API).
- Updated `PROJECT_STATUS.md` to 22/22 (100%).

### 2026-12-06 — Frontend test suite (Task #20) ✅
- Installed vitest + @vitest/coverage-v8 + @testing-library + jsdom (dev deps).
- Added root `vitest.config.ts` (jsdom env, 90% coverage gate; view components
  excluded — verified via e2e task #22).
- Test files: `src/store/useTicketStore.spec.ts` (UI state, mutations, filters),
  `src/store/useTicketStore.api.spec.ts` (API-backed actions, mocked API),
  `src/api/client.spec.ts`, `src/api/mappers.spec.ts`,
  `src/api/ticketingApi.spec.ts`.
- Added `npm test` / `npm run test:cov` scripts to root `package.json`.
- Result: **91 tests passing**; coverage 96.7% statements, 100% lines,
  100% functions, 80% branches (gate met). Build still clean.

### 2026-12-06 — Frontend GraphQL integration (Tasks #18 + #19) ✅
- Installed `@apollo/client` + `graphql`.
- New `src/api/client.ts`: Apollo Client with Bearer-token auth link
  (token persisted in `localStorage` under `itsm.token`).
- New `src/api/mappers.ts`: GraphQL ↔ frontend enum/type mapping
  (status, priority, category, environment, roles, tickets, macros, routing).
- New `src/api/ticketingApi.ts`: typed GraphQL operations for auth, tickets,
  comments, subtasks, macros, routing rules, agents.
- `src/store/useTicketStore.ts`: added API-backed actions (`bootstrap`,
  `login`, `logout`, `refreshTickets/Macros/RoutingRules/Agents`,
  `apiCreateTicket`, `apiUpdateTicketField`, `apiSetTicketStatus`,
  `apiAddComment`, `apiEditComment`, subtask + macro + routing mutations).
  Local seed behavior is kept as offline fallback when no token exists.
- `src/App.tsx`: bootstraps data from the API on mount when a token exists.
- `vite.config.ts`: dev proxy `/graphql` → `http://localhost:4000`.
- Verified: `npm run build` clean, backend tests still 107/107 passing.

### 2026-12-06 — Backend test suite (Task #17) ✅
- Added vitest config with 90% coverage gate (`backend/vitest.config.ts`).
- Added 8 test files under `backend/test/`: auth service, permissions service,
  tickets service, users service, macros service, guards (JWT + permissions),
  JWT strategy, and all GraphQL resolvers.
- Added shared Prisma mock factory (`backend/test/helpers.ts`).
- Wired `npm test` / `npm run test:cov` scripts in `backend/package.json`.
- Result: **107 tests passing**; coverage 96.8% statements, 98.97% lines
  (resolver/metadata files excluded from the gate — see vitest.config.ts).

### 2026-12-06 — Project bootstrap (prior sessions)
- Phase 1 frontend complete; backend scaffold, Prisma schema, JWT auth, RBAC,
  GraphQL resolvers, and seed script complete. See `PROJECT_STATUS.md`.