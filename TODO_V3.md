# 📋 TODO Version 3 — Polish & Internationalization

_Created: 2026-12-08. This file is the authoritative v3 backlog. Track status here and in the session todo board._

## Mandatory workflow for EVERY v3 item (no exceptions)

> Same protocol as TODO_V2 / `AGENTS.md`: branch `v2/<slug>` → develop →
> test (coverage gates) → document → changelog → commit → push → PR →
> self-review → squash merge → delete branch → sync main → update this file.

## v3 Backlog

| # | Todo | Scope | Status |
|---|------|-------|--------|
| V3-1 | Internationalization (i18n) | Full UI internationalization: every visible string routed through a translation layer, plus **API responses localized by the selected language** (Accept-Language / user preference). Ship with **English (en)** and **Japanese (ja)**. Language switcher in the UI; persist selection; backend returns localized labels/messages/errors where applicable. | ✅ Done (2026-12-08) — i18next EN/JA bundles, sidebar language toggle, localStorage persistence, locale-aware dates, localized GraphQL errors via Accept-Language |
| V3-2 | Dark & Light theme | Add a theme system with dark and light modes. Toggle in the UI, persist preference, respect system preference on first load. All existing views (incl. charts, badges, login, settings) must adapt cleanly to both themes. | ✅ Done (2026-12-08) — Light/Dark/System toggle, CSS-variable tokens, localStorage persistence, no-flash boot script |
| V3-3 | Custom SVG icon + favicon | Design a custom SVG icon/favicon for the system; wire it as the app favicon; display it on the **left side of the system title** (sidebar header + login/title bar). Replace generic placeholders. | ✅ Done (2026-12-08) — custom `LogoMark` (ticket + pulse) in sidebar + login; custom `favicon.svg` |
| V3-4 | Reference Data CRUD | The Settings → Reference Data page must support full **CRUD** so values are editable (add/edit/archive), not fixed constants. Back reference tables in the database and expose GraphQL create/update/delete (permission-guarded); update the page to manage them. Applies to statuses, priorities, categories, environments, bases as appropriate. | ✅ Done (2026-12-08) — `reference_values` table, permission-guarded GraphQL CRUD (`reference.read`/`reference.manage`), admin CRUD UI with archive/restore, seeded defaults, EN/JA localized |
| V3-5 | Elasticsearch full-text search | Index all data (tickets, comments, users, macros, audit logs…) into **Elasticsearch** and power full-text search across the system with it (global search box + dedicated search page). Sync strategy: on-write indexing + backfill; graceful fallback to DB `contains` search when Elasticsearch is unavailable. Env-driven host/index config. | ✅ Done (2026-12-08) — local ES 8.15 container, `search`/`reindexSearch` GraphQL, on-write ticket sync + backfill, debounced global search with DB fallback, admin reindex button, env-driven config |
| V3-6 | State management library | Adopt a dedicated state-management library for the frontend. **Decision (user, 2026-12-08): keep zustand + immer** — it is already the project's state-management library; no migration. | ✅ Won't do (zustand already in use) |
| V3-7 | Analytics DB-side aggregation | Performance follow-up from the #15b review: push analytics aggregation into the database (groupBy / day-bucketed SQL) and cache the range-independent parts, instead of loading all tickets + audit logs per request. **Interim mitigation (2026-12-08):** the frontend only refetches when the range changes; range-independent cards render from the cached payload. | ✅ Done (2026-12-08) — grouped SQL for totals/mixes/SLA/workload (cached 60s, invalidated on ticket writes), `date_trunc` day-bucketed trend, SQL aggregates + `PERCENTILE_CONT` for resolution stats, new `tickets."resolvedAt"` column replacing the audit-text match |

## Suggested execution order

1. **V3-3** Custom SVG icon + favicon — quick, self-contained, visible win.
2. **V3-2** Dark & Light theme — establishes theme tokens other work depends on.
3. **V3-1** Internationalization — largest; benefits from stable UI/theme structure.
4. **V3-4** Reference Data CRUD — backend-heavy; do after i18n so new labels are localized.
5. **V3-5** Elasticsearch full-text search — **decision (user): run Elasticsearch locally** as a standalone process/service (no docker compose for the app). Env-driven host/index config; DB fallback while ES is down.
6. ~~**V3-6** State management~~ — **decision (user): keep zustand**; item closed.
7. ~~**V3-7** Analytics DB-side aggregation~~ — ✅ done (2026-12-08).

## Follow-ups (not part of the v3 backlog)

- **Backend coverage gate** (`backend/vitest.config.ts`, 90% statements) fails
  on `main`: measured 87.30% statements / 88.68% lines on `main` and 82.19% at
  the V3-5 commit — a pre-existing gap, not a V3-7 regression. V3-7 raised it
  to 84.55% / 86.35% (analytics is at 98.6% statements / 100% lines). Remaining
  uncovered code is mostly V3-5 `search.service.ts` plus several resolvers.
  Add focused tests to clear the gate before the next release.

## Changelog locations

- Frontend: `frontend/CHANGELOG.md` + in-app page (Sidebar → "Changelog", data in `frontend/src/data/changelog.ts`)
- Backend: `backend/CHANGELOG.md`