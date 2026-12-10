---
slug: /ui/sign-in
title: Signing in
sidebar_position: 1
---

# Signing in

Signing in is the first thing you see. There is no public area of the
application: before authentication the screen shows only the sign-in form — no
tickets, no user names, no demo data.

![Sign-in screen](/img/screenshots/01-login.png)

## The form

| Field | Notes |
|---|---|
| Username | Your account username (GID format, e.g. `ad0000001`). Shown as a placeholder for convenience |
| Password | Your account password |

Press **Sign in**, or Enter from either field.

## What happens on sign-in

```mermaid
sequenceDiagram
    participant U as User
    participant F as Frontend
    participant A as API

    U->>F: Username + password
    F->>A: login mutation
    A->>A: Verify bcrypt hash
    A->>A: Issue JWT
    A-->>F: Token + profile
    F->>F: Store token
    F->>A: Load tickets, users, macros,<br/>routing rules, reference data
    A-->>F: Workspace data
    F-->>U: Workspace rendered
```

The token is kept in `localStorage`, so a page refresh keeps you signed in.

## If it fails

| What you see | Cause | What to do |
|---|---|---|
| An error toast naming the problem | Wrong username or password | Re-check, or reset via an administrator |
| The sign-in form returns immediately | Same as above | The form is never left in a broken state |
| Rate-limit message | Too many sign-in attempts | Wait — see below |

### Sign-in rate limiting

Sign-in is limited to **10 attempts per minute per client** — considerably
tighter than the general limit, because credentials are the brute-force target.
Repeated failures produce a localized message rather than a generic error. This
is enforced server-side, so it cannot be cleared by reloading the page.

## Signing out

Use **Sign out** in the account menu at the bottom of the sidebar — click the
avatar (or your name, when the sidebar is expanded) to open it. The same menu
carries **My Profile**, and it behaves identically with the sidebar collapsed or
open in the mobile drawer. Signing out wipes session data
from the screen immediately: tickets, users and any in-progress edits are
discarded, and any request still in flight is ignored when it returns. You are
left on the sign-in screen with an empty state — nothing of the previous
session remains visible.

## Password changes

Change your own password from **Profile** (マイプロフィール). You must supply
your current password. Password policy is enforced consistently across
sign-up, self-service change and administrator resets — the rules are defined
once in `backend/src/common/schemas.ts`, so those paths cannot disagree.

Only an administrator can reset *another* user's password.