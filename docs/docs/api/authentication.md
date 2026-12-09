---
slug: /api/authentication
title: Authentication
sidebar_position: 3
---

# Authentication

Authentication is JWT bearer tokens over GraphQL.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant D as PostgreSQL

    C->>A: login(email, password)
    A->>D: Look up user
    D-->>A: Hashed password
    A->>A: bcrypt compare
    A->>A: Issue signed JWT
    A-->>C: { accessToken, user }
    C->>A: Any operation + Authorization header
    A->>A: Verify signature and expiry
    A-->>C: Result
```

## Obtaining a token

`login` is a mutation returning a `LoginResult`:

```graphql
mutation SignIn($username: String!, $password: String!) {
  login(username: $username, password: $password) {
    accessToken
    user { id email fullname role }
  }
}
```

Variables **must be declared**. An operation that references a variable without
declaring it is rejected with `GRAPHQL_VALIDATION_FAILED` before it runs.

## Using it

Send the token on every subsequent request:

```text
Authorization: Bearer <accessToken>
```

Tokens expire after `JWT_EXPIRES_IN` (12 hours by default).

## The guard is global

A global `JwtAuthGuard` applies to **every** operation except those explicitly
marked public. Only `login` and `health` are public. There is no unauthenticated
read access to any ticket, user or setting.

`register` exists in the schema for provisioning flows but is not an open
sign-up: it requires authentication. Leaving it public would let anyone create an
account against an internal system. See [Security](../operations/security).

## Password handling

Passwords are hashed with `bcrypt` at cost 12. Plaintext passwords are never
stored or logged.

Policy — a minimum of 8 characters — is defined once in
`backend/src/common/schemas.ts` and enforced on sign-up, self-service change and
administrator reset. Email format is validated by the same module.

## Startup fails fast on a weak secret

The API **refuses to start** if `JWT_SECRET` is missing or a known weak value.
This is deliberate: a system that silently falls back to a default secret is
worse than one that will not boot, because the failure is invisible until it is
exploited.

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Session handling in the browser

The token is stored in `localStorage`, so a refresh keeps you signed in.

Sign-out wipes session data from the client immediately and discards any
in-flight work: when a response arrives for a session that has since ended, it is
ignored rather than applied.

## Failure modes

| Situation | Result |
|---|---|
| Wrong credentials | `INVALID_CREDENTIALS` |
| Expired or invalid token | `TOKEN_INVALID` |
| No token | `NOT_AUTHENTICATED` |
| Too many attempts | `RATE_LIMITED_REQUESTS` |
| Known or missing secret at boot | The API will not start |

Errors are localized to the caller's language when the request carries an
`accept-language` header — see [Errors](./errors).