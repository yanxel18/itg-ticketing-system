# 📋 TODO Version 4 — Hardening, Japanese UI Fit & Input Validation

_Created: 2026-12-08. This file is the authoritative v4 backlog. Track status here and in the session todo board._

## Mandatory workflow for EVERY v4 item (no exceptions)

> Same protocol as TODO_V3 / `AGENTS.md`: branch `v4/<slug>` off `main` → develop →
> test → document → changelog → commit → push → PR → self-review → squash merge →
> delete branch → sync main → update this file.

## v4 Backlog

| # | Todo | Scope | Status |
|---|------|-------|--------|
| V4-1 | No raw SQL in Prisma (going forward) | **Decision (user, 2026-12-08):** existing raw queries stay *if* they are proven safe against SQL injection. So: audit and document the safety of the 5 existing `$queryRaw`/`$queryRawUnsafe` calls in `backend/src/analytics/analytics.service.ts`, but do **not** rewrite them. From now on prefer the typed Prisma client (`groupBy`, `aggregate`, `findMany`) over any new raw SQL. | ✅ Done (2026-12-09) — audited all 5 call sites (a repo-wide search for `queryRaw`/`executeRaw`/`Prisma.raw` found no others, all in `analytics.service.ts`). Documented per-query in the table above and corrected this file's earlier claim of a "fixed allowlist": the grouped-count safety is a **compile-time** guard (private method + literal union), not a runtime one. Added three tests in `test/analytics/analytics.service.spec.ts` that capture the emitted SQL and assert no caller-controlled text reaches it; confirmed both guards fail by temporarily injecting a value. Backend 277/277 (3 new tests). No query rewritten, per the decision. |
| V4-2 | Japanese UI layout audit | Every UI component must be verified in **Japanese** and fixed where the translation overflows, wraps badly, or becomes unreadable. JA strings are consistently longer than EN, so fixed widths / `truncate` / non-wrapping rows break. Cover sidebar, top header, KPI bar, ticket queue table, kanban board, detail drawer, conversation thread, create-ticket modal, analytics dashboard, login, settings/reference data, user management, email notifications, profile, changelog, toasts, badges, buttons and form labels. Both light and dark themes. | ✅ Done (2026-12-09) — `frontend/e2e/japanese-layout.spec.ts` + `playwright.config.ts` (Playwright added as a devDependency, `npm run test:e2e`). Drives the real app at 1440×900 / `ja-JP` and measures geometry, since jsdom cannot: 19 tests covering the login screen, the persistent chrome, all 11 nav screens, 4 screens under the **dark** theme, and the ticket table. Screenshots land in `frontend/test-results/` for manual review. **Two real defects found and fixed:** (1) `index.html` ships `lang="en"` and only `setLanguage()` ever updated it, so a *stored* JA preference left the document claiming English — assistive tech would read Japanese with an English voice; `src/i18n/index.ts` now mirrors the resolved language at init and on `languageChanged`. (2) A routing-rule category on the macros screen (`"Infrastructure & Cloud"`, 121px in a 110px box) was `truncate`d with no tooltip and no in-place edit, so it was unreadable; now `break-words`. **Scoped to app chrome, not record data** — see the decision note below for why the first two drafts were wrong. Backend untouched; frontend vitest still 193/193. |
| V4-3 | Rate limiting | Add real HTTP-level throttling. Today only `auth.service.ts` has an in-memory per-IP login-attempt block, which does not survive restarts and does not cover GraphQL mutations, search, reindex or file-free bulk reads. Introduce `@nestjs/throttler` with per-route limits (login/register strictest, mutations medium, queries relaxed), a sensible default global limit, correct client-IP resolution behind reverse proxies (`trust proxy`), `Retry-After`/`429` responses localized through the existing `RATE_LIMITED` i18n message, and a bypass for the health endpoint. | ✅ Done (2026-12-08) — `common/rate-limit.module.ts` + `common/graphql-throttler.guard.ts` + `common/skip-rate-limit.decorator.ts` + `src/trust-proxy.ts`. Global default 600/min per client, `AUTH_LIMIT` 10/min on `login`, `MUTATION_LIMIT` 240/min on `reindexSearch` (the only mutation that scans every table and pushes to ES), `@SkipRateLimit()` on health. Tracker reads the left-most `req.ips` entry (falling back to `X-Forwarded-For`) so clients behind a proxy get separate buckets. 429 + localized message verified live in EN and JA. **Two documented deviations:** the stock `X-RateLimit-*` headers are disabled because `@nestjs/apollo` never exposes the Express response to a GraphQL context, and the 429 is reported in the GraphQL payload (`extensions.status`) rather than as the HTTP status because Apollo resets an executed operation's status to 200. 12 new tests drive the real guard through `canActivate` |
| V4-4 | Helmet security headers | `backend/src/main.ts` sets no security headers at all. Wire `helmet` with an explicit CSP that still allows the Vite dev server and inline boot script, plus HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`/`frame-ancestors`, `Cross-Origin-Opener-Policy` and sensible permissions-policy. Must not break the GraphQL POST, static favicon, or the theme no-flash boot script. | ✅ Done (2026-12-08) — `src/security-headers.ts` + `app.use()` in bootstrap. `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, COOP/CORP, DNS-prefetch off, `X-Powered-By` stripped, plus a conservative CSP. **CSP is defence in depth only** — every response is `application/json` and the API serves no HTML, so browsers ignore it; the enforced value is in the other headers. HSTS + `upgrade-insecure-requests` are production-only so plaintext LAN/Tailscale deploys keep working. 7 tests, 3 of them driving the real middleware |
| V4-5 | Zod runtime validation | Introduce `zod` as the single runtime validation layer. GraphQL code-first inputs are currently only enforced by Nest's GraphQL schema and a global `ValidationPipe` (`whitelist: true`) — there is no runtime shape check on the raw values reaching services, and no shared types. Define zod schemas for ticket/comment/user/reference/macro/settings inputs and for the REST surface, derive TypeScript types from them (`z.infer`), map `ZodError` into the existing localized error format (`common/api-messages.ts`), and remove duplicated manual checks. Consider `nestjs-zod` or a thin custom pipe to keep it Nest-native. | ✅ Done (2026-12-09) — `backend/src/common/schemas.ts` (zod 4.6.7) + `test/common/schemas.spec.ts`. Covers the identity rules that actually had duplicated definitions: `email` (the regex was declared twice), `password` (an 8-char floor existed in both `assertStrongPassword` and an inline check in `register`), `name` (a bare `length` comparison), plus the composed `registerSchema`/`createUserSchema`. Failures map to the existing `ApiErrorCode` catalog so clients get the same localized message. `EMAIL_RE` deleted from `auth.service.ts`, and `parseField` replaces the two hand-rolled checks in `users.service.ts`. Scoped narrower than the original ticket on purpose: ticket/comment/macro/reference inputs already have `class-validator` DTOs enforced by the global `ValidationPipe`, and adding zod on top would be a second validator rather than a single one. 15 new tests, including ones that pin `ROLES`/`USER_BASES` against `prisma/schema.prisma` and derive the `ApiErrorCode` whitelist from the catalog so neither can silently drift. |

