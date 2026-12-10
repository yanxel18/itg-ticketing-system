---
slug: /api/permissions
title: Permissions
sidebar_position: 2
---

# Permissions

Authorization is the unit of the permission system, not the role. A role supplies
a baseline; individual permissions are then granted or revoked per user on top of
it.

## How a request is authorized

```mermaid
graph LR
    R[Request] --> J{Valid JWT?}
    J -- no --> E1[NOT_AUTHENTICATED]
    J -- yes --> P{Has required<br/>permission?}
    P -- no --> E2[MISSING_PERMISSIONS]
    P -- yes --> OK[Resolver runs]
```

The guard reads the permissions the operation declares, resolves the caller's
effective set, and refuses if the requirement is not met.

## Resolving effective permissions

```mermaid
graph TB
    U[User] --> RB[Role baseline<br/>from ROLE_PERMISSIONS]
    U --> PA[Explicit grants<br/>PermissionAssignment rows]
    RB --> M[Merged and de-duplicated]
    PA --> M
    M --> E[Effective permission set]
```

Two sources, combined:

1. **Role baseline** — a fixed mapping from `ADMIN`, `AGENT` or `REQUESTER` to a
   list of permission keys.
2. **Explicit assignments** — individual `PermissionAssignment` rows created by
   `grantPermission`.

The union of the two is the effective set. Assignments **add** permissions; they
do not remove baseline ones. There is no "deny" concept — to restrict a user
below their role baseline, change their role.

## The permission catalogue

| Permission | Key | Grants |
|---|---|---|
| Ticket read | `ticket.read` | View tickets |
| Ticket create | `ticket.create` | Report incidents |
| Ticket update | `ticket.update` | Edit tickets |
| Ticket assign | `ticket.assign` | Change assignee |
| Ticket delete | `ticket.delete` | Remove tickets |
| Bulk update | `ticket.bulkUpdate` | Multi-ticket status changes |
| Comment create | `comment.create` | Add comments |
| Comment edit own | `comment.editOwn` | Edit your own comments |
| Comment edit any | `comment.editAny` | Edit anyone's comments |
| Comment delete any | `comment.deleteAny` | Delete any comment |
| Read internal notes | `comment.readInternal` | See agent-only notes |
| Subtask manage | `subtask.manage` | Add, tick, remove subtasks |
| Macro read | `macro.read` | View and apply macros |
| Macro manage | `macro.manage` | Create, edit, delete macros |
| Routing read | `routing.read` | View routing rules |
| Routing manage | `routing.manage` | Manage routing rules |
| User manage | `user.manage` | Manage accounts, reindex search |
| Permission manage | `permission.manage` | Grant and revoke permissions |
| Audit read | `audit.read` | View the audit log |
| Email settings | `email.settingsManage` | Configure SMTP and templates |
| Email outbox | `email.outboxRead` | View the outbox |
| Analytics read | `analytics.read` | View the dashboard |
| Reference read | `reference.read` | View reference data |
| Reference manage | `reference.manage` | Manage reference data |
| System settings | `system.settingsManage` | Change org-wide policy (SLA at-risk horizon) |

## Role baselines

| Role | Baseline |
|---|---|
| `ADMIN` | Every permission |
| `AGENT` | Ticket read/create/update/assign/bulk-update, comment create/edit-own/read-internal, subtask manage, macro read, routing read, audit read, analytics read, reference read |
| `REQUESTER` | Ticket read/create, comment create/edit-own, macro read, reference read |

Notable absences from `AGENT`: it cannot manage users or permissions, cannot
delete comments, and cannot edit other people's comments. Those stay with
administrators unless explicitly granted.

## Why comment permissions are split

Writing a comment does not imply correcting or removing someone else's. Splitting
`editOwn` from `editAny`, and `deleteAny` as its own key, keeps an agent who
collaborates freely from also being able to rewrite a colleague's record.

The same reasoning applies to `comment.readInternal`: agent-only notes are a
separate permission from commenting at all, so a user can participate without
seeing internal diagnosis.

## Enforcement is server-side

The frontend does not enforce permissions. The sidebar lists every screen for
every signed-in user, and a missing permission surfaces as a refused request
rather than a hidden menu.

That is deliberate. Hiding a control client-side is a usability feature; the
API check is the security property. A user who reaches a screen they cannot use
cannot act through it.

## Managing permissions

Under **Settings → Permissions** you can view the catalogue, see each role's
baseline, review per-user overrides, and grant or revoke individual permissions.
This requires `permission.manage`.