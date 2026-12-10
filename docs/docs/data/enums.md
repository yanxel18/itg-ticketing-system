---
slug: /data/enums
title: Enumerations
sidebar_position: 2
---

# Enumerations

All enumerations are defined in `backend/prisma/schema.prisma`. The interface
presents them in English and Japanese; the values below are the stored forms.

## Ticket status

| Value | Interface | Meaning |
|---|---|---|
| `OPEN` | Open | Reported, not started |
| `IN_PROGRESS` | In progress | Being worked |
| `PENDING_CUSTOMER` | Pending customer | Waiting on the requester |
| `ESCALATED` | Escalated | Raised in priority or handed upward |
| `RESOLVED` | Resolved | Fixed, awaiting confirmation |
| `CLOSED` | Closed | Finished |

`RESOLVED` and `CLOSED` are terminal: the SLA clock stops, and `resolvedAt` is
written on first reaching either.

## Priority

| Value | Interface |
|---|---|
| `CRITICAL` | Critical |
| `HIGH` | High |
| `MEDIUM` | Medium (default) |
| `LOW` | Low |

Priority drives the default SLA target, though a matching routing rule can
override it.

## Category

| Value | Interface |
|---|---|
| `INFRASTRUCTURE_CLOUD` | Infrastructure & Cloud |
| `IDENTITY_IAM` | Identity & IAM |
| `NETWORK_VPN` | Network/VPN |
| `ENDPOINT_HARDWARE` | Endpoint/Hardware |
| `ENTERPRISE_SAAS` | Enterprise SaaS |
| `SECURITY_INCIDENT` | Security incident |

Category is required and is the key for routing rules — exactly one rule may
exist per category.

## Environment

| Value | Interface |
|---|---|
| `PRODUCTION` | Production (default) |
| `STAGING` | Staging |
| `CORPORATE_HQ` | Corporate HQ |
| `REMOTE` | Remote |

## Comment visibility

| Value | Visible to |
|---|---|
| `PUBLIC` | Everyone on the ticket, including the requester |
| `INTERNAL` | Agents only. Never emailed to a requester |

## Role

| Value | Notes |
|---|---|
| `ADMIN` | Every permission |
| `AGENT` | Working the queue |
| `REQUESTER` | Reporting issues (default) |

## User base

Business unit. The stored values are opaque codes:

| Value |
|---|
| `JTY` (default) |
| `CGTY` |
| `KKTY` |
| `MSTY` |
| `CCTY` |

The matching `username` (e.g. `jt0191340`) follows the same pattern, but its
format is deliberately **not enforced** — see
[User management](../ui/user-management).

## Reference kind

`ReferenceValue` rows are grouped by `ReferenceKind`, which selects which values
apply:

| Value | Applies to |
|---|---|
| `TICKET_STATUS` | Status options |
| `TICKET_PRIORITY` | Priority options |
| `CATEGORY` | Category options |
| `ENVIRONMENT` | Environment options |

### How reference values relate to the enums

This is worth understanding, because the two systems coexist deliberately.

Reference values **seed from** the built-in enum lists, so a fresh install has
the same options either way. Administrators can then add new values through
**Settings → Reference data**.

When a reference value has no matching enum member, the frontend falls back to
the built-in constant lists for display. Existing tickets that store a legacy
enum value therefore keep rendering correctly, and adding a value going forward
does not break historical records.

## Email delivery status

| Value | Meaning |
|---|---|
| `SENT` | Accepted by the mail server |
| `FAILED` | Delivery failed; `error` holds the detail |

## Notification event keys

These are strings rather than database enums:

| Key | Trigger |
|---|---|
| `TICKET_CREATED` | A ticket is reported |
| `TICKET_ASSIGNED` | A ticket is assigned |
| `TICKET_STATUS_CHANGED` | Status changes through the workflow |

## Notification types (in-app inbox)

The `NotificationType` Prisma enum (TODO_V6 #V6-3) — the **in-app** inbox,
distinct from the email outbox's string event keys above (email ≠ in-app; see
[Notifications](../ui/notifications)):

| Value | Raised when |
|---|---|
| `TICKET_CREATED` | A new ticket is filed (agent/admin pool) |
| `TICKET_ASSIGNED` | The caller is assigned a ticket |
| `COMMENT_ADDED` | Another participant posts a public reply |
| `STATUS_CHANGED` | A non-terminal status change (detail: `OLD → NEW`) |
| `TICKET_ESCALATED` | The ticket is escalated |
| `RESOLVED` | The ticket reaches a terminal state (resolved/closed) |
| `TICKET_DELETED` | The ticket is deleted |
| `SETTINGS_CHANGED` | An org-wide setting changes (admins) |