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
npm run prisma:seed         # seed profile per SEED_DEMO_DATA — see below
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

The seed has **two profiles** (TODO_V5 V5-3), selected by `SEED_DEMO_DATA`:

- **`false` (default) — clean pilot profile:** permission catalog, role
  baselines, reference values, email templates and a bootstrap admin created
  from `SEED_ADMIN_USERNAME` / `SEED_ADMIN_EMAIL` / `SEED_ADMIN_NAME` /
  `SEED_ADMIN_PASSWORD`. The seed **refuses to create the admin without
  `SEED_ADMIN_PASSWORD`** — there is no built-in password on a real
  deployment. No demo staff, macros, routing rules or tickets.
- **`true` — demo profile:** the full demo roster on top of the configuration
  data (9 users including admin `ad0000001` / `Passw0rd!`, 4 macros, 6 routing
  rules, 10 tickets), for presentations only.

Seeding is **idempotent by design**: users, permissions, role grants, macros,
routing rules, reference values and email templates are `upsert`ed, the ticket
block runs only when `ticket.count() === 0`, and the bootstrap admin is created
only when no ADMIN account exists — so re-running is a no-op and never resets
an existing admin's password.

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

A from-nothing Docker install comes up with **zero users** — sign-in fails
until you seed. The seed **does run inside the image** (TODO_V5 V5-3): the
compiled `dist/prisma/seed.js` ships in the run stage (its dependencies —
`@prisma/client`, `bcryptjs`, `nodemailer` — are runtime dependencies), so the
one-shot seed needs no ts-node and no host toolchain:

```bash
docker compose up -d postgres
docker compose run --rm api npm run prisma:migrate    # applies 0_init
docker compose run --rm api node dist/prisma/seed.js  # SEED_* read from the root .env
docker compose up -d --build
```

The seed reads `SEED_DEMO_DATA` / `SEED_ADMIN_*` from the root `.env` (compose
passes them to the api container). With the default clean profile and no
`SEED_ADMIN_PASSWORD` set, the seed refuses with an instruction instead of
creating an admin with a built-in password. `prisma:seed` (the ts-node script)
still works **on the host** for CLI development; inside the image only the
compiled form exists — `ts-node` is a devDependency that
`npm prune --omit=dev` removes from the run stage.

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

## Production server (Ubuntu + Traefik)

The pilot deployment runs behind Traefik on an Ubuntu server: TLS terminates
at Traefik, the app is served at `https://<domain>/ticket/` and the API at
`https://<domain>/ticket-api/`. A compose overlay —
`docker-compose.traefik.yml` — layers on top of the base stack and is never
used alone:

```bash
docker compose -f docker-compose.yml -f docker-compose.traefik.yml up -d --build
```

What the overlay changes (every item verified end-to-end in a local Traefik
simulation on 2026-12-09):

- **Publishes no ports.** Traefik is the only entrypoint and Postgres stays
  on the internal network. The overlay uses the `!reset` YAML tag to drop the
  base file's port mappings instead of appending to them — that needs
  **Docker Compose v2.24+**.
- **Traefik-direct routing.** `api` and `web` join Traefik's external network
  (`TRAEFIK_NETWORK`) and carry router labels: `PathPrefix(<API_PREFIX>)` →
  api, `PathPrefix(<TRAEFIK_WEB_PATH>)` → web. The web container's nginx
  API-proxy locations go unused — the browser talks to Traefik on both
  subpaths and nothing double-proxies.
- **`TRUST_PROXY=1` is hard-pinned for the api.** Traefik reaches the api
  over the docker network, not loopback, so the default `loopback` value
  would not trust its `X-Forwarded-For` and every client would share one
  rate-limit bucket. Verified: with the sign-in limit at 2/min, one client
  was throttled on its third attempt while a second client signed in
  successfully in the same window. **Do not set `TRUST_PROXY` in the server
  `.env`** — the pin overrides it by design.
- **Bare `/ticket` → 301 `/ticket/`** via a redirectregex middleware, so both
  spellings land on the app.

