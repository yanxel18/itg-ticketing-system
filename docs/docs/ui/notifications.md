---
slug: /ui/notifications
title: Notifications
sidebar_position: 9
---

# Notifications

Every signed-in user has a personal notification inbox: a **bell** in the top
header (between the search box and *New Ticket*) with an unread badge, a
**panel** of the newest notifications, a **history page** for the full list,
and **toasts** for events that arrive while you are looking at the app.
Notifications are per-user, persisted on the server, and delivered in real time
over the same WebSocket connection as live ticket sync (TODO_V6 #V6-3).

This is the **in-app** inbox. It is separate from the email notification
system (Settings → Email): email goes out through SMTP and is audited in the
outbox; notifications live here and cost nothing to deliver. Configuring one
never affects the other.

## The bell and the panel

The bell shows the number of unread notifications (capped at `99+`). Clicking
it opens a panel:

- Each row carries a **type icon and colour** — blue *new ticket*, violet
  *assigned to you*, sky *reply*, amber *status change*, orange *escalation*,
  emerald *resolved*, red *deleted*, purple *settings* — plus a title, the
  ticket number, who acted, an optional detail (a status transition like
  `OPEN → IN_PROGRESS`, a comment excerpt, a settings change) and a relative
  time ("5 minutes ago" / 「5分前」, English or Japanese to match the UI
  language).
- **Unread rows** are tinted and marked with a dot.
- **Mark all read** appears only while something is unread and clears the
  badge in one action.
- **View all** opens the history page.
- Escape or a click outside closes the panel.

Clicking a row marks it read and opens the ticket. If the ticket has since
been deleted, the row still marks read — the notification is a snapshot of an
event, not a live link, so it deliberately outlives the ticket it describes.

## The history page

*View all* opens a dedicated notifications view with the same row design. It
loads **15 rows per page** with a *Load more* button (cursor-based — the whole
history is never fetched at once), and the panel itself only previews the
newest 8. The session keeps at most 200 notifications in memory; the server
keeps at most 200 per user (see below).

## What you get told about

One server-side rule decides every notification — **you are never notified
about your own action**, and each user gets at most one row per event. Beyond
that:

| You are a… | You are notified when… |
|---|---|
| Anyone (requester included) | A **public** reply lands on a ticket you filed or are assigned to |
| Requester | Your ticket is **resolved/closed**, **escalated**, **deleted**, or its status changes |
| Agent / admin | A **new ticket** is filed, a ticket is **assigned**, or it is **deleted** |
| Admin | An org-wide **setting** changes (e.g. the SLA at-risk horizon: "30 → 45 min") |

Deliberately **silent** (still covered by live sync for agents): internal
notes, tag changes, subtask edits, comment edits/deletions and generic field
updates — they would drown the inbox. The matrix is a pure function
(`backend/src/in-app-notifications/notification-recipients.ts`), pinned by
unit tests per event type.

## Delivery and storage

- **Instant half:** every new row is pushed over the `userEvents` WebSocket
  subscription to the recipient's online sessions — the bell badge, the panel
  row and a toast appear without a refresh. If the socket is unavailable, the
  app keeps working exactly as before (see the realtime page's degradation
  rules).
- **Durable half:** rows are written to the database at event time, so
  notifications you missed while signed out are waiting at the next sign-in.
  Each row stores everything needed to render it (ticket number, subject,
  actor name, detail) — **no foreign key to the ticket**, which is why a
  deletion notification still renders after the ticket is gone.
- **Housekeeping:** the inbox keeps the newest **200 rows per user**; past
  225 the oldest are pruned (read state included). Deleting a user account
  cascade-deletes its inbox.
- The inbox is **owner-scoped by design**: every query and mutation reads and
  writes only your own `userId`, so there is no permission key to grant and no
  way to read another user's notifications.

## API surface

| Operation | Notes |
|---|---|
| `notifications(limit, cursor)` | One keyset page + `unreadCount`; default 15, max 50 |
| `markNotificationRead(id)` | Scoped to your own rows |
| `markAllNotificationsRead` | Returns how many were marked |
| `userEvents` subscription | Full-snapshot pushes; ownership filter, not a permission gate |

See [Real-Time Subscriptions](../api/realtime) for the stream contract and
the [data model](../data/schema#notifications) for the table.
