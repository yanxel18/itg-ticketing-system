# 📋 TODO Version 5 — In-House Pilot: Ubuntu Deployment, Data Safety & Onboarding

_Created: 2026-12-09. This file is the authoritative v5 backlog. Track status here and in the session todo board._

## Context & user decisions (2026-12-09)

- The system graduates from **3-day demo** to an **in-house pilot** for the user's group.
- **Deployment target: an Ubuntu server** (Docker Compose stack) **behind Traefik**.
  The desktop dev setup (Vite dev server + ts-node) stays for development only.
- **Traefik routing (user decision, 2026-12-09):** frontend under the subpath **`/ticket`**,
  backend under **`/ticket-api`**. Traefik serves the local domain and **terminates TLS** —
  so the app itself never handles certificates, and the plaintext-HTTP accommodations
  (HSTS/`upgrade-insecure-requests` production gating) can be revisited once the Traefik
  route is proven.
- **Everything deployment-specific lives in env vars (user decision, 2026-12-09):** hosts
  (`localhost` / `127.0.0.1` / server domain), ports, keys/secrets, base paths — frontend
  and backend alike must read them from environment, never from hardcoded values in code or
  committed config. See V5-13.
- **Tailscale is put to sleep, not removed.** It was used only to check on agent work from
  home. Keep the capability dormant (no code removal) so it can be re-enabled at home later.
  Documentation should mark it optional/dev-oriented.
- Seed data and offline demo mode are **intentional demo features** — but the pilot needs a
  decision on what data a fresh server starts with (see V5-3).

## Mandatory workflow for EVERY v5 item (no exceptions)

> Same protocol as TODO_V2–V4 / `AGENTS.md`: branch `v5/<slug>` off `main` → develop →
> test → document → changelog → commit → push → PR → self-review → squash merge →
> delete branch → sync main → update this file.

## v5 Backlog

| # | Todo | Scope | Status |
|---|------|-------|--------|
| V5-1 | Production deployment on Ubuntu server | Make `docker compose up -d` on a fresh Ubuntu server produce a working, secure, restart-safe pilot deployment. | ✅ Done (2026-12-09) — server deploy is a user action |
| V5-2 | Prisma migration baseline | Replace `db push`-only schema management with a real `prisma/migrations` baseline + `migrate deploy`. | ✅ Done (2026-12-09) |
| V5-3 | Pilot data strategy & working seed | Decide what a fresh pilot DB contains; make seeding work from the production image path. | ✅ Done (2026-12-09) |
| V5-4 | Backups & restore runbook | Scheduled `pg_dump` backups with retention, plus a verified restore procedure. | ✅ Done |
| V5-5 | Pilot onboarding & accounts | Real accounts for the group: provisioning flow, role assignment, initial-password handling. | 🔶 Done; provisioning is the owner's, on the server |
| V5-6 | SMTP configuration & email verification | Configure a real SMTP server, send-verify all three notification triggers, check the outbox. | ⬜ Open |
| V5-7 | Localized DTO validation errors | `exceptionFactory` on the global `ValidationPipe` so DTO violations return localized messages (carried over from V4-5). | ⬜ Open |
| V5-8 | Search strategy for the pilot | Decide: run Elasticsearch in compose, or operate on the client-side fallback. Configure accordingly. | ⬜ Open |
| V5-9 | Tailscale dormancy & docs restructure | Mark Tailscale instructions optional; make the Ubuntu server the documented production path; keep re-enable notes for home use. | ⬜ Open |
| V5-10 | Frontend bundle splitting | Split the >500 kB chunk (lazy-load recharts/analytics and other heavy views). | ⬜ Open |
| V5-11 | Backend coverage gate to 90% | Close the pre-existing gap (~87% statements): `search.service.ts` + untested resolvers. | ⬜ Open |
| V5-12 | Pilot operations runbook | Start/stop/upgrade/rollback, logs, health monitoring, and a feedback channel for the pilot group. | ⬜ Open |
| V5-13 | Environment-completeness audit (FE + BE) | Every deployment-specific value (hosts, ports, keys, base paths) must come from env — no hardcoded `localhost`/`127.0.0.1`/ports/secrets in code or committed config. | ✅ Done (2026-12-09) |
| V5-14 | Header & account-menu overhaul | Avatar becomes the account menu (Profile / Sign out); remove the top sign-out control, the "acting as" agent selector, and the Jump-to box. | ✅ Done (2026-12-10) |
| V5-15 | Role-aware workspace controls | Kanban board read-only for requesters; audit remaining write surfaces so the UI matches what the backend already enforces. | ✅ Done |
| V5-16 | Queue filter overhaul (dropdowns) | Enumerated filter fields (priority, category, environment, department, assignee, team…) become dropdowns fed by reference data; free text only where it belongs. | ✅ Done (2026-12-10) |
| V5-17 | Universal access-scoped search ⚠️ | One top search bar over everything (tickets, users, teams, permissions, macros, routing rules…); **server-side filtering of hits by the caller's effective permissions** — today's ES index leaks user/macro/audit docs to any `ticket.read` holder. Also a security fix, not just UX. | ✅ Done (backend 2026-12-09, frontend 2026-12-10) |
| V5-18 | SLA at-risk horizon → Settings | Move the inline KPI-bar threshold editor to Settings → General (admin-only), persisted server-side so every user shares one value. | ✅ Done (2026-12-10) |
| V5-19 | Dark-mode `hover:` utilities defeat the theme remap ⚠️ | Every `hover:bg-slate-*` control paints the **light** palette under `.dark` (near-white background under slate-200 text). Pre-existing and app-wide; found while building the V5-14 account menu. | ✅ Done (2026-12-10) |

## Task details

### V5-1 — Production deployment on Ubuntu server ✅

**Why:** today the app runs as a Vite dev server + ts-node backend on a desktop. A pilot
needs an unattended, restart-safe service on the Ubuntu server.

**Scope:**
- Production compose profile: frontend **built** (`npm run build` with `VITE_BASE_PATH`) and
  served by nginx; backend built image; `restart: unless-stopped` (already set) verified
  across server reboot (`docker compose up -d` on boot via systemd unit or compose
  `restart` policy alone).
- **Traefik subpaths (user decision, 2026-12-09):** the app is served under **`/ticket`**
  (frontend) and **`/ticket-api`** (backend) on a local domain, with **TLS terminated by
  Traefik**. Concretely:
  - Frontend build arg/env moves from `/ticketing/` to `/ticket` (`VITE_BASE_PATH` — already
    env-driven, values change).
  - Backend `API_PREFIX` moves from `/ticketing-api/v1` to `/ticket-api` (already env-driven).
  - The web container's nginx must proxy the backend subpath to the api container at the new
    path (or Traefik routes `/ticket-api` straight to the api container — **decide during
    implementation**; Traefik-direct is cleaner since it avoids a second proxy hop, but the
    nginx path must then not double-proxy).
  - Add/adjust Traefik router+service labels (or entrypoint config) for both subpaths on the
    local domain; TLS handled by Traefik's cert resolver.
  - Backend `trust proxy` (V4-3) already handles X-Forwarded-* from Traefik — verify rate
    limiting still buckets per real client behind Traefik.
- **Secrets out of the compose file:** the current `docker-compose.yml` hardcodes
  `JWT_SECRET: "change-me-in-production"` and `ticketing/ticketing` DB credentials. Move to
  a server-side `.env` (gitignored) with: strong random `JWT_SECRET` (the backend already
  fails fast on weak secrets — good), real `POSTGRES_PASSWORD`, `CORS_ORIGINS` for the
  Traefik domain, `API_PREFIX`, `SMTP_ENC_KEY`. Full env sweep is V5-13.
- **Port hygiene:** do not publish `5432` (Postgres) on the server; the only published port
  should be whatever Traefik needs (typically the compose stack joins Traefik's network and
  publishes nothing, or publishes only the web port if Traefik runs elsewhere).
- **TLS: resolved by Traefik** (user decision) — no in-app certificates. Revisit the
  production-only HSTS/`upgrade-insecure-requests` gating once the Traefik route is proven,
  since the app will finally be behind real TLS.
- Health checks already exist for api/postgres; add a smoke check that the web container
  serves `/ticket/`.

**Acceptance:** on a clean Ubuntu VM: clone → `cp .env.example .env` + fill → `docker compose
up -d --build` → join Traefik network → sign in as admin at `https://<local-domain>/ticket/`
over TLS; survives `reboot`.

**Done (2026-12-09) — overlay built and verified in a local Traefik simulation; the
server deploy itself is a user action.** Delivered `docker-compose.traefik.yml`
(an overlay on the base stack, never used alone): api + web join `TRAEFIK_NETWORK`
with router/service labels and routing is **Traefik-direct** (`PathPrefix(API_PREFIX)`
→ api, `PathPrefix(TRAEFIK_WEB_PATH)` → web; the web container's nginx API-proxy
locations go unused); `ports: !reset []` on postgres + web (Compose v2.24+) so
nothing is published; `TRUST_PROXY: "1"` hard-pinned on the api; bare `/ticket` →
301 `/ticket/` via a redirectregex middleware; fail-fast `${VAR:?…}` on `API_PREFIX`,
`TRAEFIK_NETWORK` and `TRAEFIK_WEB_PATH`. Base stack gained a **web healthcheck**
(smoke-probes its own base path); the nginx template's `/assets/` prefix location
became a regex location so subpath assets get immutable cache headers.

