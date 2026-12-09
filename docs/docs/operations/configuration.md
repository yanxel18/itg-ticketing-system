---
slug: /operations/configuration
title: Configuration
sidebar_position: 2
---

# Configuration

Every changeable value lives in a `.env` file. There are three: the
**repository root** (the `docker compose` interpolation source — secrets and
server-specific values), plus one **per package** (`backend/.env` and
`frontend/.env` for the non-Docker dev route). All are gitignored; the
committed `.env.example` files are the reference for each.

No deployment-specific value — host, port, path, key — may live in code or a
committed file (TODO_V5 #V5-13); a guard test in each package fails the suite
if a variable is read from the environment but missing from its `.env.example`.

## Backend

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | — | PostgreSQL connection string. **Required** |
| `JWT_SECRET` | — | Signing key. **Required**; refuses to start if missing or weak |
| `JWT_EXPIRES_IN` | `12h` | Token lifetime |
| `PORT` | `4000` | API port |
| `API_PREFIX` | *(empty)* | Subpath prefix for all HTTP routes |
| `CORS_ORIGINS` | *(empty)* | Extra allowed origins, comma-separated |
| `CORS_ALLOW_LOCALHOST` | `true` | Allow `localhost`/`127.0.0.1` browser origins — dev convenience; set `false` on a real deployment |
| `SMTP_ENC_KEY` | *(empty)* | AES-256-GCM key for stored SMTP passwords — **required in production** |
| `ELASTICSEARCH_NODE` | `http://localhost:9200` | Search index endpoint |
| `ELASTICSEARCH_ENABLED` | `true` | Set `false` to disable search integration |
| `RATE_LIMIT_DEFAULT` | `600` | Requests per minute, general |
| `RATE_LIMIT_AUTH` | `10` | Requests per minute, sign-in |
| `RATE_LIMIT_MUTATION` | `240` | Requests per minute, `reindexSearch` |
| `RATE_LIMIT_TTL_MS` | `60000` | Sliding window length |
| `TRUST_PROXY` | `loopback` | Express trust-proxy setting |
| `SEED_DEMO_DATA` | `false` | Seed profile (TODO_V5 V5-3): `false` = clean pilot profile (configuration data + bootstrap admin); `true` = demo roster |
| `SEED_ADMIN_USERNAME` / `SEED_ADMIN_EMAIL` / `SEED_ADMIN_NAME` | `admin` / `admin@localhost` / `System Administrator` | Bootstrap-admin identity for a clean DB that has no ADMIN account yet |
| `SEED_ADMIN_PASSWORD` | *(empty)* | **Required** when the clean seed must create the bootstrap admin — the seed refuses a built-in password |

### Rate-limit defaults are deliberately generous

This is an internal tool used by authenticated staff. A limit that fires during
normal use is worse than no limit at all, so the general tier is high. The auth
tier is tight because credentials are the brute-force target.

`reindexSearch` sits between the two: it is the only mutation that scans every
table.

### `TRUST_PROXY` matters behind a reverse proxy

`TRUST_PROXY` controls how the client IP is derived for the rate-limit bucket:

| Value | Meaning |
|---|---|
| `loopback` | Trust only loopback peers (default) — a local nginx or Traefik |
| `1` | Trust exactly one proxy hop |
| `10.0.0.0/8` | Trust a specific range |
| `*` | Trust everything — **direct exposure only, not recommended** |

Trusting the forwarded header unconditionally would let any client forge its own
address and dodge the limit, so every request would share one bucket. Widen it
deliberately.

## Frontend

| Variable | Default | Purpose |
|---|---|---|
| `VITE_APP_TITLE` | `AcmeCorp ITSM` | Sidebar header and browser tab |
| `VITE_APP_SUBTITLE` | `Enterprise Workspace` | Subtitle under the title |
| `VITE_API_URL` | `/graphql` | GraphQL endpoint |
| `VITE_BASE_PATH` | `/` | Path the app is served under |
| `VITE_DEFAULT_LOGIN_USERNAME` | `ad0000001` | Sign-in placeholder |

Frontend variables are **baked in at build time** by Vite and must be prefixed
`VITE_`. Changing one requires a rebuild, not a restart.

`VITE_DEV_PROXY_TARGET` (frontend `.env.example`) is the exception: it is read
by `vite.config.ts` only, decides where the **dev-server** proxy forwards API
requests, and never reaches the bundle.

## Docker Compose — the root `.env`

`docker-compose.yml` holds no secrets and no server-specific values. Every
deployment-specific input is interpolated from the **repository-root** `.env`;
required variables (`POSTGRES_PASSWORD`, `JWT_SECRET`) use the `${VAR:?message}`
form, so `docker compose up` fails immediately with instructions instead of
booting on a default.

| Variable | Purpose |
|---|---|
| `POSTGRES_USER` / `POSTGRES_DB` | Database name/user (default `ticketing`) |
| `POSTGRES_PASSWORD` | **Required.** Applies only on first volume initialization — changing it later does nothing to an existing `pgdata` volume |
| `POSTGRES_PORT` | Host port the container publishes (default `5432`; do not publish on a real server — V5-1) |
| `JWT_SECRET` | **Required.** Passed through to the api container |
| `JWT_EXPIRES_IN`, `CORS_ORIGINS`, `CORS_ALLOW_LOCALHOST`, `SMTP_ENC_KEY`, `TRUST_PROXY`, `RATE_LIMIT_*`, `ELASTICSEARCH_*` | Passed through to the api container (same meanings as the backend table) |
| `SEED_DEMO_DATA`, `SEED_ADMIN_USERNAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, `SEED_ADMIN_PASSWORD` | Passed through to the api container for the one-shot seed run (`docker compose run --rm api node dist/prisma/seed.js`); the long-running server ignores them |
| `API_PREFIX` | Backend subpath prefix; also feeds the nginx health-proxy path |
| `VITE_APP_TITLE`, `VITE_APP_SUBTITLE`, `VITE_API_URL`, `VITE_BASE_PATH`, `VITE_DEFAULT_LOGIN_USERNAME` | **Build args** for the web image — baked into the bundle; rebuild to change |
| `WEB_PORT` | Host port of the web container (default `8080`) |
| `APP_BASE_PATH`, `API_GRAPHQL_PATH`, `API_HEALTH_PATH`, `API_PROXY_TARGET` | nginx template variables, rendered at container start; default to the `VITE_*`/`API_PREFIX` values and only need overriding when the browser-facing and nginx-facing paths differ |

The web container's nginx config is an **envsubst template**
(`frontend/nginx/default.conf.template`), so the root layout (`/`), a subpath
(`/ticket/`) or a gateway-fronted deployment is an `.env` change — never a code
edit or a rebuild of nginx logic.

## Deployment layouts

| Layout | Frontend | API | Settings |
|---|---|---|---|
| Root | `/` | `/graphql` | Defaults |
| Subpath | `/ticketing/` | `/ticketing-api/v1/graphql` | `VITE_BASE_PATH=/ticketing/` and `API_PREFIX=/ticketing-api/v1` |

For a subpath deployment the dev proxy derives its rule from `VITE_API_URL`, so
setting it is enough locally. For an external gateway, give an absolute URL:

```text
VITE_API_URL=https://api.example.com/ticketing-api/v1/graphql
```

### A common mistake

When `API_PREFIX` is set, an unprefixed `/graphql` returns **404**. This looks
identically to "the API is down" but is not. The health endpoint moves under the
prefix too.

Empty variables keep the root layout, so `docker compose` is unaffected by the
subpath settings.

### The Traefik overlay

On the pilot server the base stack is layered with `docker-compose.traefik.yml`
(see [Installation → Production server](./installation#production-server-ubuntu--traefik)).
It adds six variables to the root `.env` — `TRAEFIK_NETWORK`,
`TRAEFIK_ENTRYPOINT`, `TRAEFIK_TLS`, `TRAEFIK_CERT_RESOLVER`, `TRAEFIK_SCHEME`,
`TRAEFIK_WEB_PATH` — all documented in `.env.example`, and it **pins
`TRUST_PROXY=1`** for the api so sign-in rate limiting buckets per real client
behind Traefik instead of per Traefik. Do not set `TRUST_PROXY` in the server
`.env`; the pin overrides it by design. `TRAEFIK_WEB_PATH` must pair with
`VITE_BASE_PATH` (the former without the trailing slash) or the bundle's asset
URLs 404 behind the router.

## Secrets

| Secret | Handling |
|---|---|
| `JWT_SECRET` | Required; the API will not start without a strong value |
| `POSTGRES_PASSWORD` | Required by compose; keep out of version control |
| `DATABASE_URL` | Contains credentials; keep out of version control |
| `SMTP_ENC_KEY` | Encryption key for the stored SMTP password — required in production; back it up with the database (a restore without it decrypts nothing) |
| SMTP password | Stored **encrypted** in the database, not in `.env` |
| TLS certificates | `certs/`, gitignored |

The SMTP password is encrypted with AES-256-GCM and stored in the database, so it
never lives in a config file. A bcrypt hash sits alongside it purely to answer
"is a password set?" without decrypting anything.

Rotate `JWT_SECRET` to invalidate every existing session at once.

The `.env` itself is backed up daily alongside the database — a restore
without it signs everyone out and decrypts nothing. See
[Backups & Restore](./backups).