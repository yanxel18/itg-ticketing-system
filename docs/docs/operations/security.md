---
slug: /operations/security
title: Security
sidebar_position: 4
---

# Security

The full audit is in [`SECURITY_AUDIT.md`](https://github.com/yanxel18/itg-ticketing-system/blob/main/SECURITY_AUDIT.md):
twelve findings, seven fixed and five documented as accepted risks. This page
summarises the model as it stands now.

## Defence in depth

```mermaid
graph TB
    N["Network<br/>Tailscale tailnet"] --> H["Security headers<br/>Helmet"]
    H --> R["Rate limiting<br/>per client IP"]
    R --> A["Authentication<br/>global JWT guard"]
    A --> P["Authorization<br/>per-operation permissions"]
    P --> V["Input validation<br/>DTOs + Zod"]
    V --> L["Audit log<br/>who changed what"]
```

## Authentication

- **JWT bearer tokens**, signed with a required strong secret.
- The API **refuses to start** with a missing or well-known weak `JWT_SECRET`.
- Passwords hashed with **bcrypt at cost 12**.
- Tokens expire (`JWT_EXPIRES_IN`, default 12h).
- **Sign-in is throttled to 10 attempts per minute** per client, with localized
  messages. This cannot be cleared by reloading.

## Authorization

Enforced **server-side on every operation**. A global `JwtAuthGuard` covers
everything except `login` and `health`; a `PermissionsGuard` then checks the
specific permission the operation declares.

The frontend does not enforce permissions — the sidebar lists every screen for
every user. Hiding a control is a usability feature; the API check is the
security property.

Effective permissions are the union of a role baseline and explicit per-user
grants. There is no deny rule. See [Permissions](../api/permissions).

## Input validation

Two layers, deliberately:

| Layer | Scope |
|---|---|
| `class-validator` DTOs behind the global `ValidationPipe` | Structure of ticket, comment, macro and reference inputs. Unknown fields are stripped |
| Zod (`common/schemas.ts`) | Identity rules: email format, password strength, name length |

The Zod layer exists because those rules were previously written by hand in more
than one place and had begun to disagree between them. Defining them once removed
the drift.

**Known gap:** the global `ValidationPipe` runs before the service and has no
`exceptionFactory`, so DTO violations return an untranslated `Bad Request
Exception` even under `accept-language: ja`. Pre-existing and tracked; see
[Errors](../api/errors).

## Transport and headers

Security headers are set by Helmet before any route:

| Header | Value |
|---|---|
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `no-referrer` |
| `Cross-Origin-Opener-Policy` / `Cross-Origin-Resource-Policy` | Set |
| DNS prefetch control | Disabled |
| `X-Powered-By` | Stripped |

A Content-Security-Policy is also emitted, but it is **defence in depth only**:
the API returns `application/json` and serves no HTML, so browsers ignore it.

HSTS and `upgrade-insecure-requests` are production-only, so plaintext LAN and
tailnet deployments keep working.

## CORS

An explicit allowlist covers localhost on any port, plus origins listed in
`CORS_ORIGINS`. Reflecting any origin was an earlier finding and is fixed.

## Rate limiting

| Tier | Limit | Applies to |
|---|---|---|
| Default | 600/min | Everything |
| Auth | 10/min | `login` |
| Mutation | 240/min | `reindexSearch` |

Client identity comes from the left-most entry in the forwarded-header list, and
`TRUST_PROXY` controls how much that header is trusted. Trusting it
unconditionally would let a client forge its address and share one bucket with
everyone.

Two documented deviations from the stock throttler: `X-RateLimit-*` headers are
disabled (Apollo never exposes the Express response to a GraphQL context), and a
breach is reported in the GraphQL payload rather than as HTTP 429.

## Data protection

| Concern | Approach |
|---|---|
| Passwords | bcrypt, never stored or logged in plaintext |
| SMTP password | AES-256-GCM encrypted in the database |
| Secrets | `.env`, gitignored; TLS certificates gitignored |
| Audit trail | Every meaningful change recorded with actor and timestamp |
| Session wipe | Signing out discards client data and ignores in-flight responses |

## Accepted risks

These are documented decisions, not oversights:

| Finding | Why accepted |
|---|---|
| GraphQL introspection enabled, no query depth limit | Internal tool; the schema is the contract, and clients need introspection. Depth limiting would break legitimate queries |
| Public `/health` | Deliberate: load balancers and monitoring need it unauthenticated |
| Permission names in 403 messages | Internal staff; the detail is more useful than confusing |
| Token in `localStorage` | Trade-off for an internal tool without a session-cookie infrastructure. XSS remains the primary residual risk |

The `localStorage` trade-off is the one worth understanding: it means an XSS
vulnerability could exfiltrate a token. Mitigations in place are strict input
validation, React's default escaping, and no `dangerouslySetInnerHTML` on
user content.

## If you change the code

- Do not add `dangerouslySetInnerHTML` with user-supplied content.
- Do not mark a resolver `@Public()` without a reason recorded in a comment.
- Every new mutation must declare its permission.
- New raw SQL is disallowed; see the repository's raw-SQL audit.
- Run the security review skill before shipping an auth or input-handling change.