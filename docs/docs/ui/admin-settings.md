---
slug: /ui/admin-settings
title: Administration
sidebar_position: 6
---

# Administration

Administration is spread across three sidebar entries, which is a common source
of confusion. This page maps them.

| Sidebar entry | Japanese | Contains |
|---|---|---|
| **Macros & settings** | マクロ＆管理設定 | Macros, routing rules, reference data |
| **Email** | メール通知 | SMTP settings, templates, outbox |
| **Settings** | 設定 | General info, users & roles, permissions, reference data, routing, macros |

The **Settings** entry is the most complete: it exposes the same macros, routing
and reference data as the first entry, but in an administrative layout alongside
permission management.

## Settings sub-pages

| Tab | Purpose | Permission |
|---|---|---|
| General | System information and the org-wide SLA at-risk horizon | — |
| Users & roles | User accounts and role assignment | `user.manage` |
| Permissions | Grant and revoke permissions | `permission.manage` |
| Reference data | Dropdown values used across the app | `reference.manage` |
| Routing | Automatic assignment rules | `routing.manage` |
| Macros | Reusable action bundles | `macro.manage` |

## Org-wide policy on the General tab

The General tab carries the **SLA at-risk horizon**: the number of minutes of
remaining SLA below which a ticket is highlighted as at risk in the queue,
kanban and KPI bar. The value is stored on the server and shared by every
session; only administrators can change it, and the queue's KPI bar shows the
current value read-only.

## Macros

A macro is a saved bundle of a comment and a status change, applied in one
action. Macros keep routine responses consistent between agents.

| Action | Permission |
|---|---|
| View and apply | `macro.read` |
| Create, edit, delete | `macro.manage` |

## Routing rules

Routing rules assign tickets automatically based on their attributes, and can
override the SLA minutes for tickets they match. That override is why a ticket's
SLA target is not always its priority default.

| Action | Permission |
|---|---|
| View | `routing.read` |
| Create, update, delete | `routing.manage` |

A rule's `slaMinutes` is a **decimal** value, unlike most numeric fields in the
API which are integers.

## Reference data

Reference values populate dropdowns and lists throughout the application. They
are archived rather than deleted, so historical tickets keep pointing at
something meaningful.

| Action | Permission |
|---|---|
| View | `reference.read` |
| Create, update, archive, restore | `reference.manage` |

## Permissions

Permission management is on the **Settings → Permissions** tab. It shows the
catalogue, the baseline grants per role, and per-user overrides. See
[Permissions](../api/permissions) for the model.

## A note on visibility

These screens appear in the sidebar for every signed-in user. Non-administrators
see them with admin-only controls hidden, and any attempt to perform a
privileged action is refused by the API. The screen is not a security boundary;
the API is.