---
slug: /getting-started/first-steps
title: Your first steps
sidebar_position: 1
---

# Your first steps

A short guide for anyone who has been given an account and wants to report or
follow an IT issue. No technical knowledge is needed.

If you are the person **setting accounts up for other people**, read
[Pilot onboarding](../operations/pilot-onboarding) instead — that page is for
administrators.

## 1. Open the system

Ask your administrator for the address. It looks like:

```
https://your-company-domain/ticket/
```

Bookmark it. The page opens a sign-in screen — there is nothing to install, and
nothing to see before you sign in.

> **On the internal network only.** The system is not published to the internet.
> If the page does not load, check you are on the office network or connected to
> the company VPN, then try again.

## 2. Sign in

| Field | What to type |
|---|---|
| **Username** | Your company ID — for example `jt0191340`. **Not** your email address. |
| **Password** | The password your administrator gave you |

Then press **Sign in**, or just press Enter.

Your username is not your email. If you type your email address here, sign-in
will fail. If you are not sure what your username is, ask your administrator —
it is shown on your profile page once you are signed in.

:::tip[First time in?]
Change your password straight away. Open **Profile** in the left-hand menu and
use **Change password**. You will be asked for the password you were given
first.
:::

## 3. What you will see

The left-hand menu shows only the parts you are allowed to use. Most people get:

| Menu item | What it is for |
|---|---|
| **All Tickets** | Every ticket in the system |
| **My Assigned Queue** | Tickets you raised, and anything assigned to you |
| **Critical & SLA Breach Risk** | Urgent items and ones running out of time |
| **Kanban Board View** | The same tickets as cards you can drag between stages |
| **My Profile** | Your account details, and where to change your password |
| **Changelog** | What changed in the system, and when |

Support staff see additional items for working the queue. You will not see
anything you are not permitted to use — the menu is built from your account's
permissions, so it is always correct for you.

## 4. Report an issue

Press **New Ticket** in the top bar. It is available on every screen.

Fill in what you can:

| Field | Required? | Notes |
|---|---|---|
| **Subject** | Yes | One line. "VPN drops every 10 minutes" beats "help". |
| **Requester name** | Yes | Who the issue is for — usually you |
| **Requester email** | Yes | Where the support team can reach you |
| **Category** | — | Pick the closest match; it decides which team picks it up |
| **Priority** | — | Leave it unless it is genuinely urgent — the team may adjust it |
| **Environment** | — | Production, staging, or your site |
| **Affected asset** | — | A computer or device ID, if you know it |
| **Description** | Yes | What happened, when, and what you were doing |
| **Tags** | — | Optional keywords, e.g. `vpn` |

Press **Create ticket**. You immediately get a ticket number like `INC-4109`.
**Keep that number** — it is how you and the support team refer to the same
issue.

:::info[Two things worth knowing]
- **You do not need to know the right team or priority.** Pick something
  reasonable and move on. Routing rules send the ticket to the right team
  automatically.
- **The more detail in the description, the faster it gets fixed.** "What were
  you doing when it happened?" and "what did the screen say?" are the two
  questions that save the most time.
:::

## 5. Follow your ticket

Open **All Tickets** and find your ticket number, or use the search box at the
top. Open it to see:

- **Status** — where it is in the process
- **Assigned to** — who is working on it
- **Comments** — the conversation. You can add your own here; anything the
  support team marks *internal* is never shown to you
- **History** — every change made to the ticket, with who made it

You will receive an email when your ticket is created, assigned, or its status
changes — provided the support team has connected the system to the mail server.

## 6. If something goes wrong

| Problem | What to do |
|---|---|
| "Invalid username or password" | Check the username is your company ID, not an email address. Capitalisation does not matter, but spelling does. |
| Sign-in keeps failing | Stop and wait a minute. Too many attempts in a short period is blocked deliberately, for everyone's safety. |
| The page will not load | Confirm you are on the office network or VPN. |
| You forgot your password | Ask an administrator to reset it. They cannot see your current password — only set a new one. |
| Something looks wrong or missing | Tell an administrator. Menus are permission-driven, so a missing item usually means a missing permission rather than a bug. |

## Where to read more

- [Ticket queue](../ui/ticket-queue) — every column and filter in the list view
- [Ticket detail](../ui/ticket-detail) — the full ticket screen, comment by comment
- [Kanban board](../ui/kanban) — the card view
- [Profile & changelog](../ui/profile-and-changelog) — your account and password