# Changelog — Backend (ticketing-api)

All notable changes to the backend are documented in this file.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow Semantic Versioning.

## [Unreleased]

## [2.0.0-dev.2] - 2026-12-06

### Changed
- **CLI/Tailscale access** (v2 #18): API now binds explicitly to `0.0.0.0` so it is reachable on the machine's LAN/Tailscale IPs when run directly via `npm run dev` (no docker/nginx). Added `dev` script alias (same as `start:dev`).

## [2.0.0-dev.1] - 2026-12-06

### Changed
- **Module layout** (v2 #3): `macros/`, `routing/`, and `users/` split into one-concern-per-file folders (`*.module.ts`, `*.service.ts`, `*.resolver.ts`, `*.types.ts`). No behavior change; adds 5 routing-service tests (114 total).
- **Test layout** (v2 #1/#2): specs reorganized into `test/` subfolders mirroring the `src/` hierarchy (`test/auth/`, `test/permissions/`, `test/tickets/`, `test/macros/`, `test/users/`, `test/resolvers/`). No behavior change; same 109 tests.

## [2.0.0-dev] - 2026-12-06

### Added
- `CHANGELOG.md` for the backend (this file). Frontend has its own `frontend/CHANGELOG.md`.

### Changed
- Repository restructured: frontend moved into `frontend/`, backend stays in `backend/`; `docker-compose.yml` updated accordingly.

## [1.1.0] - 2026-12-06

### Fixed
- `PermissionsGuard`: `getClass()` now works for GraphQL contexts; guard resolves `user.sub ?? user.id` from the JWT payload.
- `prisma/seed.ts`: routing-rule upsert uses the `assigneeId` relation.

### Added
- Regression tests for the PermissionsGuard fixes (109 backend tests passing).

## [1.0.0] - 2026-12-06

### Added
- Initial release: Node.js GraphQL API (Apollo Server), Prisma ORM with PostgreSQL, JWT auth (HTTP + GraphQL guards), RBAC with 18 permission keys, macros, routing rules, health endpoint, seed script, Docker image.