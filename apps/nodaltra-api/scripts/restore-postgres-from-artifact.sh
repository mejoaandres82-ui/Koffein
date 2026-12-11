#!/usr/bin/env bash
set -Eeuo pipefail

: "${RESTORE_DATABASE_URL:?RESTORE_DATABASE_URL is required}"
: "${BACKUP_ARTIFACT_DIR:?BACKUP_ARTIFACT_DIR is required}"
: "${NODALTRA_AGE_IDENTITY_FILE:?NODALTRA_AGE_IDENTITY_FILE is required}"
if [[ "${RESTORE_CONFIRMATION:-}" != "RESTORE_TO_EMPTY_OR_DISPOSABLE_DATABASE" ]]; then
  echo "Refusing restore: explicit disposable-database confirmation is required." >&2
  exit 1
fi
[[ -f "$NODALTRA_AGE_IDENTITY_FILE" ]] || { echo "Age identity file not found." >&2; exit 1; }
workdir="$(mktemp -d)"
trap 'rm -rf "$workdir"' EXIT

python3 - "$BACKUP_ARTIFACT_DIR/manifest.json" "$BACKUP_ARTIFACT_DIR" <<'PY'
import hashlib, json, os, sys
manifest_path, directory = sys.argv[1:]
with open(manifest_path, encoding="utf-8") as handle:
    manifest = json.load(handle)
if manifest.get("service") != "nodaltra-postgres" or manifest.get("format") != "pg_dump-custom+age":
    raise SystemExit("Unsupported backup manifest.")
name = manifest.get("file", "")
if not name or os.path.basename(name) != name:
    raise SystemExit("Invalid backup filename in manifest.")
path = os.path.join(directory, name)
digest = hashlib.sha256()
size = 0
with open(path, "rb") as handle:
    for chunk in iter(lambda: handle.read(1024 * 1024), b""):
        digest.update(chunk)
        size += len(chunk)
if digest.hexdigest() != manifest.get("sha256") or size != int(manifest.get("encryptedBytes", -1)):
    raise SystemExit("Backup integrity verification failed.")
print("Backup manifest and SHA-256 verified.")
PY

backup_file="$(python3 - "$BACKUP_ARTIFACT_DIR/manifest.json" <<'PY'
import json, sys
with open(sys.argv[1], encoding="utf-8") as handle:
    print(json.load(handle)["file"])
PY
)"
age --decrypt --identity "$NODALTRA_AGE_IDENTITY_FILE" --output "$workdir/database.dump" "$BACKUP_ARTIFACT_DIR/$backup_file"
pg_restore --list "$workdir/database.dump" >/dev/null
pg_restore --exit-on-error --no-owner --no-acl --dbname "$RESTORE_DATABASE_URL" "$workdir/database.dump"
echo "Restore completed into the explicitly approved disposable database."
