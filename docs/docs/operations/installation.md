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

```bash
cd ../backend
npx prisma migrate deploy
npx prisma db seed
```

Seeding creates the demo users, tickets, macros and routing rules. **Skip the
seed on a real deployment** — it inserts demo data.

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

Use a seeded account, for example `admin@acmecorp.com`. Change the password
immediately on any environment that is reachable by others.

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
| Login fails for everyone | Seed not applied | `npx prisma db seed` |
| Search returns nothing | Elasticsearch down | Expected; check `ELASTICSEARCH_NODE` |
| Outbox is empty | SMTP not configured | Normal — see [Email](../ui/email-notifications) |
| Sign-in rate limited | 10 attempts/min | Wait, or check `RATE_LIMIT_AUTH` |