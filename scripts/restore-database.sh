#!/usr/bin/env bash
# Fills an EMPTY database from a file made by backup-database.sh.
#   RESTORE_URL='postgresql://...' npm run db:restore -- ~/bato-backups/bato-....dump
# It refuses a database that already has Bato's tables, so it cannot overwrite anything.
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/pg-docker.sh

file=${1:-}
[ -f "$file" ] || { echo "Which file? npm run db:restore -- /full/path/to/file.dump" >&2; exit 1; }
[ -n "${RESTORE_URL:-}" ] || { echo "Set RESTORE_URL to the address of the empty database" >&2; exit 1; }

tables=$(pg_run "$RESTORE_URL" 'psql "$DB" -XAtc "SELECT count(*) FROM pg_tables WHERE schemaname = '"'public'"' AND tablename IN ('"'stops', 'users', 'schema_migrations'"')"' < /dev/null)
[ "$tables" = 0 ] || { echo "Refused: this database already has Bato's tables" >&2; exit 1; }

pg_run "$RESTORE_URL" 'set -e
  cat > /tmp/copy
  psql "$DB" -Xq -v ON_ERROR_STOP=1 -c "CREATE EXTENSION IF NOT EXISTS postgis" -c "CREATE EXTENSION IF NOT EXISTS pg_trgm"
  # The schema "public" exists in every database.
  pg_restore --list /tmp/copy | grep -v " SCHEMA " > /tmp/list
  pg_restore --use-list=/tmp/list --no-owner --no-privileges --single-transaction --exit-on-error --dbname="$DB" /tmp/copy
  psql "$DB" -Xq -c "SELECT (SELECT count(*) FROM stops) AS stops, (SELECT count(*) FROM routes) AS routes, (SELECT count(*) FROM users) AS accounts"' < "$file"
echo "Restored"
