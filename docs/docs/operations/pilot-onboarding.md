---
slug: /operations/pilot-onboarding
title: Pilot onboarding
sidebar_position: 6
---

# Pilot onboarding

How to provision the accounts a pilot group needs. Written for the person doing
the provisioning, not for the people being provisioned — end users get
[Your first steps](../getting-started/first-steps) instead.

:::warning Two decisions are still open
This page documents the flow and the mechanics. Two things need a decision from
whoever owns the pilot before accounts go live:

1. **Who gets which role.** A recommended split is below, but the names are not
   decided.
2. **Whether a first-login password change is required.** The current
   recommendation is **no** — see
   [Initial passwords](#initial-passwords) for why.

Everything else here is ready to use.
:::

## What exists today

A fresh deployment starts with **one account**: the bootstrap admin created by
the seed. Its username comes from `SEED_ADMIN_USERNAME` in the server `.env`
(default `admin`); its **password must be set deliberately** via
`SEED_ADMIN_PASSWORD`, which the seed refuses to run without — there is no
built-in password on a real deployment. See [Installation](./installation) for
the seed step.

Sign that account in first. Everything below is done from the UI; there is no
command-line provisioning path, deliberately — account creation touches
credentials and roles, and a screen that shows you what you are about to create
is harder to get wrong than a script.

## Recommended role split

Three roles exist. They are baselines; individual permissions can be granted on
top later (Settings → Permissions), so a role is a starting point, not a
straightjacket.

| Role | Give it to | Gets | Should not exceed |
|---|---|---|---|
| `ADMIN` | The person who runs the system, plus **one** backup | Everything, including user and permission management | Two or three people. Every admin can reset everyone's password and see every ticket. |
| `AGENT` | Support staff who work the queue | Tickets, comments, macros, routing, analytics, reference data | Anyone who answers IT requests |
| `REQUESTER` | Everyone else | Creating tickets and commenting on them | The whole group — this is the default and the safe one |

Practical guidance:

- **When in doubt, give `REQUESTER`.** It is the least-privileged role and the
  easiest to upgrade later. Downgrading is just as easy, but a week of a
  too-permissive account is a week of exposure.
- **Keep the admin count small.** An admin can silently change anyone's
  permissions. A backup admin is worth having so a forgotten password is not an
  outage, but more than that multiplies risk without adding coverage.
- **Agents do not need to manage users.** They work tickets, not accounts.

## Creating an account

**Settings → User Management → New User** (requires `user.manage`).

| Field | Required | What to put |
|---|---|---|
| **Username** | **Yes** | The person's company ID, e.g. `jt0191340`. **This is what they sign in with.** |
| **Email** | Yes | Their work address. Used for notifications and as the unique contact record — *not* for signing in |
| **Full name** | Yes | Their display name, as they would want it on a ticket |
| **Job title** | — | Free text |
| **Base** | — | Their business unit (`JTY`, `CGTY`, `KKTY`, `MSTY`, `CCTY`). Defaults to `JTY` |
| **Role** | — | `ADMIN` / `AGENT` / `REQUESTER`. Defaults to `REQUESTER` |
| **Password** | Yes | At least 8 characters. Hand it to the person by a channel you trust |

### Why the username is mandatory

Sign-in looks accounts up **by username**. An account created without one can
never authenticate — and until this was made mandatory, nothing said so at
creation time. The failure appeared only when the person first tried to sign in,
with a message about invalid credentials that points nowhere near the real
cause.

The field is now required in the form, in the GraphQL API, and in the service
layer, on both create and edit. If you are reading this in an older deployment,
check the create-user form: if the username field has no red asterisk, you have
a build from before this was fixed.

:::warning Do not provision with the `register` mutation
The GraphQL `register` mutation still creates an account **without a username**,
so such an account cannot sign in. It is not reachable from the interface and
requires an already-authenticated session, so it is not a pilot risk — but it is
a real gap, tracked as follow-up work. **Use Settings → User Management.**
:::

### Username conventions

The format is **not** validated — only uniqueness and a 50-character limit.
That is deliberate: identifier schemes vary between organisations. Pick one
convention and apply it consistently:

- Use the company ID, exactly as it appears elsewhere (`jt0191340`).
- Lowercase throughout. The value is stored as typed, trimmed of surrounding
  whitespace, but **not** case-folded — `JT0191340` and `jt0191340` are two
  different accounts as far as the unique constraint is concerned, though sign-in
  matching is exact.
- Never reuse a departed employee's ID for someone else. Old tickets stay
  attributable to the old ID, and reusing it would silently re-point that
  history at a different person.

## Initial passwords

There is **no forced password change on first login** today. The flow is:

1. The admin sets an initial password at creation.
2. The person signs in with it.
3. The person changes it themselves under **Profile → Change password**.

:::info Recommendation: do not require it
For a small, trusted, internal group, a forced change adds friction without much
security benefit: the admin already chose the password, the account is only
usable on the internal network, and sign-in is rate-limited to 10 attempts per
minute per client. The stronger controls — unique usernames, per-account
passwords, an audit trail — are already in place.

**This is a recommendation, not a decision.** If the pilot handles sensitive
data or the group is large enough that credentials could be shared casually, say
so and the first-login change can be built. It is not speculative work that has
been done silently.
:::

What to do instead, at no cost:

- Give each person a **different** initial password. Never one shared password
  for the group — it makes the audit trail meaningless.
- Send it by a direct message, not in a group chat or an email that forwards.
- Ask everyone to change it in their first week. The Profile page makes it a
  two-field form.

## Verifying each account

Do this for every account before handing the system over. It takes a minute and
catches every mistake above.

1. **Sign in as the new account** with the username and password you set.
   - Fails with "invalid credentials" → check the username spelling first, then
     reset the password from User Management.
2. **Check the menu matches the role.** A `REQUESTER` should see only the ticket
   views, Profile and Changelog. Seeing Settings or User Management means the
   role or a per-user grant is wrong.
3. **Check the profile page** (Profile) shows the right name, username and base.
4. **File one test ticket** as the new account and confirm it appears in the
   queue and is assignable.
5. **Delete the test ticket.** Leave the queue clean before real use.

Then delete or deactivate any account created for testing — see below.

## Changing, disabling and removing

| Situation | Do this | Not this |
|---|---|---|
| Person changes team or role | Edit the user | Delete and recreate |
| Person leaves | **Deactivate** | Delete |
| Test or mistake account, no history | Delete | Deactivate |
| Needs one extra capability | Settings → Permissions → grant it | Promote the whole role |

**Deactivate rather than delete** wherever tickets or comments must stay
attributable. Deleting an account that has tickets or audit history is refused
by the API for exactly this reason; deactivation revokes access immediately and
keeps the record intact.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| "Invalid username or password" | Wrong username, or the password was mistyped at set time | Verify the username on the user's row; reset the password |
| Sign-in works for nobody on a row that looks fine | The account has no username — it was created before usernames were mandatory, or via the `register` mutation | Edit the user and set a username |
| New account sees the wrong menus | Role is not what you intended | Edit the user; check Settings → Permissions for per-user grants |
| "Username already taken" | Another account holds that ID | Find it on the users list — do not create a near-duplicate |
| Cannot delete an account | It has tickets or audit history | Deactivate it instead |
| Sign-in blocked after repeated attempts | Rate limit, 10/minute per client | Wait a minute. It clears on its own |

## Still to do before the pilot

- [ ] Decide the role split and the names behind it
- [ ] Confirm or reject the initial-password recommendation above
- [ ] Create the accounts, verifying each one as described
- [ ] Send each person the sign-in address, their username, and
      [Your first steps](../getting-started/first-steps)