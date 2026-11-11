#!/bin/sh
# Daily backup: compressed database dump + archive of uploaded files, with retention.
# Env: DATABASE_URL, BACKUP_DIR (default ./backups), STORAGE_DIR (optional), RETENTION_DAYS (default 14)
# Copy the backup directory off-site (e.g. object storage with versioning) — a backup on the same disk is not enough.
set -eu
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"

# Tables use FORCE ROW LEVEL SECURITY, so the dump must run in platform mode to see every institution.
PGOPTIONS="-c app.bypass_rls=on" pg_dump --enable-row-security --format=custom --no-owner \
  --dbname="$DATABASE_URL" --file="$BACKUP_DIR/db-$STAMP.dump"
pg_restore --list "$BACKUP_DIR/db-$STAMP.dump" > /dev/null   # verify the dump is readable

if [ -n "${STORAGE_DIR:-}" ] && [ -d "$STORAGE_DIR" ]; then
  tar -czf "$BACKUP_DIR/files-$STAMP.tar.gz" -C "$STORAGE_DIR" .
fi

find "$BACKUP_DIR" -type f \( -name 'db-*.dump' -o -name 'files-*.tar.gz' \) -mtime +"$RETENTION_DAYS" -delete
echo "backup ok: $BACKUP_DIR/db-$STAMP.dump"
