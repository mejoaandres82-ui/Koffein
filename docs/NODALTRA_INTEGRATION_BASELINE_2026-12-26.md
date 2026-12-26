# NODALTRA integration baseline — 2026-12-26

## Source and target

- Target base branch: `main`, commit `132d9ccf913c06ae0e6a99ef9e21cf26acad0282`.
- Imported source snapshot: `consolidation/nodaltra-modules`, commit `697c0398b087c9401df0aefbb9a0a45df31de8da`.
- The integration branch was created directly from the target `main`; the source branch's divergent commit history is not merged.
- Pre-existing NODALTRA work in `main`, including 19 Agro pipeline/API/migration files absent from the source snapshot, is preserved.

## File selection

- Imported the 114-file Accounting OS module and 23-file Economic Acquisition module. Their source copies were previously verified against their original repository blobs (137/137 matching).
- After that byte-level import verification, two Accounting documentation files received deliberate corrections: the README's escaped newline sequence was rendered as real section breaks, and the stale R2 deployment prerequisite was removed from IMPORT_STATUS to match the production launch design. These two intentional edits replace the corresponding source snapshot versions.
- Added three NODALTRA readiness/security documents from the source snapshot.
- Preserved the 15 conflicting files already present in `main`; the main versions contain additional current Agro/economic-intelligence behavior. No wholesale overwrite was performed.
- Preserved Koffein paths and shared workflows from the target branch. No Restaurant OS vertical was added to NODALTRA.

## PostgreSQL migration reconciliation

The source snapshot had a different numbering order for seven migration files. The SQL contents were checked and were byte-identical to existing migrations in `main`, so those duplicates were not copied:

| Source snapshot | Existing migration in main | Result |
|---|---|---|
| 021 agro reference permissions | 024 agro reference permissions | Duplicate omitted |
| 022 official economic intelligence | 021 official economic intelligence | Duplicate omitted |
| 023 livestock economic intelligence | 022 livestock economic intelligence | Duplicate omitted |
| 024 agro livestock data pipeline | 023 agro livestock data pipeline | Duplicate omitted |
| 025 agro reference permissions | 024 agro reference permissions | Duplicate omitted |
| 026 ingestion policy hardening | 025 ingestion policy hardening | Duplicate omitted |
| 027 SIAP livestock source registry | 026 SIAP livestock source registry | Duplicate omitted |

The seven unique source migrations 028–034 were assigned the next free sequential versions 027–033. The central `MIGRATION_FILES` registry and PostgreSQL integration assertions were updated accordingly. Runtime grants distinguish reference tables, append-only event tables and mutable business tables.

## Operating boundaries

- Accountant retains customer-managed document references. R2 remains an optional future adapter and is not a prerequisite or active cost.
- No production Worker, database migration against customer data, Hyperdrive provisioning, or Cloudflare deployment is performed by this integration.
- Green CI validates the code paths executed by CI; it does not certify tax calculations, accounting correctness, external provider permissions, malware scanning or production readiness.
- Real customer records remain blocked until the Accounting launch gates are completed.
