---
slug: /api/errors
title: Errors
sidebar_position: 4
---

# Errors

Errors are returned in a structured, localized form so the interface can present
them in the user's language rather than showing a raw exception string.

## Shape

```json
{
  "code": "TICKET_NOT_FOUND",
  "message": "Ticket not found."
}
```

`code` is a stable machine-readable identifier drawn from the `ApiErrorCode`
catalog. `message` is the localized human-readable text.

## Localization

The catalog holds an English and a Japanese entry per code. The caller's
`accept-language` header selects between them.

```mermaid
graph LR
    E[Error thrown] --> C[Resolve code]
    C --> L{accept-language}
    L -- ja --> J[Japanese message]
    L -- en --> EN[English message]
```

This applies to authorization, validation, not-found and rate-limit errors.

## Codes

### Authentication and authorization

| Code | Meaning |
|---|---|
| `NOT_AUTHENTICATED` | No credentials supplied |
| `AUTH_REQUIRED` | An operation that requires sign-in was called without one |
| `INVALID_CREDENTIALS` | Email or password did not match |
| `TOKEN_INVALID` | Token expired, malformed or unsigned |
| `USER_NOT_FOUND_OR_INACTIVE` | Account does not exist or is deactivated |
| `MISSING_PERMISSIONS` | Caller lacks the required permission |

### Tickets and related records

| Code | Meaning |
|---|---|
| `TICKET_NOT_FOUND` | No such ticket |
| `COMMENT_NOT_FOUND` | No such comment |
| `SUBTASK_NOT_FOUND` | No such subtask |
| `NO_INTERNAL_NOTES` | An operation that would expose internal notes |
| `OWN_TICKETS_ONLY` | The caller may only act on their own tickets |
| `CANNOT_DELETE_COMMENTS` | Comments are retained; deletion refused |
| `EDIT_OWN_COMMENTS_ONLY` | Editing another user's comment |

### Users

| Code | Meaning |
|---|---|
| `EMAIL_REQUIRED` | Email missing |
| `EMAIL_INVALID` | Email fails format validation |
| `EMAIL_REGISTERED` | Email already in use |
| `USERNAME_TAKEN` | Username already in use |
| `FULLNAME_REQUIRED` | Name missing |
| `NAME_LENGTH` | Name outside the allowed length |
| `PASSWORD_MIN` | Password shorter than the minimum |
| `PASSWORD_INCORRECT` | Current password wrong |
| `FIELD_EXISTS` | A required field is already present |
| `USER_NOT_FOUND` | No such user |
| `USER_HAS_RECORDS` | Deletion refused because records reference the user |

### Configuration

| Code | Meaning |
|---|---|
| `MACRO_NOT_FOUND` | No such macro |
| `MACRO_SHORTCUT_EXISTS` | Shortcut already used |
| `ROUTING_RULE_NOT_FOUND` | No such routing rule |
| `REF_KEY_EXISTS` | Reference key already defined |
| `REF_KEY_INVALID` | Reference key malformed |
| `REF_VALUE_NOT_FOUND` | No such reference value |
| `TEMPLATE_NOT_FOUND` | No such email template |
| `SMTP_ENC_KEY_REQUIRED` | Encryption key required but absent |
| `PORT_RANGE` | Port outside the valid range |

### Limits and fallbacks

| Code | Meaning |
|---|---|
| `RATE_LIMITED` | Rate limit reached |
| `RATE_LIMITED_REQUESTS` | Rate-limit message returned localized |
| `GENERIC_ERROR` | Unmapped failure; the last resort |

## The untranslated case

One class of error is **not** localized, and it is worth knowing about because it
looks like a bug.

Nest's global `ValidationPipe` runs *before* the service and has no
`exceptionFactory`. A `class-validator` DTO violation therefore returns the
framework's own string:

```text
Bad Request Exception
```

even when the caller requested Japanese. This affects every DTO-validated
resolver and is pre-existing — it is not a consequence of the Zod integration,
which handles the identity rules that reach the service layer correctly.

Until it is addressed, treat `Bad Request Exception` as "your input failed
structural validation" and check the field types and required fields.

## Rate-limit reporting

A rate-limit breach is reported **inside the GraphQL payload** rather than as an
HTTP 429 status. Apollo Server resets an executed operation's HTTP status to 200,
so a 429 would be lost. Clients must therefore inspect the payload for an error
code rather than relying on the status line.