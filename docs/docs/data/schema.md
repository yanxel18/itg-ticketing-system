---
slug: /data/schema
title: Database schema
sidebar_position: 1
---

# Database schema

PostgreSQL, accessed exclusively through Prisma. The API is the only component
that touches the database.

```mermaid
erDiagram
    USER ||--o{ TICKET : "requests"
    USER ||--o{ TICKET : "assigned"
    USER ||--o{ COMMENT : "authors"
    USER ||--o{ SUBTASK : "assigned"
    USER ||--o{ AUDITLOG : "acts"
    USER ||--o{ PERMISSIONASSIGNMENT : "granted"
    TICKET ||--o{ COMMENT : has
    TICKET ||--o{ SUBTASK : has
    TICKET ||--o{ AUDITLOG : has
    PERMISSION ||--o{ PERMISSIONASSIGNMENT : granted
    ROUTINGRULE }o--|| USER : "assignee"
```

## Tables

The `0_init` migration creates **14 tables, 9 PostgreSQL enums and 18
non-primary indexes**; two later migrations add the singleton policy table
(`20261210025201_system_settings`) and the notification inbox
(`20261210065906_notifications`), bringing the schema to **16 tables**. The baseline
count was verified by applying `0_init` into an empty database and counting the
objects PostgreSQL reported back. The four models without an
explicit `@@map` still get a table — Prisma derives the name from the model.

| Model | Table | Purpose |
|---|---|---|
| `User` | `users` | Accounts: identity, role, base, status |
| `Permission` | `permissions` | The permission catalogue |
| `RolePermission` | `role_permissions` | Role baseline mapping (also held in code) |
| `PermissionAssignment` | `permission_assignments` | Per-user permission grants |
| `Ticket` | `tickets` | Incidents |
| `Comment` | `comments` | Public and internal notes |
| `Subtask` | `subtasks` | Checklists |
| `AuditLog` | `audit_logs` | Change history |
| `Macro` | `macros` | Reusable action bundles |
| `ReferenceValue` | `reference_values` | Dropdown and reference data |
| `RoutingRule` | `routing_rules` | Automatic assignment |
| `SmtpSettings` | `smtp_settings` | Singleton mail configuration |
| `SystemSettings` | `system_settings` | Singleton org-wide policy (SLA at-risk horizon) |
| `EmailTemplate` | `email_templates` | Editable notification templates |
| `EmailMessage` | `email_messages` | Outbox |
| `Notification` | `notifications` | Personal in-app notification inbox |

The enums are created with the Prisma names — `Role`, `UserBase`, `TicketStatus`,
`TicketPriority`, `Category`, `Environment`, `CommentVisibility`, `ReferenceKind`,
`EmailDeliveryStatus`, `NotificationType` — so they appear in `pg_type` in
PascalCase, unlike the snake_case tables.

### Indexes worth knowing about

`tickets` carries 5 non-primary indexes (including a composite
`(status, priority, category)` and a descending `(resolvedAt)` used by the
analytics trend), `email_messages` 2, and `comments` / `subtasks` / `audit_logs`
1 each. `role_permissions` has **no index beyond its primary key** — it is a
small baseline table read in full, so this is deliberate rather than an omission.

## Ticket

| Column | Type | Notes |
|---|---|---|
| `id` | UUID | Primary key |
| `ticketNumber` | String, unique | Display number, `INC-####` |
| `subject` | String | |
| `description` | Text | |
| `status` | `TicketStatus` | Default `OPEN` |
| `priority` | `TicketPriority` | Default `MEDIUM` |
| `category` | `Category` | Required |
| `environment` | `Environment` | Default `PRODUCTION` |
| `assignedTeam` | String? | |
| `asset` | String? | Affected asset |
| `slaTargetMinutes` | Int | Default 60 |
| `slaRemainingMinutes` | Int | Default 60 |
| `resolutionNotes` | Text? | |
| `resolvedAt` | DateTime? | See below |
| `tags` | String[] | Default empty |
| `requesterId` / `assigneeId` | FK | Assignee optional |
| `createdAt` / `updatedAt` | DateTime | |

Indexed on `status`.

### Why `resolvedAt` exists

It records when a ticket first reached a terminal state. The service layer writes
it, so **analytics can aggregate resolution time in the database** instead of
scanning audit-log text. That single column is what makes the dashboard's
aggregation cheap — before it, resolution time required reading and parsing
audit history in application code.

## Display number versus UUID

A ticket has two identities, and conflating them is the most common integration
mistake:

| | Example | Use |
|---|---|---|
| `ticketNumber` | `INC-00042` | What people read and search |
| `id` (UUID) | `3f1c…` | What the API addresses |

The frontend keeps both and translates between them. GraphQL operations take the
UUID.

## Comments