## Notes & decisions to settle before starting

### V4-1 (no raw SQL) — decision recorded
**User decision (2026-12-08): keep raw queries that are proven safe; use non-raw SQL for
everything new from now on.** The 5 raw queries in `analytics.service.ts` are therefore
audited and documented rather than rewritten:

All 5 call sites are in `backend/src/analytics/analytics.service.ts` — a repo-wide search for
`queryRaw`/`executeRaw`/`Prisma.raw` found no others.

| # | Call site | Method | Interpolation | Why it is safe |
|---|-----------|--------|---------------|----------------|
| 1–3 | `groupCount('status'\|'priority'\|'category')` | `$queryRawUnsafe` | `"${column}"` in an **identifier** position | Method is `private`; the argument is the literal union `'status' \| 'priority' \| 'category'`; all three call sites pass string literals. No resolver value can reach it. |
| 4 | per-agent open/done workload | `$queryRaw` (tagged) | none | Pure literal SQL; no interpolated values at all. |
| 5 | SLA met/breached split | `$queryRaw` (tagged) | none | Pure literal SQL. |
| 6 | day-bucketed created-vs-resolved trend | `$queryRaw` (tagged) | `${since}` ×2 | Bound as a **parameter**, not spliced into the string. |
| 7 | resolution percentiles | `$queryRaw` (tagged) | none | Literal window functions only. |

