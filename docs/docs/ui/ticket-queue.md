---
slug: /ui/ticket-queue
title: Ticket queue
sidebar_position: 2
---

# Ticket queue

![Ticket queue](/img/screenshots/02-queue.png)

The queue is the working surface for agents. **All tickets** (全チケット) shows
everything; **My queue** (担当キュー) narrows to tickets assigned to you;
**SLA risk** (重大・SLA違反リスク) shows critical tickets and those close to
breaching their SLA.

## Summary cards

Above the table sit KPI cards summarising the current load, including open
tickets, tickets in progress, and the number currently in a war room. Alongside
them the **SLA at-risk horizon** is shown read-only: a number of minutes below
which a ticket is flagged as at risk. It is org-wide policy, stored on the
server and shared by every session, so one agent's screen can never disagree
with another's. Administrators change it under **Settings → General**; changing
it re-flags the queue immediately. It is a display threshold and does not alter
any SLA target.

## Columns

| Column | Contents |
|---|---|
| Select | Checkbox for bulk actions |
| Ticket | Display number (`INC-00042`), summary, and requester |
| Priority | `Critical`, `High`, `Medium`, `Low` |
| Requester | Who reported it |
| Assignment | Assigned agent, or unassigned |
| SLA | Time remaining, with an at-risk indicator |
| Status | `Open`, `In progress`, `Pending customer`, `Escalated`, `Resolved`, `Closed` |

Sort by clicking a column header. Row click opens the detail drawer.

## SLA behaviour

Each priority carries response and resolution targets. The queue shows the time
remaining against the relevant target, and marks a ticket at risk when it falls
within the org-wide horizon (Settings → General). Tickets already `Resolved` or
`Closed` are not flagged — their clock has stopped.

Routing rules can override the SLA minutes for tickets matching their
conditions, so an individual ticket's target is not always its priority default.

## Selecting and bulk actions

Tick the box on one or more rows to reveal bulk actions. Bulk updates apply a
status change across the selection in one operation, and are audited per ticket.
Bulk updating requires the `ticket.bulkUpdate` permission.

## Search

The header search box is the application's single search entry point. Results
are grouped by type — **Tickets**, **People**, **Teams**, **Macros**,
**Routing rules**, **Reference data** and **Activity** — and a group appears
only when your account may see that type: the server filters hits by
permission, so a requester's results never contain user or audit records.
Navigate with the arrow keys, open with **Enter** or a click, and close with
**Escape**.

Opening a result takes you to the right place. A ticket opens its detail
drawer; an activity entry opens the ticket it belongs to; a person opens User
Management with that row highlighted; a team opens the queue filtered to that
team; and an administrative entry (macro, routing rule, reference value) opens
the matching Settings page.

When Elasticsearch is unavailable the panel stays closed and the queue's own
database filtering takes over, so search degrades rather than breaking. See
[Search index](../data/search-index).

## Creating a ticket

Use **New incident**. The form captures summary, description, priority,
category, environment and affected asset. On submission the ticket is created
through the API and receives its display number; you are taken to it.

## Filtering

The view controls (all / mine / at-risk) are the primary filters. Below them,
the queue's filter bar offers a free-text box for ID and subject plus one
dropdown per enumerated field — priority, category, environment, department,
team, assignee and the requester's base. Each dropdown lists the canonical
values unioned with the values actually present on your tickets, so legacy
data never becomes unreachable. The status pills live in the same bar, and a
**Clear filters** button resets every control (pinned tags and the header
search excluded) as soon as any filter is active. On phones the same controls
stack in two columns.

## Loading behaviour

On the first load the table renders placeholder rows in seven columns matching
the real table, so nothing shifts when data arrives. A returning visit keeps its
rows. While a request is outstanding, the thin progress line runs across the top
of the window.