**Verified in the simulation** (subpath layout, Docker Desktop / Engine 29.1.3):
`/ticket/` 200 · bare `/ticket` 301 → `/ticket/` · `/ticket-api/health` 200 with the
DB up · login mutation → accessToken · hashed asset 200 +
`Cache-Control: public, max-age=31536000, immutable` · **per-client rate-limit
buckets** with the auth limit at 2/min (client A throttled on its 3rd attempt while
client B signed in successfully in the same window — proves the `TRUST_PROXY` pin
works through Traefik) · router + middleware labels render correctly at runtime
(Traefik API dump) · the fail-fast guard aborts compose on a missing `API_PREFIX` ·
the overlay publishes no ports. The dev stack was restored afterwards (root layout,
all containers healthy).

**Traps recorded:**
1. **Docker Engine 29 vs old Traefik images:** Engine 29.1.3 rejects API `v1.41`
   requests with `400` and accepts `v1.51`+; the Traefik **v3.5** docker client pins
   API `v1.24`, so its provider dies at boot (`API returned a 400 (Bad Request)`,
   zero routers). **Traefik 3.8.1 works** on the same engine, and `DOCKER_API_VERSION`
   does not help (the client ignores it). Documented in installation.md's
   troubleshooting table.
2. **redirectregex capture groups:** the replacement referenced `$2` against a
   one-group regex — `$2` then expands to the empty string and `/ticket` redirected
   to the site **root** instead of `/ticket/`. Fixed with two capture groups
   (`$1` = host:port, `$2` = path), and the missing `redirectregex.permanent: "true"`
   label was added (302 → the intended 301).
3. **The overlay's port hygiene drops the Postgres host port** — a CLI dev backend on
   the host loses `localhost:5432` while an overlay stack is running (hit mid-task;
   re-added with a temporary compose override, then removed).
4. Docker Desktop's socket proxy rejects label filters on `/containers/json` (400) —
   a simulation-only artifact of diagnosing trap 1; host `docker ps --filter` works
   and real Ubuntu docker-ce is unaffected.

**Server-dependent acceptance (user action):** clean Ubuntu VM → clone → `.env` →
`docker compose -f docker-compose.yml -f docker-compose.traefik.yml up -d --build` →
sign in at `https://<local-domain>/ticket/` over TLS; survives `reboot`. TLS/ACME
certificate issuance and reboot survival cannot be verified locally.

### V5-2 — Prisma migration baseline ✅

**Why:** there is no `prisma/migrations/` directory; the schema exists only via `db push`,
so `migrate deploy` fails with `P3005` and schema changes on the server are unauditable.
This must land **before** real pilot data exists, and before V5-1's server deploy is final.

**Scope:**
- Generate a baseline migration from the current `schema.prisma` (`prisma migrate diff` →
  initial migration), apply to an empty database, and mark the existing dev DB as baselined
  (`migrate resolve --applied`).
- Switch documented workflow from `db push` to `migrate dev` (local) / `migrate deploy`
  (server). Update `AGENTS.md` command table, `docs/` installation page, and the Docker
  entrypoint question: should the api container run `migrate deploy` on start, or should it
  stay manual? **Recommendation:** an explicit one-shot `migrate` step in the deploy
  runbook, not automatic on container start (an automatic migration on every reboot is a
  self-inflicted outage when a bad migration lands).
- Update `.github`/docs references to "no migrations dir" facts.

**Acceptance:** empty DB → `migrate deploy` → full schema + seed works; `db push` no longer
needed; docs corrected.

**Done (2026-12-09, branch `v5/migration-baseline`).** What landed:

- **`prisma/migrations/0_init/migration.sql` (new)** — baseline generated with
  `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script`
  and reviewed statement by statement: 9 `CREATE TYPE` enums, 14 `CREATE TABLE`s (all
  snake_case via `@@map`), 18 indexes including the V3-7 analytics ones
  (`tickets_status_createdAt_idx`, `tickets_resolvedAt_idx`,
  `tickets_status_priority_category_idx`), every FK with its intended `ON DELETE` behaviour.
- **Dev DB baselined** — `prisma migrate resolve --applied 0_init` on the existing
  `db push`-created database; `migrate status` reports up to date and a
  `migrate diff --from-url <live> --to-schema-datamodel prisma/schema.prisma` drift
  check is empty.
- **Dockerfile CMD** — was `npx prisma db push --skip-generate && node dist/src/main.js`:
  a schema change attempted on every container start and, with the CLI pruned from the
  image, an `npx` registry fetch on every start. Now `node dist/src/main.js` — migrations
  are the explicit one-shot runbook step recommended above
  (`docker compose run --rm api npm run prisma:migrate`). Order matters:
  `ReferenceService.onModuleInit` upserts reference values on boot and fails to start
  against an unmigrated database, so the runbook runs postgres-healthy → migrate → `up`.
- **`prisma` moved devDependency → dependency** (lockfile updated) so the one-shot step
  runs inside the image with the lockfile-pinned CLI — offline, no registry download at
  deploy time.
- **Docs** — README (database + backend dev sections), `installation.md` (CLI + Docker
  routes rewritten; P3005 troubleshooting row), `schema.md` (Tables intro + new Migrations
  section), AGENTS.md command table, PROJECT_STATUS gap entry; backend changelog
  2.0.0-dev.23. No frontend change, so no FE changelog entry.

**Verification:** empty scratch DB (host side) → `migrate deploy` applies `0_init` →
15 tables + `_prisma_migrations` → `npm run prisma:seed` → 9 users / 10 tickets /
24 permissions / 6 routing rules / 4 macros / 3 templates. Image rebuilt with the new
Dockerfile; the one-shot step re-run **inside the image** (`docker compose run --rm api
npm run prisma:migrate`, musl schema engine) against a second fresh scratch DB → same
15 tables; scratch dropped. Recreated `ticketing-api` on the new image → healthy;
login through nginx returns an ADMIN `accessToken`. Backend `tsc --noEmit` clean +
282/282.

**Trap:** moving `prisma` between dependency sections changes `package*.json`, which
invalidates the Dockerfile's `npm ci` layer cache — the next image build re-downloads
all ~350 packages, and the first attempt on this desktop died with a transient
corporate-proxy `ETIMEDOUT` (the retry succeeded in 68.7s).

### V5-3 — Pilot data strategy & working seed ✅

**Why:** two known problems: (1) the production API image cannot seed at all —
`npm prune --omit=dev` removes `ts-node`, so the documented `docker compose exec` seed
command cannot run; (2) the pilot must decide what a fresh server contains.

**Scope:**
- **Decision (open — user):** clean start (admin account + reference data only) vs keeping
  demo tickets. **Recommendation:** clean start with an env-gated demo option
  (`SEED_DEMO_DATA=true|false`) so the demo capability survives for presentations while the
  pilot runs on real data.
- Fix the seeding path for production: either ship the compiled seed in the runtime image
  (build `prisma/seed.ts` with tsc, keep `ts-node` out) or document a host-side seed step
  that provably works. Idempotency already exists — keep it.
- Reference-data defaults re-seed on boot (`ReferenceService.onModuleInit`) — verify this
  still covers a clean pilot DB.

**Acceptance:** fresh compose stack → documented single command → sign-in-capable DB with
the chosen data profile; re-running the seed is a no-op.

**Done (2026-12-09, branch `v5/pilot-seed`).** What landed:

- **Profile contract implemented in `prisma/seed.ts`** — `SEED_DEMO_DATA` selects the
  clean pilot profile (default: permissions catalog, role baselines, reference values,
  email templates + bootstrap admin from `SEED_ADMIN_*`) or the demo roster (previous
  behaviour, demo staff/macros/routing/tickets). The seed is exported as
  `seedDatabase(prisma, options)` with a `require.main === module` CLI guard, so the
  gating is unit-tested (`backend/test/prisma/seed.spec.ts`, 8 tests) without a database.
  **The clean profile refuses to create the admin without `SEED_ADMIN_PASSWORD`** —
  `Passw0rd!` is no longer a seed default on a real deployment; re-runs never reset an
  existing admin (created only when no ADMIN exists).
- **Production seeding path proven** — the compiled `dist/prisma/seed.js` was already
  emitted into the run stage by the existing build (tsconfig includes `prisma/seed.ts`),
  and every module it imports (`@prisma/client`, `bcryptjs`, `nodemailer`) is a runtime
  dependency, so `docker compose run --rm api node dist/prisma/seed.js` works in the
  pruned image with no ts-node. New npm alias `prisma:seed:compiled`; the compose api
  service passes `SEED_*` from the root `.env` (one-shot use only; the long-running
  server ignores them).
- **Env surface documented + guarded** — `SEED_DEMO_DATA` / `SEED_ADMIN_*` in
  `backend/.env.example`, the root `.env.example`, the compose api environment and
  `configuration.md`; the V5-13 env-completeness guard now also scans `prisma/seed.ts`
  (its `env.X` reads need an extra pattern — `process.env.X` never appears literally
  there).
- **Docs** — `installation.md` (step 5 profile contract, Docker route rewritten around
  the in-image one-shot seed, server deploy order, troubleshooting row) and
  `configuration.md` (backend + compose tables). Backend changelog 2.0.0-dev.25. No
  frontend change, so no FE changelog entry.
