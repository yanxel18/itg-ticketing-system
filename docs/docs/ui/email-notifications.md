---
slug: /ui/email-notifications
title: Email notifications
sidebar_position: 8
---

# Email notifications

![Email notifications](/img/screenshots/07-email.png)

**Email** (メール通知) covers three things: the SMTP connection, the message
templates, and an outbox you can inspect.

Reading and managing settings requires `email.settingsManage`; viewing the outbox
requires `email.outboxRead`.

## SMTP settings

| Setting | Purpose |
|---|---|
| Host and port | Your mail server. **Port is an integer** |
| Username and password | Credentials, if the server requires them |
| Sender address | The `From` address on outgoing mail |
| TLS | Whether to use transport security |

Until SMTP is configured, notifications are **skipped rather than queued**. The
outbox stays empty and no error is surfaced to the ticket workflow — sending mail
must never block or fail an incident action.

## Templates

Templates are editable per event, and both the subject and the body support
placeholders.

| Event | Trigger | Recipient |
|---|---|---|
| `TICKET_CREATED` | A ticket is reported | The requester |
| `TICKET_ASSIGNED` | A ticket is assigned | The assignee |
| `TICKET_STATUS_CHANGED` | Status moves through the workflow | The requester |

Notifications run up to `Resolved`. Subjects are prefixed with the ticket number,
for example:

```text
[INC-00042] Incident received: VPN disconnected overnight
```

Placeholders such as `{{ticketNumber}}` and `{{subject}}` are substituted at
send time.

## The outbox

The outbox lists messages the system attempted to send, with their delivery
status:

| Status | Meaning |
|---|---|
| `SENT` | Accepted by the mail server |
| `FAILED` | Delivery failed; the error is recorded |

A failed send produces a warning in the server log and does not interrupt ticket
processing. This is deliberate: a mail outage should not stop agents working.

### Common cause of an empty outbox

If the outbox looks empty when you expect messages, check SMTP configuration
first — that is the usual reason. A query defect that made the outbox appear
permanently empty was found and fixed as part of the icon audit
(`2.0.0-dev.23`): the Outbox query had declared its paging argument as a decimal
where the API expects an integer, so the request was rejected before it ran.