**Correction to the earlier note in this file:** the grouped-count query was described as using
"a fixed allowlist". There is no runtime allowlist — the guarantee is the TypeScript union plus
`private`, i.e. a **compile-time** guard. That distinction matters: an `as any` at a call site
would defeat it silently, so the union must stay narrow.

**The audit is pinned by tests, not just prose.** Three tests in
`test/analytics/analytics.service.spec.ts` capture the SQL each call actually emits and assert
(a) the only quoted identifiers are the three enum columns, (b) the trend's `since` values arrive
as tagged-template placeholders rather than spliced text, and (c) the remaining tagged queries
(workload, SLA, percentiles) contain no interpolation at all. Both guards were verified to have
teeth by temporarily injecting a value — each failed as expected, then passed again on revert.

Any **new** query must use `groupBy`/`aggregate`/`findMany`. If a genuine need for raw SQL
arises later it must carry an explicit comment proving the inputs are not caller-controlled, and
an interpolation test covering the new shape.

### V4-2 (Japanese UI) — verification method
**Decision (user, 2026-12-08): Playwright may be added.** `frontend` has vitest + jsdom +
@testing-library but jsdom cannot measure layout, so add Playwright, drive the running app
at `http://localhost:5173/ticketing/`, switch to JA, and assert on measured geometry
(`scrollWidth > clientWidth`, unexpected line wrapping, clipped buttons) plus screenshots
for manual review.

**Outcome (2026-12-09) — what the audit actually measures.** The obvious implementation was
wrong twice, and both failures are recorded in the spec's header comment so they are not repeated:

1. Flagging *every* overflowing element produced a wall of false positives — seeded English
  ticket titles, which are `truncate`d deliberately.
2. Excluding only elements carrying a `title` still flagged every truncated ticket
  *description*, because the table truncates those without a tooltip.

Both are **record data**, and truncating a long title in a table column is correct behaviour in
any language. So the audit is scoped to **app-authored chrome** (sidebar, header, labels,
buttons) via `RECORD_SELECTORS`, and a clipped value only counts as a defect when the user has
no recovery path — no `title` and no way to reveal or edit it.

**Every guard is verified to fail.** A `scrollWidth` audit that silently stops matching anything
still passes, so each check is paired with an assertion that the region is populated, and the
fixes were confirmed by reverting them: the macros test fails on the original `truncate`, and the
dark-theme tests fail when `ThemeToggle` is hidden. The dark-theme tests drive the real
radiogroup (via its Japanese label `テーマ` / `ダーク`) rather than writing `localStorage` and
reloading — a reload re-runs the store init, which restores the light preference baked into the
persisted session state, so that version quietly re-checked the light layout and reported green.

Signs in **once** for the whole file (`test.describe.configure({ mode: 'serial' })` plus a
persisted `storageState`): signing in per test tripped the login throttle added in V4-3, and
later tests then failed on a stuck login screen rather than on anything layout-related. Runtime
went from 1.4m with failures to ~39s. `frontend/e2e/.auth/` and `test-results/` are gitignored —
the former holds a live access token.

### V4-3 / V4-4 — dependencies (both installed)
- `@nestjs/throttler` 6.8.0 — supports the Nest 12 line.
- `helmet` 8.3.0.
- `backend/package.json` previously had only `@nestjs/terminus` for the health surface.

### V4-3 — what the throttler's defaults could not do here
Discovered while implementing, and worth recording because it is not obvious
from the `@nestjs/throttler` docs:

- **There is no response object in a GraphQL context.** `@nestjs/apollo` builds
  the context via `wrapContextResolver()`, which copies only `req`
  (`{ req: contextOrRequest.req ?? contextOrRequest }`). The base
  `ThrottlerGuard.setResponseHeader(res, ...)` therefore dereferences
  `undefined`, and *every* request failed inside the guard with
  `TypeError: Cannot read properties of undefined (reading 'header')` —
  swallowed by the exception handler, so the API kept answering 200 and nothing
  was ever throttled. Fixed by overriding `getRequestResponse()` for the
  GraphQL case and setting `setHeaders: false`.
- **A thrown 429 cannot become the HTTP status.** Apollo's
  `preserveHttpStatusForExecutionErrors` plugin (on by default) resets the
  status to 200 for any executed operation carrying a `data` key. A throttled
  request is a valid operation, so the throttle is signalled in the payload
  (`extensions.status: 429`) — which is also how every other API error here
  already reaches the browser, so the frontend needed no change.
