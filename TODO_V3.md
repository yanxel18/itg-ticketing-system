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

## Suggested execution order

1. **V3-3** Custom SVG icon + favicon — quick, self-contained, visible win.
2. **V3-2** Dark & Light theme — establishes theme tokens other work depends on.
3. **V3-1** Internationalization — largest; benefits from stable UI/theme structure.
4. **V3-4** Reference Data CRUD — backend-heavy; do after i18n so new labels are localized.

## Changelog locations

- Frontend: `frontend/CHANGELOG.md` + in-app page (Sidebar → "Changelog", data in `frontend/src/data/changelog.ts`)
- Backend: `backend/CHANGELOG.md`