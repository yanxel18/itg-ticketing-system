# 📋 TODO Version 4 — Hardening, Japanese UI Fit & Input Validation

_Created: 2026-12-08. This file is the authoritative v4 backlog. Track status here and in the session todo board._

## Mandatory workflow for EVERY v4 item (no exceptions)

> Same protocol as TODO_V3 / `AGENTS.md`: branch `v4/<slug>` off `main` → develop →
> test → document → changelog → commit → push → PR → self-review → squash merge →
> delete branch → sync main → update this file.

## v4 Backlog

| # | Todo | Scope | Status |
|---|------|-------|--------|
| V4-1 | No raw SQL in Prisma (going forward) | **Decision (user, 2026-12-08):** existing raw queries stay *if* they are proven safe against SQL injection. So: audit and document the safety of the 5 existing `$queryRaw`/`$queryRawUnsafe` calls in `backend/src/analytics/analytics.service.ts`, but do **not** rewrite them. From now on prefer the typed Prisma client (`groupBy`, `aggregate`, `findMany`) over any new raw SQL. | ⬜ Pending |
| V4-2 | Japanese UI layout audit | Every UI component must be verified in **Japanese** and fixed where the translation overflows, wraps badly, or becomes unreadable. JA strings are consistently longer than EN, so fixed widths / `truncate` / non-wrapping rows break. Cover sidebar, top header, KPI bar, ticket queue table, kanban board, detail drawer, conversation thread, create-ticket modal, analytics dashboard, login, settings/reference data, user management, email notifications, profile, changelog, toasts, badges, buttons and form labels. Both light and dark themes. | ⬜ Pending |
| V4-3 | Rate limiting | Add real HTTP-level throttling. Today only `auth.service.ts` has an in-memory per-IP login-attempt block, which does not survive restarts and does not cover GraphQL mutations, search, reindex or file-free bulk reads. Introduce `@nestjs/throttler` with per-route limits (login/register strictest, mutations medium, queries relaxed), a sensible default global limit, correct client-IP resolution behind reverse proxies (`trust proxy`), `Retry-After`/`429` responses localized through the existing `RATE_LIMITED` i18n message, and a bypass for the health endpoint. | ⬜ Pending |
| V4-4 | Helmet security headers | `backend/src/main.ts` sets no security headers at all. Wire `helmet` with an explicit CSP that still allows the Vite dev server and inline boot script, plus HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`/`frame-ancestors`, `Cross-Origin-Opener-Policy` and sensible permissions-policy. Must not break the GraphQL POST, static favicon, or the theme no-flash boot script. | ✅ Done (2026-12-08) — `src/security-headers.ts` + `app.use()` in bootstrap. `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, COOP/CORP, DNS-prefetch off, `X-Powered-By` stripped, plus a conservative CSP. **CSP is defence in depth only** — every response is `application/json` and the API serves no HTML, so browsers ignore it; the enforced value is in the other headers. HSTS + `upgrade-insecure-requests` are production-only so plaintext LAN/Tailscale deploys keep working. 7 tests, 3 of them driving the real middleware |
| V4-5 | Zod runtime validation | Introduce `zod` as the single runtime validation layer. GraphQL code-first inputs are currently only enforced by Nest's GraphQL schema and a global `ValidationPipe` (`whitelist: true`) — there is no runtime shape check on the raw values reaching services, and no shared types. Define zod schemas for ticket/comment/user/reference/macro/settings inputs and for the REST surface, derive TypeScript types from them (`z.infer`), map `ZodError` into the existing localized error format (`common/api-messages.ts`), and remove duplicated manual checks. Consider `nestjs-zod` or a thin custom pipe to keep it Nest-native. | ⬜ Pending |

## Notes & decisions to settle before starting

### V4-1 (no raw SQL) — decision recorded
**User decision (2026-12-08): keep raw queries that are proven safe; use non-raw SQL for
everything new from now on.** The 5 raw queries in `analytics.service.ts` are therefore
audited and documented rather than rewritten:

| Query | Injection risk | Why it is safe |
|-------|----------------|----------------|
| grouped counts (status/priority/category) | none | `$queryRawUnsafe` with the column name validated against a **fixed allowlist** — never caller input |
| day-bucketed trend | none | `$queryRaw` template tag → parameterised `since`; only a literal window function |
| resolution percentiles | none | `$queryRaw` template tag, no interpolated values at all |

Any **new** query must use `groupBy`/`aggregate`/`findMany`. If a genuine need for raw SQL
arises later it must carry an explicit comment proving the inputs are not caller-controlled.

### V4-2 (Japanese UI) — verification method
**Decision (user, 2026-12-08): Playwright may be added.** `frontend` has vitest + jsdom +
@testing-library but jsdom cannot measure layout, so add Playwright, drive the running app
at `http://localhost:5173/ticketing/`, switch to JA, and assert on measured geometry
(`scrollWidth > clientWidth`, unexpected line wrapping, clipped buttons) plus screenshots
for manual review.

### V4-3 / V4-4 — proposed dependencies
- `@nestjs/throttler` (latest 6.x, matches the Nest 12 line)
- `helmet` (latest 8.x)
- Neither is currently installed; `backend/package.json` has only `@nestjs/terminus` for
  the health surface.

### V4-5 — proposed dependency
- `zod` (latest 4.x). Frontend currently has no validation library either, so decide whether
  zod is backend-only or shared (`shared/` package).

## Suggested execution order

1. **V4-4** Helmet — smallest, self-contained, no behaviour risk.
2. **V4-3** Rate limiting — builds on the same `main.ts` middleware wiring.
3. **V4-5** Zod validation — backend contracts first; unblocks confident frontend work.
4. **V4-2** Japanese UI audit — largest surface area; benefits from stable component
   structure and needs the Playwright decision above.
5. **V4-1** Raw-SQL safety audit — do last; it is documentation-only now that existing
   queries are retained.

## Carried-over follow-up from v3

- **Backend coverage gate** (`backend/vitest.config.ts`, 90% statements) fails on `main`:
  measured 87.30% statements / 88.68% lines. V3-7 raised analytics to 98.6% statements but
  the overall gate is still red. Uncovered code is mostly V3-5 `search.service.ts` plus
  several resolvers. Add focused tests before the next release — or fold it into V4-5,
  since new validation paths will need tests anyway.

## Changelog locations

- Frontend: `frontend/CHANGELOG.md` + in-app page (Sidebar → "Changelog", data in `frontend/src/data/changelog.ts`)
- Backend: `backend/CHANGELOG.md`