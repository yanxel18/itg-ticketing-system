---
slug: /operations/installation
title: Installation
sidebar_position: 1
---

# Installation

## Requirements

| Requirement | Version | Notes |
|---|---|---|
| Node.js | 20 or above | Both packages |
| PostgreSQL | 14 or above | Or run the provided container |
| npm | 10 or above | Ships with Node |
| Elasticsearch | 8.x | **Optional** — search degrades gracefully |

## 1. Get the code

```bash
git clone https://github.com/yanxel18/itg-ticketing-system.git
cd itg-ticketing-system
```

## 2. Start PostgreSQL

The repository's `docker-compose.yml` provides the database:

```bash
docker compose up -d postgres
```

It listens on `localhost:5432`. Elasticsearch, if you want it, runs separately:

```bash
docker run -d --name ticketing-elasticsearch \
  -p 9200:9200 -e discovery.type=single-node \
  docker.elastic.co/elasticsearch/elasticsearch:8.13.0
```

## 3. Configure the backend

```bash
cd backend
copy .env.example .env      # Windows
# cp .env.example .env      # Linux/macOS
```

Then edit `.env`. **`JWT_SECRET` is mandatory** — generate one:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

The API **refuses to start** with a missing or well-known weak secret. This is
intentional: silently falling back to a default secret would be discovered only
when it was exploited.

## 4. Install and configure the frontend

```bash
cd ../frontend
npm install
copy .env.example .env
npm install
```

The defaults (`VITE_BASE_PATH=/`, `VITE_API_URL=/graphql`) work for a root-layout
deployment. See [Configuration](./configuration) for a subpath deployment.

## 5. Apply the schema

### CLI route (what this page walks through)

The schema is managed by the `prisma/migrations/` baseline (`0_init`, created
2026-12-09 from the current `schema.prisma`). On a fresh database:

```bash
cd ../backend
npx prisma migrate deploy   # creates all 14 tables + the _prisma_migrations bookkeeping
npm run prisma:seed         # demo data — see the warning below
```

- **Schema changes from now on go through `prisma migrate dev`** (local
  development): it generates a new migration folder from the diff between
  `schema.prisma` and a shadow database, then applies it. `prisma db push` is
  no longer part of the documented workflow.
- **Databases created with `db push` before the baseline existed** have all the
  tables but no `_prisma_migrations` bookkeeping. Mark the baseline as applied
  once — `npx prisma migrate resolve --applied 0_init` — rather than
  re-creating anything. (This repository's development database has already
  been baselined this way, and a `migrate diff --from-url` drift check reports
  no differences.)
- **`npx prisma db seed` is a silent no-op.** `backend/package.json` declares no
  `prisma` → `seed` block, so Prisma has no seed command to run: it exits `0` and
  prints nothing. **The working command is the npm script:**

  ```bash
  npm run prisma:seed     # runs: ts-node prisma/seed.ts
  ```

  Verified: `prisma db seed` produced no seed output and no rows; the npm script is
  the real path.

Seeding creates the demo users (password `Passw0rd!`), tickets, comments,
subtasks, macros, routing rules, permissions and email templates. It is
**idempotent by design** — users, permissions, role grants, macros, routing rules,
reference values and email templates are `upsert`ed, and the ticket block runs
only when `ticket.count() === 0`. **Skip the seed on a real deployment** — it
inserts demo data and a known password.

### Docker route (`docker compose up --build`)

