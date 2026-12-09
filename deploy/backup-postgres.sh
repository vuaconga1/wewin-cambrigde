#!/usr/bin/env bash
# Daily Postgres dump for the production Docker stack.
# Intended to run on the VPS via cron from the repo root.
#
# Cron example (03:15 Asia/Ho_Chi_Minh):
#   15 3 * * * cd /opt/wewin-cambrigde && ./deploy/backup-postgres.sh >> /var/log/wewin-pg-backup.log 2>&1

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

ENV_FILE="${ENV_FILE:-.env.prod}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
BACKUP_DIR="${BACKUP_DIR:-deploy/backups}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE" >&2
  exit 1
fi

# shellcheck disable=SC1090
set -a
source "$ENV_FILE"
set +a

: "${POSTGRES_USER:?POSTGRES_USER required}"
: "${POSTGRES_DB:?POSTGRES_DB required}"

mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT_FILE="${BACKUP_DIR}/wewin-${STAMP}.sql.gz"

echo "[$(date -Iseconds)] Dumping ${POSTGRES_DB} → ${OUT_FILE}"

docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T postgres \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-acl \
  | gzip -c > "$OUT_FILE"

# Keep only recent dumps
find "$BACKUP_DIR" -type f -name 'wewin-*.sql.gz' -mtime "+${RETENTION_DAYS}" -delete

echo "[$(date -Iseconds)] Done. Size=$(du -h "$OUT_FILE" | cut -f1)"
echo "Reminder: copy dumps off this VPS periodically (scp / object storage)."