| Column | Notes |
|---|---|
| `body` | Text |
| `visibility` | `PUBLIC` or `INTERNAL` |
| `edited` | Flag set when edited |
| `ticketId`, `authorId` | Relations; comments cascade-delete with the ticket |

Internal comments are never exposed to a requester, and reading them requires
`comment.readInternal`.

## Audit log

Every meaningful change writes a row with the action, the ticket, the actor and a
timestamp. The stored (normalised) value is recorded, not the raw input.

## Users

| Column | Notes |
|---|---|
| `email` | Unique; contact and notification address. **Not** the sign-in identity |
| `username` | **The sign-in identity.** Unique, format **not** enforced. The column is nullable, but the application requires a value on create and on update — a `null` here means the account can never authenticate |
| `name`, `title` | Display |
| `base` | Business unit, default `JTY` |
| `passwordHash` | bcrypt, cost 12 |
| `role` | Default `REQUESTER` |
| `active` | Deactivating revokes access without deleting history |

## Routing rule

| Column | Type | Notes |
|---|---|---|
| `category` | `Category`, **unique** | One rule per category |
| `team` | String | |
| `assigneeId` | FK, optional | |
| `slaMinutes` | **Int** | Overrides the ticket's SLA target |

### A type mismatch worth knowing

The GraphQL argument `slaMinutes` is declared as `Number` (a GraphQL `Float`),
but the column is an **integer**. A fractional value is therefore **silently
truncated**, not rejected.

Verified directly against the database: writing `45.7` stores `45`, with no error
and no warning. The `Float` declaration is also why the frontend's routing
mutation used to be written as `Float` while `emailOutbox` and
`updateSmtpSettings` needed `Int` — two of those three were wrong, and both were
rejected before running. See [GraphQL API](../api/graphql).

Treat `slaMinutes` as whole minutes. If sub-minute precision is ever required,
the fix is to change the column, not to rely on truncation.

## SMTP settings

A **singleton** row (`id = 1`). The mailer is disabled entirely while `host` or
`fromEmail` is empty, which is why the outbox is empty on a fresh install.

The password is stored AES-256-GCM encrypted, with a bcrypt hash alongside it
used only to answer "is a password set?" without decrypting.

## Email outbox

| Column | Notes |
|---|---|
| `eventKey` | Which notification triggered it |
| `to`, `subject`, `body` | Rendered content |
| `status` | `SENT` or `FAILED` |
| `error` | Failure detail when `FAILED` |

Indexed on `ticketId` and on `createdAt` descending, matching the outbox view's
newest-first query.

## Notifications

The personal in-app inbox (TODO_V6 #V6-3) — one row per (recipient, event),
created server-side at event-emission time. Two design choices worth knowing:

- **The ticket reference is a snapshot, not a relation.** `ticketId`,
  `ticketNumber`, `subject`, `actorName` and `detail` are denormalised with
  **no foreign key to `tickets`**, so a deletion notification still renders
  after the ticket row is gone — the row must outlive what it describes.
  `detail` carries type-specific rendering data (`OPEN → IN_PROGRESS`, a
  comment excerpt, a settings description) using canonical keys only.
- **User cascade.** `userId` → `users` with `onDelete: Cascade`: deleting an
  account removes its inbox with it.

| Index | Serves |
|---|---|
| `(userId, createdAt DESC)` | The keyset-paginated history query (newest first) |
| `(userId, read)` | The unread badge count |

Housekeeping is application-level: the service keeps the newest **200 rows per
user** and prunes past 225 (hysteresis so pruning is not a per-write
operation). Paging is a `(createdAt, id)` keyset behind an opaque base64url
cursor — see the [Notifications UI page](../ui/notifications) and
[Real-Time Subscriptions](../api/realtime) for the rest of the contract.

## Migrations

The schema is managed by `prisma/migrations/`. The `0_init` baseline (2026-12-09,
TODO_V5 #V5-2) was generated from the current `schema.prisma` with
`prisma migrate diff --from-empty` and reviewed statement by statement. A fresh
database is created with:

```bash
npx prisma migrate deploy
```

For schema changes during development use `prisma migrate dev` — it generates a
new migration folder from the diff between `schema.prisma` and a shadow database,
then applies it. `prisma db push` is no longer part of the documented workflow.

Databases created with `db push` **before** the baseline existed have all the
tables but no `_prisma_migrations` bookkeeping. Mark the baseline as applied
once, rather than re-creating anything:

```bash
npx prisma migrate resolve --applied 0_init
```

The development database in this repository has already been baselined this way,
and `prisma migrate diff --from-url <live> --to-schema-datamodel prisma/schema.prisma`
reports no drift against it.

See [Installation](../operations/installation) for the full from-nothing
procedure.

Raw SQL appears in five places in the codebase, all documented per-query in the
repository's audit. There is a standing rule against introducing new raw SQL; the
three aggregate queries that use it are proven to bind their inputs as
parameters or literal identifiers.