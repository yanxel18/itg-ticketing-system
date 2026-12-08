# Changelog — documentation site

This changelog tracks the **documentation site** only. Application changes are
recorded in `frontend/CHANGELOG.md` and backend changes in
`backend/CHANGELOG.md` in the repository.

_Relative links to those files are deliberately avoided: this page is served from
the site root (`routeBasePath: '/'`), where the repository's folder layout does
not exist as URLs. `onBrokenLinks: 'throw'` catches it if one is added._

## 1.0.0 — Docusaurus site (TODO_V2 #17)

### Added

- **Docusaurus 3.10.2 site** in `docs/`, served at the root path (`routeBasePath: '/'`).
- **25 documentation pages** across six sections (plus this changelog):
  - **Introduction** — what the system does, who it is for, and what it cannot do
    (no SLA breach notifications, no attachments, no audit log, no REST, one ticket
    category, Japanese-only UI).
    - **Getting started**: architecture (request path, auth chain, data flow, and the
      `searchIndex` write-behind mechanism) and technology choices.
  - **UI guide** (11 pages, each with a real screenshot): overview and navigation,
    sign-in, ticket queue, ticket detail and workflow, kanban board, analytics,
    macros and reference data, admin settings, user management, email notifications,
    profile and changelog.
  - **API**: GraphQL endpoint details, the auth chain, the permission model and
    resolver guards, and the error envelope.
  - **Data**: the Prisma schema with entity relationships, every enum, and the
    Elasticsearch index.
  - **Operations**: installation, environment configuration, the security model, and
    development workflow (including the UTF-8 and Playwright-invocation constraints).
- **11 screenshots** captured from the running application via
  `docs/screenshots.spec.ts` — a committed, repeatable capture tool rather than a
  one-off export. All visible data is fictional seed data.
- **Mermaid diagrams** rendered through `@docusaurus/theme-mermaid` (architecture
  request flow and ticket state machine).

### Changed

- Root `README.md` now documents the `docs/` directory and how to run the site.

### Notes

- Build runs with `onBrokenLinks`, `onDuplicateRoutes` and `onBrokenMarkdownImages`
  set to `'throw'`; `onBrokenMarkdownLinks` stays a warning on purpose, since
  markdown links often point at repository files whose paths legitimately differ
  from documentation slugs. Every content change must build cleanly; this caught
  two genuine broken links during authoring.
- Known type discrepancy, documented rather than papered over: `RoutingRule.slaMinutes`
  is `Number` (Float) in the GraphQL API but `Int` in Prisma, so fractional values are
  silently truncated. See the schema and macros pages.