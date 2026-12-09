#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Scheduled PostgreSQL backup for the ITSM stack (TODO_V5 V5-4).
#
# What one run does:
#   1. Full logical dump of the application database (pg_dump | gzip), taken
#      INSIDE the postgres container — the host never handles credentials.
#   2. A timestamped copy of the repository-root .env (JWT secret,
#      SMTP_ENC_KEY, DB password). A database restore without them signs
#      every session out and decrypts nothing, so they are part of the
#      backup contract.
#   3. Retention: the newest KEEP_DAILY dumps (default 14) plus the newest
#      dump per ISO week for the last KEEP_WEEKLY weeks (default 8).
#
# Schedule it from the host crontab (runbook: docs/docs/operations/backups.md):
#   15 2 * * * cd /opt/ticketing/itg-ticketing-system && ./scripts/backup-db.sh >> /var/log/ticketing-backup.log 2>&1
#
# Env overrides: BACKUP_DIR (default <repo>/backups), KEEP_DAILY, KEEP_WEEKLY.
# Exit status is non-zero on any failure; a failed dump never leaves a
# half-written .sql.gz behind (it is written as .part and moved on success).
# ---------------------------------------------------------------------------
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

BACKUP_DIR="${BACKUP_DIR:-$REPO_ROOT/backups}"
KEEP_DAILY="${KEEP_DAILY:-14}"
KEEP_WEEKLY="${KEEP_WEEKLY:-8}"
DB_DIR="$BACKUP_DIR/db"
ENV_DIR="$BACKUP_DIR/env"
STAMP="$(date +%F_%H%M)"

log() { echo "[$(date '+%F %T')] $*"; }

# Fail fast before touching anything: the .env copy is half the contract.
if [[ ! -f "$REPO_ROOT/.env" ]]; then
  echo "ERROR: $REPO_ROOT/.env is missing — the backup contract includes the server .env." >&2
  exit 1
fi

mkdir -p "$DB_DIR" "$ENV_DIR"
chmod 700 "$BACKUP_DIR" "$DB_DIR" "$ENV_DIR" 2>/dev/null || true

# ---- 1. Database dump ------------------------------------------------------
DUMP="$DB_DIR/ticketing-$STAMP.sql.gz"
TMP="$DUMP.part"
trap 'rm -f "$TMP"' EXIT

docker compose exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' | gzip > "$TMP"
gzip -t "$TMP"  # integrity: catch a truncated pipe now, not at restore time
mv "$TMP" "$DUMP"
chmod 600 "$DUMP" 2>/dev/null || true
log "dump ok: $DUMP ($(du -h "$DUMP" | cut -f1))"

# ---- 2. Server .env ---------------------------------------------------------
ENV_BACKUP="$ENV_DIR/server.env-$STAMP"
cp "$REPO_ROOT/.env" "$ENV_BACKUP"
chmod 600 "$ENV_BACKUP" 2>/dev/null || true
log "env ok: $ENV_BACKUP"

# ---- 3. Retention ------------------------------------------------------------
# A dump survives if it is among the newest KEEP_DAILY, or if it is the
# newest dump of an ISO week inside the last KEEP_WEEKLY weeks.
shopt -s nullglob
dumps=("$DB_DIR"/ticketing-*.sql.gz)
shopt -u nullglob
if [[ ${#dumps[@]} -gt 0 ]]; then
  mapfile -t dumps < <(printf '%s\n' "${dumps[@]}" | sort)
fi

week_of() {
  local base d
  base="$(basename "$1" .sql.gz)"   # ticketing-2026-12-09_0215
  d="${base#ticketing-}"
  d="${d%%_*}"                      # 2026-12-09
  date -d "$d" +%G-W%V
}

total=${#dumps[@]}
if (( total > 0 )); then
  declare -A week_best=()
  for f in "${dumps[@]}"; do
    week_best["$(week_of "$f")"]="$f"  # ascending order: last write wins = newest
  done

  declare -A keep_weeks=()
  mapfile -t recent_weeks < <(printf '%s\n' "${!week_best[@]}" | sort | tail -n "$KEEP_WEEKLY")
  for w in "${recent_weeks[@]}"; do keep_weeks["$w"]=1; done

  deleted=0
  for i in "${!dumps[@]}"; do
    f="${dumps[$i]}"
    keep=0
    if (( i >= total - KEEP_DAILY )); then keep=1; fi
    w="$(week_of "$f")"
    if [[ -n "${keep_weeks[$w]:-}" && "${week_best[$w]}" == "$f" ]]; then keep=1; fi
    if (( keep == 0 )); then
      rm -f "$f"
      deleted=$((deleted + 1))
      log "pruned: $(basename "$f")"
    fi
  done
  log "retention: $total dumps seen, $deleted pruned (keep $KEEP_DAILY daily + $KEEP_WEEKLY weekly)"
fi

log "backup complete -> $BACKUP_DIR"