- **Reference-data question answered:** `ReferenceService.onModuleInit` upserts the same
  20 defaults the seed writes, so a clean pilot DB is covered even before the seed runs
  (re-verified by inspection; the seed's own upserts are belt-and-braces).

**Verification (scratch Postgres 16 container, four databases):**

| Probe | Result |
|---|---|
| clean seed (host, compiled entry) | `users=1 permissions=24 role_permissions=44 reference_values=20 templates=3 tickets=0 macros=0 routing=0` |
| clean re-run | no-op — no admin created, counts unchanged |
| bootstrap-admin sign-in capability | stored hash verifies against `SEED_ADMIN_PASSWORD` (bcrypt compare) |
| clean seed without `SEED_ADMIN_PASSWORD` | exits 1 with the refusal message; no admin created |
| demo profile (`SEED_DEMO_DATA=true`) | `users=9 tickets=10 macros=4 routing=6`; `ad0000001` hash verifies against `Passw0rd!` |
| in-image (`docker run` on the pruned image) | create → no-op re-run → bcrypt match; ts-node absent and not needed |
| compose form (`docker compose run --rm api node dist/prisma/seed.js`) | admin created via `SEED_ADMIN_PASSWORD`; `compose config` shows the `SEED_*` passthrough |
| unit + typecheck | backend 290/290, `tsc --noEmit` clean |

**Traps:** (1) a Docker Desktop recycle mid-verification stopped the scratch container
and orphaned the image build's buildkit worker — the hung in-image `tsc` step never
finished; killing the client and rebuilding recovered it. (2) `localhost` inside a
`compose run` container is the container itself — probes against a host-published
scratch DB need `host.docker.internal`. (3) changing `backend/package.json` invalidates
the Dockerfile `npm ci` layer cache (V5-2 trap), so the rebuild re-ran `npm ci`.

### V5-4 — Backups & restore runbook ✅

**Why:** real tickets = data someone will care about. This is the cheapest pilot-killer
preventer that exists.

**Scope:**
- Scheduled `pg_dump` (cron or systemd timer on the host, or a small backup sidecar
  container): daily full dump, retention (e.g. 14 daily + 8 weekly — confirm), stored
  outside the pgdata volume.
- Back up the server `.env` (secrets) separately — a DB restore without the JWT secret and
  `SMTP_ENC_KEY` logs everyone out and decrypts nothing.
- **Restore runbook** in `docs/`: stop api → restore dump → start api → verify. And actually
  **perform one restore test** into a scratch container before the pilot starts; an
  untested backup is a hope, not a plan.

**Acceptance:** a dump exists automatically; a documented restore was performed and verified
end-to-end at least once.

**Done (2026-12-09, branch `v5/backups`).**
- `scripts/backup-db.sh` (new): `pg_dump` runs **inside the postgres container** (the host
  never handles credentials), the dump is gzipped and `gzip -t`-checked before it replaces
  the `.part` file (a failed pipe never leaves a half dump), plus a timestamped copy of the
  root `.env` — a DB restore without `JWT_SECRET` / `SMTP_ENC_KEY` signs everyone out and
  decrypts nothing. Dir `700` / files `600`; `backups/` gitignored.
- Retention: newest **14 daily** dumps + newest **per ISO week for 8 weeks**
  (`KEEP_DAILY` / `KEEP_WEEKLY` overridable — the scope's "confirm" is resolved by making
  the numbers configuration, defaults documented). Pruning logs every removed file.
- Scheduling: host cron line documented in the runbook (daily 02:15, log file = alerting
  surface); the script is safe to run by hand — that is the pre-upgrade backup point.
- **Restore runbook:** new ops page `docs/docs/operations/backups.md` (sidebar position 3;
  security/development renumbered to 4/5) — stop api → single-transaction restore
  (`--single-transaction -v ON_ERROR_STOP=1`, all-or-nothing) → start api → verify;
  same-major-image-version caveat; ES note (rebuild via `reindexSearch`, not backed up);
  meta-backup note (BACKUP_DIR outside pgdata, off-server copy). Cross-linked from
  `configuration.md` Secrets.
- **Restore test performed (acceptance):** script-produced dump restored into a fresh
  scratch `postgres:16-alpine` on :55432 — row counts identical to the source
  (`users=2 admins=1 refs=20 tables=15`), env copy byte-identical; scratch removed after.
- **Retention proven:** 30 dumps staged (13 ISO weeks + same-day overflow) → one re-run
  pruned exactly the 9 outside `14 daily + 8 weekly` (3 oldest daily-window, 5 weeks past
  the horizon, the older W48 duplicate), kept 21.
- Changelogs: BE 2.0.0-dev.26 / FE 2.0.0-dev.33 (no in-app entry — deployment infra).
- **Server-side user actions (same category as V5-1's TLS/reboot):** install the crontab
  line on the Ubuntu server and set `BACKUP_DIR` to a path off the pgdata volume.

### V5-5 — Pilot onboarding & accounts 🔶 (docs + flow done 2026-12-09; **2 user decisions + server provisioning open**)

**Why:** the pilot group needs real accounts; today only the admin and the user's own account
exist (the DB was data-wiped).

**Scope:**
- Documented provisioning flow: admin creates accounts in Settings → User Management with
  correct username (GID format), base, role. Decide who gets ADMIN / AGENT / REQUESTER for
  the pilot group (open — user).
- Initial-password handling: current flow is admin-set password + user changes it via My
  Profile. Decide whether "must change on first login" is needed (probably not for a small
  trusted group — **confirm**, do not build speculatively).
- A one-page "getting started for users" note (sign-in URL, username format, where to file
  tickets) — the group is non-technical for this tool.

**Acceptance:** ≥1 admin, ≥1 agent, ≥N requesters provisioned and signed in successfully on
the server; users page documents the flow.

#### Done (2026-12-09)

- **`docs/docs/operations/pilot-onboarding.md`** — the admin runbook: the provisioning flow,
  a recommended role-split table, a field-by-field create-account table, username conventions,
  a 5-step per-account verification checklist, change/disable/delete guidance and a
  troubleshooting table.
- **`docs/docs/getting-started/first-steps.md`** — the one-page non-technical guide: where to
  sign in, username vs email, the sidebar, a field-by-field new-ticket walk-through
  (verified against `CreateTicketModal.tsx`), following a ticket, troubleshooting.
- Both pages added to `docs/sidebars.js`, and `docs/docs/intro.md` +
  `docs/docs/ui/user-management.md` cross-link them.

**🔧 A real onboarding blocker found and fixed, not documented around.** Login looks accounts
up **by username**, but `CreateUserInput.username` was optional and `normalizeUsername` turned
a blank into `null` — so an admin could create an account that could **never authenticate**,
with nothing said at creation time. The failure surfaced only at the person's first sign-in,
as "invalid credentials". Fixed at every boundary so no route can produce an unusable account:

| Layer | Change |
|---|---|
| `users.resolver.ts` | `CreateUserInput.username` is now `@MinLength(1)` / `NON_NULL` (**breaking schema change**) |
| `common/schemas.ts` | new `usernameSchema` wired into `createUserSchema` (required + trimmed; the 50-char bound stays with the DTO, which already runs first) |
| `users.service.ts` | `create` reads the **parsed** username, so the stored value and the clash check are both the trimmed one |
| `api-messages.ts` | new `USERNAME_REQUIRED` code, EN + JA |
| `UserManagementView.tsx` | create-only required-field marker, `required` attribute, and a blocking localized toast |
| locales (en/ja) | `users.usernameRequired` |

**The update path had the same hole and was closed too.** `UpdateUserInput.username` stays
`@IsOptional()` — it is a partial patch, so omitting the field leaves the username unchanged —
but a value that trims to empty is now rejected with `USERNAME_REQUIRED` instead of being
normalized to `null`. Blanking an existing account's username locks that person out permanently
with nothing on screen to explain it; deactivating is how access is removed. The edit form
enforces the same rule. An existing test (`'clears the username when blank'`) **asserted the old
behaviour** and was replaced, along with a new one pinning the trimmed-on-update path.

**Two pre-existing documentation defects found while surveying for this task, both fixed:**
1. `docs/docs/ui/user-management.md` still called **email** the "sign-in identity" — wrong since
   the 2026-12-09 move to username sign-in; that page was not in the set updated at the time.
2. `docs/docs/operations/backups.md` was **orphaned from the sidebar**. V5-4's commit and
   AGENTS entry both claimed a renumbered sidebar, but `git log -- docs/sidebars.js` showed the
   file's last change was PR #28 — and because the sidebar is an explicit `items` array, the
   frontmatter `sidebar_position` bumps did nothing. The page existed and built, but was
   reachable only by direct URL. Now listed, and the frontmatter agrees with the array.

**Verification:** backend `tsc --noEmit` clean + **310/310** tests; frontend `tsc -b` +
`vite build` clean, **205/205** (5/5 `schemaContract` against the live schema); docs
`npm run build` green with every sidebar id resolving to a source doc and a built page and
no doc orphaned. Two **live API probes**, both clean afterwards:

- **10/10** on the create path — `CreateUserInput.username` is `NON_NULL(String)`, a missing
  username is rejected, a blank one is rejected with the localized JA message, a well-formed
  account is created and signs in as REQUESTER, the stored username is trimmed.
- **9/9** on the update path — a blank username is rejected on update with the same JA message,
  **the account still signs in afterwards** (the lockout is what the fix prevents), a
  legitimate rename is accepted and trimmed, and omitting the field leaves the username
  unchanged (the partial-patch contract is intact).

**Trap: the first update-probe run failed against a stale server.** `npm run start:dev` here is
`ts-node src/main.ts` **without** `--watch`, so the dev backend keeps running the code it was
started with. The probe reported the hole still open — which was correct about the *process*
and wrong about the *source*. Restarting and re-running turned 6/9 into 9/9. A runtime probe
against a server you did not restart tests the last build, not your change; the same run also
left an orphan probe account behind (its `deleteUser` used `$id: ID!` where the schema wants
`String!`), which a follow-up cleanup removed — the users table is back to its 2-row baseline.

**Trap found after the merge: admonition titles need square brackets.** Seven `:::info Title`
/ `:::warning Title` blocks across the three docs pages this task touched rendered as **visible
literal text** — the opener and closer each became an ordinary paragraph, the body rendered as
normal markdown, and every build reported SUCCESS. `micromark-extension-directive` 3.0.2 does
not parse the space-separated title form; it needs `:::info[Title]`. Isolated with a 5-case
probe straight against `mdast-util-from-markdown`: `:::note`, `:::mydir` and `:::note[t]` all
yield a `containerDirective`, while `:::info Title` yields paragraphs — so it is the *title
syntax*, not the directive. CRLF, `@docusaurus/faster` (all its defaults are `false`) and a
per-file frontmatter `format: mdx` override were each tested and ruled out; a site-wide
`markdown.format` change was not tried. Fixed by bracketing all seven; verified in the built
HTML (0 literal `:::`, 7 admonition callouts, `<code>`/`<strong>` inside titles intact). Recorded in
`docs/operations/development.md` with a one-line built-HTML check, because a green build proves
links resolve and says nothing about whether a directive was understood.

**Known remaining gap — documented, not fixed:** the GraphQL `register` mutation
(`auth.service.register`) still creates an account from `{ email, name, passwordHash }` with
**no username**, so such an account cannot sign in either. It is not reachable from the
interface and requires an already-authenticated session, so it is not a pilot risk; closing it
means a breaking change to a mutation nobody calls, or removing it — both larger than this
ticket. Flagged in the runbook ("do not provision with `register`") and left as follow-up.
This is the one route that can still produce an unusable account, and the runbook used to
claim no route could — corrected rather than left overstated.

**No first-login password change — decided, not merely recommended.** The owner confirmed on
2026-12-10 that it is **not required**. Nothing enforces it and nothing will: there is no
first-login detection in the codebase, no `mustChangePassword` flag, and no prompt on a first
sign-in — verified by searching the frontend for `firstLogin|mustChange` and finding neither.
The only password path is the voluntary **Profile → Change password** form, which requires the
current password. The runbook recorded this as a recommendation rather than a decision until
that confirmation; it now says so as a decision. Building the flag speculatively would have been
a schema change plus a UI gate for a policy nobody had chosen.

#### Decided (2026-12-10)

1. **Role split** — the owner decides who gets which role and **creates every account by
   hand**. The runbook's role table is reference material for choosing, not a batch plan.
2. **First-login password change** — **not required**; nothing enforces it.

#### Still open — needs the user

**Provisioning on the server.** Acceptance needs ≥1 admin, ≥1 agent and ≥N requesters created
and signing in on the Ubuntu server — that needs server access (V5-1's territory) and is now
entirely the owner's to perform, since they are creating each account by hand. The mechanics,
the verification checklist and the troubleshooting table are all written; nothing further is
needed from development.

### V5-6 — SMTP configuration & email verification ⬜

**Why:** email notifications are fully built (templates, triggers, encrypted credentials,
outbox audit) but never configured against a real server. A pilot is when people expect
"your ticket was updated" mail.

**Scope:**
- Obtain real SMTP settings from the user/company (open — user provides host/port/user/password;
  note corporate relay restrictions may apply).
- Configure via Settings → Email; verify all three triggers (created → requester,
  assigned → assignee, status change → requester) produce SENT rows in the outbox; check
  FAILED rows for relay/auth errors.
- Decide reply-to / from address policy (open — user).

**Acceptance:** a real ticket lifecycle produces delivered emails to real inboxes, with
outbox audit rows matching.

### V5-7 — Localized DTO validation errors ⬜

**Why:** carried over from V4-5. The global `ValidationPipe` has no `exceptionFactory`, so
DTO violations return the untranslated string `Bad Request Exception` even under
`accept-language: ja`. The pilot group will hit this on form errors.

**Scope:** add an `exceptionFactory` that maps `ValidationError` → the existing
`ApiErrorCode` catalog / localized `{ code, message }` shape (or a new DTO-specific code
list); EN + JA; tests for both languages.

**Acceptance:** a DTO violation (e.g. oversized ticket subject) returns a Japanese message
under `ja` and English under `en`.

### V5-8 — Search strategy for the pilot ⬜

**Why:** V3-5 built Elasticsearch search, but the compose stack has no ES service; search
silently falls back to client-side filtering when ES is down. The pilot must know which mode
it runs in.

**Scope:**
- **Decision (open — user, recommendation: fallback mode for ≤20 users).** Client-side
  filtering over the loaded queue is fine at pilot scale and removes an 8.x container (~1–2 GB
  RAM) from the server. If ES is wanted: add an optional compose profile
  (`--profile search`), document memory cost, and verify the indexer backfill on the server DB.
- Document the chosen mode in the ops runbook and the docs site.

**Acceptance:** search behavior on the server matches the documented mode; no confusing
"search does nothing" moments during the pilot.

### V5-9 — Tailscale dormancy & docs restructure ⬜

**Why:** user decision (2026-12-09): Tailscale was for checking on agent work from home;
the pilot deploys on the Ubuntu server. Keep the capability dormant, not deleted.

**Scope:**
- `README.md` + `docs/`: make the **Ubuntu server / Docker Compose** path the primary
  deployment story; move Tailscale + CLI dev-server instructions into a clearly-marked
  "development & remote access (optional)" section, including how to re-enable Tailscale at
  home later (the dev servers already bind all interfaces — `server.host: true`,
  `listen(port, '0.0.0.0')` — so dormancy needs **no code change**).
- Remove/replace Tailscale-specific URLs in docs that would mislead a pilot user.
- No behavioral change; documentation-only.

**Acceptance:** a new reader follows the docs and deploys to the server without encountering
Tailscale as a requirement; the re-enable path is documented.

### V5-10 — Frontend bundle splitting ⬜

**Why:** the production build warns about a >500 kB chunk (recharts/analytics + app code).
Not a pilot blocker, but it slows every page load for the whole group.

**Scope:** route/view-level `React.lazy` + `Suspense` for the heavy views (Analytics,
User Management, Email Notifications), vendor chunk splitting; keep the loading skeletons
(V2 #13) covering the lazy boundaries. Verify no flash-of-empty on first navigation.

**Acceptance:** build warning resolved or chunks <500 kB; existing 200+ tests green; e2e
smoke passes.

### V5-11 — Backend coverage gate to 90% ⬜

**Why:** pre-existing since V3: ~87% statements vs the 90% gate; uncovered code is mostly
`search.service.ts` and several resolvers. The gate being red on `main` erodes trust in it.

**Scope:** focused tests for the search module (mocked ES client patterns already exist from
V3-5 specs) and the uncovered resolvers. No coverage-threshold edits — raise real coverage.

**Acceptance:** `npm run test:cov` passes the 90% gate on `main`.

### V5-12 — Pilot operations runbook ⬜

**Why:** the pilot will generate "it's down", "how do I…", and "can you add…" moments; the
answers should exist before they happen.

**Scope:**
- `docs/` ops page: start/stop/restart, upgrade procedure (`git pull` → `docker compose
  build` → migrate step from V5-2 → up), rollback (previous image tag / git revert), log
  locations (`docker compose logs -f api web`), health endpoints, backup/restore pointer
  (V5-4).
- Monitoring: at minimum a way to tell "api unhealthy" fast (compose health + the existing
  `/health` endpoint; optionally a cron curl alert — keep it simple).
- Pilot feedback channel: agree with the user how the group reports issues (shared chat, or
  a dedicated ticket category) — decide, don't build tooling speculatively.

**Acceptance:** a colleague could run the server unattended using only the runbook.

### V5-13 — Environment-completeness audit (FE + BE) ✅

**Why:** user decision (2026-12-09): *"if there are variables that should be in env like
using localhost, 127.0.0.1 or ports, keys etc, should be on env — front end and backend
should have that."* Deployment moves to an Ubuntu server behind Traefik on a local domain,
so any value baked into code or committed config as a localhost/dev default becomes a
production bug or a leaked secret.

**Scope:**
- **Sweep both codebases** for deployment-specific literals that are not yet env-driven:
  hosts (`localhost`, `127.0.0.1`, `0.0.0.0`), ports (`4000`, `5173`, `5432`, `9200`, `8080`),
  URLs, API/GraphQL paths, keys/secrets, Elasticsearch node, SMTP defaults.
  Known starting points to verify (not exhaustive): `frontend/src/config/env.ts` +
  `.env.example`, `frontend/vite.config.ts` (dev proxy), `frontend/nginx.conf` (proxy path),
  `backend/.env.example`, `backend/src/main.ts`, `docker-compose.yml` (already flagged in
  V5-1), Playwright/e2e configs (dev-only, fine to keep localhost defaults there).
- For each finding: move to env with a sane **dev** default in code and a documented
  **production** value in `.env.example` — the rule is "no committed file may contain a
  production secret or a server-specific address", not "no defaults anywhere".
- Frontend specifics: confirm every `VITE_*` the running app reads is declared in
  `.env.example` and `vite-env.d.ts`; nothing reads `import.meta.env` ad-hoc elsewhere.
- Backend specifics: confirm `ConfigService` is the only source for DATABASE_URL, JWT secret,
  prefixes, CORS, SMTP encryption key, rate limits, ES node; `.env.example` matches reality
  (it has drifted before — re-verify each entry against the code).
- Add a guard test where practical: e.g. a spec asserting no hardcoded production URL/secret
  pattern exists in `src/` (cheap regex gate, same spirit as the V4-1 SQL guard).

**Acceptance:** a reviewer can deploy to any host/domain by editing only `.env` files —
zero code edits for addresses, ports, or keys; `.env.example` documents every variable with
dev default + production note; guard test (if added) passes.

**Done (2026-12-09, branch `v5/env-audit`).** What landed:

- **Root `.env.example` (new)** — the compose stack's interpolation source: Postgres
  credentials, `JWT_SECRET`, JWT expiry, `API_PREFIX`, CORS, `SMTP_ENC_KEY`, trust proxy,
  rate limits, ES node, `VITE_*` build args, nginx runtime vars, `WEB_PORT`. Secrets use
  `${VAR:?…}` fail-fast interpolation, so `docker compose up` without a filled `.env` errors
  with instructions instead of booting on defaults. The local `.env` is gitignored.
- **`docker-compose.yml`** — every deployment value env-driven. The web image no longer bakes
  in paths: `VITE_*` arrive as build args; runtime nginx vars (`APP_BASE_PATH`,
  `API_GRAPHQL_PATH`, `API_HEALTH_PATH`, `API_PROXY_TARGET`) render through an envsubst
  template (`frontend/nginx/default.conf.template`, replacing the static `frontend/nginx.conf`).
- **Backend** — new `CORS_ALLOW_LOCALHOST` toggle (default `true`; set `false` in production
  to close the localhost-origin exception); `backend/.env.example` documents `SMTP_ENC_KEY`
  and the toggle; confirmed `ConfigService` is the only source of env reads in `src/`.
- **Frontend** — every `VITE_*` read goes through `src/config/env.ts` / `vite.config.ts`
  (nothing reads `import.meta.env` ad-hoc); the dev proxy target is now `VITE_DEV_PROXY_TARGET`
  (loadEnv-only, never bundled); every declared key is typed in `vite-env.d.ts`.
- **Guard specs (new, both with teeth-checks)** — `backend/test/config/env-example.spec.ts`
  and `frontend/test/config/env-example.spec.ts` scan the sources for env reads and assert
  every key is declared in the matching `.env.example` (backend: ≥8 reads incl. `JWT_SECRET`,
  ≥10 declared keys; frontend: every typed `VITE_*` key declared).
- **Docs** — `installation.md` gained "the root `.env` is mandatory for the compose stack"
  (fail-fast behaviour, `POSTGRES_PASSWORD` first-init caveat, envsubst explanation, VITE_*
  rebuild note); `configuration.md` gained the three-`.env`-files overview, the new variables
  and a Docker Compose section.

**Verification:** backend `tsc --noEmit` clean + **282/282**; frontend `tsc -b` clean +
**205/205** + production build clean; both Docker images build; the compose stack comes up
fully healthy; five runtime probes through nginx all green (index 200, `/health` reports the
DB up, login → token + 24 permissions, Bearer `me`, unauthenticated → 401).

**Traps recorded while verifying:**
1. **Compose healthchecks must probe `127.0.0.1`, not `localhost`** — busybox wget in the
   images resolves `localhost` → `::1` first while the API binds IPv4-only; the check failed
   13× "connection refused" against a perfectly healthy app before this was fixed.
2. **A `${VAR:?message}` whose message contains `: ` must be quoted** in the compose YAML or
   the whole file fails to parse ("mapping values are not allowed in this context").
3. **`POSTGRES_PASSWORD` applies only at first volume init** — an existing `pgdata` volume
   keeps the old credentials; changing it needs a volume reset or `ALTER USER` in-container.
4. **The Qwen tool shell injects the project `.env` into its environment** — shell-based
   compose-interpolation probes are unreliable (renaming/removing `.env` changes nothing);
   the fail-fast behaviour was verified with a clean temp-directory compose file instead.
5. **The production image disables GraphQL introspection** (Apollo's default under
   `NODE_ENV=production`), so `schemaContract.spec.ts` must point `GRAPHQL_SCHEMA_URL` at a
   **dev** backend — noted in that spec's header.

**Carried into V5-1:** `POSTGRES_PORT` exposure on a real server (port hygiene) and the
Traefik subpath values (`/ticket`, `/ticket-api`) — the env surface now supports both with
zero code changes.

### V5-14 — Header & account-menu overhaul ✅ (2026-12-10)

**Why (user request, 2026-12-09):** the top bar carries demo-era controls that make no
sense once real users sign in, and account actions live in the wrong place.

**What's there today (verified in `TopHeader.tsx`):**
1. Global search box (ES-backed) — **keep**, it's the search bar V5-17 builds on.
2. **"Jump to" box** — type digits, it opens `INC-<digits>` from the loaded queue. It's a
   demo convenience; ticket-number lookup is already covered by global search (ES indexes
   `ticketNumber`, and the client-side fallback matches IDs too). **Decision (user,
   2026-12-09): remove it.**
3. **Agent selector ("acting as")** — `setCurrentUser` swaps the demo identity to any seeded
   agent. Pure demo impersonation; with real sign-in it's a confusion (and trust) hazard —
   "why can I be someone else?" → **remove**, along with the now-dead `setCurrentUser`
   usage if nothing else needs it (check the store first; keep the action only if demo
   mode still uses it).
4. **Sign In/Sign Out control** (`SignInControl` in the header) — the signed-out state is
   already the full-screen `LoginScreen`, so this control is redundant once signed in, and
   "Sign Out" belongs with the account, not floating in the toolbar.
5. **New Ticket** — keep (single entry point since PR #40; requesters need it).

**Scope:**
- Sidebar avatar/user card (bottom-left) becomes a **clickable account menu**: shows name +
  role, with **My Profile** and **Sign out** items (keyboard accessible, closes on outside
  click/Escape, mobile drawer included).
- Remove `SignInControl` from `TopHeader` (delete the component if nothing else imports it).
- Remove the agent selector and the Jump-to box; clean up their i18n keys
  (`header.jumpTo`, `header.actingAs`, `shell.activeRole`, …) in both locale bundles — the
  parity test guards both sides.
- Apply the `ui-ux-pro-max` skill review before implementing (standing user rule for UI work).

**Acceptance:** signed-in header shows only: menu (mobile), search, New Ticket. Avatar menu
opens Profile/Sign out; sign out returns to the login screen and wipes state (existing
behaviour); no dead controls remain; tests + `tsc -b` green; JA/EN parity holds.

**Done (2026-12-10) — what was built:**
- New `frontend/src/components/layout/AccountMenu.tsx`: a real `role="menu"` on the sidebar
  avatar. Trigger shows avatar + name + role when expanded, avatar only when the rail is
  collapsed (with `aria-label`, since the visible name is gone); panel shows the account
  name/username, **My Profile** and **Sign out**. Arrow keys cycle, Home/End jump, Escape
  closes and refocuses the trigger, outside `mousedown` closes, and opening moves focus to
  the first item. Both items close the mobile drawer.
- `TopHeader.tsx` 119 → 56 lines: mobile menu button, debounced global search, New Ticket.
  Jump-to box, "acting as" agent selector and `SignInControl` removed; `SignInControl.tsx`
  deleted (nothing else imported it). `setCurrentUser` left in the store — the offline demo
  path still uses it.
- Sidebar's static avatar card replaced by `<AccountMenu collapsed={collapsed} />`, rendered
  in both widths so the control stays reachable in the rail.
- i18n: `header.*` reduced to `openNav`; `shell.jumpTo`/`shell.activeRole` and the four
  `login.dialog*`/`signedInAs` keys deleted from **both** bundles; `shell.accountMenu` /
  `shell.accountMenuLabel` added to both. `users.offlineHint` and `profile.offlineHint`
  reworded — they pointed at "the top right" for signing in. `settings.signedInAs` and
  `store.signedInAs` kept (still used).
- Docs: `ui/sign-in.md` (sign out now lives in the account menu) and `ui/overview.md`
  (layout diagram + a new "The account menu" section).

**Verification:** `tsc -b --force` clean; unit suite 204/205 (the one failure is the
pre-existing `schemaContract` env dependency on a running backend); **7/7** new
`e2e/account-menu.spec.ts` tests against the real backend (header contents, menu
open/focus/dismiss, Profile navigation, collapsed rail, sign-out wipe, Japanese labels);
JA/EN parity green.

**Found while building it → filed as V5-19:** the account trigger's dark-mode hover is
near-white on near-white text, because the theme remap loses to Tailwind's own `:hover`
utilities. Pre-existing and app-wide, not introduced here.

### V5-15 — Role-aware workspace controls ✅ (2026-12-10)

**Why (user request):** "kanban view i think only read only for requesters" — and the same
principle applies everywhere: the UI should offer only what the backend will accept.

**Done 2026-12-10.**

**Decisions recorded:**
- Read scope is **filed OR assigned** (`tickets.service.ts`): a requester's list was
  `requesterId = userId` only, so a ticket *assigned* to a requester was invisible to
  the person it was assigned to. The scope is applied as an AND-wrapped `OR` so it
  composes with the search filter's `OR` instead of overwriting it, and `findOne`
  accepts the same two relations. My Assigned Queue keeps its assignee-only semantics.
- **Read-path leak found and fixed while auditing:** `TICKET_INCLUDE` shipped every
  comment to every caller while the write path (`addComment`) already rejected internal
  notes from callers without `comment.readInternal` — the API handed over exactly what
  the UI is told to withhold. Ticket reads (list, detail, post-update response) now
  filter comments by the caller's visibility.
- Presentation follows the mandated `ui-ux-pro-max` review (no direct database match —
  stated explicitly — so the verified rules `read-only-distinction` and
  `disabled-states` were applied): never-executable actions are **hidden**, never
  disabled; read-only values render as **plain text or the queue's own badges**; the
  read-only kanban keeps spacer alignment so column layout does not shift.

**Implemented (backend):** OR scope + `findOne` access check on both relations;
`includeFor(canSeeInternal)` comment filtering on `findAll`/`findOne`/`update`;
6 new/updated service tests.
**Implemented (frontend):** new `src/store/permissions.ts` `hasPermission` helper
(missing grant list gates nothing — the same demo/offline semantics as the sidebar
nav); kanban move chevrons + quick-create rows gated on `ticket.update`; queue
checkbox column and the bulk tag/note inputs gated individually (`ticket.update` /
`comment.readInternal`); drawer read-only mode (`InlineEditableText readOnly`, status/
priority as the queue's pills, plain text for the remaining properties, tag and
subtask controls hidden on `ticket.update` / `subtask.manage`, resolution notes as
text); ConversationThread internal-note tab gated on `comment.readInternal` and the
edit pencil on comment authorship or `comment.editAny`. **New Ticket stays ungated** —
filing is `ticket.create`, a requester's primary function.
**Verification:** backend 315/315, frontend 209/209 (schemaContract 5/5 against the
live schema), and the new e2e suite `role-aware-workspace.spec.ts` 5/5 in a real
browser — including the OR scope exercised live through the API (a temp ticket assigned
to a temp requester; both deleted afterwards and the database re-checked empty), the
read-only kanban and drawer, zero error toasts from any offered action, and unchanged
admin controls.

**Scope:**
- **Kanban board scoped for REQUESTER (user decision, 2026-12-09):** a requester sees
  **only the tickets related to their account** — filed by them or assigned to them — not
  the whole queue. (Decide during implementation whether the rule is "filed OR assigned"
  or reuse the existing My Assigned Queue semantics; document the choice.)
- **Kanban board read-only for REQUESTER**: no drag-and-drop status changes, no inline
  status edits; cards still open the detail drawer. (Backend already rejects unpermitted
  status changes — this stops the UI from offering an action that 403s.)
- Audit the other write surfaces for the same mismatch and align them: bulk tag/note
  actions, quick-create fields, macro application, ticket field edits in the drawer.
  **Keep** New Ticket for requesters — filing tickets is their primary function.
- Gate on the session's effective permissions (`currentUser.permissions`, PR #38/#39
  pattern), not on a hardcoded role list, so per-user grants behave correctly.

**Acceptance:** a requester session can view the kanban but not move cards; no offered
action produces a permission toast; agent/admin behaviour unchanged; tests green.

### V5-16 — Queue filter overhaul (dropdowns) ✅

**Why (user request):** "the filters should be recheck like Filter ID, Subject, filter
department,… since its elastic search, filtering important info should be a dropdown."

**Scope:**
- Classify every queue filter input: **enumerated** fields become dropdowns/multi-selects
  fed from reference data + live server values (status — pills already exist; priority;
  category; environment; department; assignee; team; base), **free text** stays only for
  ID / subject / description / tags.
- Dropdown option lists come from the same sources the rest of the app uses
  (`referenceValues`, agents, teams) so they can't drift; unknown legacy values still
  render (append to the list rather than hide data).
- Keep filters working in **both** search modes (ES hits and client-side fallback — V5-8
  decision determines which is primary on the server).
- Mobile card-list filter bar gets the same treatment (it has its own inputs).

**Acceptance:** no free-text box remains for an enumerated field on desktop or mobile;
selecting a dropdown filters correctly in the deployed search mode; parity + tests green.

**Done (2026-12-10):** free text stays only for ID/subject; the seven enumerated fields
(priority, category, environment, department, team, assignee, base) are labelled native
`<select>` dropdowns in a new `QueueFilterBar`, options being the canonical constants
(`PRIORITIES`/`CATEGORIES`/`ENVIRONMENTS`/`USER_BASES`) unioned with live values from
loaded tickets, routing rules and agents — legacy values append rather than hide. The
assignee list leads with an `unassigned` sentinel; the status pills moved into the same
bar as a `role="group"` / `aria-pressed` button group; a Clear-filters button appears
only while a filter is active; mobile renders the same bar stacked in two columns. The
backend `GqlUser` now returns `base` so the base dropdown filters end to end (BE
2.0.0-dev.30), and the offline search fallback haystack matches requester names
explicitly now that the requester free-text box is gone. **Verified:** frontend 216/216
(schemaContract 5/5 against the live schema), backend 315/315, `tsc -b` + `vite build`
clean, new `e2e/filter-dropdowns.spec.ts` 3/3 in a real browser (two API-filed tickets
from two requesters filter by priority / unassigned sentinel / base CCTY / live
department, Clear restores, mobile stacked bar; fixtures cleaned up afterwards).
Changelogs BE 2.0.0-dev.30 / FE 2.0.0-dev.39. **Trap re-encountered:** the Google Fonts
stall recorded under V5-19 hit this suite's first run too (~25 s per navigation); the
spec aborts the font hosts with `page.route`, the documented mitigation.

### V5-17 — Universal access-scoped search ⚠️ (partly security) ✅

**Why (user request):** "make a search engine to search all info using elastic… on one
search bar, while limits info search based on user access… only admin can use all search
even on tickets, permission, groups, users etc."

**⚠️ Security note found while scoping:** the V3-5 index already contains **users, macros
and audit docs**, and the `search` query is guarded only by `ticket.read` — so today a
**requester's search returns user records and audit entries**. That is an information leak
in the current code, independent of the new features below. Two-part fix:

**Backend:**
- Filter search hits **server-side by the caller's effective permissions**: e.g. user docs
  require `user.manage`, audit docs require the audit-view permission, macros/routing rules
  require their read permissions; a requester's query returns only ticket (and other
  permitted) hits. Permission keys are the canonical ones from `permission-keys.ts`.
- Extend indexed doc types toward "all info": teams/groups, routing rules, reference values
  (decide per type whether it's searchable and by whom — document the matrix).
- Keep the `reindexSearch` admin mutation; add the new doc loaders.

**Frontend:**
- The existing top search bar becomes the single entry point: results grouped by type
  (Tickets / Users / Teams / …), each group only present if the caller may see it; clicking
  a result opens the corresponding view (ticket drawer, user row, etc.).
- Empty/permission-filtered groups show nothing rather than "no results" noise.
- EN + JA strings; `ui-ux-pro-max` review before implementing.

**Acceptance:** as requester, search for a known user's name returns **no** user results
(verified at the API level, not just UI); as admin, one query surfaces tickets + users +
teams; group-by-type UI works in both locales; indexer covers the new doc types.

**Scheduling note:** the backend permission-filter half should land **before the pilot group
gets accounts** (V5-5), even if the grouped-results UI follows later.

**Backend half — DONE (2026-12-09).** Server-side allow-list
(`backend/src/search/search-permissions.ts`; matrix documented in
`docs/data/search-index.md`; pinned against `permission-keys.ts` baselines by
`test/search/search-permissions.spec.ts`): `search` now filters hits **inside
Elasticsearch** (terms filter on the `type` keyword, so `size` keeps its
"top N permitted hits" meaning) by the caller's effective permissions —
`user`→`user.manage`, `audit`→`audit.read`, `routing`→`routing.read`,
`macro`→`macro.read`, `reference`→`reference.read`, ticket+team→`ticket.read`.
Fail-closed: unresolvable caller or zero unlocked types → `[]` without querying
ES. New loaders: **teams** (synthetic — one doc per distinct team name from
ticket assignments + routing rules; there is no Team model), **routing rules**
(category/team/assignee/SLA) and **active reference values**; the vestigial
`comment` type is removed from the contract (stale docs in old indexes become
invisible). `SearchService.search` takes the allow-list as a required argument
so no caller can omit it.
*Runtime proof (host backend + Elasticsearch 9.2.3, 2026-12-09):* admin's single
query `"Ops"` returned ticket + team + user + routing + audit hits; the same
query as a requester returned **only ticket + team — no user hits** (10/10
probe checks). Backend `2.0.0-dev.27`, FE `2.0.0-dev.34`.
**Frontend half — DONE (2026-12-10).** The header search box is now the
application's single search surface: a grouped results panel (new
`frontend/src/components/layout/SearchResultsPanel.tsx` +
`frontend/src/store/searchResults.ts`) renders hits under fixed-order group
labels — Tickets / People / Teams / Macros / Routing rules / Reference data /
Activity (EN + JA in `i18n/locales/{en,ja}/search.ts`, kept in sync with
`SEARCH_DOC_TYPES`) — and **empty groups are never rendered**. Combobox/
listbox semantics: the input keeps focus (`aria-expanded` / `aria-controls` /
`aria-activedescendant`), arrows move the selection, Enter opens, Escape
closes, an outside mousedown dismisses. `openSearchResult` maps every kind:
ticket → detail drawer; audit → the ticket behind it; user → User Management
with `highlightUserId` set (the row scrolls into view and is marked); team →
queue with the team filter applied and the query cleared; macro/routing/
reference → the matching Settings sub-page (SettingsView's local sub-page
state moved into the store so search can deep-link it; the highlight clears
on view change). **Row-scoping layer:** the ES allow-list is type-scoped but
not row-scoped, so ticket/audit hits are intersected with the tickets the
caller can actually render (`resolveTicketForHit`) — surfacing a title the
caller cannot open would leak it.
*Two backend fixes landed with it (both pinned by tests, BE 2.0.0-dev.32):*
(1) `search` throws `ServiceUnavailableException` when ES is unreachable —
`[]` is also the honest "no matches" answer and the two must not be
conflated; the frontend maps any search error to `null` → the panel stays
closed → the queue's DB `contains` filtering takes over. (2) **Phantom docs,
found by live probe:** with the database clean, `search("v517probe")` still
returned three user hits for accounts deleted days earlier — `reindexAll` is
a bulk **upsert** and per-delete un-index hooks exist for **tickets only**,
so a deleted user/macro/routing-rule/reference-value kept its document
forever (invisible before this task; the new panel would have made every
phantom a clickable dead link). `reindexAll` now **drops the index first**;
runtime probe: create → reindex → doc findable → delete → reindex → 0 hits,
old phantoms 0 — PRUNE VERIFIED. Also fixed in the same diff: an empty
`ELASTICSEARCH_NODE` (compose `${VAR:-}` interpolation) reached the ES Client
constructor as an invalid URL, silently disabling search even when enabled.
*Verified:* BE `tsc --noEmit` clean + **332/332** (search suites 44/44); FE
`tsc -b` clean + **240/241** — the one failure is the pre-existing
`client.spec` 5 s-timeout flake under parallel load (passes in isolation);
new `test/store/searchResults.spec.ts` + `test/store/searchNavigation.spec.ts`;
new `e2e/search-results.spec.ts` **6/6** in a real browser, four consecutive
green runs — admin grouping + empty-group absence + outside-click dismissal,
Escape/arrows/Enter → drawer, requester scoping (no People/Activity groups;
another requester's ticket never rendered) + honest empty state, team → queue
filter, user → highlighted row (computed-style assertion, not class names),
English locale incl. the English empty state. Changelogs BE 2.0.0-dev.32 /
FE 2.0.0-dev.41 + in-app; docs `ui/ticket-queue` (Search rewritten),
`data/search-index` (drop-first rebuild, unavailable-error contract, empty-
node case, row-scoping note), `ui/overview` (stale "sidebar is not filtered
by permission" claim corrected — nav gating landed with PR #39) + docs site
changelog 1.0.3.

### V5-18 — SLA at-risk horizon → Settings ✅ (2026-12-10)

**What it is (answering the user's question):** `slaAtRiskThresholdMinutes` (default **30**)
is the window in which an unresolved ticket is considered "at risk" of breaching its SLA.
It drives: the amber row highlight in the queue and kanban, the **Critical & SLA Breach
Risk** sidebar view, and the KPI card count. Today it is edited by **any user, inline on
the KPI bar**, and lives only in that browser's store — so different users see different
"at risk" sets, and the value is lost on logout.

**Best place (recommendation, per user's instinct "should it be set on the settings?"):**
**Settings → General, admin-only, persisted server-side.** Rationale: it's a policy number
("how close to breach counts as at-risk"), not a personal preference — one org-wide value
beats per-browser values, and Settings is where the app already keeps policy-adjacent
config. Keep a read-only display of the current value on the KPI card (with a link to
Settings); remove the inline editor.

**Scope:**
- Backend: persist the threshold (system-settings storage or a reference-value kind — decide
  during implementation; it must survive restarts and be shared by all sessions). Fetch it
  in bootstrap like other settings.
- Frontend: Settings → General admin card to edit it; KPI bar shows it read-only; store
  action replaces `setSlaThreshold`'s free-edit path.
- EN + JA strings.

**Acceptance:** admin changes the horizon in Settings → all users' at-risk highlighting and
counts update after refresh; the value survives server restart; non-admins cannot edit it.

**Done (2026-12-10):** the horizon is now an org-wide, server-persisted policy. New
`SystemSettings` singleton (`system_settings` table, fixed `id = 1`, lazy upsert on first
read — a fresh database needs no seed row and a restart can never leave it missing), added
by migration `20261210025201_system_settings` (which also brought the `migration_lock.toml`
Prisma expects under version control). New `backend/src/settings/` module: `systemSettings`
is open to **any signed-in session** (the KPI card, at-risk highlighting and the
breach-risk view need it; the global JWT guard still applies) and `updateSystemSettings`
requires the new `system.settingsManage` permission (ADMIN baseline). The value is
zod-validated — whole minutes in 0..10080 (7-day ceiling) — and failures surface as the
localized `SLA_HORIZON_INVALID`. Frontend: the KPI card is read-only with an admin-only
**Manage in Settings** link (gated on `system.settingsManage`, opens Settings → General);
the new General card edits the horizon with a Save button that stays disabled while the
draft equals the stored value; bootstrap fetches it (`refreshSystemSettings` — keeps the
last known value on a failed fetch) and logout resets to the 30-minute default. The old
inline per-browser editor and its `setSlaThreshold` free-edit path are gone; offline demo
mode still sanitizes a local edit. **Verified:** backend `tsc --noEmit` clean + 327/327;
frontend `tsc -b` + 222/222 (schemaContract 5/5 against the live schema); live GraphQL
probe 12/12 (lazy default read, admin update, negative value rejected with the localized
message, temp requester reads but is denied the write, cleanup — plus a 3-check pass after
a real backend restart: the value persists, then reset to 30); headless-Edge CDP UI probe
12/12 — read-only KPI card + manage link, settings card, save disabled-when-clean /
enables-on-dirty, success toast, input resync, KPI shows the new value, **persists across
a full reload**, reset to 30. DB left at the 30-minute default. Changelogs BE
2.0.0-dev.31 / FE 2.0.0-dev.40 (+ in-app entry).

### V5-19 — Dark-mode `hover:` utilities defeat the theme remap ⚠️ ✅

**Found 2026-12-10 while building V5-14.** Pre-existing and app-wide; the new account menu
simply inherited it.

**Symptom (measured in a real browser, `.dark`):** any control using `hover:bg-slate-100`
turns **near-white on hover** while keeping slate-200 text — effectively invisible.

```
My Assigned Queue    idle=rgba(0, 0, 0, 0)    hover=rgb(241, 245, 249)   ← slate-100, light palette
Settings             idle=rgba(0, 0, 0, 0)    hover=rgb(241, 245, 249)
New Ticket           idle=rgb(79, 70, 229)    hover=rgb(67, 56, 202)     ← fine (hand-written .btn-*)
```

**Cause (measured in `dist/assets/index-*.css`, 35 041 bytes):** `frontend/src/index.css`
remaps the neutral scale onto CSS variables so components need no `dark:` variants. That
remap wins by **source order**, and the order is not what the file's own comment claimed:

| rule | offset | winner? |
|---|---|---|
| `.bg-slate-100{…}` (Tailwind) | 18 790 | loses to the remap ✅ |
| `.bg-white{…}` (Tailwind) | 19 323 | loses ✅ |
| `.hover\:bg-slate-100:hover,…` (remap) | 28 151 | — |
| `.hover\:bg-slate-100:hover{--tw-bg-opacity:1;…}` (Tailwind) | **31 343** | **wins** ❌ |

Tailwind 3 unwraps its `@layer`s, so *every* rule in the build is unlayered and specificity
ties break on order. The plain utilities are emitted before `index.css`'s own rules; the
`:hover` variants are emitted **after** them. So the non-hover remap works and the hover
remap is dead CSS.

**Scope:**
- Decide the fix and prove it: `.dark`-prefixed restatement (specificity 0-3-0 beats
  Tailwind's 0-2-0 regardless of order), `!important` on the remap, or moving the remap
  after the last Tailwind block. Whichever is chosen, the *reason* must be verifiable in
  the built CSS, not assumed.
- Correct the comment in `frontend/src/index.css` (already rewritten in V5-14 to stop
  claiming the opposite) once the real mechanism is known.
- Sweep every `hover:bg-slate-*` / `hover:border-slate-*` usage in components afterwards —
  the fix must cover all of them, and the KPI/queue/drawer/settings screens should be
  checked in dark mode, not just the ones touched.

**Acceptance:** in dark mode, hovering a sidebar nav item, a table row action or a secondary
button paints a *dark* surface with readable text; verified in a real browser in both
themes; the built CSS shows the winning rule; `japanese-layout` e2e (which already runs
both themes) still green.

#### Done (2026-12-10)

**The fix: scope the hover restatement to `.dark`.** The hover rules were lifted out of the
unscoped remap block in `frontend/src/index.css` into their own block after the text remap,
each selector prefixed with `.dark`:

```css
.dark .hover\:bg-slate-100:hover,
.dark .hover\:bg-slate-200:hover { background-color: rgb(var(--c-sunken-strong)); }
```

`.dark .hover\:bg-slate-100:hover` is specificity **(0,3,0)** against Tailwind's
`.hover\:bg-slate-100:hover` at **(0,2,0)**, so it wins **regardless of source order** — no
`!important`, and no dependence on where Tailwind happens to emit the variant. The two
alternatives considered were rejected: `!important` on the whole remap would also make every
future override a fight, and moving the remap after Tailwind's last block re-breaks the
moment Tailwind changes its emission order (which is what broke it the first time).

**The defect was worse than filed.** The unscoped remap never worked in *either* theme:
light-mode hovers were also Tailwind's raw values rather than the token values, they merely
*looked* right because the two happen to coincide in light. Measured before the fix:

| | idle `color` | hover `background` |
|---|---|---|
| light · sidebar nav | `rgb(71,85,105)` | `rgb(241,245,249)` (raw slate-100) |
| dark · sidebar nav | `rgb(148,163,184)` | `rgb(241,245,249)` ❌ |
| dark · account trigger | `rgb(241,245,249)` | `rgb(241,245,249)` ❌ **white on white** |

After: dark hovers paint `rgb(51,65,85)` (`--c-sunken-strong`) and **light mode is
byte-identical to the baseline** — the property that matters most, since a dark fix that
regressed light would be worse than the bug.

**Accent hovers are restated only where the *idle* state is remapped** (`hover:text-red-500`
on a `text-slate-400` control, `hover:text-indigo-600`), so a hovered control cannot drop
from a light idle colour to a dark accent.

**Sweep of every `hover:` utility in `frontend/src`** (the scope bullet above). 36 usages
across 15 files resolve to 13 distinct utilities; **11 are now remapped and 2 are
deliberately not** (the e2e suite carries a dedicated case for 10 of the 11 —
`hover:text-red-600` shares its rule with `hover:text-red-500`):

| covered | where |
|---|---|
| `hover:bg-slate-50`, `hover:bg-slate-50/60`, `hover:bg-slate-100`, `hover:bg-slate-200` | sidebar nav + theme/language radios, queue rows, kanban/drawer/thread/modal icon buttons, settings + email tabs, analytics range pills, account menu, user rows |
| `hover:border-slate-300` | queue filter pills, sidebar sub-items, `InlineEditableText` |
| `hover:text-slate-600`, `hover:text-slate-700` | every icon button paired with a `text-slate-400`/`-500` idle, the conversation public/internal toggle |
| `hover:bg-red-50`, `hover:text-red-500`, `hover:text-red-600` | destructive actions (delete user, delete subtask, archive reference row, sign out) |
| `hover:text-indigo-600` | the subtask "add" action in the drawer |

| deliberately not remapped | why |
|---|---|
| `hover:bg-indigo-700` (`SettingsView` ×2, `.btn-primary`) | the *idle* `bg-indigo-600` is not remapped either — white on saturated indigo reads correctly in both themes, and this task's own first measurement recorded it as "fine". Remapping only the hover would make a primary button *lighten* on hover in dark mode. |
| `hover:shadow-md` (kanban card) | not a colour; unaffected by the token remap. |

**Verified four ways.**
1. **Built CSS, `dist/assets/index-ClW1nvGD.css` (35 388 bytes, 0 `@layer` markers).** The
   decisive evidence is that our rule is *still emitted first* and wins anyway:

   | rule | offset | |
   |---|---|---|
   | `.dark .hover\:bg-slate-100:hover,…` (ours) | 28 661 | **wins on specificity** |
   | `.hover\:bg-slate-100:hover{--tw-bg-opacity:1;…}` (Tailwind) | 31 690 | loses despite coming later |

   Same shape for `hover:text-indigo-600` (29 075 vs 32 052) and `hover:bg-red-50`
   (28 938 vs 31 591). Three traps in measuring this:
   - a plain `indexOf` for `.hover\:bg-slate-100:hover` finds *our* rule, because it is a
     substring of `.dark .hover\:bg-slate-100:hover`;
   - `\:` is an escaped colon **inside a class name**, so counting `:` toward specificity
     inflates Tailwind's selector to (0,3,0) and makes the two look tied;
   - **the offsets are not stable** — they shifted ~29 bytes when the in-app changelog prose
     was reworded, because Tailwind's content scanner reads every source file and emits a
     utility for anything that looks like a class name. The invariant to check is
     *"ours precedes Tailwind's and still wins"*, not the exact numbers.
2. **New e2e suite `frontend/e2e/dark-hover.spec.ts` — 20 tests, all passing** (10 utilities
   × 2 themes). It drives the cascade with synthetic `<button>` elements rather than through
   the app: the defect lives in the stylesheet, the pilot queue may legitimately be empty,
   and a synthetic button keeps the assertion about CSS instead of about whichever record
   happens to be loaded. No sign-in and no backend needed.
3. **Teeth-checked.** With the `.dark ` prefix stripped (the pre-fix form), the dark
   assertions fail with exactly the buggy values — `bg-slate-100` expected `rgb(51,65,85)`
   got `rgb(241,245,249)`; `text-indigo-600` expected `rgb(165,180,252)` got `rgb(79,70,229)`
   — while **both light-mode assertions still pass**, which is the independent proof that
   light mode was never governed by these rules.
4. **`tsc -b` + `vite build` clean; frontend unit suite 204/205** (the one failure is the
   pre-existing environmental `schemaContract`, see below).

**Traps recorded so they are not re-hit:**
- **The Google Fonts `<link>` stalls the whole navigation on this desktop.** `index.html`
  loads Poppins from the CDN and the inline no-flash `<script>` sits *after* that stylesheet
  link — a classic script blocks the HTML parser until every preceding stylesheet settles,
  so `DOMContentLoaded` waits out the stalled request too. Narrowing `waitUntil` from `load`
  to `domcontentloaded` changed **nothing**; the suite ran at ~48 s *per test* (16 min for
  the file). Aborting `fonts.googleapis.com` / `fonts.gstatic.com` with `page.route` cut it
  to 2.8 min and made the suite hermetic. The webfont is irrelevant to a cascade assertion.
- **The `schemaContract` failure is environmental, not a regression.** The spec reports "no
  GraphQL schema reachable"; the process on `:4000` answers **403 through the corporate
  proxy** and **404 direct**, so whatever is bound there is not the expected endpoint. A
  CSS-only change cannot affect GraphQL variable types.
- **A build run *before* the last edit proves nothing — and this one cost a false alarm.**
  An unescaped apostrophe in the new in-app changelog string (`the dark theme's`) terminated
  the single-quoted literal; Vite's parse error replaced the entire app with its error
  overlay, so `account-menu` test 4 and the first `japanese-layout` test both failed with
  symptoms that read as unrelated flakiness ("waiting for
  `[data-account-menu] button`", "login screen not visible"). `tsc -b` would have caught it,
  but the build had already run. **Re-run the build after the final edit, not before** — and
  when several e2e suites fail at once with *different* symptoms, suspect one broken module
  in the graph before suspecting the change under test.
- **`japanese-layout`'s cached e2e session is never refreshed.** `ensureSession()` begins
  with `if (existsSync(authFile)) return;`, so `e2e/.auth/ja-admin.json` is replayed forever.
  After a backend restart or any token-policy change the cached JWT is dead and the app
  bounces every signed-in test back to the login screen — the first such test fails with
  "login screen not visible" (or a password field that should be gone but is still present).
  The cache is gitignored; delete `frontend/e2e/.auth/*.json` and the next run re-signs in.
  This cost two red `japanese-layout` runs before the real cause was read off the spec.
- **The analytics screen's fixed settle wait is a race, and it was hardened.** The screen
  loop waits a blind `waitForTimeout(1500)` and then reads `main *` once. The analytics
  dashboard's data query can outlast that on a cold cache, so the one-shot count lands on
  the ~10-element loading placeholder (`RangeBar` + the loading box in `AnalyticsView`) and
  the "something rendered" guard reports a false "nothing rendered" — while the
  error-context snapshot, captured a moment later, shows the fully loaded dashboard. It
  passed in isolation and only failed under serial-suite load. The one-shot count is now a
  bounded `expect.poll` (15 s), which still fails on a genuinely blank screen. This is a
  pre-existing flake in the acceptance test, **not** a V5-19 regression: the hover fix is
  dark-mode-only CSS and this test runs in light mode, so it cannot affect element counts.

Changelog: frontend `2.0.0-dev.37` + in-app entry (user-facing — dark-mode hovers were
white-on-white).

## Open decisions to settle with the user (before/while executing)

1. ~~TLS~~ **Resolved (2026-12-09): Traefik terminates TLS on a local domain.** Remaining
   Traefik specifics to confirm during V5-1: the exact local domain name, whether the compose
   stack joins Traefik's existing network (and its network name), and whether `/ticket-api`
   is routed by Traefik directly to the api container or proxied through the web container's
   nginx (recommendation: Traefik-direct).
2. **V5-3:** clean pilot data vs demo data retained (recommendation: clean, env-gated demo).
3. **V5-5:** who is admin / agent / requester in the pilot group; user count.
4. **V5-6:** real SMTP host/credentials and from-address policy.
5. **V5-8:** Elasticsearch on the server or fallback mode (recommendation: fallback at ≤20 users).

## Suggested execution order

1. **V5-13** environment-completeness audit — do this **first**: V5-1's `.env` layout and
   Traefik paths are only as good as the env surface underneath them.
2. **V5-2** migration baseline — must precede real data and the final server deploy.
3. **V5-1** Ubuntu deployment behind Traefik (`/ticket` + `/ticket-api`, secrets + port
   hygiene from day one).
4. **V5-3** data strategy + working seed (needs V5-2's migrate path).
5. **V5-4** backups (do this before the group touches real data — hard gate).
6. **V5-17 (backend half)** permission-scoped search — **hard gate before V5-5**: today a
   requester's search returns user/audit docs; the pilot must not open with that leak.
   ✅ Done (2026-12-09) — gate cleared; the frontend half stays in step 9.
7. **V5-5** accounts + **V5-6** SMTP (the "make it real" pair).
8. **V5-14** header/account menu + **V5-15** role-aware controls (the "first login looks
   right" pair — do these before the group sees the app).
   ✅ V5-14 done (2026-12-10); **V5-19** (dark-mode hovers, filed out of V5-14) done the
   same day — it blocked nothing but made every dark hover unreadable.
9. **V5-16** filter dropdowns + **V5-18** SLA horizon → Settings + **V5-17 (frontend half)**
   grouped results (pilot UX batch).
10. **V5-7** localized validation errors + **V5-8** search-mode decision.
11. **V5-9** docs/Tailscale dormancy + **V5-12** runbook.
12. **V5-10** bundle splitting + **V5-11** coverage gate (debt; anytime after the pilot is up).

## Changelog locations

- Frontend: `frontend/CHANGELOG.md` + in-app page (Sidebar → "Changelog", data in `frontend/src/data/changelog.ts`)
- Backend: `backend/CHANGELOG.md`
- Ops/docs-only items (V5-9, V5-12): `docs/` site + `README.md`; no app changelog entry needed.