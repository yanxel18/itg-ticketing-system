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
| 5 | Security audit | Write `SECURITY_AUDIT.md`, resolve findings one by one (security-and-hardening skill) | ⬜ Pending |
| 6 | Subpath deployment | Frontend serves at `/ticketing`, backend at `/ticketing-api/v1` (Traefik-ready) | ⬜ Pending |
| 7 | Data persistence | FE data must persist across refresh (database-backed, not lost) | ⬜ Pending |
| 8 | Env-driven variables | All changeable variables moved to `.env` per project | ✅ Done (frontend; BE already env-driven) |
| 9 | Email notification system | Email server settings + template manager; notifications for ticket workflow up to Resolved | ⬜ Pending |
| 10 | User management system | Users: username (GID format like `jt0191340`, not enforced), password, base (JTY/CGTY/KKTY/MSTY/CCTY), email, fullname | ⬜ Pending |
| 11 | User profile view | Normal users can view their profile and change their password | ⬜ Pending |
| 12 | Lucide icons everywhere | Replace all icons with lucide | ⬜ Pending |
| 13 | Skeleton + page loaders | Skeleton loaders; top progress line on refresh/route change/loading | ⬜ Pending |
| 14 | Env-configurable title | System title changeable via env | ✅ Done (VITE_APP_TITLE, with #8) |
| 15 | Mantine UI migration | Migrate all UI to Mantine framework for flexibility and responsiveness | ⬜ Pending |

## Suggested execution order (dependency-aware)

1. **#0** Foundation (workflow, changelogs, this file) ✅ first
2. **#8** Env variables → unblocks #6, #9, #14
3. **#1 + #2** Test folder restructure → unblocks #3
4. **#3** Module folders
5. **#4** GraphQL type hiding
6. **#5** Security audit
7. **#6** Subpath deployment
8. **#7** Data persistence
9. **#10** User management → then **#11** profile → then **#9** email
10. **#12** Lucide icons → **#15** Mantine migration → **#13** loaders → **#14** env title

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

## Changelog locations

- Frontend: `frontend/CHANGELOG.md` + in-app page (Sidebar → "Changelog", data in `frontend/src/data/changelog.ts`)
- Backend: `backend/CHANGELOG.md`