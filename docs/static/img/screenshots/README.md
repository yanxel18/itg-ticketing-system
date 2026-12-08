# Screenshots

Annotated UI screenshots for the documentation site.

## How they are produced

They are captured against a **running instance** of the application with seeded
demo data, not designed or composited. That means they can drift from the
interface — regenerate them after a UI change rather than trusting the ones in
this folder.

Capture at a 1440×900 viewport with the browser locale set to `ja-JP`, since the
screenshots document the Japanese interface.

The capture needs Playwright, which lives in `frontend/node_modules`. **Run it from
`frontend/`** with the docs config:

```powershell
cd frontend
$env:NODE_PATH = (Resolve-Path node_modules).Path
npx playwright test --config ..\docs\playwright.screenshots.config.ts
```

All 11 screens are captured in roughly 40 seconds.

### Why it must be run from `frontend/`

Not a convention — a requirement. The config is resolved against the runner's
location, so running from anywhere else loads two copies of `@playwright/test`
(one via `NODE_PATH`, one resolved locally) and the run fails with:

```text
Error: Playwright Test did not expect test() to be called here.
```

Screenshot paths in the spec are **absolute**, derived from the spec file's own
directory. They used to be relative, and Playwright resolved them against the
runner's working directory — which silently wrote a second copy of every image
under whichever folder the command was invoked from.

## What the screenshots contain

Every name, email, ticket and figure visible in these images comes from
`backend/prisma/seed.ts` — fictional demo accounts (`admin@acmecorp.com`,
`lena.fischer@acmecorp.com`, and similar) and synthetic tickets.

**Do not point the capture script at a database holding real records.** Capturing
a production instance would put real customer data into this repository.

## Files

| File | Screen |
|---|---|
| `01-login.png` | Sign-in |
| `02-queue.png` | All tickets |
| `03-detail.png` | Ticket detail drawer |
| `04-kanban.png` | Kanban board |
| `05-analytics.png` | Analytics dashboard |
| `06-users.png` | User management |
| `07-email.png` | Email notifications |
| `08-profile.png` | Profile |
| `09-changelog.png` | In-app changelog |
| `10-macros.png` | Macros and management settings |
| `11-settings.png` | Settings |