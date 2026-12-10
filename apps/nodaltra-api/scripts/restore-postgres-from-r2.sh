#!/usr/bin/env bash
set -Eeuo pipefail

: "${RESTORE_DATABASE_URL:?RESTORE_DATABASE_URL is required}"
: "${NODALTRA_BACKUP_BUCKET:?NODALTRA_BACKUP_BUCKET is required}"
: "${BACKUP_OBJECT_KEY:?BACKUP_OBJECT_KEY is required}"
: "${NODALTRA_AGE_IDENTITY_FILE:?NODALTRA_AGE_IDENTITY_FILE must point to an offline age private identity file}"
: "${CLOUDFLARE_ACCOUNT_ID:?CLOUDFLARE_ACCOUNT_ID is required}"
: "${CLOUDFLARE_R2_ACCESS_KEY_ID:?CLOUDFLARE_R2_ACCESS_KEY_ID is required}"
: "${CLOUDFLARE_R2_SECRET_ACCESS_KEY:?CLOUDFLARE_R2_SECRET_ACCESS_KEY is required}"

if [[ "${RESTORE_CONFIRMATION:-}" != "RESTORE_TO_EMPTY_OR_DISPOSABLE_DATABASE" ]]; then
  echo "Refusing restore. Set RESTORE_CONFIRMATION=RESTORE_TO_EMPTY_OR_DISPOSABLE_DATABASE after verifying the target database." >&2
  exit 1
fi
if [[ ! -f "$NODALTRA_AGE_IDENTITY_FILE" ]]; then
  echo "Age private identity file not found." >&2
  exit 1
fi

export AWS_ACCESS_KEY_ID="$CLOUDFLARE_R2_ACCESS_KEY_ID"
export AWS_SECRET_ACCESS_KEY="$CLOUDFLARE_R2_SECRET_ACCESS_KEY"
export AWS_DEFAULT_REGION="auto"
R2_ENDPOINT="https://${CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com"
workdir="$(mktemp -d)"
trap 'rm -rf "$workdir"' EXIT

aws --endpoint-url "$R2_ENDPOINT" s3api get-object \
  --bucket "$NODALTRA_BACKUP_BUCKET" --key "$BACKUP_OBJECT_KEY" \
  "$workdir/backup.dump.age" >/dev/null

age --decrypt --identity "$NODALTRA_AGE_IDENTITY_FILE" \
  --output "$workdir/backup.dump" "$workdir/backup.dump.age"

pg_restore --exit-on-error --clean --if-exists --no-owner --no-acl \
  --dbname "$RESTORE_DATABASE_URL" "$workdir/backup.dump"

echo "Restore completed. Re-create the dedicated runtime role and re-apply migration grants before connecting a Worker."
