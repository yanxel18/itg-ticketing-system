---
slug: /ui/macros-and-reference
title: Macros and reference data
sidebar_position: 8
---

# Macros and reference data

![Macros and management settings](/img/screenshots/10-macros.png)

**Macros & settings** (マクロ＆管理設定) holds the three configuration areas that
change how tickets behave, as opposed to who may use the system.

The same data is also reachable under **Settings** (設定), which presents it in an
administrative layout alongside permission management.

## Macros

![Settings](/img/screenshots/11-settings.png)

A macro is a saved bundle of a comment and a status change, applied in one
action. Macros keep routine responses consistent between agents — instead of
re-typing the same explanation, an agent applies the macro.

| Action | Permission |
|---|---|
| View and apply | `macro.read` |
| Create, edit, delete | `macro.manage` |

Each macro has a **unique shortcut** as well as a name. The shortcut is enforced
unique by the database, so a duplicate is rejected rather than silently
overwriting another macro.

### Editing a macro

Opening a macro for editing pre-fills the dialog from the existing record, so
editing never starts from blank. Long category or name values wrap rather than
truncate, which matters in Japanese where labels are wider.

## Routing rules

Routing rules assign tickets automatically based on their category, and can
override the SLA target for tickets they match.

| Field | Notes |
|---|---|
| Category | **One rule per category** — unique |
| Team | Owning team |
| Assignee | Optional specific agent |
| SLA minutes | Overrides the priority default. **Whole minutes** |

There is exactly one rule per category, seeded for all six:

| Category | Team | SLA minutes |
|---|---|---|
| Infrastructure & Cloud | Platform SRE | 60 |
| Identity & IAM | IAM Operations | 45 |
| Network/VPN | Network Engineering | 90 |
| Endpoint/Hardware | Endpoint Services | 240 |
| Enterprise SaaS | Business Apps | 480 |
| Security incident | SOC Tier 3 | 30 |

This is why an individual ticket's SLA target is not always its priority default.

### A caveat on SLA minutes

The API accepts `slaMinutes` as a **decimal**, but the column is an integer, so a
fractional value is **silently truncated** — `45.7` stores as `45`, with no error
or warning. Verified directly against the database. Treat the field as whole
minutes.

## Reference data

Reference values populate dropdowns and lists throughout the application, and are
**archived rather than deleted**, so historical tickets keep pointing at
something meaningful.

| Action | Permission |
|---|---|
| View | `reference.read` |
| Create, update, archive, restore | `reference.manage` |

Reference values seed from the built-in enum lists, so a fresh install matches
the code either way. Administrators can then add values going forward without
breaking existing records. See [Enumerations](../data/enums).

## Why these live in two places

The overlap between **Macros & settings** and **Settings** is intentional rather
than accidental: the first is a working view for agents who apply macros and tune
routing, the second is the administrative surface. Both read the same data
through the same API and the same permissions apply.