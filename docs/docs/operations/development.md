---
slug: /operations/development
title: Development
sidebar_position: 6
---

# Development

## Repository layout

```text
enterprise-ticketing-system/
  backend/     NestJS GraphQL API + Prisma
  frontend/    React + Vite SPA
  docs/        This Docusaurus site
  certs/       TLS certificates (gitignored)
  AGENTS.md    Workflow protocol and task log
  TODO_V2.md   Backlog of record
```

The two application packages are independent: separate dependencies, test suites
and changelogs.

## Running locally

```cmd
start-dev.cmd
```

Or per package:

```bash
cd backend  && npm run start:dev
cd frontend && npm run dev
```

PostgreSQL must be running:

```bash
docker compose up -d postgres
```

## Testing

| Suite | Command | Location |
|---|---|---|
| Backend unit | `npm test` in `backend/` | `backend/test/` |
| Frontend unit | `npm test` in `frontend/` | `frontend/test/` |
| End-to-end | `npx playwright test` in `frontend/` | `frontend/e2e/` |
| Typecheck | `npx tsc --noEmit` | Both |

Tests live in a top-level `test/` folder that **mirrors the source hierarchy**, so
`src/components/tickets/Foo.tsx` is tested by `test/components/tickets/Foo.spec.tsx`.

Coverage gates are configured for both packages. Note that the **backend coverage
gate does not currently pass on `main`** (~87% against a 90% threshold); this is a
pre-existing gap being worked, not something your change introduced.

### Frontend unit and e2e are separate runners

`frontend/vitest.config.ts` includes only `test/**`, so the Playwright specs
cannot run inside the unit suite. Running `npm test` will not execute them — use
`npx playwright test`.

## Verifying behaviour

Passing unit tests is not sufficient for a user-facing change. Verify at runtime:

- Start the app and exercise the change in a browser.
- Check the browser console and network tab for errors.
- For GraphQL changes, confirm the response status is 200 with no
  `errors` array — a rejected operation can look like working code if only the
  UI is inspected.

Two classes of silent failure have been found this way:

1. **A rejected GraphQL operation.** A query with a variable declared as the
   wrong type is rejected before running. The UI shows an empty list, which looks
   identical to "no data". The frontend contract test now catches this class.
2. **A test that passes while measuring nothing.** Assertions written as
   `toEqual([])` pass vacuously if the selector stops matching. Guard such tests
   with a positive-count assertion.

## Conventions

- Read and edit source files with file tools. Avoid bulk shell rewriting of
  source: PowerShell's `Set-Content` re-encodes UTF-8 and will corrupt
  non-ASCII characters (the codebase contains `→`, `©`, Japanese text and
  arrow glyphs). This has now corrupted files twice — once across
  `useTicketStore.ts` and once across `docusaurus.config.js`, where a `©` became
  `ﾂｩ`. After any shell-based edit of a file containing non-ASCII text, scan for
  mojibake before committing.
- PowerShell double-quoted strings interpolate and do **not** expand `\n`, so a
  replacement written as `"...'throw',\n  next..."` writes a literal backslash-n
  into the file. Use the file-editing tools for multi-line changes.
- Do not commit `.env` files, certificates, `e2e/.auth/` (which holds a live
  token), `test-results/` or `playwright-report/`.
- New raw SQL is disallowed.
- Every new GraphQL mutation must declare its permission.

## Documentation obligations

For any **user-facing** change:

1. `frontend/CHANGELOG.md` **and**
2. `frontend/src/data/changelog.ts` — the in-app Changelog view

Both, every time. A change recorded only in the Markdown file is invisible to the
users who would notice it. Backend-only changes update `backend/CHANGELOG.md`.

Update `AGENTS.md` (Task Log + Current Status), `PROJECT_STATUS.md` and the
relevant `TODO_*.md` item as well.

## The per-task workflow

Every backlog item follows the same loop, and steps may not be skipped or merged:

```mermaid
graph LR
    B[Branch] --> D[Develop]
    D --> T[Test]
    T --> Doc[Document]
    Doc --> C[Changelog]
    C --> P[Commit + push]
    P --> PR[Pull request]
    PR --> S[Self review]
    S --> M[Merge + delete branch]
    M --> U[Update TODO status]
```

`AGENTS.md` holds the authoritative version, the task log and the current status.

## Building the docs site

```bash
cd docs
npm install
npm run start   # development, with hot reload
npm run build   # production build into build/
npm run serve   # serve the built site
```

The build is configured with `onBrokenLinks: 'throw'`, so a broken internal link
fails the build rather than shipping a dead page. Fix the link rather than
weakening the setting.

Documentation lives in `docs/docs/`, ordered by `docs/sidebars.js`. Site-wide
configuration is in `docs/docusaurus.config.js`, where `DOCS_URL` and
`DOCS_BASE_URL` environment variables allow a subpath deployment without editing
the file.

### Admonition titles need square brackets

Give an admonition a title with `:::type[Title]`, **not** `:::type Title`:

```md
:::warning[Do not do this]
Body text.
:::
```

The space-separated form that Docusaurus's own docs use is **not** parsed by the
`micromark-extension-directive` version installed here. It does not fail and it
does not warn — the opener and closer each become an ordinary paragraph and the
body renders as normal markdown, so `:::warning Do not do this` ships as visible
literal text on the page. A build that reports SUCCESS tells you nothing about
it.

Check the built HTML rather than the build's exit code when a page looks wrong:

```bash
node -e "const s=require('fs').readFileSync('build/PATH.html','utf8');console.log((s.match(/:::/g)||[]).length)"
```

Zero is the only acceptable answer. This was found after seven admonitions had
already shipped as literal text, because every build was green.