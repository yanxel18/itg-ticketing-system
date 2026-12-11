# ITG Ticketing System

Enterprise ITSM ticketing system — a full-stack helpdesk for filing, triaging and
resolving IT tickets.

- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS + Zustand + Apollo Client
- **Backend:** NestJS + GraphQL (Apollo) + Prisma ORM + PostgreSQL 16
- **Auth:** JWT (HTTP + GraphQL guards) with RBAC — a permission catalog, role
  baselines and per-user grants
- **Real-time:** GraphQL subscriptions over WebSocket (`graphql-ws`) — live ticket
  sync, in-app notifications and online presence, with automatic reconnect
- **Infra:** Docker Compose (postgres + api + web) with a Traefik overlay for the
  production server; Docusaurus documentation site

## Features

- Ticket queue (table + kanban), detail drawer, public comments and internal notes,
  subtasks, tags, saved macros and category-based routing rules
- SLA tracking with an org-wide at-risk horizon, escalation and resolution metrics
- Analytics dashboard (trends, SLA compliance, per-agent workload)
- User management, roles and permissions, reference data, email (SMTP) notifications
- Universal access-scoped search (optional Elasticsearch, client-side fallback)
- Japanese / English UI and a dark / light theme

## Repository structure

```
.
├── frontend/                  # React SPA (Vite, Apollo, Zustand, Tailwind)
├── backend/                   # NestJS GraphQL API (Prisma, PostgreSQL, JWT, RBAC)
├── docs/                      # Docusaurus documentation site (run `npm start` inside it)
├── scripts/                   # Operations scripts (backup-db.sh)
├── docker-compose.yml         # postgres + api + web services
├── docker-compose.traefik.yml # production overlay — Traefik subpath routing + TLS
├── .env.example               # root env for docker compose (the deployer's single edit point)
├── AGENTS.md                  # Agent working agreements and task log
├── PROJECT_STATUS.md          # Progress tracker
└── TODO_V2.md … TODO_V6.md    # Versioned backlogs (V2–V6)
```

## Documentation

The full documentation site (installation, configuration, security, the UI guide,
the real-time API reference and the operations runbooks) lives in [`docs/`](docs/):

```cmd
cd docs
npm install
npm start        # http://localhost:3000
```

Build it with `npm run build` and serve the result with `npm run serve`.

## Services

| Service    | Description                   | Default URL                             |
| ---------- | ----------------------------- | --------------------------------------- |
| `web`      | Frontend SPA (nginx in Docker) | http://localhost:8080                   |
| `api`      | GraphQL API + health endpoint | http://localhost:4000/graphql, /health  |
| `postgres` | PostgreSQL 16 database        | localhost:5432 (ticketing/ticketing)    |

## Quick start — local development (CLI)

Run the frontend and backend directly — **no docker compose needed for the app**
(only the database container is required):

```cmd
start-dev.cmd
```

This opens two windows: the backend (NestJS GraphQL on **:4000**) and the
frontend (Vite dev server on **:5173**, bound to all interfaces). Both read their
configuration from the local `.env` files (gitignored) — see
[`backend/.env.example`](backend/.env.example) and
[`frontend/.env.example`](frontend/.env.example).

The Vite port and base path are configurable: the base path via `VITE_BASE_PATH`
in `frontend/.env`, the port via `npm run dev -- --port <n>` in `frontend/`.

### Database

The backend expects PostgreSQL on `localhost:5432` (see `backend/.env`). The repo's
docker-compose file can provide just the database:

```bash
docker compose up -d postgres   # only the DB container; the app runs via CLI
cd backend
npx prisma migrate deploy       # creates the tables (0_init baseline)
npm run prisma:seed             # demo data (optional)
```

> **`npx prisma db seed` does not work here.** `backend/package.json` declares no
> `prisma` → `seed` block, so that command is a silent no-op. Use the npm script
> above.
>
> The seed is idempotent (`upsert`s, and tickets only when the table is empty). With
> the demo profile (`SEED_DEMO_DATA=true`) it creates users with the known password
> `Passw0rd!` — **do not seed production**. A clean pilot seed (`SEED_DEMO_DATA=false`,
> the default) instead builds a bootstrap admin from `SEED_ADMIN_*` and refuses a
> built-in password.

