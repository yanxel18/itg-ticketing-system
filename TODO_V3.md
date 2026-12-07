# 📋 TODO Version 3 — Polish & Internationalization

_Created: 2026-12-08. This file is the authoritative v3 backlog. Track status here and in the session todo board._

## Mandatory workflow for EVERY v3 item (no exceptions)

> Same protocol as TODO_V2 / `AGENTS.md`: branch `v2/<slug>` → develop →
> test (coverage gates) → document → changelog → commit → push → PR →
> self-review → squash merge → delete branch → sync main → update this file.

## v3 Backlog

| # | Todo | Scope | Status |
|---|------|-------|--------|
| V3-1 | Internationalization (i18n) | Full UI internationalization: every visible string routed through a translation layer, plus **API responses localized by the selected language** (Accept-Language / user preference). Ship with **English (en)** and **Japanese (ja)**. Language switcher in the UI; persist selection; backend returns localized labels/messages/errors where applicable. | ⬜ Pending |
| V3-2 | Dark & Light theme | Add a theme system with dark and light modes. Toggle in the UI, persist preference, respect system preference on first load. All existing views (incl. charts, badges, login, settings) must adapt cleanly to both themes. | ⬜ Pending |
| V3-3 | Custom SVG icon + favicon | Design a custom SVG icon/favicon for the system; wire it as the app favicon; display it on the **left side of the system title** (sidebar header + login/title bar). Replace generic placeholders. | ⬜ Pending |
| V3-4 | Reference Data CRUD | The Settings → Reference Data page must support full **CRUD** so values are editable (add/edit/archive), not fixed constants. Back reference tables in the database and expose GraphQL create/update/delete (permission-guarded); update the page to manage them. Applies to statuses, priorities, categories, environments, bases as appropriate. | ⬜ Pending |
| V3-5 | Elasticsearch full-text search | Index all data (tickets, comments, users, macros, audit logs…) into **Elasticsearch** and power full-text search across the system with it (global search box + dedicated search page). Sync strategy: on-write indexing + backfill; graceful fallback to DB `contains` search when Elasticsearch is unavailable. Env-driven host/index config. | ⬜ Pending |
| V3-6 | State management library | Adopt a dedicated state-management library for the frontend. **Note: the app already uses zustand + immer** (`useTicketStore`) — decide whether to keep/extend zustand or migrate to another library (e.g. Redux Toolkit / Jotai / TanStack Store); requires user confirmation before migration. | ⬜ Pending (needs decision) |
| V3-7 | Analytics DB-side aggregation | Performance follow-up from the #15b review: push analytics aggregation into the database (groupBy / day-bucketed SQL) and cache the range-independent parts, instead of loading all tickets + audit logs per request. **Interim mitigation (2026-12-08):** the frontend only refetches when the range changes; range-independent cards render from the cached payload. | ⬜ Pending |

## Suggested execution order

1. **V3-3** Custom SVG icon + favicon — quick, self-contained, visible win.
2. **V3-2** Dark & Light theme — establishes theme tokens other work depends on.
3. **V3-1** Internationalization — largest; benefits from stable UI/theme structure.
4. **V3-4** Reference Data CRUD — backend-heavy; do after i18n so new labels are localized.
5. **V3-5** Elasticsearch full-text search — needs an ES instance; decide deployment first (no docker for the app per #18).
6. **V3-6** State management — blocked on user decision (zustand already in use).
7. **V3-7** Analytics DB-side aggregation — performance hardening when ticket volume grows.

## Changelog locations

- Frontend: `frontend/CHANGELOG.md` + in-app page (Sidebar → "Changelog", data in `frontend/src/data/changelog.ts`)
- Backend: `backend/CHANGELOG.md`