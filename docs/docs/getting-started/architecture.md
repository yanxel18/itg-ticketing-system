---
slug: /getting-started/architecture
title: Architecture
sidebar_position: 1
---

# Architecture

The system is a two-package monorepo: a React single-page application and a
NestJS GraphQL API, sharing a PostgreSQL database.

```mermaid
graph TB
    Browser["Browser<br/>React SPA"]
    Proxy["Vite dev proxy<br/>or nginx"]
    API["NestJS API<br/>GraphQL + guards"]
    DB[("PostgreSQL<br/>Prisma")]
    ES[("Elasticsearch<br/>search index")]
    SMTP["SMTP server<br/>notifications"]

    Browser -->|HTTPS| Proxy
    Proxy -->|/graphql| API
    API -->|Prisma Client| DB
    API -.->|best effort| ES
    API -.->|outbox| SMTP
```

## Packages

| Path | Package | Role |
|---|---|---|
| `frontend/` | React + Vite + TypeScript | The operator interface |
| `backend/` | NestJS + GraphQL + Prisma | The API and all business rules |
| `docs/` | Docusaurus | This site |

The two application packages have independent dependencies, test suites and
changelogs. The API is the only component that touches the database.

## Request path

Every request to the API passes through the same chain. The order matters:

```mermaid
graph LR
    A[Request] --> B[Helmet<br/>security headers]
    B --> C[Rate limit<br/>throttler]
    C --> D[ValidationPipe<br/>DTO whitelist]
    D --> E[JwtAuthGuard]
    E --> F[PermissionsGuard]
    F --> G[Resolver]
    G --> H[Service]
    H --> I[("Prisma")]
```

| Stage | What it decides |
|---|---|
| Security headers | `X-Content-Type-Options`, frame denial, referrer policy, COOP/CORP |
| Rate limiting | Whether this client has exceeded its requests-per-minute budget |
| `ValidationPipe` | Input shape, via `class-validator` DTOs; strips unknown fields |
| `JwtAuthGuard` | Whether the caller is authenticated at all. Global — every operation |
| `PermissionsGuard` | Whether the caller holds the specific permission the operation declares |
| Resolver and service | The business rule itself |

Authorization is enforced **server-side, on every operation**. The frontend is a
convenience, not a boundary — see
[the note on client-side visibility](../ui/overview#what-the-sidebar-does-not-do).

## Frontend structure

The SPA has no client-side router. A single `activeView` string in the Zustand
store selects which panel renders, which is why there are no URLs per screen and
no browser-back navigation between them.

```
src/
  api/          GraphQL client and operations
  components/
    layout/     Sidebar, header
    tickets/    Queue table, Kanban board, detail drawer
    analytics/  Charts dashboard
    admin/      Settings, users, macros, routing, email
    common/     Skeletons, toasts, shared widgets
  store/        Zustand stores (tickets, theme)
  i18n/         English and Japanese resources
```

State is held in Zustand rather than React context, so components subscribe to
just the slices they need. In-flight request counts are tracked by a counter
backing the `busy` flag, which drives the top progress bar.

## Backend structure

```
src/
  tickets/      Ticket, comment and subtask resolvers and services
  auth/         Login, current user, password change
  users/        User account management
  permissions/  Permission catalog, guards, grants
  analytics/    Dashboard aggregation
  macros/       Reusable action bundles
  routing/      Automatic assignment rules
  reference/    Dropdown and reference data
  notifications/ SMTP settings, templates, outbox
  search/       Elasticsearch indexing and query
  prisma/       Prisma service wrapper
  common/       Schemas, throttling, trust-proxy helpers
```

Each module owns its resolver, service and tests. Tests live in a mirrored
`test/` tree rather than beside the source.

## Data flow for a ticket change

```mermaid
sequenceDiagram
    participant U as Operator
    participant F as Frontend
    participant A as API
    participant D as PostgreSQL

    U->>F: Edit ticket status
    F->>A: updateTicket mutation
    A->>A: Validate DTO
    A->>A: Check JWT and permission
    A->>D: Update row, write audit log
    D-->>A: Updated record
    A-->>F: Ticket payload
    F->>F: Update store, re-render
    F-->>U: New status shown
```

The frontend refreshes its own lists from the API rather than assuming the
mutation succeeded optimistically, so what you see is what the database holds.

## Optional dependencies

**Elasticsearch** is optional. When it is unreachable the API falls back to a
database `contains` search and skips indexing; the application continues to
work. See [Search index](../data/search-index).

**An SMTP server** is optional. Until one is configured, notifications are
skipped rather than queued, and the outbox shows no messages.

## Deployment shapes

The system supports two layouts, selected by environment variables:

| Layout | Frontend | API | Variables |
|---|---|---|---|
| Root | `/` | `/graphql` | Defaults |
| Subpath | `/ticketing/` | `/ticketing-api/v1/graphql` | `VITE_BASE_PATH`, `API_PREFIX` |

Both are Traefik-ready. See [Configuration](../operations/configuration).