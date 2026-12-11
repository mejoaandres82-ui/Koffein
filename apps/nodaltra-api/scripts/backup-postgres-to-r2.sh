#!/usr/bin/env bash
set -Eeuo pipefail

: "${SUPABASE_BACKUP_DATABASE_URL:?SUPABASE_BACKUP_DATABASE_URL is required}"
: "${NODALTRA_BACKUP_AGE_RECIPIENT:?NODALTRA_BACKUP_AGE_RECIPIENT is required}"
: "${CLOUDFLARE_ACCOUNT_ID:?CLOUDFLARE_ACCOUNT_ID is required}"
: "${CLOUDFLARE_R2_ACCESS_KEY_ID:?CLOUDFLARE_R2_ACCESS_KEY_ID is required}"
: "${CLOUDFLARE_R2_SECRET_ACCESS_KEY:?CLOUDFLARE_R2_SECRET_ACCESS_KEY is required}"
: "${NODALTRA_BACKUP_BUCKET:?NODALTRA_BACKUP_BUCKET is required}"

export AWS_ACCESS_KEY_ID="$CLOUDFLARE_R2_ACCESS_KEY_ID"
export AWS_SECRET_ACCESS_KEY="$CLOUDFLARE_R2_SECRET_ACCESS_KEY"
export AWS_DEFAULT_REGION="auto"
R2_ENDPOINT="https://${CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com"
PREFIX="postgresql/"

workdir="$(mktemp -d)"
trap 'rm -rf "$workdir"' EXIT
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
key="${PREFIX}daily/nodaltra-${timestamp}.dump.age"
dump="$workdir/nodaltra.dump"
encrypted="$workdir/nodaltra.dump.age"

pg_dump --version
pg_dump "$SUPABASE_BACKUP_DATABASE_URL" --format=custom --no-owner --no-acl --file="$dump"
# Validate the custom archive before encrypting or uploading it.
pg_restore --list "$dump" >/dev/null
age --recipient "$NODALTRA_BACKUP_AGE_RECIPIENT" --output "$encrypted" "$dump"
rm -f "$dump"

checksum="$(sha256sum "$encrypted" | awk '{print $1}')"
size="$(wc -c < "$encrypted" | tr -d ' ')"
aws --endpoint-url "$R2_ENDPOINT" s3api put-object \
  --bucket "$NODALTRA_BACKUP_BUCKET" --key "$key" \
  --body "$encrypted" --content-type "application/octet-stream" \
  --metadata "sha256=$checksum,format=pg_dump-custom-age"

# Verify that R2 stored the exact ciphertext size and SHA-256 metadata.
remote_checksum="$(aws --endpoint-url "$R2_ENDPOINT" s3api head-object \
  --bucket "$NODALTRA_BACKUP_BUCKET" --key "$key" --query 'Metadata.sha256' --output text)"
remote_size="$(aws --endpoint-url "$R2_ENDPOINT" s3api head-object \
  --bucket "$NODALTRA_BACKUP_BUCKET" --key "$key" --query 'ContentLength' --output text)"
if [[ "$remote_checksum" != "$checksum" || "$remote_size" != "$size" ]]; then
  echo "R2 backup verification failed: uploaded object metadata or size does not match." >&2
  exit 1
fi

printf '{"createdAt":"%s","objectKey":"%s","sha256":"%s","encryptedBytes":%s,"format":"pg_dump-custom+age"}\n' \
  "$timestamp" "$key" "$checksum" "$size" > "$workdir/manifest.json"
aws --endpoint-url "$R2_ENDPOINT" s3api put-object \
  --bucket "$NODALTRA_BACKUP_BUCKET" --key "${key}.manifest.json" \
  --body "$workdir/manifest.json" --content-type "application/json"

export R2_ENDPOINT NODALTRA_BACKUP_BUCKET PREFIX
python3 - <<'PY'
import datetime, json, os, subprocess, tempfile
endpoint = os.environ["R2_ENDPOINT"]
bucket = os.environ["NODALTRA_BACKUP_BUCKET"]
prefix = os.environ["PREFIX"]
cutoff = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=14)
token = None
expired = []
retained_bytes = 0
while True:
    command = ["aws", "--endpoint-url", endpoint, "s3api", "list-objects-v2",
               "--bucket", bucket, "--prefix", prefix, "--output", "json"]
    if token:
        command += ["--continuation-token", token]
    payload = json.loads(subprocess.check_output(command))
    for item in payload.get("Contents", []):
        modified = datetime.datetime.fromisoformat(item["LastModified"].replace("Z", "+00:00"))
        if modified < cutoff:
            expired.append({"Key": item["Key"]})
        else:
            retained_bytes += int(item["Size"])
    if not payload.get("IsTruncated"):
        break
    token = payload.get("NextContinuationToken")
    if not token:
        raise SystemExit("R2 pagination is incomplete; refusing to report retention success.")

for offset in range(0, len(expired), 1000):
    batch = expired[offset:offset + 1000]
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as handle:
        json.dump({"Objects": batch, "Quiet": True}, handle)
        filename = handle.name
    try:
        response = json.loads(subprocess.check_output([
            "aws", "--endpoint-url", endpoint, "s3api", "delete-objects",
            "--bucket", bucket, "--delete", "file://" + filename
        ]))
        if response.get("Errors"):
            raise SystemExit("R2 retention delete returned object errors.")
    finally:
        os.unlink(filename)

print(json.dumps({
    "backupKey": os.environ.get("key", ""),
    "expiredObjectsDeleted": len(expired),
    "retainedBytesAfterBackup": retained_bytes,
    "retentionDays": 14
}))
if retained_bytes > 9 * 1024 * 1024 * 1024:
    raise SystemExit("Retained backups exceed the 9 GiB safety threshold; check R2 capacity.")
PY

echo "Encrypted PostgreSQL backup uploaded to R2: $key ($size bytes)."
