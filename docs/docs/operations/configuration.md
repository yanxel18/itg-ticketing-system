---
slug: /operations/configuration
title: Configuration
sidebar_position: 2
---

# Configuration

Every changeable value lives in a `.env` file, one per package. Both files are
gitignored; `.env.example` is committed as the reference.

## Backend

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | — | PostgreSQL connection string. **Required** |
| `JWT_SECRET` | — | Signing key. **Required**; refuses to start if missing or weak |
| `JWT_EXPIRES_IN` | `12h` | Token lifetime |
| `PORT` | `4000` | API port |
| `API_PREFIX` | *(empty)* | Subpath prefix for all HTTP routes |
| `CORS_ORIGINS` | *(empty)* | Extra allowed origins, comma-separated |
| `ELASTICSEARCH_NODE` | `http://localhost:9200` | Search index endpoint |
| `ELASTICSEARCH_ENABLED` | `true` | Set `false` to disable search integration |
| `RATE_LIMIT_DEFAULT` | `600` | Requests per minute, general |
| `RATE_LIMIT_AUTH` | `10` | Requests per minute, sign-in |
| `RATE_LIMIT_MUTATION` | `240` | Requests per minute, `reindexSearch` |
| `RATE_LIMIT_TTL_MS` | `60000` | Sliding window length |
| `TRUST_PROXY` | `loopback` | Express trust-proxy setting |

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
| `VITE_DEFAULT_LOGIN_EMAIL` | `admin@acmecorp.com` | Sign-in placeholder |

Frontend variables are **baked in at build time** by Vite and must be prefixed
`VITE_`. Changing one requires a rebuild, not a restart.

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

## Secrets

| Secret | Handling |
|---|---|
| `JWT_SECRET` | Required; the API will not start without a strong value |
| `DATABASE_URL` | Contains credentials; keep out of version control |
| SMTP password | Stored **encrypted** in the database, not in `.env` |
| TLS certificates | `certs/`, gitignored |

The SMTP password is encrypted with AES-256-GCM and stored in the database, so it
never lives in a config file. A bcrypt hash sits alongside it purely to answer
"is a password set?" without decrypting anything.

Rotate `JWT_SECRET` to invalidate every existing session at once.