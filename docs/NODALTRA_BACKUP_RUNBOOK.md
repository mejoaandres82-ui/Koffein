# NODALTRA PostgreSQL backup without R2

This workflow uses GitHub Actions and private workflow artifacts. It does not activate R2 or require a payment card.

## Required GitHub configuration

Repository: Settings → Secrets and variables → Actions.

- Secret `SUPABASE_BACKUP_DATABASE_URL`: a PostgreSQL connection URI with SSL enabled, obtained from Supabase Dashboard → Connect. Use a database role that can read every application schema/table required for a complete logical dump. Do not paste the URI into issues, commits, or chat.
- Variable `NODALTRA_BACKUP_AGE_RECIPIENT`: the public `age1...` recipient corresponding to an identity generated and retained offline by the owner. Never put the private identity in the repository or workflow variables.

The private identity is required only for restore. Keep at least one offline copy in a safe location. Losing it makes encrypted backups unrecoverable.

## Execution

- Schedule: daily at 06:17 UTC.
- Manual execution: Actions → NODALTRA Cloudflare Edge API → Run workflow.
- The workflow creates a PostgreSQL custom-format dump, validates its archive structure, encrypts it with age, computes SHA-256, and uploads the ciphertext plus manifest as a private GitHub Actions artifact.
- Artifact retention: 14 days. This is a short-term recovery layer, not permanent independent disaster recovery.
- If either required GitHub setting is missing, the scheduled job reports a notice and skips backup creation. It does not fail API deployment.

## Restore

Download one complete artifact (ciphertext and manifest) from the Actions run. Extract it into a local folder. Install PostgreSQL client tools and age, then provide:

- `RESTORE_DATABASE_URL`: an empty/disposable PostgreSQL database, never production for a drill.
- `BACKUP_ARTIFACT_DIR`: extracted artifact folder.
- `NODALTRA_AGE_IDENTITY_FILE`: path to the offline age private identity.
- `RESTORE_CONFIRMATION=RESTORE_TO_EMPTY_OR_DISPOSABLE_DATABASE`.

Run `bash apps/nodaltra-api/scripts/restore-postgres-from-artifact.sh`. The script verifies the manifest, filename, byte length, and SHA-256 before decrypting. It refuses to run without the explicit disposable-database confirmation.

## Current limits

- No backup is created until the database URI and public age recipient are configured.
- GitHub artifacts expire after 14 days and are subject to repository Actions storage limits.
- A successful upload is not a successful recovery drill. A restore against a separate disposable database must be completed before declaring recovery validated.
- This logical dump path is intended for Supabase PostgreSQL. Confirm the connection role's privileges and Supabase-managed objects before treating it as a full project backup.
