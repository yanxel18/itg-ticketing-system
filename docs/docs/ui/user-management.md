---
slug: /ui/user-management
title: User management
sidebar_position: 7
---

# User management

![User management](/img/screenshots/06-users.png)

**Users** (ユーザー管理) is where accounts are created, edited and disabled.
Managing accounts requires `user.manage`; the view hides its administrative
controls for users who lack it.

## The user record

| Field | Notes |
|---|---|
| Username | Directory-style identifier, e.g. `jt0191340`. Format is **not** enforced |
| Full name | Display name |
| Email | Sign-in identity; validated for format |
| Base | Business unit — `JTY`, `CGTY`, `KKTY`, `MSTY`, `CCTY` |
| Role | `ADMIN`, `AGENT` or `REQUESTER` |
| Status | Active or deactivated |

The username is intentionally not constrained to a pattern. Organisations vary
in how identifiers are formed, and a hard rule here would reject legitimate
accounts.

## What you can do

| Action | Notes |
|---|---|
| Create a user | Sets identity, role and base |
| Edit a user | Changes role, base, name or email |
| Reset a password | Sets a new password; must meet password policy |
| Activate / deactivate | Disabling revokes access without deleting history |
| Delete | Removes the account |

Deactivation is preferred to deletion wherever tickets or audit history must
remain attributable to a person.

## Password policy

Passwords must be at least **8 characters**. The rule is defined once in
`backend/src/common/schemas.ts` and applied by sign-up, self-service password
change, and administrator resets alike. Before that change the rule was written
by hand in two places and had begun to disagree; it is now a single definition.

Email addresses are validated against the same shared rules, so an address
accepted here is accepted everywhere.

## Roles versus permissions

Assigning a role sets a **baseline**. Individual permissions can then be granted
or revoked on top of it — see [Permissions](../api/permissions). A user is not
restricted to whatever their role implies.

## Sign-in throttling

Account creation and login are separate concerns. Brute-forcing credentials is
limited server-side to 10 sign-in attempts per minute per client, independently
of what any user page allows.