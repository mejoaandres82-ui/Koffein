#!/usr/bin/env bash
set -Eeuo pipefail

: "${SUPABASE_BACKUP_DATABASE_URL:?SUPABASE_BACKUP_DATABASE_URL is required}"
: "${NODALTRA_BACKUP_AGE_RECIPIENT:?NODALTRA_BACKUP_AGE_RECIPIENT is required}"
OUT_DIR="${NODALTRA_BACKUP_OUTPUT_DIR:-backup-output}"
mkdir -p "$OUT_DIR"
chmod 700 "$OUT_DIR"
workdir="$(mktemp -d)"
trap 'rm -rf "$workdir"' EXIT

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
filename="nodaltra-postgres-${timestamp}.dump.age"
dump="$workdir/database.dump"
encrypted="$OUT_DIR/$filename"

pg_dump "$SUPABASE_BACKUP_DATABASE_URL" --format=custom --no-owner --no-acl --file="$dump"
pg_restore --list "$dump" >/dev/null
age --recipient "$NODALTRA_BACKUP_AGE_RECIPIENT" --output "$encrypted" "$dump"
rm -f "$dump"

checksum="$(sha256sum "$encrypted" | awk '{print $1}')"
size="$(wc -c < "$encrypted" | tr -d ' ')"
python3 - "$OUT_DIR/manifest.json" "$filename" "$timestamp" "$checksum" "$size" <<'PY'
import json, sys
path, filename, created, checksum, size = sys.argv[1:]
with open(path, "w", encoding="utf-8") as handle:
    json.dump({
        "service": "nodaltra-postgres",
        "createdAt": created,
        "file": filename,
        "sha256": checksum,
        "encryptedBytes": int(size),
        "format": "pg_dump-custom+age"
    }, handle, separators=(",", ":"))
    handle.write("\n")
PY

# Verify the artifact locally before GitHub Actions uploads it.
python3 - "$OUT_DIR/manifest.json" "$encrypted" <<'PY'
import hashlib, json, os, sys
manifest_path, backup_path = sys.argv[1:]
with open(manifest_path, encoding="utf-8") as handle:
    manifest = json.load(handle)
digest = hashlib.sha256()
size = 0
with open(backup_path, "rb") as handle:
    for chunk in iter(lambda: handle.read(1024 * 1024), b""):
        digest.update(chunk)
        size += len(chunk)
if os.path.basename(backup_path) != manifest["file"]:
    raise SystemExit("Backup filename does not match manifest.")
if digest.hexdigest() != manifest["sha256"] or size != manifest["encryptedBytes"]:
    raise SystemExit("Backup integrity verification failed.")
print(json.dumps({"verified": True, "encryptedBytes": size, "sha256": digest.hexdigest()}))
PY
echo "Encrypted backup ready: $encrypted"
