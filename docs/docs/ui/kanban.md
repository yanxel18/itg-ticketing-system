---
slug: /ui/kanban
title: Kanban board
sidebar_position: 4
---

# Kanban board

![Kanban board](/img/screenshots/04-kanban.png)

**Kanban board** (かんばんボード) shows the same tickets as the queue, grouped
into status columns so you can see where work is piling up.

## Columns

The columns follow the ticket status order:

| Column | Meaning |
|---|---|
| Open | Reported, not yet started |
| In progress | Actively being worked |
| Pending customer | Waiting on the requester |
| Escalated | Raised in priority or handed upward |
| Resolved | Fixed, awaiting confirmation |
| Closed | Finished |

Each column shows a count in its header.

## Reading the board

The board is a triage view, not an editing view:

- **Wide columns with little movement** indicate a bottleneck in that stage.
- **A growing `Pending customer` column** usually means follow-ups are going
  unanswered.
- **`Escalated` items** deserve attention regardless of age.

Select a card to open the full detail drawer, where all editing happens.

## Loading behaviour

While the board loads, each column shows placeholder cards. As with the queue,
placeholders appear only on the first load — returning to the board keeps what
you had.