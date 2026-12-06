# 🔒 Security Audit — Enterprise ITSM Ticketing System

**v2 backlog item #5.** Performed 2026-12-06/07 against `main` (backend NestJS +
GraphQL + Prisma, frontend React/Vite SPA, PostgreSQL). Findings are listed with
severity, resolution status, and rationale. Severity uses CVSS-style criticality
relative to this deployment (tailnet/CLI, no public internet exposure yet).

## Summary

| ID | Finding | Severity | Status |
|----|---------|----------|--------|
| F1 | Weak/default JWT signing secret | **High** | ✅ Fixed |
| F2 | Public `register` mutation (unauthenticated account creation) | **High** | ✅ Fixed |
| F3 | CORS reflects any origin (`origin: true`) with credentials | **Medium** | ✅ Fixed |
| F4 | No brute-force protection on login | **Medium** | ✅ Fixed |
| F5 | Dependency vulnerabilities (`npm audit`: 5 high) | **High** | ✅ 1 fixed via override; 1 accepted (dev-only, breaking) |
| F6 | Bcrypt work factor 10 | **Low** | ✅ Fixed (raised to 12) |
| F7 | No input validation on register/createUser passwords & emails | **Medium** | ✅ Fixed |
| F8 | GraphQL introspection + no depth/complexity limits | **Low** | 📝 Accepted risk (documented) |
| F9 | Public `/health` endpoint exposes DB status | **Low** | 📝 Accepted risk (documented) |
| F10 | Permission names leaked in 403 error messages | **Info** | 📝 Accepted risk (documented) |
| F11 | JWT stored in `localStorage` (XSS-stealable) | **Info** | 📝 Accepted risk (documented) |
| F12 | No security headers (CSP/HSTS) in dev; nginx config minimal | **Low** | 📝 Recommendation (deferred to #6 subpath deployment) |

## Details

### F1 — Weak/default JWT signing secret (High) — ✅ Fixed
- **Was:** `app.module.ts` fell back to `'dev-secret-change-me'` when `JWT_SECRET`
  was unset; `backend/.env`, `.env.example`, and `docker-compose.yml` shipped
  `change-me-in-production`. Anyone knowing the published default could forge an
  ADMIN token.
- **Fix:** new `backend/src/auth/jwt-secret.ts` (`resolveJwtSecret`) — the API
  now **fails fast at startup** when the secret is missing, well-known/weak
  (case-insensitive blocklist), or shorter than 32 chars. `backend/.env` received
  a freshly generated 96-hex-char random secret (file is gitignored; verified
  never committed). `.env.example` documents generation via
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
- **Note:** rotating the secret invalidates all existing sessions (users sign in
  again). `docker-compose.yml` still uses the placeholder — compose deployments
  must set a real `JWT_SECRET` env var (the API now refuses to boot otherwise).
- **Tests:** `backend/test/auth/jwt-secret.spec.ts` (4 tests).

### F2 — Public `register` mutation (High) — ✅ Fixed
- **Was:** `auth.resolver.ts` marked `register` as `@Public()` — anyone could
  create accounts (default role REQUESTER) without authentication, enabling
  spam/placeholder accounts in an enterprise ITSM. The frontend never calls it.
- **Fix:** removed `@Public()` — `register` now requires a valid session token.
  Admin-managed account creation remains via `createUser` (`USER_MANAGE`
  permission). Full user administration lands with v2 #10/#16.
- **Tests:** resolver spec updated; guard behavior already covered by
  `test/permissions/guards.spec.ts`.

### F3 — CORS reflect-any-origin (Medium) — ✅ Fixed
- **Was:** `app.enableCors({ origin: true, credentials: true })` echoed any
  requesting origin, allowing malicious sites to make credentialed cross-origin
  calls against the API.
- **Fix:** `backend/src/main.ts` now uses an allowlist callback: `localhost` /
  `127.0.0.1` on any port, plus explicit origins from the `CORS_ORIGINS` env var
  (comma-separated). Requests without an `Origin` header (curl, server-to-
  server, the Vite dev proxy) are unaffected.
- **Note:** the frontend calls the API same-origin through the Vite proxy, so
  the allowlist does not impact normal usage.

### F4 — No login brute-force protection (Medium) — ✅ Fixed
- **Was:** unlimited login attempts; no lockout, no throttling.
- **Fix:** `AuthService` tracks failed logins per client IP (in-memory):
  **10 failures → 15-minute block** (`TooManyRequestsException`). Successful
  login resets the counter; other IPs are unaffected. The resolver forwards
  `req.ip`. Failure messages are identical for unknown/inactive/wrong-password
  (no account enumeration).
- **Limitation:** in-memory state resets on restart and does not share across
  instances — acceptable for this single-process deployment; revisit if scaled.

### F5 — Dependency vulnerabilities (High) — ✅/📝 Partially fixed
- `npm audit` (prod deps) initially reported **5 high**.
- **`@graphql-tools/utils` prototype pollution (GHSA-c4qx-w738-7hr3):** fixed
  via npm `overrides` pinning `^12.1.0` (the `@apollo/server` tree had pulled
  vulnerable 12.0.1). Verified: `npm audit` no longer reports it.
- **`deepmerge-ts` / `effect` (via `prisma` CLI):** **accepted risk** — these
  live in the dev-only Prisma CLI/config chain (not shipped in the app runtime;
  `@prisma/client` is unaffected). Fixing requires Prisma 7 (breaking major
  upgrade). Deferred; revisit with v2 #7 (data persistence) or a dedicated
  dependency-upgrade task.
- Frontend: `npm audit` reports **0 vulnerabilities**.

### F6 — Bcrypt work factor 10 (Low) — ✅ Fixed
- **Fix:** raised to **12** (`BCRYPT_ROUNDS` exported from `auth.service.ts`,
  reused by `users.service.ts`). Existing hashes remain valid (cost is stored
  per-hash); new/updated passwords use 12.

### F7 — Missing input validation (Medium) — ✅ Fixed
- **Was:** `register`, `createUser`, and password updates accepted any string —
  including empty/1-char passwords and malformed emails.
- **Fix:** shared policy — email must match a basic format regex (normalized to
  lowercase/trimmed), name 1–100 chars, password **≥ 8 characters**; violations
  throw `BadRequestException`. Applied in `auth.service.register`,
  `users.service.create`, and `users.service.update` (password changes).
- **Tests:** new specs in `test/auth/auth.service.spec.ts` and
  `test/users/users.service.spec.ts`.

### F8 — GraphQL introspection & no query depth limits (Low) — 📝 Accepted
- Introspection is enabled and there are no depth/complexity limits, so an
  authenticated user could craft expensive nested queries. Impact is limited:
  all resolvers require authentication + RBAC, and the schema is small.
  Mitigation path if exposure widens: `validationRules: [depthLimit(...)]`
  (`graphql-depth-limit`) or persisted queries. Revisit at #6 (gateway/subpath)
  or before any public internet exposure.

### F9 — Public `/health` (Low) — 📝 Accepted
- The health endpoint is unauthenticated (needed by Docker healthchecks) and
  includes DB up/down + response time. No credentials or schema are exposed.
  Acceptable for tailnet-only deployments; put behind the gateway if published.

### F10 — Permission names in 403 messages (Info) — 📝 Accepted
- `PermissionsGuard` reports which permission keys are missing. This aids
  debugging for admins; permission key names are not secrets (they appear in
  the schema anyway). Kept as-is.

### F11 — Token in localStorage (Info) — 📝 Accepted
- The SPA stores the JWT in `localStorage` (`itsm.token`) and sends it via the
  `Authorization` header. An XSS could exfiltrate it; the trade-off avoids
  cookie/CSRF complexity. Mitigations to consider later: short-lived tokens +
  refresh, or httpOnly-cookie sessions when auth is reworked (#10/#11).

### F12 — Security headers (Low) — 📝 Recommendation
- No CSP/HSTS/X-Frame-Options in the Vite dev server; the nginx container config
  is minimal. Dev-mode is acceptable; add hardened headers in the nginx/gateway
  config as part of **#6 subpath deployment** (Traefik-ready target).

## Verification

- Backend: `npx tsc --noEmit` clean; full vitest suite green with the 90%
  coverage gate (new/updated specs: jwt-secret, auth throttle + validation,
  users validation, resolver IP forwarding).
- Runtime: API restarted with the new secret — `/health` ok, login via the
  Tailscale-IP Vite proxy returns an ADMIN token; CORS preflight from a foreign
  origin is rejected (no `Access-Control-Allow-Origin`) while
  `http://localhost:5173` is allowed; unauthenticated `register` returns
  `UNAUTHENTICATED`. The brute-force lockout itself is verified by unit tests
  (not spot-checked at runtime, to avoid locking out the local dev IP for
  15 minutes).
- Secret hygiene: `git ls-files` confirms no `.env` tracked; `certs/`, `*.crt`,
  `*.key` added to `.gitignore`.

_Updated as findings are resolved. Next review: after v2 #6 (gateway) and #10
(user management)._