### Server `.env`

Everything comes from the root `.env` — see the "Production server" section
of `.env.example`: the subpath layout (`API_PREFIX=/ticket-api`,
`VITE_BASE_PATH=/ticket/`, `VITE_API_URL=/ticket-api/graphql`,
`CORS_ORIGINS=https://<domain>`, `CORS_ALLOW_LOCALHOST=false`) plus
`TRAEFIK_NETWORK`, `TRAEFIK_ENTRYPOINT`, `TRAEFIK_TLS`,
`TRAEFIK_CERT_RESOLVER`, `TRAEFIK_SCHEME` and `TRAEFIK_WEB_PATH`. The overlay
fails fast (`${VAR:?…}`) when `API_PREFIX`, `TRAEFIK_NETWORK` or
`TRAEFIK_WEB_PATH` is missing, so a half-filled `.env` cannot half-deploy.

### Deploy order

Migrations are an explicit one-shot step (V5-2), and `ReferenceService` seeds
reference values on boot — which fails against an unmigrated database:

```bash
docker compose -f docker-compose.yml -f docker-compose.traefik.yml up -d postgres
docker compose -f docker-compose.yml -f docker-compose.traefik.yml \
  run --rm api npm run prisma:migrate
# clean pilot profile: bootstrap admin from SEED_ADMIN_* in the server .env;
# pilot accounts are then created in-app (User Management, V5-5)
docker compose -f docker-compose.yml -f docker-compose.traefik.yml \
  run --rm api node dist/prisma/seed.js
docker compose -f docker-compose.yml -f docker-compose.traefik.yml up -d --build
```

### Traefik version matters on Docker Engine 29

Docker Engine 29 dropped old API versions: on Engine 29.1.3 a `v1.41` API
request is rejected with `400` while `v1.51`+ succeeds. The Traefik **v3.5**
docker client pins API `v1.24`, so its provider dies at boot with
`API returned a 400 (Bad Request)` and registers zero routers. **Traefik
3.8.1 works** on the same engine. If the Traefik log shows that 400 and no
routers appear, upgrade the Traefik image — `DOCKER_API_VERSION` does not
help, the client ignores it.

### Verifying on the server

```bash
curl -I https://<domain>/ticket/          # 200
curl -I https://<domain>/ticket           # 301 -> /ticket/
curl https://<domain>/ticket-api/health   # {"status":"ok",...}
```

Then sign in at `https://<domain>/ticket/`.

Two acceptance items are **server-dependent and cannot be verified locally**:
TLS certificate issuance (needs the public domain and the ACME resolver) and
survival of a server reboot. Check both after the first deploy.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Traefik log: `API returned a 400`, zero routers | Traefik image older than the Docker Engine 29 API floor | Upgrade the Traefik image (3.8.1 verified working) |
| `/ticket` or its assets 404 behind Traefik | `TRAEFIK_WEB_PATH` not paired with `VITE_BASE_PATH` | The two must match (the former without the trailing slash); rebuild the web image after changing it |
| API will not start | Missing or weak `JWT_SECRET` | Generate a strong secret |
| `Can't reach database` | PostgreSQL not running | `docker compose up -d postgres` |
| `/graphql` returns 404 | A prefix is configured | Use `<prefix>/graphql` |
| Login fails for everyone | Seed not applied | Run the seed one-shot — compose: `docker compose run --rm api node dist/prisma/seed.js`; CLI: `npm run prisma:seed` (not `prisma db seed` — see [step 5](#5-apply-the-schema)) |
| `P3005 — No migration found` | Checkout predates the `prisma/migrations/` baseline (2026-12-09) | Run from a current checkout; then `npx prisma migrate deploy` |
| Search returns nothing | Elasticsearch down | Expected; check `ELASTICSEARCH_NODE` |
| Outbox is empty | SMTP not configured | Normal — see [Email](../ui/email-notifications) |
| Sign-in rate limited | 10 attempts/min | Wait, or check `RATE_LIMIT_AUTH` |