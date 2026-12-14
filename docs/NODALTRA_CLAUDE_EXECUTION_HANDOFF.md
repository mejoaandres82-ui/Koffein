# NODALTRA — Claude Code Execution Handoff

**Snapshot date:** 13 December 2026  
**Primary repository:** `mejoaandres82-ui/Koffein`  
**Handoff branch:** `handoff/claude-nodaltra-execution`  
**Implementation branch to inspect first:** `feat/nodaltra-cloudflare-edge-runtime` (PR #76)  
**PR #76 head observed during handoff:** `61c804adeb1de0cf834eda1ff77820dc762916a0`  
**PR #76 base:** `feat/nodaltra-authenticated-command-ingress` (PR #75)  
**Important:** branch refs may have advanced after this snapshot. Re-fetch GitHub state before acting.

## 1. Mission

Continue the accumulated NODALTRA implementation as a configurable, multi-tenant operating platform for local businesses and food-service operations. The goal is a reusable product with a real runtime, not a collection of disconnected demos or documentation.

The repository contains both the Koffein client experience and the broader NODALTRA platform work. Keep those boundaries explicit:
- Koffein's public menu/storefront is a client-facing surface and must not be broken by platform work.
- NODALTRA is the multi-tenant product/runtime being built alongside it.
- Reuse Koffein as the reference tenant only where real data and permissions support it; never invent client/catalog/business facts.

## 2. Repository and related projects

Primary repo:
- `https://github.com/mejoaandres82-ui/Koffein`
- Root layout observed on `main`: `.github/`, `apps/`, `docs/`, `packages/`, `scripts/`, `README.md`.
- Root `CLAUDE.md`, `AGENTS.md`, and `START_HERE.md` were not present on `main` at inspection time. This branch adds the operating instructions and this handoff.

Related repositories — consult for their own scope; do not merge wholesale or duplicate their code:
- `mejoaandres82-ui/-nodaltra-restaurant-os`: earlier Restaurant OS / design system / capability and security work. Open PRs observed: #61 security/idempotency/release gates; #58 Website Experience Factory docs/contracts; #57 Blender skills/MCP WIP; #23 Acquisition OS integration; #20 recovery handoff; #19 backend bootstrap; #17 security scans; #16 frontend/security foundations; #12 design system.
- `mejoaandres82-ui/nodaltra-economic-acquisition-os`: zero-capital Mexico commerce operations / acquisition and supplier research. Open PR #1 observed; provider candidates are research-only until verified.
- `mejoaandres82-ui/creator-production-os`: creator production pipeline. Open PR #1 Blender skills/MCP WIP. Separate project; do not let it block NODALTRA core.
- `Oncoprecision` is a separate research initiative and is not part of this product implementation.

## 3. Existing work to preserve

The primary repo already contains substantial implementation. Inspect source and tests; the following is a high-level inventory based on the open PR descriptions and repository history, not a claim that every item is deployed.

### Business model and tenancy
Package: `packages/nodaltra-business-models`.
Six registered profiles:
- `cafe`
- `restaurant`
- `bakery`
- `supplier_distributor`
- `producer_manufacturer`
- `hybrid_food_network`

Profiles configure defaults such as channels, currency, timezone and inventory mode. Independent and partial multi-location structures are represented. Franchise and multi-entity group structures remain blocked.
Migration `015_business_model_profiles.sql` adds current profile and append-only revision history; RLS/FORCE RLS, active-membership backfill, permission `platform.organization.manage`, and optimistic `expectedRevision` conflict handling are described as implemented and covered in PostgreSQL CI. Verify against the current source.

### Identity, authenticated command ingress and orders
PR #70 established identity/session primitives.
PR #75 connects the offline command contract to authenticated HTTP ingress and the first PostgreSQL order slice:
- Authenticated `POST /api/commands`; tenant/location scope comes from server-resolved session, not client claims.
- `order.submit` resolves active catalog prices server-side, ignores client prices, writes immutable snapshots, and creates orders in `received`.
- Device registration/revocation endpoints with organization-management permission.
- HMAC-signed complete catalog snapshots; WooCommerce remains source of truth; no live connector is configured.
- PostgreSQL migrations for devices, idempotency receipts, aggregate version locks, append-only events, outbox/inbox, catalog, orders and lines with tenant/location RLS.
- `order.accept` enforces `received → accepted`.
- Outbox has leases, fencing tokens, retry/backoff, dead-letter state and health metrics. Delivery is at-least-once, not exactly-once.
- PostgreSQL runtime is optional and only activated when configured; migration CLI uses checksum tracking and separates migration-owner from runtime credentials.
- Kitchen ticket lifecycle and separate KDS screen exist in source. Kitchen projection worker is not auto-started; it needs an explicit supervised runtime.

### Offline command protocol
PR #72 defines a versioned JSON Schema contract and validators for command envelopes and server results. Client-provided tenant, branch, actor, user and permissions are rejected. This is a protocol contract; it does not itself implement a transport or authorize offline inventory/cash/payment writes.

### Cloudflare edge runtime
PR #76 moves toward an independent Cloudflare Worker runtime with PostgreSQL Hyperdrive and Supabase PostgreSQL/Auth. It includes business-model APIs/UI, module capability enforcement, rate limiting, request IDs and structured/redacted logs, tracing configuration, CI checks and a manual production deployment gate.
The PR description reports successful CI on the branch head, but the production deploy job was intentionally skipped. The new Worker interface was **not** published by that workflow. Existing Worker/storefront deployment remains separate.
The CI backup/restore check uses ephemeral PostgreSQL and is **not** a real Supabase restore test.

### Security and architecture research
PR #68 established a DevSecOps baseline; it does not prove the running application is secure.
PR #71 qualifies open-source building blocks. Treat its research as decision support, not as authorization to integrate every candidate.
Existing work includes security contracts, repository evaluation and tenant-isolation audit skills in related project branches. Find and reuse them where available.

### Koffein experience and 3D assets
The Koffein experience contains multiple historical branches/PRs for its editorial menu, WooCommerce read-only catalog discovery, Blender/GLB product pipeline and OBSIDIAN cup modeling. Some are conceptual, some drafts, and some require visual approval. Do not register conceptual GLBs as production assets, invent product recipes/measurements, activate checkout, or change public assets without approval.

## 4. Current open PR stack observed

Primary repo:
- #76 `feat: run NODALTRA on Cloudflare Edge with PostgreSQL Hyperdrive` — Draft; based on #75; head observed `61c804a...`.
- #75 `feat: connect authenticated command ingress and server-priced orders` — Draft; stacked on #70.
- #72 offline command protocol — Open.
- #71 open-source architecture qualification — Open.
- #70 identity/session primitives — Open.
- #68 DevSecOps baseline — Open.
- #31 Koffein menu rebuild — Draft.
- #24 paid-order reconciliation safety boundary — Draft.
- #23 Koffein Winter Rituals 2026 brand layer — Open.
- #21 Koffein OS Sprint 0 — Draft.
- #14 unified food/beverage asset pipeline — Draft.
- #9 Neuro Motion Commerce V13 — Draft.
- #8 PHOTO2GEOMETRY catalog-driven utensil factory — Open.
- #7 OBSIDIAN pass 4 — Draft.
- #6 OBSIDIAN cup reference model — Open.
- #5 procedural cup — Open.
- #4 PHOTO2GEOMETRY PBR/material lab — Open.
- #3 manual product image intake / 3D pipeline — Draft.
- #2 V13 product foundry — Draft.
- #1 V12 menu — Draft.

Do not assume all are merge-ready. Inspect diffs, CI, base refs and dependency graph. Never merge all open PRs just to clear the queue.

## 5. Immediate implementation order

### P0 — Establish the real runnable environment
1. Inspect the current code in PR #76 and its complete dependency stack (#75, #70, #72, #68, #71).
2. Reconcile branches and commits without losing any work. Determine the intended integration base and whether any dependency PR must be merged or retargeted first.
3. Make an isolated development/staging environment runnable: Cloudflare Worker, Hyperdrive, PostgreSQL/Supabase, migration owner role, restricted runtime role, auth configuration, environment validation and secret documentation.
4. Do not ask the owner to paste secrets into chat or commit them. Use documented secret-management commands and list exact names only.
5. Apply migrations only to disposable/dev/staging databases. Verify checksums and role privileges.

### P1 — Prove the core vertical slice through real runtime
Implement/fix and run real HTTP/browser E2E for:
1. Login/bootstrap and session resolution.
2. Organization profile read/update for each supported business model.
3. Branch/location selection and server-side authorization.
4. Catalog snapshot read and authenticated order submission with server-priced lines.
5. Order acceptance and kitchen ticket projection.
6. KDS ticket transitions: queued → preparing → ready → served; permitted cancellation path.
7. Idempotent replay, stale aggregate version conflict, invalid device, revoked device, disabled module and cross-tenant/cross-location access denial.

Tests must use a real PostgreSQL 16 instance in CI or isolated staging with a restricted runtime role. Do not treat mocks as proof of RLS.

### P2 — Operational safety
- Complete request correlation across outbox/worker consumers.
- Add actionable metrics, alerts, retention settings and operator runbooks.
- Test actual encrypted Supabase backup and restore to a disposable database; measure observed RPO/RTO. CI shell validation alone is insufficient.
- Verify Cloudflare traces after deployment to staging.
- Measure latency from Querétaro and verify the actual PostgreSQL region before placement tuning.

### P3 — Expand business capability only after P0/P1
Use `docs/NODALTRA_PRODUCT_CAPABILITY_MAP.md` and `docs/NODALTRA_ENTERPRISE_ARCHITECTURE_BLUEPRINT.md` as canonical maps. Continue in this order:
1. Commercial catalog and goods inventory.
2. Procurement and supplier workflows.
3. POS/cash operations.
4. Payment reconciliation.
5. Analytics.
6. Fiscal/CFDI integrations.
Each must have real domain contracts, persistence, authorization, E2E and explicit capability status. Do not present disabled or planned modules as available.

## 6. Product and architecture principles

- Configurable multi-tenant product, not six separate applications.
- Domain modules with explicit contracts and capability gates.
- Server is authoritative for identity, tenant/location scope, prices, inventory and state transitions.
- Offline-first clients submit commands; they do not decide authoritative business state.
- PostgreSQL is the system of record; use RLS/FORCE RLS and transaction boundaries.
- Outbox/inbox consumers must be idempotent and acknowledge at-least-once delivery.
- Use the current design system and existing app structure. Do not restyle everything while backend contracts are incomplete.
- Preserve the existing Koffein editorial design direction: dark premium/obsidian, warm ivory and copper; for NODALTRA command interfaces preserve the established Obsidian/Ion/Safety-Lime direction where the existing code uses it.
- Keep product facts, client data, prices, recipes, imagery and asset dimensions evidence-based.

## 7. Hard constraints

- No greenfield rewrite.
- No research-only sprint or more speculative architecture documents instead of implementation.
- No mass integration of third-party repositories.
- No new paid services without explicit approval.
- No production deployment, live database migration, live customer write, checkout/payment activation or public Koffein storefront change without explicit owner approval.
- No merging stacked PRs without verifying their exact dependency order and current diffs.
- No secrets in source, logs, tests, screenshots or CI artifacts.
- No claim of production readiness based solely on green CI.
- Do not stop after reporting gaps: implement every independent, authorized part and identify only the exact external blockers.

## 8. Required first execution session

Start now:
1. Print the current repo/branch/commit/worktree and inspect the tree.
2. Read the architecture blueprint, capability map, migration guide, worker config, auth/session code, command ingress, order/catalog domain, KDS lifecycle, CI workflows and all relevant tests.
3. Inspect PR #76/#75/#70/#72 and current CI for exact head SHAs and dependency order.
4. Run baseline tests.
5. Produce a concise implementation decision, then immediately implement P0/P1 in the same session. Do not wait for another user prompt to start coding.
6. Finish with exact evidence: commits, tests, E2E results, environment variables required (names only), what is genuinely runnable, and any specific credentials/resources the owner must configure.

**Success means working, tested NODALTRA software on the existing codebase — not a new proposal.**
