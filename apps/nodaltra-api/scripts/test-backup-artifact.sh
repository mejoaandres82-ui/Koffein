#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/bin" "$TMP/work" "$TMP/backup-output"
cat > "$TMP/bin/pg_dump" <<'MOCK'
#!/usr/bin/env bash
for arg in "$@"; do
  case "$arg" in --file=*) printf 'mock-postgres-custom-archive' > "${arg#--file=}" ;; esac
done
MOCK
cat > "$TMP/bin/pg_restore" <<'MOCK'
#!/usr/bin/env bash
exit 0
MOCK
cat > "$TMP/bin/age" <<'MOCK'
#!/usr/bin/env bash
out=""
input=""
while (($#)); do
  case "$1" in
    --output) out="$2"; shift 2 ;;
    --recipient|--identity) shift 2 ;;
    --decrypt) shift ;;
    *) input="$1"; shift ;;
  esac
done
[[ -n "$out" && -n "$input" ]]
cp "$input" "$out"
MOCK
chmod +x "$TMP/bin/"*
cd "$TMP/work"
export PATH="$TMP/bin:$PATH"
export SUPABASE_BACKUP_DATABASE_URL="postgresql://mock.invalid/postgres"
export NODALTRA_BACKUP_AGE_RECIPIENT="age1mockrecipient"
export NODALTRA_BACKUP_OUTPUT_DIR="$TMP/backup-output"
bash "$ROOT/scripts/backup-postgres-to-artifact.sh" >/dev/null
printf 'offline-test-identity' > "$TMP/identity.txt"
export RESTORE_DATABASE_URL="postgresql://disposable.invalid/postgres"
export BACKUP_ARTIFACT_DIR="$TMP/backup-output"
export NODALTRA_AGE_IDENTITY_FILE="$TMP/identity.txt"
export RESTORE_CONFIRMATION="RESTORE_TO_EMPTY_OR_DISPOSABLE_DATABASE"
bash "$ROOT/scripts/restore-postgres-from-artifact.sh" >/dev/null

backup_file="$(python3 - "$TMP/backup-output/manifest.json" <<'PY'
import json, sys
with open(sys.argv[1], encoding="utf-8") as handle:
    print(json.load(handle)["file"])
PY
)"
printf 'tampered' >> "$TMP/backup-output/$backup_file"
if bash "$ROOT/scripts/restore-postgres-from-artifact.sh" >/dev/null 2>&1; then
  echo "Tampered backup was incorrectly accepted." >&2
  exit 1
fi
echo "Backup artifact tests passed: creation, restore gate, and tamper rejection."
