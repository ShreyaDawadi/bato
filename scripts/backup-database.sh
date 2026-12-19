#!/usr/bin/env bash
# Saves a copy of a Bato database in ~/bato-backups (Docker must be running).
#   npm run db:backup                                 the database in backend/.env
#   BACKUP_URL='postgresql://...' npm run db:backup   another one, such as the online one
# The file holds email addresses: keep it private, never put it on GitHub.
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/pg-docker.sh

url=${BACKUP_URL:-$(sed -n 's/^DATABASE_URL=//p' backend/.env | tail -1)}
[ -n "$url" ] || { echo "No database address: set BACKUP_URL" >&2; exit 1; }
folder=${BACKUP_DIR:-$HOME/bato-backups}
umask 077
mkdir -p "$folder"
file="$folder/bato-$(date +%Y-%m-%d-%H%M%S).dump"
trap 'rm -f "$file.part"' EXIT

# Logins and links from emails are left out: a stolen copy must not contain them.
pg_run "$url" 'pg_dump --format=custom --schema=public --no-owner --no-privileges \
  --exclude-table-data=sessions --exclude-table-data=account_tokens "$DB"' > "$file.part"
# A copy that cannot be read is worse than none.
pg_run "$url" 'pg_restore --list' < "$file.part" | grep -q 'TABLE DATA public stops' \
  || { echo "The copy is not complete" >&2; exit 1; }
mv "$file.part" "$file"
echo "Saved $file ($(du -h "$file" | cut -f1 | tr -d ' '))"
