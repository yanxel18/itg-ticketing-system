---
slug: /ui/profile-and-changelog
title: Profile and changelog
sidebar_position: 9
---

# Profile and changelog

## Profile

![Profile](/img/screenshots/08-profile.png)

**Profile** (マイプロフィール) shows your own account details and lets you change
your password.

| Section | Contents |
|---|---|
| Details | Username, full name, email, base and role — read-only |
| Change password | Current password plus the new one |

Changing your own password requires the current one, so an unattended session
cannot be used to take over an account. Password policy is enforced by the same
shared rules as everywhere else.

Your role and permissions are set by an administrator. If you need them changed,
that is a request to an admin rather than a self-service option.

## Changelog

![Changelog](/img/screenshots/09-changelog.png)

**Changelog** (更新履歴) lists what changed in the application, newest first,
with release tags and dates.

This view is rendered from `frontend/src/data/changelog.ts`, which mirrors
`frontend/CHANGELOG.md`. **Both must be updated for any user-facing change** —
recording something only in the Markdown file leaves it invisible to the users
who would notice it.

Entries are written for users rather than developers: they describe the effect
you will see, not the implementation.