### Signing in

Sign-in is by **username** (not email). With the demo seed the administrator is
`ad0000001` / `Passw0rd!`. With a clean pilot seed, use the `SEED_ADMIN_USERNAME` /
`SEED_ADMIN_PASSWORD` you set in the root `.env`.

## Production deployment (Ubuntu + Traefik)

The server deployment layers the Traefik overlay on top of the base stack. The
overlay routes the app under a subpath (frontend `/ticket`, backend `/ticket-api`),
terminates TLS at Traefik and publishes **no** ports — Traefik is the only
entrypoint.

Fill the root `.env` first (copy `.env.example`); the pilot subpath layout is:

```
API_PREFIX=/ticket-api
VITE_BASE_PATH=/ticket/
VITE_API_URL=/ticket-api/graphql
TRAEFIK_WEB_PATH=/ticket
CORS_ORIGINS=https://<the domain Traefik serves the app on>
CORS_ALLOW_LOCALHOST=false
```

Then bring the stack up in order (migrations are an explicit one-shot, never run on
every container start):

```bash
docker compose -f docker-compose.yml -f docker-compose.traefik.yml up -d postgres
docker compose -f docker-compose.yml -f docker-compose.traefik.yml \
  run --rm api npm run prisma:migrate        # applies 0_init; safe to re-run
docker compose -f docker-compose.yml -f docker-compose.traefik.yml \
  run --rm api node dist/prisma/seed.js      # SEED_* read from the root .env
docker compose -f docker-compose.yml -f docker-compose.traefik.yml up -d --build
```

The overlay fails fast (`${VAR:?…}`) when `API_PREFIX`, `TRAEFIK_NETWORK` or
`TRAEFIK_WEB_PATH` is missing, so a half-filled `.env` cannot half-deploy. Full
step-by-step instructions, the environment reference and troubleshooting are in
[`docs/docs/operations/installation.md`](docs/docs/operations/installation.md).

> For local / full-stack Docker without Traefik, `docker compose up --build` serves
> the app at http://localhost:8080 with the root layout (`/graphql`, `/health`).

## Network access

Both dev servers listen on all interfaces, so the app is reachable from the LAN (and
from any Tailscale device when Tailscale is enabled). Tailscale is currently
**dormant** — it was only used to reach the dev box from home; the capability is kept
so it can be re-enabled later. The production target is the Ubuntu server behind
Traefik above.

## Environment variables

Configuration is env-driven on both sides; there are three `.env.example` files:

- **`.env.example`** (repo root) — the docker-compose interpolation source and the
  single place a deployer edits for a server deployment (database, `JWT_SECRET`,
  `API_PREFIX`, CORS, rate limits, seed profile, Traefik overlay, web build args).
- **`backend/.env.example`** — backend for the CLI route (database URL, JWT secret,
  port, SMTP encryption key, rate limits).
- **`frontend/.env.example`** — frontend build-time `VITE_*` values (title, API URL,
  base path, dev proxy target).

Required secrets (`JWT_SECRET`, `POSTGRES_PASSWORD`, `SMTP_ENC_KEY`, seed admin
password) are enforced fail-fast; generate them with the commands noted inline in the
examples. Never commit a filled `.env`.

## Testing

- **Frontend:** Vitest + Testing Library (`frontend/`, `npm test`) — 90% coverage
  gate on the store/API layers; Playwright e2e in `frontend/e2e/`.
- **Backend:** Vitest (`backend/`, `npm test`) — 90% coverage gate.

Run suites **sequentially** on a shared desktop — concurrent runs starve the
bcrypt-heavy backend specs.

## Status

See [`PROJECT_STATUS.md`](PROJECT_STATUS.md) for the progress tracker and
`TODO_V2.md` … `TODO_V6.md` for the versioned backlogs. Current phase: **Version 6
(real-time updates & dynamic sync)** — V6-1…V6-5 complete; the Redis scale path
(V6-6) is deferred until a second API instance is deployed.
