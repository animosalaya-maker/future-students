#!/bin/sh
# Restore a backup made by backup.sh into the database in DATABASE_URL.
# Usage: DATABASE_URL=... ./restore.sh backups/db-20261111T020000Z.dump [backups/files-20261111T020000Z.tar.gz]
# WARNING: replaces the current data. Stop the API first, and restore to a staging database to test.
set -eu
DUMP="$1"
FILES="${2:-}"
PGOPTIONS="-c app.bypass_rls=on" pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" "$DUMP"
if [ -n "$FILES" ]; then
  : "${STORAGE_DIR:?set STORAGE_DIR to restore files}"
  mkdir -p "$STORAGE_DIR"
  tar -xzf "$FILES" -C "$STORAGE_DIR"
fi
echo "restore ok"
