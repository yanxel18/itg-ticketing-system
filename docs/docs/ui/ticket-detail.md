---
slug: /ui/ticket-detail
title: Ticket detail
sidebar_position: 3
---

# Ticket detail

![Ticket detail](/img/screenshots/03-detail.png)

Selecting a row opens the detail drawer on the right. It is the working view for
a single incident: everything about it can be read and edited here without
leaving the queue.

## Sections

### Header

The display number, subject, and when the ticket was opened along with its
category. The subject is editable inline.

### Description

The full incident description, editable inline. Saving produces a confirmation
toast and records an audit entry, so a change to the description is as traceable
as a status change.

### Conversation

The comment thread, from `ConversationThread`. It mixes public replies and
**internal agent notes**:

| Type | Visible to | Purpose |
|---|---|---|
| Public comment | Everyone on the ticket, including the requester | Updates to the requester |
| Internal note | Agents only | Diagnosis and coordination |

Internal notes are marked with a padlock. They are never sent to a requester by
email or shown in the thread for a requester. Reading internal notes requires
the `comment.readInternal` permission.

Comment permissions are scoped narrowly on purpose:

| Permission | Allows |
|---|---|
| `comment.create` | Adding comments |
| `comment.editOwn` | Editing your own comments |
| `comment.editAny` | Editing anyone's comments |
| `comment.deleteAny` | Deleting any comment |

Being able to write a comment does not imply being able to delete someone
else's.

### Subtasks

A checklist for the work needed to resolve the ticket, with a completed count.
Subtasks can be added, ticked off, and removed. Managing them requires
`subtask.manage`.

### Properties

The editable ticket attributes:

| Property | Notes |
|---|---|
| Status | `Open`, `In progress`, `Pending customer`, `Escalated`, `Resolved`, `Closed` |
| Priority | `Critical`, `High`, `Medium`, `Low` |
| Assignee | Any agent, or unassigned |
| Category | Infrastructure & Cloud, Identity & IAM, Network/VPN, Endpoint/Hardware, Enterprise SaaS, Security incident |
| Environment | Production and others |
| Affected asset | Free text |

Each change fires a toast naming the new value and writes an audit entry.

## Audit trail

Every meaningful change is recorded in the audit log with who made it, what
changed, and when. The stored value is used for the audit entry, so normalising
(for example upper-casing an asset identifier) is reflected rather than the raw
input.

## Macros

A macro bundles a comment and a status change to apply together, which is how
common responses get applied consistently. Macros are managed under **Macros &
settings**; applying one requires `macro.read`.

## Closing a ticket

Setting the status to `Resolved` stops the SLA clock, which is why resolved and
closed tickets are no longer flagged as at risk in the queue. Closing is the
final state.