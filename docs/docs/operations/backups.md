---
slug: /operations/backups
title: Backups & Restore
sidebar_position: 3
---

# Backups & Restore

The pilot holds real tickets. This page is the backup contract: what gets
saved, where, how often — and, the part that matters, how to get it back.

## What one backup run saves

`scripts/backup-db.sh` writes, per run, into `BACKUP_DIR` (default
`<repo>/backups`, gitignored):

| Artifact | Path | Contents |
|---|---|---|
| Database dump | `db/ticketing-YYYY-MM-DD_HHMM.sql.gz` | `pg_dump` of the application database, gzip-compressed, integrity-checked (`gzip -t`) before it replaces the `.part` file |
| Server `.env` copy | `env/server.env-YYYY-MM-DD_HHMM` | Byte copy of the repository-root `.env` — `JWT_SECRET`, `SMTP_ENC_KEY`, the database password |

Why the `.env` travels with the dump: a database restore without the JWT
secret signs every session out, and without `SMTP_ENC_KEY` the stored SMTP
password decrypts to nothing. Together they are the minimum needed to bring
a server back to a working state.

The dump runs **inside the postgres container** (`docker compose exec -T
postgres … pg_dump`), so no host-side credentials are involved and the
backup works against whatever `POSTGRES_USER` / `POSTGRES_DB` the container
was created with.

Permissions: the directory is `700`, the files `600` — a dump is the whole
ticket history and the env copy is the secrets.

## Retention

| Rule | Default | Override |
|---|---|---|
| Daily dumps kept | newest 14 | `KEEP_DAILY` |
| Weekly dumps kept | newest per ISO week, last 8 weeks | `KEEP_WEEKLY` |

A dump survives if it is among the newest `KEEP_DAILY`, **or** if it is the
newest dump of an ISO week inside the last `KEEP_WEEKLY` weeks — so a quiet
week still leaves a restore point two months back. Pruning logs every file
it removes.

## Scheduling

Host cron (Ubuntu), daily at 02:15:

```cron
15 2 * * * cd /opt/ticketing/itg-ticketing-system && ./scripts/backup-db.sh >> /var/log/ticketing-backup.log 2>&1
```

A systemd timer works the same way if the server prefers them. The script
exits non-zero on any failure — missing `.env`, postgres down, a truncated
dump — so the cron log is the alerting surface; check it during the first
week. The script is safe to run by hand at any time; that is how the
pre-upgrade backup is taken (see below).

The backup directory lives **outside the `pgdata` volume** by design. On the
server, point `BACKUP_DIR` at a separate disk or at least a separate path,
and include it in whatever off-server copy the server has (rsync, rclone,
…) — a backup sitting next to the data it protects is only half a backup.

## Restore runbook

Assumptions: the stack is up, the dump is on the server, and the server
`.env` is intact. If it is not, restore it first from `env/server.env-*`
and run `docker compose up -d` so the new values propagate.

```bash
# 1. pick and verify the dump
gzip -t backups/db/ticketing-<stamp>.sql.gz

# 2. stop the api (web can stay up; nothing writes to the DB without it)
docker compose stop api

# 3. restore — single transaction, any error rolls the whole thing back
gunzip -c backups/db/ticketing-<stamp>.sql.gz | \
  docker compose exec -T postgres \
    sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" --single-transaction -v ON_ERROR_STOP=1'

# 4. start the api
docker compose start api

# 5. verify
curl -I http://localhost:4000/health   # or the public URL behind Traefik
docker compose exec -T postgres \
  sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "select count(*) from tickets;"'
# then sign in at the app URL and open a ticket
```

Notes:

- **The restore is all-or-nothing.** `--single-transaction` with
  `ON_ERROR_STOP=1` means a mid-restore failure leaves the database exactly
  as it was, not half-migrated.
- **Same image major version.** The dump was written by the postgres image
  the stack runs; restoring into a different major version can fail on
  catalog differences. Align the versions first if they differ.
- **Before an upgrade**, take a manual run (`./scripts/backup-db.sh`) — that
  dump is the rollback point if the new migration misbehaves. The V5-2
  one-shot migrate step is exactly when this matters.
- Elasticsearch is **not** backed up and does not need to be: the index is
  rebuilt from PostgreSQL via the `reindexSearch` mutation (Settings →
  General).

## Restore test performed

An untested backup is a hope, not a plan. One restore was performed
end-to-end on 2026-12-09; the runbook above is the procedure it used:

| Step | Result |
|---|---|
| Dump source | `scripts/backup-db.sh` run against the live dev stack |
| Target | fresh `postgres:16-alpine` container on a scratch port — nothing in it |
| Restore | `gunzip -c … \| psql --single-transaction -v ON_ERROR_STOP=1` — clean |
| Verification | row counts identical to the source: `users=2 admins=1 refs=20 tables=15` (tickets=0 — the dev database holds no demo tickets); the `.env` copy byte-identical to the live file |
| Cleanup | scratch container removed |

The retention rule was proven in the same session: with 30 dumps staged
(13 ISO weeks plus a same-day overflow), one re-run pruned exactly the 9
files outside `14 daily + 8 weekly` and kept the other 21.

Re-run this test after any change to `scripts/backup-db.sh`, the postgres
image or the compose stack. The acceptance bar for the backup task was "a
documented restore was performed and verified end-to-end at least once",
and a stale test is the same as none.