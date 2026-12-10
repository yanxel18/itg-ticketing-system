---
slug: /ui/overview
title: User interface
sidebar_position: 1
---

# User interface

The application is a single-page workspace. After signing in, navigation runs
down the left sidebar and the selected panel fills the rest of the window.

The interface is fully available in **English** and **Japanese**; the language
switcher, the theme switcher and the account menu sit at the bottom of the
sidebar.

## The screens

| Sidebar item | Japanese | What it shows |
|---|---|---|
| All tickets | 全チケット | Every ticket in the system |
| My queue | 担当キュー | Tickets assigned to you |
| SLA risk | 重大・SLA違反リスク | Critical tickets and those at risk of breaching SLA |
| Kanban board | かんばんボード | Tickets grouped by status as columns |
| Analytics | 分析ダッシュボード | Volumes, SLA performance and agent workload |
| Users | ユーザー管理 | User account management |
| Profile | マイプロフィール | Your details and password change |
| Macros & settings | マクロ＆管理設定 | Macros, routing rules and reference data |
| Email | メール通知 | SMTP settings, templates and the outbox |
| Settings | 設定 | Permissions and system configuration |
| Changelog | 更新履歴 | What changed, and when |

Details for each are on the following pages.

## Layout

```mermaid
graph TB
    subgraph App
      P["Top progress line<br/>(visible while a request is in flight)"]
      S["Sidebar<br/>navigation + language + theme + account menu"]
      H["Header<br/>search, New Ticket"]
      K["KPI summary cards"]
      V["Active panel<br/>queue, board, analytics, settings…"]
      T["Toast notifications<br/>(bottom of screen)"]
    end
    P --> S
    S --> H
    H --> K
    K --> V
    V --> T
```

### The top progress line

A thin indeterminate bar runs across the top of the window whenever the
application is waiting on the server. It is deliberately **not** a percentage:
several independent requests are usually in flight at once, so there is no
honest single progress figure to show.

### Loading skeletons

On the **first** load, the KPI cards and the ticket table show placeholder
outlines in the shape of the real content, so the layout does not jump when the
data arrives. Returning to an already-loaded view keeps your rows on screen
instead of flashing placeholders again.

### The account menu

The avatar at the bottom of the sidebar is the account menu. It shows your name
and role, and opens two items: **My Profile** and **Sign out**. It stays a
single button when the sidebar is collapsed, and the same control is available
in the mobile drawer.

The menu is a real `role="menu"`: the arrow keys move between items, Escape
closes it and returns focus to the trigger, and it closes when you click
anywhere outside.

## What the sidebar does *not* do

The sidebar's own filter box narrows the visible entries by name, and entries
whose permissions your account does not hold are hidden entirely — a requester,
for example, sees only the ticket views, their profile and the changelog.

The sidebar is **not** the authorization boundary, though, and that is a
deliberate separation, not an oversight:

- **Authorization is enforced by the API.** Every operation checks the caller's
  JWT and the permission it declares, so a user who opens a screen they cannot
  use sees it fail at the server rather than acting on it.
- **A few screens add their own guards** where an action would otherwise be
  confusing — the user management and settings views hide admin-only controls
  for non-administrators.

If a screen appears unusable, the cause is a missing permission grant, not a
broken page. See [Permissions](../api/permissions).

## Accessibility

The interface is built to be usable with a keyboard and a screen reader:

- Interactive controls are real buttons, links and inputs with visible focus.
- Destructive actions ask for confirmation.
- Loading placeholders are hidden from assistive technology, and all animation
  stops under `prefers-reduced-motion`.
- The document language is set to match the chosen interface language, so a
  screen reader uses the correct voice.
- Table columns are labelled, and the language and theme switchers are exposed
  as radio groups.

## Localisation notes

Japanese text is considerably wider than the English equivalent for many
labels, which breaks layouts that assume English widths. The project therefore
maintains an automated layout audit
(`frontend/e2e/japanese-layout.spec.ts`) that loads every screen in Japanese, in
both themes, and fails if any element overflows or clips its own box.

Two consequences worth knowing if you are extending the UI:

1. Avoid fixed-width truncation on user-supplied or translated strings — let
   them wrap.
2. Prefer CSS-variable-driven colour over hard-coded palette values, so dark
   theme works without per-component `dark:` variants.