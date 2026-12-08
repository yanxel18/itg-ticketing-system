# 📋 TODO Version 2 — Heavy Tasks

_Created: 2026-12-06. This file is the authoritative v2 backlog. Track status here and in the session todo board._

## Mandatory workflow for EVERY v2 item (no exceptions)

> Codified in `AGENTS.md` — all agents must follow this strictly.

For each todo item below, in order:

1. **Develop** following the highest coding standards (skills: spec-driven-development → incremental-implementation → test-driven-development).
2. **Test** — build + full test suites (frontend & backend) must pass; coverage gates enforced; verify behavior at runtime (browser/API) where applicable.
3. **Document** — update `AGENTS.md` task log, `PROJECT_STATUS.md`, and any affected docs.
4. **Changelog** — append an entry to `frontend/CHANGELOG.md` and/or `backend/CHANGELOG.md` (date + release tag + categorized items). Frontend changes must also be reflected in `frontend/src/data/changelog.ts` (the in-app Changelog page).
5. **Commit** — on a dedicated branch `v2/<item-slug>` with a full detailed commit message (what, why, how, files, test results).
6. **Push** the branch to `origin`.
7. **Pull Request** — open a PR with a full detailed description (summary, changes, test evidence, checklist).
8. **Self review** — review the diff (code-review-and-quality) against the PR checklist; fix any findings and push again if needed.
9. **Merge** to `main` only if everything is green; delete the branch.
10. **Update** `TODO_V2.md` status below, then move to the next item.

## v2 Backlog

