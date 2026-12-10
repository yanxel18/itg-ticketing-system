---
slug: /api/graphql
title: GraphQL API
sidebar_position: 1
---

# GraphQL API

The API is a single GraphQL endpoint over HTTP.

| Deployment | Endpoint |
|---|---|
| Root layout | `/graphql` |
| Subpath layout | `/ticketing-api/v1/graphql` |
| Health check | `<prefix>/health` |

The subpath prefix is set by `API_PREFIX` on the backend. An unprefixed
`/graphql` returns 404 when a prefix is configured — a frequent cause of a
confusing "API is down".

## Conventions

- **Everything except `login` and `health` requires authentication.** A global
  `JwtAuthGuard` applies to every operation; there is no public read access.
- Every operation declares the permission it needs, enforced by
  `PermissionsGuard`. See [Permissions](./permissions).
- **Identifiers are UUIDs.** Tickets carry a human-readable display number
  (`INC-00042`) for people, but the API addresses records by UUID. The frontend
  keeps both and translates between them; a client must use the UUID.
- **Numeric arguments are mostly integers.** The notable exception is a routing
  rule's `slaMinutes`, which is a decimal.

Declaring a variable with the wrong type is rejected before the operation runs,
with `GRAPHQL_VALIDATION_FAILED`. Two operations were shipped this way once and
silently never worked; the frontend now has a contract test
(`frontend/test/api/schemaContract.spec.ts`) that parses variable types from the
client source and compares them against live schema introspection.

## Operations

### Authentication

| Operation | Type | Notes |
|---|---|---|
| `login` | Mutation | Public. Returns a `LoginResult` with `accessToken` |
| `register` | Mutation | Public in schema but gated; see [Security](../operations/security) |
| `me` | Query | Current user, or `null` |
| `changeMyPassword` | Mutation | Requires the current password |

### Tickets

| Operation | Type | Permission |
|---|---|---|
| `tickets` | Query | `ticket.read` |
| `ticket` | Query | `ticket.read` |
| `createTicket` | Mutation | `ticket.create` |
| `updateTicket` | Mutation | `ticket.update` |
| `deleteTicket` | Mutation | `ticket.delete` |
| `bulkUpdateTickets` | Mutation | `ticket.bulkUpdate` |

### Comments and subtasks

| Operation | Type | Permission |
|---|---|---|
| `addComment` | Mutation | `comment.create` |
| `editComment` | Mutation | `comment.editOwn` or `comment.editAny` |
| `deleteComment` | Mutation | `comment.deleteAny` |
| `addSubtask` | Mutation | `subtask.manage` |
| `toggleSubtask` | Mutation | `subtask.manage` |
| `removeSubtask` | Mutation | `subtask.manage` |

### Users and permissions

| Operation | Type | Permission |
|---|---|---|
| `users` | Query | `user.manage` |
| `agents` | Query | `ticket.read` |
| `createUser` | Mutation | `user.manage` |
| `updateUser` | Mutation | `user.manage` |
| `deleteUser` | Mutation | `user.manage` |
| `permissions` | Query | `permission.manage` |
| `roleGrants` | Query | `permission.manage` |
| `userGrants` | Query | `permission.manage` |
| `userGrantOverview` | Query | `permission.manage` |
| `grantPermission` | Mutation | `permission.manage` |
| `revokePermission` | Mutation | `permission.manage` |

### Analytics, macros, routing, reference data

| Operation | Type | Permission |
|---|---|---|
| `analytics` | Query | `analytics.read` |
| `macros` | Query | `macro.read` |
| `createMacro`, `updateMacro` | Mutation | `macro.manage` |
| `deleteMacro` | Mutation | `macro.manage` |
| `routingRules` | Query | `routing.read` |
| `upsertRoutingRule` | Mutation | `routing.manage` |
| `deleteRoutingRule` | Mutation | `routing.manage` |
| `referenceValues` | Query | `reference.read` |
| `createReferenceValue`, `updateReferenceValue` | Mutation | `reference.manage` |
| `archiveReferenceValue`, `restoreReferenceValue` | Mutation | `reference.manage` |

### Search and email

| Operation | Type | Permission |
|---|---|---|
| `search` | Query | `ticket.read` |
| `reindexSearch` | Mutation | `user.manage` — tighter rate limit |
| `smtpSettings` | Query | `email.settingsManage` |
| `updateSmtpSettings` | Mutation | `email.settingsManage` |
| `emailTemplates` | Query | `email.settingsManage` |
| `updateEmailTemplate` | Mutation | `email.settingsManage` |
| `emailOutbox` | Query | `email.outboxRead` |

### System settings

| Operation | Type | Permission |
|---|---|---|
| `systemSettings` | Query | — (any signed-in session) |
| `updateSystemSettings` | Mutation | `system.settingsManage` |

### Notifications

| Operation | Type | Permission |
|---|---|---|
| `notifications` | Query | — (owner-scoped) |
| `markNotificationRead` | Mutation | — (owner-scoped) |
| `markAllNotificationsRead` | Mutation | — (owner-scoped) |
| `userEvents` | Subscription | — (owner-scoped) |

The in-app notification inbox (TODO_V6 #V6-3) is scoped by **ownership**, not
by permission keys: every operation reads and writes only the caller's own
`userId` (from the JWT), so there is no permission to grant and no way to read
another user's inbox. `notifications(limit, cursor)` returns a keyset-paginated
`{ items, nextCursor, unreadCount }` (default 15, max 50; the cursor is opaque
— pass back whatever `nextCursor` returned). See the [Notifications UI
page](../ui/notifications) for the product side and
[Real-Time Subscriptions](./realtime) for the stream contract.

## Rate limits

| Tier | Limit | Applies to |
|---|---|---|
| Default | 600 requests/min | Everything else |
| Auth | 10 requests/min | `login` |
| Mutation | 240 requests/min | `reindexSearch` |

Limits are per client IP over a sliding window. Client identity comes from the
left-most entry in the proxy header list, and Express `trust proxy` is configured
by `TRUST_PROXY` so that clients behind a reverse proxy get separate buckets
rather than sharing one.

Two deliberate deviations from the stock throttler: the `X-RateLimit-*` response
headers are disabled, because `@nestjs/apollo` never exposes the Express response
to a GraphQL context; and a limit breach is reported **in the GraphQL payload**
rather than as an HTTP 429, because Apollo resets an executed operation's status
to 200.

## Introspection

The schema is introspectable, which is how the frontend contract test verifies
argument types:

```graphql
{
  __type(name: "Query") {
    fields { name args { name type { name kind ofType { name } } } }
  }
}
```

Type metadata is GraphQL's own protocol, not an information leak: it describes
shapes, never data. A GraphQL client needs it to work at all.