- **`RATE_LIMITED` was the wrong message.** Its copy is about *failed logins*;
  reusing it for general throttling would tell a client that flooded the API
  that it had mistyped its password. Added a separate `RATE_LIMITED_REQUESTS`
  entry instead, keeping the original for `auth.service.ts`.

### V4-5 — dependency and scope (settled)
- `zod` **4.6.7**, backend-only. No frontend validation library was added: the
  frontend already validates against the GraphQL schema, and a second layer
  client-side would duplicate the server's rules rather than share them.
- **Scope was narrowed deliberately.** The original ticket asked for schemas
  across ticket/comment/user/reference/macro/settings. Those inputs already have
  `class-validator` DTOs enforced by the global `ValidationPipe`
  (`whitelist: true`) — and the codebase has two comments recording that a
  naive second validator would strip properties lacking metadata. zod was
  therefore applied where there was genuine duplication to remove: the identity
  rules that were hand-rolled and had **already drifted** (`register` rejected a
  bad email as `EMAIL_REQUIRED` while `createUser` used `EMAIL_INVALID` for the
  identical input).
- **`assertStrongPassword` was kept** as the single source for password policy
  rather than being folded into zod, so `updateUser` (which accepts a partial
  patch) and `createUser` cannot disagree about the minimum.
- **The DTO runs first, so zod is the backstop rather than the first line.**
  Verified at runtime: every `createUser`/`updateUser` rejection is raised by
  Nest's global `ValidationPipe` (`validation.pipe.js:210`), before the service
  is entered. A *padded email* is also rejected by `@IsEmail()` there (`name`
  padding passes through). So `emailSchema`'s trim/lowercase is a guarantee for
  callers that bypass the DTO, not something a padded GraphQL client observes.
  Documented so nobody "fixes" it by loosening the DTO.
- **Pre-existing bug found while verifying (NOT fixed here, out of scope):**
  the global `ValidationPipe` has no `exceptionFactory`, so DTO violations
  return the untranslated string `Bad Request Exception` instead of a localized
  message — including under `accept-language: ja`. The zod path localizes
  correctly; the DTO path does not. Same gap applies to every other resolver
  using a `class-validator` DTO. Worth its own ticket.
- **Self-review removed dead code from this PR.** `loginSchema`,
  `changePasswordSchema` and three `z.infer` type aliases were written and then
  wired to nothing; `createUserSchema` additionally declared `base`/`role`
  enums the service never read (the DTO's `@IsIn` already constrains them). All
  removed — a schema that validates fields nobody checks is a false claim, not
  a safety net. `USER_BASES` was also declared twice (resolver + schemas); the
  resolver now imports the shared list that the test pins to Prisma.
- **Gotcha found by the existing tests:** zod's `.parse()` throws a raw
  `ZodError`, not the localized `BadRequestException` callers expect. Four
  pre-existing `users.service` tests failed on it. Use `parseInput`/`parseField`,
  which route failures through `throwZodError`.

## Suggested execution order

1. ~~**V4-4** Helmet~~ — done (PR #21).
2. ~~**V4-3** Rate limiting~~ — done.
3. ~~**V4-5** Zod validation~~ — done (scoped to the identity inputs with real duplication).
4. ~~**V4-2** Japanese UI audit~~ — done. Largest surface area, and it found two real
   defects (the `lang` attribute and the macros truncation).
5. ~~**V4-1** Raw-SQL safety audit~~ — done; documentation-only now that existing
   queries are retained.

**All five v4 items are complete.**

## Carried-over follow-up from v3

- **Backend coverage gate** (`backend/vitest.config.ts`, 90% statements) fails on `main`:
  measured 87.30% statements / 88.68% lines. V3-7 raised analytics to 98.6% statements but
  the overall gate is still red. Uncovered code is mostly V3-5 `search.service.ts` plus
  several resolvers. Add focused tests before the next release — or fold it into V4-5,
  since new validation paths will need tests anyway.

## Changelog locations

- Frontend: `frontend/CHANGELOG.md` + in-app page (Sidebar → "Changelog", data in `frontend/src/data/changelog.ts`)
- Backend: `backend/CHANGELOG.md`