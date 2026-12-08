---
slug: /getting-started/technology
title: Technology
sidebar_position: 2
---

# Technology

## Frontend

| Concern | Choice |
|---|---|
| UI | React with TypeScript |
| Build | Vite |
| Styling | Tailwind CSS |
| Server state | Apollo Client over GraphQL |
| Client state | Zustand |
| Icons | Lucide |
| Charts | Recharts |
| Localisation | i18next, English and Japanese |
| Unit tests | Vitest |
| End-to-end tests | Playwright |

**Theming** does not use Tailwind's `dark:` variants. Instead,
`src/index.css` remaps utility classes such as `bg-white` and `bg-slate-200` to
CSS variables under a `.dark` ancestor. New components therefore support both
themes by using ordinary utility classes — and anything asserting on theme
appearance should check the *computed* colour rather than a class name.

## Backend

| Concern | Choice |
|---|---|
| Runtime | Node.js with NestJS |
| API | GraphQL (`@nestjs/graphql`, Apollo Server) |
| Database | PostgreSQL via Prisma |
| Validation | `class-validator` DTOs behind a global `ValidationPipe` |
| Identity rules | Zod, in `backend/src/common/schemas.ts` |
| Auth | JWT bearer tokens, `bcrypt` for passwords |
| Rate limiting | `@nestjs/throttler` behind a GraphQL-aware guard |
| Security headers | Helmet, configured in `src/security-headers.ts` |
| Search | Elasticsearch (optional) |
| Tests | Vitest |

**Input validation is deliberately split.** Structural validation of ticket,
comment, macro and reference inputs is done by `class-validator` DTOs. Identity
rules — email format, password strength, name length — are defined once with Zod
in `common/schemas.ts`, because those rules were previously written by hand in
more than one place and had begun to disagree between them.

**One known caveat:** Nest's global `ValidationPipe` runs *before* the service,
so a DTO violation never reaches the Zod layer. That pipe has no
`exceptionFactory`, meaning DTO failures return an untranslated
`Bad Request Exception` string even when the caller requested Japanese. This is
pre-existing and tracked separately; it is not caused by the Zod integration.

## Tooling

| Task | Command |
|---|---|
| Start everything locally | `start-dev.cmd` (repository root) |
| Frontend tests | `npm run test` in `frontend/` |
| Backend tests | `npm run test` in `backend/` |
| End-to-end tests | `npx playwright test` in `frontend/` |
| Typecheck | `npx tsc --noEmit` |
| Build docs site | `npm run build` in `docs/` |

## Version history

Release notes are kept in two mirrored places, and both must be updated for any
user-facing change:

- [`frontend/CHANGELOG.md`](https://github.com/yanxel18/itg-ticketing-system/blob/main/frontend/CHANGELOG.md)
  and [`backend/CHANGELOG.md`](https://github.com/yanxel18/itg-ticketing-system/blob/main/backend/CHANGELOG.md)
- `frontend/src/data/changelog.ts`, which renders the in-app **Changelog** view

The in-app view is the one users actually see, so a change recorded only in the
Markdown file is effectively invisible to them.