The `api` container **does not touch the schema on start** (TODO_V5 #V5-2): its
CMD is just `node dist/src/main.js`. Migrations are an explicit one-shot step —
run it after postgres is healthy and before the API comes up:

```bash
docker compose up -d postgres
docker compose run --rm api npm run prisma:migrate   # applies 0_init; safe to re-run
```

The one-shot step runs **inside the image** — the `prisma` CLI is a runtime
dependency, so it needs no host toolchain and downloads nothing from the
registry. Order matters: `ReferenceService.onModuleInit` upserts the reference
values on boot and fails to start against an unmigrated database.

The container still **does not seed**. A from-nothing Docker install comes up
with **zero users**, and every sign-in attempt fails until you seed it.

**You cannot seed from inside the container.** `prisma:seed` runs `ts-node`, and
`ts-node` is a **devDependency** that the Dockerfile's
`npm prune --omit=dev` removes from the run stage. Verified against the built
image: `node_modules/ts-node` is **absent**. So seed against the *published*
database port from the host instead:

```bash
cd backend
npm install                       # needs ts-node, i.e. not --omit=dev
npm run prisma:seed               # DATABASE_URL from backend/.env -> localhost:5432
docker compose up --build -d
```

### The root `.env` is mandatory for the compose stack

`docker-compose.yml` contains **no secrets and no server-specific values** —
everything is interpolated from a root `.env` (copy the repository-root
`.env.example` and fill it in). Required variables fail fast with an
instruction instead of booting on a default:

```bash
copy .env.example .env      # repository root (not backend/)
# then set POSTGRES_PASSWORD and JWT_SECRET at minimum
docker compose up -d --build
```

Two gotchas:

- **`POSTGRES_PASSWORD` only applies on first initialization** of the
  `pgdata` volume. If the volume already exists (e.g. created by an older
  compose file with hardcoded credentials), changing the value here does
  nothing to the database — either `ALTER USER` inside the container or
  recreate the volume (data loss).
- On a real server, **do not publish Postgres** — set `POSTGRES_PORT` to a
  free port or remove the mapping in `docker-compose.yml` (tracked as
  V5-1 port hygiene).

The web container's nginx configuration is rendered from environment at
container start (`APP_BASE_PATH`, `API_GRAPHQL_PATH`, `API_HEALTH_PATH`,
`API_PROXY_TARGET`), so a subpath or gateway deployment is an `.env` change,
never a code edit. The `VITE_*` values are baked into the bundle at build
time — changing one requires `docker compose build`, not just a restart.
See [Configuration](./configuration).

## 6. Run it

From the repository root:

```cmd
start-dev.cmd
```

This opens two windows — the API on port 4000 and the frontend on port 5173 —
and checks its prerequisites first, warning if nothing is listening on 5432.

Or run them yourself:

```bash
cd backend  && npm run start:dev
cd frontend && npm run dev
```

Then open **http://localhost:5173**.

## 7. Sign in

Use a seeded account, for example the admin username `ad0000001`. Change the
password immediately on any environment that is reachable by others.

## Verifying the installation

```bash
# API health (prefixed layout uses /ticketing-api/v1/health)
curl http://localhost:4000/health
```

```bash
# Backend tests
cd backend && npm test

# Frontend tests
cd frontend && npm test
```

## Over Tailscale

The system is designed to run over a tailnet. The Vite dev server binds all
interfaces, so the app is reachable at `http://<tailscale-ip>:5173` from any
device on the tailnet. The API binds `0.0.0.0:4000`.

For HTTPS, place `tailscale cert` output in `certs/`. Certificates are
gitignored — never commit them.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| API will not start | Missing or weak `JWT_SECRET` | Generate a strong secret |
| `Can't reach database` | PostgreSQL not running | `docker compose up -d postgres` |
| `/graphql` returns 404 | A prefix is configured | Use `<prefix>/graphql` |
| Login fails for everyone | Seed not applied | `npm run prisma:seed` (not `prisma db seed` — see [step 5](#5-apply-the-schema)) |
| `P3005 — No migration found` | Checkout predates the `prisma/migrations/` baseline (2026-12-09) | Run from a current checkout; then `npx prisma migrate deploy` |
| Search returns nothing | Elasticsearch down | Expected; check `ELASTICSEARCH_NODE` |
| Outbox is empty | SMTP not configured | Normal — see [Email](../ui/email-notifications) |
| Sign-in rate limited | 10 attempts/min | Wait, or check `RATE_LIMIT_AUTH` |