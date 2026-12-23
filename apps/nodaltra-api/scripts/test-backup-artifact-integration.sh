#!/usr/bin/env bash
set -Eeuo pipefail

: "${NODALTRA_TEST_DATABASE_URL:?NODALTRA_TEST_DATABASE_URL is required}"
command -v pg_dump >/dev/null
command -v pg_restore >/dev/null
command -v age >/dev/null
command -v age-keygen >/dev/null

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
SOURCE_DB="nodaltra_backup_source"
RESTORE_DB="nodaltra_backup_restore"
cleanup() {
  dropdb --if-exists --maintenance-db="$NODALTRA_TEST_DATABASE_URL" "$RESTORE_DB" >/dev/null 2>&1 || true
  dropdb --if-exists --maintenance-db="$NODALTRA_TEST_DATABASE_URL" "$SOURCE_DB" >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT

createdb --maintenance-db="$NODALTRA_TEST_DATABASE_URL" "$SOURCE_DB"
createdb --maintenance-db="$NODALTRA_TEST_DATABASE_URL" "$RESTORE_DB"
DB_URLS="$(python3 - "$NODALTRA_TEST_DATABASE_URL" "$SOURCE_DB" "$RESTORE_DB" <<'PY'
import sys
from urllib.parse import urlsplit, urlunsplit
base, source, restore = sys.argv[1:]
parts = urlsplit(base)
def build(name):
    return urlunsplit((parts.scheme, parts.netloc, "/" + name, parts.query, parts.fragment))
print(build(source))
print(build(restore))
PY
)"
SOURCE_URL="$(printf '%s\n' "$DB_URLS" | sed -n '1p')"
RESTORE_URL="$(printf '%s\n' "$DB_URLS" | sed -n '2p')"

psql "$SOURCE_URL" -v ON_ERROR_STOP=1 <<'SQL'
CREATE TABLE public.backup_recovery_probe (
  id integer PRIMARY KEY,
  marker text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.backup_recovery_probe(id, marker) VALUES
  (1, 'nodaltra-backup-restore-integration-ok');
SQL

age-keygen -o "$TMP/identity.txt" 2>"$TMP/keygen.log"
RECIPIENT="$(age-keygen -y "$TMP/identity.txt")"
export SUPABASE_BACKUP_DATABASE_URL="$SOURCE_URL"
export NODALTRA_BACKUP_AGE_RECIPIENT="$RECIPIENT"
export NODALTRA_BACKUP_OUTPUT_DIR="$TMP/artifact"
bash "$ROOT/scripts/backup-postgres-to-artifact.sh"

export RESTORE_DATABASE_URL="$RESTORE_URL"
export BACKUP_ARTIFACT_DIR="$TMP/artifact"
export NODALTRA_AGE_IDENTITY_FILE="$TMP/identity.txt"
export RESTORE_CONFIRMATION="RESTORE_TO_EMPTY_OR_DISPOSABLE_DATABASE"
bash "$ROOT/scripts/restore-postgres-from-artifact.sh"

restored="$(psql "$RESTORE_URL" -Atqc "SELECT marker FROM public.backup_recovery_probe WHERE id=1")"
[[ "$restored" == "nodaltra-backup-restore-integration-ok" ]] || {
  echo "Restored data does not match the source fixture." >&2
  exit 1
}

backup_file="$(python3 - "$TMP/artifact/manifest.json" <<'PY'
import json, sys
with open(sys.argv[1], encoding="utf-8") as handle:
    print(json.load(handle)["file"])
PY
)"
printf 'tampered' >> "$TMP/artifact/$backup_file"
if bash "$ROOT/scripts/restore-postgres-from-artifact.sh" >/dev/null 2>&1; then
  echo "Tampered backup was incorrectly accepted." >&2
  exit 1
fi

echo "PostgreSQL backup integration passed: encrypted dump, decrypt, real restore, data assertion, tamper rejection."
