# 📋 Project Status — Enterprise ITSM Ticketing System

**Overall progress: 22 / 22 tasks done = 100%** (Phase 1–2 complete)

**➡️ Version 2 in progress — see [TODO_V2.md](./TODO_V2.md) for the v2 backlog and the mandatory per-item workflow (test → document → changelog → branch → PR → self-review → merge).**

**⭐ v2 #18 — Tailscale access + CLI-only run: DONE (2026-12-06).** The app runs without docker compose via `start-dev.cmd` (repo root) or `npm run dev` in `backend/` + `frontend/`. Reachable from any tailnet device at `http://<tailscale-ip>:5173` (Vite binds all interfaces; API binds `0.0.0.0:4000`; Vite proxies `/graphql`). Database: PostgreSQL on `localhost:5432` (`docker compose up -d postgres` provides only the DB). Verified at runtime: health ok, HTTP 200 via Tailscale IP, GraphQL login returns ADMIN token through the proxy.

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

**✅ Version 4 complete (5/5) — see [TODO_V4.md](./TODO_V4.md) for the v4 backlog.** V4-1 raw-SQL audit ✅, V4-2 Japanese UI audit ✅, V4-3 rate limiting ✅, V4-4 helmet ✅, V4-5 zod validation ✅. Open work remaining: `TODO_V2.md` #13 (skeleton loaders) and #17 (Docusaurus docs site).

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