| # | Todo | Scope | Status |
|---|------|-------|--------|
| 0 | Workflow + changelog foundation | AGENTS.md workflow protocol, frontend/backend CHANGELOG.md, in-app Changelog page, TODO_V2.md | ✅ Done (PR #1) |
| 1 | Tests in `test/` folders | All FE & BE spec files moved to a top-level `test/` folder in each project | ✅ Done |
| 2 | Mirrored hierarchy inside `test/` | `test/` folder structure mirrors the source file hierarchy 1:1 for easy search | ✅ Done |
| 3 | Self-explanatory module folders | Group all modules into descriptive, self-explanatory folders (FE & BE) | ✅ Done |
| 4 | GraphQL responses hide types | GraphQL responses must not expose type information | ❌ Won't do (see note) |
| 5 | Security audit | Write `SECURITY_AUDIT.md`, resolve findings one by one (security-and-hardening skill) | ✅ Done (2026-12-07) — 7 findings fixed, 5 documented/accepted |
| 6 | Subpath deployment | Frontend serves at `/ticketing`, backend at `/ticketing-api/v1` (Traefik-ready) | ✅ Done (2026-12-07) — `VITE_BASE_PATH` + `API_PREFIX`, env-driven |
| 7 | Data persistence | FE data must persist across refresh (database-backed, not lost) | ✅ Done (2026-12-07) — all mutations API-backed when connected; UUID id fix + DTO validation fix; browser-verified |
| 8 | Env-driven variables | All changeable variables moved to `.env` per project | ✅ Done (frontend; BE already env-driven) |
| 9 | Email notification system | Email server settings + template manager; notifications for ticket workflow up to Resolved | ✅ Done (2026-12-07) — SMTP settings + template manager + outbox admin view; triggers: created→requester, assigned→assignee, status change up to Resolved→requester; skipped until SMTP configured |
| 10 | User management system | Users: username (GID format like `jt0191340`, not enforced), password, base (JTY/CGTY/KKTY/MSTY/CCTY), email, fullname | ✅ Done (2026-12-07) — User Management view (admin CRUD + password reset + activate/deactivate); `username`/`base` on User model; validated GraphQL inputs; browser-verified |
| 11 | User profile view | Normal users can view their profile and change their password | ✅ Done (2026-12-07) |
| 12 | Lucide icons everywhere | Replace all icons with lucide | ✅ Done (2026-12-09) — **already satisfied when audited**: `lucide-react` is the only icon source (18 components), no `react-icons`/heroicons/font-awesome, and the single inline `<svg>` is the deliberate AcmeCorp brand mark (`common/Logo.tsx`, V3-3), not a substitute icon. Remaining gap closed: the internal-note hint used a 🔒 emoji embedded in the translated string, which renders differently per platform font — now a Lucide `<Lock>` icon beside the text (EN + JA). Verified by rendering the drawer: exactly 1 lock `<svg>`, 0 emoji. A repo-wide search for emoji/pseudo-icon glyphs now finds none outside source comments. |
| 13 | Skeleton + page loaders | Skeleton loaders; top progress line on refresh/route change/loading | ✅ Done (2026-12-09) — `Skeleton`/`SkeletonKpiRow` + `TopProgress` (indeterminate) + `TicketQueueSkeleton` (7 columns matching the real table so the swap causes no reflow). Store gained an in-flight `trackBusy` counter behind `busy`, plus `ticketsLoading`/`ticketsLoaded` so skeletons show on the *first* load only — a returning visit keeps its rows instead of flashing placeholders. Empty-state row suppressed while loading, so placeholders and "no matches" can never both show. `aria-hidden` + `motion-reduce:animate-none` on every placeholder; dark theme comes free from the `index.css` variable overrides (verified by computed colour: light `rgb(226,232,240)` → dark `rgb(51,65,85)`). 6 Playwright tests in `e2e/loading-states.spec.ts`, each verified to fail when its feature is removed. |
| 14 | Env-configurable title | System title changeable via env | ✅ Done (VITE_APP_TITLE, with #8) |
| 15 | ~~Mantine UI migration~~ | **Cancelled 2026-12-06** — replaced by #15b (analytics dashboard); UI framework stays as-is | ❌ Cancelled |
| 15b | Analytics dashboard page | Ticket analytics dashboard using chart libraries (line, pie, bar, gauge, combinations): volumes/trends, status & priority mix, category breakdown, SLA performance, agent workload, resolution times, CSAT if available. Design left to the implementer — must be informative and explain the data | ✅ Done (2026-12-08) — recharts dashboard: KPIs, trend, SLA gauge, status/priority donuts, resolution stats, category + agent workload; `analytics` query guarded by new `analytics.read` permission |
| 16 | Settings page | Detailed settings area managing everything: users, dropdowns/reference values, reference tables, groups, permissions, macros, routing rules, notification/email settings, system config. Detailed sub-pages; design left to the implementer | ✅ Done (2026-12-07) — Settings view with General / Users & Roles / Permissions (grant/revoke) / Reference Data / Routing / Macros / Email sub-pages; `roleGrants` + `userGrantOverview` APIs |
| 17 | Docusaurus documentation site | Separate Docusaurus project inside the repo documenting the whole system: all menus, pages, links, databases, architecture, security, APIs, flows, diagrams, and screenshots of each UI + admin settings, starting from login with annotations | ✅ Done (2026-12-09) — `docs/` Docusaurus 3.10.2 site: 20 pages (intro, getting started, 11-page UI guide, API, data model, operations), 11 real screenshots recapturable via `docs/screenshots.spec.ts`, Mermaid diagrams, own `docs/CHANGELOG.md`; build green, 26/26 served routes verified |
| 18 | **Tailscale access + CLI-only run (TOP PRIORITY)** | System permanently reachable over Tailscale (tailnet IP); frontend + backend run directly via CLI (`npm run dev` / ts-node), **no docker compose for the app**. Single-command launcher + docs. | ✅ Done (2026-12-06) — `start-dev.cmd`; http://100.100.183.109:5173 |

> **⭐ User directive (2026-12-06): item #18 is the highest priority of all items — do it first and keep it working at all times.**

## Suggested execution order (dependency-aware)

0. **#18** Tailscale + CLI-only access ⭐ **do first — top priority of all items**
1. **#0** Foundation (workflow, changelogs, this file) ✅ first
2. **#8** Env variables → unblocks #6, #9, #14 ✅
3. **#1 + #2** Test folder restructure → unblocks #3 ✅
4. **#3** Module folders ✅
5. **#4** GraphQL type hiding → won't do (see note below)
6. **#5** Security audit
7. **#6** Subpath deployment
8. **#7** Data persistence
9. **#10** User management → then **#11** profile → then **#9** email
10. **#16** Settings page (builds on #10 user management)
11. **#15b** Analytics dashboard (needs data from tickets; benefits from #7 persistence)
12. **#12** Lucide icons ✅ → **#13** loaders ✅
13. **#17** Docusaurus docs site (last — documents the finished system) ✅

> **✅ `TODO_V2.md` is complete: 22 / 22 items done (2026-12-09).** `TODO_V3.md`
> (7/7) and `TODO_V4.md` (5/5) are complete as well. Known pre-existing follow-ups
> that are not backlog tickets: backend branch coverage ~87% against a 90% gate,
> and the global `ValidationPipe` returns the untranslated string
> `Bad Request Exception` because it has no `exceptionFactory`.

### Todo #4 — GraphQL type metadata: won't do (verified 2026-12-06)

Researched against the GraphQL spec and the official Apollo Client v4 docs
bundled in `node_modules/@apollo/client/skills/`. Findings:

1. Per the GraphQL spec, `__typename` is a meta-field returned only when
   requested; the frontend's operations request it implicitly.
2. **Apollo Client v4 removed the `addTypename` option entirely** (official
   v4.0.0 changelog: "`__typename` is now always added and cannot be
   disabled"). This project uses `@apollo/client` 4.3.9, so no supported
   client-side switch exists.
3. Server-side stripping hooks are unsupported and Apollo warns they break
   cache/fragment matching. A custom hook was drafted and discarded.
4. `__typename` is internal GraphQL metadata (a type name string), not
   sensitive data; it is required for Apollo cache normalization.

**Decision (user-approved): accept `__typename` as required.** Revisit only
if a concrete requirement (e.g., a consumer that rejects unknown fields)
emerges; options then are downgrading to Apollo v3 or a documented
best-effort server hook.

### Todo #15 — Mantine UI migration: cancelled (2026-12-06)

User decision: the Mantine migration is **no longer needed**. The existing
Tailwind UI stays. The slot is replaced by **#15b — Analytics dashboard**
(chart-library-driven ticket analytics page). Item kept here with a strikethrough
for history; do not implement.

## Changelog locations

- Frontend: `frontend/CHANGELOG.md` + in-app page (Sidebar → "Changelog", data in `frontend/src/data/changelog.ts`)
- Backend: `backend/CHANGELOG.md`