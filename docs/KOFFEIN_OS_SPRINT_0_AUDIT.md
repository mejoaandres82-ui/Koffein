# Koffein OS — Sprint 0 audit and foundation

**Date:** 2026-12-07  
**Repository:** `mejoaandres82-ui/Koffein`  
**Initial audit snapshot:** `main` @ `e5da531b9aea332125440811b3b6b43106968bd3`  
**PR base snapshot:** `main` @ `c80a22843126ae2d8817522d253967027fe00273`  
**Working branch:** `feat/koffein-os-foundation-2026-12-07`  
**Mode:** DEMO only; no café operational access.

## Executive decision

Build the Koffein OS demonstration as a separate, additive domain foundation. Preserve the existing Koffein 0.3.4 premium commerce candidate and its WordPress/WooCommerce adapter. Do not retrofit POS, kitchen, inventory, finance or CRM into the WordPress plugin. Do not claim those systems are already implemented.

This branch adds transport-neutral contracts and test fixtures only. It does not alter `main`, the release branch, the existing plugin, menu catalog, Blender assets or existing workflows.

## Repository evidence

- Public repository; default branch `main`; write permission available to the connected GitHub identity.
- Repository metadata reports 262,687 KB.
- Recursive Git tree at the audited `main` commit contains 479 entries (not truncated).
- Initial `main` audit commit: `e5da531b9aea332125440811b3b6b43106968bd3`.
- During Sprint 0 preparation, `main` advanced to `c80a22843126ae2d8817522d253967027fe00273` through four documentation-only updates (`README.md`, `docs/ACCEPTANCE_REPORT.md`, `docs/FINAL_RELEASE_VALIDATION.md`, `docs/INTEGRATION_STATUS.md`). The Sprint 0 branch is based on this newer `main`; GitHub compare confirms 5 commits ahead and 0 behind.
- Release PR #19 merged to `main`: `release/koffein-commercial-pilot-2026-12-07` → `main`; merge commit `e5da531b9aea332125440811b3b6b43106968bd3`; 326 commits and 371 changed files in the PR.
- PR #1 V12 remains open/draft; head `feat/v12-segmented-menu-foundation` @ `2880b84f3a4f992703a010e39533b1826e2ce18d`.
- PR #2 V13 3D Foundry remains open/draft; head `feat/v13-3d-model-foundry` @ `2a59648f76e11c6962633a8369e354b410ebd8e2`; its base is the V12 branch.
- V12 comparison against `main`: 21 commits ahead and 334 behind; status diverged. Do not merge it into current main without a deliberate historical recovery.
- V13 Foundry is six commits ahead of V12. The release already contains its own V15 candidate-asset pipeline and manifests; review any V13-only asset or workflow individually rather than merging the old PR.
- Branch list also contains V13 Commerce, V14 integration, V15, Premium Experience, market polish, PHOTO2GEOMETRY, and several experimental asset branches. These are not all release-ready.

## Existing validated/reusable assets

| Capability | Existing source | Reuse decision |
|---|---|---|
| Brand and customer experience | `wordpress-plugin/koffein-coffee-experience/assets/koffein-experience.js`, CSS and PHP shortcode adapter | Reuse visual patterns; do not make WordPress the OS core |
| Menu/catalogue | `catalog/koffein-digital-menu.v15.json` | Reuse as a labelled reference transcription; not authoritative current prices/stock |
| WooCommerce commerce | `wordpress-plugin/koffein-coffee-experience/` | Keep as a replaceable external commerce adapter; Store API remains authority in that prototype |
| Product concepts | `catalog/kcx-menu-concept-source.v1.json`, plugin concept manifests and GLBs/posters | Reuse as unapproved visual concepts only |
| Serviceware factory | `photo2geometry/factory/`, `catalog/kcx-menu-serviceware-map.v1.json` | Reuse pipeline and mapping; 29 SKUs remain prototypes |
| Asset approvals | `catalog/kcx-product-asset-approvals.v1.json`, `tools/validate-kcx-commerce-assets.mjs`, publisher/sync tools | Reuse fail-closed approval and provenance pattern |
| Recommendations | `kcx-recommendation-engine.js`, `kcx-pairing-engine.js` and tests | Reuse deterministic logic; approved Pairing registry remains empty |
| Coffee Lab | `kcx-coffee-lab.js`, manifest and tests | Reuse educational UI/content pattern; not a recipe or measurement authority |
| Favorites | `kcx-favorites.js` | Local browser-only feature; not CRM or loyalty |
| Analytics | `kcx-neuro-analytics.js` | Reuse event naming and consent gate; no persistent analytics collector |
| QA | `tests/kcx-*.test.mjs` and `.github/workflows/*.yml` | Extend with isolated contract tests |

## Existing CI evidence

Release PR #19 reports these successful GitHub Actions runs:

- Premium Experience: run 47882965905, 45/45 tests.
- V15 Menu + 3D Serviceware: run 47882966007, 40/40 tests.
- Commerce Experience V14: run 47882966052, 10/10 tests.

The release validation report also records later CI runs 47885475476 and 47885475401 as successful. These are historical checks of the release candidate, not tests of Koffein OS. They do not establish staging, a sandbox purchase, real inventory, kitchen operation, or customer acceptance.

Sprint 0 contract CI:
- Push run 47887438756: SUCCESS; JSON parsing and 8/8 Node contract invariant tests passed.
- Pull request run 47887497364: SUCCESS; same workflow and all steps passed.
- Both runs executed against code commit `5ec88527c79f2cf1040caf893d18957dcb3e59a2`. The subsequent audit-document-only update is commit `2bf2fb1355dd0486883ad5c052545a2d23f243d3`; contract schemas, fixtures, tests and workflow were unchanged.

## Current gaps (verified from repository documentation and tree)

Not implemented as Koffein OS domain services: first-party POS, cash sessions, kitchen ticket orchestration, recipe-driven stock ledger, purchasing, waste accounting, finance ledger, persistent customer CRM/loyalty, tenant/branch authorization, and an OS event bus. Existing WooCommerce cart/checkout is not a first-party POS or kitchen workflow. Existing local Favorites are not CRM. Existing browser analytics are not a business intelligence warehouse.

## Core contract boundaries

1. **Tenant/branch context:** every operational record is scoped to tenant and branch; branch must belong to tenant.
2. **Catalog product:** identity and editorial content only; never embed authoritative live price or stock.
3. **Commerce offer:** price, currency, availability and purchasability come from an explicit authority/adapter and timestamp.
4. **Order:** snapshots line prices at order placement; stores state transitions; never infer payment from order state.
5. **Payment:** separate lifecycle from order; DEMO/SANDBOX/LIVE explicit; never store card data or secrets.
6. **Recipe:** versioned ingredient quantities and yield; each recipe must be validated before operational consumption.
7. **Inventory movement:** append-only movements; unique idempotency key; consumption references an order; corrections use reversal/adjustment rather than silent mutation.
8. **Kitchen ticket:** derived from accepted order; station/status/timestamps; no delivery/fulfilled status before actual completion.
9. **Event envelope:** event ID, tenant/branch, timestamp, source, correlation and idempotency keys; payload excludes unnecessary personal data.
10. **Data labels:** SIMULATION, UNCONFIRMED and VERIFIED must remain explicit in APIs and UI.

## Demo-only execution policy

- Fixtures are synthetic and explicitly labelled SIMULATION.
- Payment provider is `SIMULATOR`; no payment processor is called.
- No real customer PII, credentials, card data or café operational data.
- No live stock/price claim. `DEMO_ADAPTER` is never confused with WooCommerce or NODALTRA authority.
- No writes to the real Koffein website or WordPress instance.
- No backend, database or paid infrastructure introduced in Sprint 0.

## Next implementation sequence

1. Validate and version these schemas in CI.
2. Build pure domain helpers for money arithmetic, order state transitions, recipe scaling and inventory idempotency.
3. Implement a local demo repository/adapter with deterministic fixtures and reset.
4. Implement one vertical slice: menu → demo order → kitchen ticket → inventory movement → finance projection.
5. Add POS/cash sessions, purchasing/waste, CRM and manager intelligence only after the first slice is tested.
6. Revisit NODALTRA contracts before extracting shared packages; do not create a parallel SaaS architecture here.

## Change record

This Sprint 0 branch is additive. Existing main, release 0.3.4, V12/V13 historical branches, plugin files, product assets and production settings are preserved.


## Implementation extension — operations engine and procurement

Following the initial Sprint 0 foundation, this branch adds an operations-engine adoption path and first-party gap implementation.

### Upstream selected and pinned

- FloCafe repository: `FreeOpenSourcePOS/FloCafe`.
- License: MIT; upstream notices remain in the submodule.
- Gitlink: `upstream/flocafe` at `5efbb9e8ce332e896fed9fc355f938ed1e8aaf62` (package version 3.16.0 at audit).
- The exact upstream commit had successful upstream CI and cross-platform matrix runs 47885850311 and 47885850147.
- Koffein workflows verify the gitlink SHA, package version and MIT license on each relevant change.
- FloCafe's Demo mode blocks CSV import, integration API and outbound services. Koffein does not bypass this. Seed sequence: import in a disposable local preparation store with no real data or credentials, then use Settings → Demo mode → Start → Copy of this store to copy allowed catalog/configuration into the separate Demo database.

### Koffein menu adapter

- `integrations/flocafe/tools/build-menu-import.mjs` converts V15 into FloCafe category/product CSV.
- The 62 source records remain intact; 46 single-price transcribed rows are enabled only for a labelled demo preparation store; 16 pending/conflict/range rows remain inactive at zero price.
- Costs, tax categories, recipes, allergens, live stock and supplier data are not inferred.
- The generated bundle is uploaded by GitHub Actions as a short-lived CI artifact, not committed as a live catalogue.

### First-party procurement extension

- `integrations/flocafe/procurement/procurement-domain.mjs` implements suppliers, PO lifecycle, currency/quantity validation, partial receipts, conversion to base units, integer minor-unit cost calculations, replay protection and stock-posting outbox.
- A receipt replay with identical canonical data returns a no-op. Reusing an ID with different content is an idempotency conflict.
- Outbox network timeouts move to `NEEDS_RECONCILIATION`; retry is prohibited until an operator confirms the remote movement was absent.
- `integrations/flocafe/procurement-demo/` is a responsive browser console with localStorage persistence, synthetic suppliers, POs, receipts and simulated outbox actions. It intentionally does not call FloCafe or modify its database.

### Validation added

- Core contracts: 8 invariant tests passed in GitHub Actions run 47887438756.
- Pinned FloCafe + V15 adapter: workflow validates upstream SHA/MIT/version, JS syntax, six menu adapter tests and demo bundle generation; run 47892830549 passed.
- Procurement domain: state/receipt/outbox tests passed in runs 47893186877 and 47893654890.
- Procurement UI static safety/view tests are included in the latest procurement workflow.
- These are automated contract/domain checks. They do not replace launching FloCafe on a local workstation, visually testing the UI, creating a real purchase order, connecting stock movement transport, or performing live Koffein acceptance.

## Explicit remaining gaps

- Procurement has tested domain logic and local demo UI, but no persistent server repository, multi-user concurrency, or authenticated stock-posting transport yet.
- Supplier receipt events are not yet written to FloCafe's supply ledger. The outbox is a tested boundary, not a deployed connector.
- Koffein's customer-facing WooCommerce adapter is still separate; no live order bridge is enabled.
- Demo QR ordering/ordering gateway and external integrations remain disabled by FloCafe Demo policy.
- Real prices, current menu, recipes, ingredients, allergens, supplier terms and tax treatment remain unverified until Koffein authorizes data access.
- No CFDI/SAT/PAC or Mexican payroll/ISR/IMSS certification is implemented.
- No multi-tenant SaaS or multi-branch isolation has been claimed.
- Production, live payments, supplier orders, external messages and real inventory writes remain blocked pending an approved staging/live integration and owner acceptance.


### Procurement extension — supplier items, reorder intelligence and chained tests

The first-party procurement domain was expanded after the initial audit:

- Supplier item catalog: supplier SKU, supply mapping, pack size, minimum order, purchase/base unit mapping, quoted unit cost, currency, quote effective date and reference.
- Reorder planning: demand horizon = supplier lead time + safety days; target stock = minimum stock + average daily consumption over the horizon. Current stock and demand are expressed in the supply base unit. The algorithm converts required quantity upward into the supplier purchase unit before rounding to pack sizes and MOQ.
- Proposals are explicitly approval-required and `autoSubmit: false`. The local console can prepare a PO draft for operator review; no supplier is contacted.
- Purchase orders enforce both MOQ and integer pack multiples.
- The procurement schema now defines supplier, supplier-item, PO, receipt, receipt lines, reorder proposal, audit records and stock-posting outbox events.
- The end-to-end procurement test covers two supplies, partial receipt, simulated timeout, reconciliation before retry, final receipt and duplicate replay without extra movements.

Latest CI after these changes is pending at the time of this audit update; only completed successful runs are listed as evidence in the release record.


### Final verified Sprint 0 + Operations Extension CI (commit `d7fb8b2f1547ec3ab99eb1205b808d35e29282f6`)

All three Koffein OS workflows completed successfully against the same branch head:

- Core contracts — run [47897563400](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47897563400): JSON parse + 8/8 contract invariant tests.
- Procurement domain — run [47897563402](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47897563402): syntax, schema parse, 24/24 unit, end-to-end and UI contract tests.
- FloCafe integration — run [47897563446](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47897563446): 12/12 menu/Windows-bootstrap contract tests, immutable FloCafe SHA/version/MIT checks, demo bundle generation and Windows PowerShell Parser gate.
- Demo menu import artifact: [Koffein-OS-Demo-Menu-V15](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47897563446/artifacts/16094382737), 3,448 bytes, temporary CI artifact.

The upstream premium experience CI was not modified by these changes. Existing release 0.3.4 checks remain historical evidence from the earlier release PR; these tests do not prove a real café staging deployment, transaction or customer acceptance.

The Windows job **parses** the PowerShell script but does not launch FloCafe or execute a complete Windows workstation workflow. Full local smoke testing still requires the user's Windows workstation.


### Supplier returns / credit note reversal added after the reorder planner

The procurement state machine now includes a supplier-return operation:
- A return can only be recorded against quantities previously received and not yet returned.
- The credit uses the immutable purchase-order unit-cost snapshot, not today's quote.
- A supplier document/credit-note reference and per-line reason are retained as audit evidence; the software does not validate or issue CFDI/SAT documents.
- Return replay with the same return ID and same canonical payload is a no-op; conflicting reuse is rejected.
- Return inventory event is explicitly `SUPPLIER_RETURN / DECREASE`; receipt remains `PURCHASE_RECEIPT / INCREASE`.
- The local demo console exposes a return form/history and marks the resulting decrease in its outbox. It remains simulation-only.

### Latest full green CI against branch head `0a7710daf8fa194ce1dd526dddccaa7ef02de116`

All four relevant workflows completed successfully against the same current PR commit:

- Core contracts: [run 47899208429](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47899208429) — 8/8 invariant tests.
- Procurement domain: [run 47899208327](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47899208327) — 27/27 tests (domain, full vertical-slice, schema shape and local UI); 0 failures.
- FloCafe integration: [run 47899208321](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47899208321) — 12/12 adapter/bootstrap contract tests; pinned SHA/version/MIT check; menu import bundle generated; Windows PowerShell parser gate passed.
- Existing premium experience regression: [run 47899208332](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47899208332) — SUCCESS; existing 0.3.4 validation remains green.

Menu artifact: [Koffein-OS-Demo-Menu-V15](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47899208321/artifacts/16095272279), 3,447 bytes, short-lived GitHub Actions artifact.

The Windows job parsed the PowerShell setup script; it did not execute a full workstation launch. FloCafe itself has not been launched on the user's Windows workstation in this session. This CI does not prove a real Koffein staging order, real stock posting, actual supplier purchase, customer acceptance or production deployment.

### Current Git safety state

- `main` remains at `ccfa1b87d4da32326cfcd060c8e972352c76934f`.
- PR #21 targets that exact `main` SHA; head is `0a7710daf8fa194ce1dd526dddccaa7ef02de116`.
- PR #21 remains a draft and mergeable; it has not been merged.
- No Koffein 0.3.4 plugin, storefront, production database or external account has been modified.


### Post-release procurement schema gate (latest check)

- Procurement workflow [run 47899558704](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47899558704) passed after adding explicit supplier-return/outbox root schema declarations and running AJV 8 + ajv-formats against the real generated supplier, PO, receipt, reorder, receipt-event and supplier-return-event shapes.
- Procurement suite: **29/29 PASS, 0 failures**, including end-to-end returns/credit-note and inventory-decrease replay.
- The following commit, `738a42f7c046b883c4c82dfbfbbe80955f50b120`, has the same Git tree as the tested head (metadata-only commit; compare result reports no changed files).
- PR #21 remains draft/unmerged. Base `main` remains `ccfa1b87d4da32326cfcd060c8e972352c76934f`; current PR head is `738a42f7c046b883c4c82dfbfbbe80955f50b120`.


### Raw supply-ledger integration correction

- FloCafe's `POST /api/supplies/:id/movements` route accepts a `reason` field but does not forward `reference_type`/`reference_id` to the supply service.
- The Koffein adapter therefore reconciles by the exact marker `KOFFEIN_OS_PROCUREMENT:<idempotencyKey>` in the movement `reason` field. The Procurement DEMO outbox displays the marker for manual use.
- The connector is GET-only and exposes `writeMovements: false`. It verifies existing ledger rows; it does not create inventory movements.
- A missing marker in the current ledger is not evidence that a remote write never committed and never authorizes automatic retry.
- Safe automatic writes remain blocked until FloCafe provides an owner-approved, atomic idempotency operation in the same SQLite transaction as the supply movement.


## Channel order bridge engineering slice

- Inspected FloCafe channel-order route, request contracts, idempotency service and external API key scope model.
- Added `catalog/koffein-flocafe-channel-map.v1.json` with all 62 V15 menu IDs and Woo slugs. All rows remain UNMAPPED; no Woo or POS IDs are inferred.
- Added `contracts/koffein-os/v1/channel-order-mapping.schema.json` and Ajv tests.
- Added `integrations/flocafe/channel-orders/channel-order-payload.mjs`, a pure no-network builder for the FloCafe cashier-review channel.
- Added strict runtime validation for registry cardinality, duplicate IDs, mapping approval metadata, variant/add-on mappings and fail-closed UNMAPPED rows.
- Added negative tests for paid WooCommerce orders, payment transactions, unmapped products, stale POS mappings, unselected variations, unknown add-ons, invalid quantities, fulfillment/table mismatch and PII without explicit consent.
- No API key, network write, payment, live submission or direct browser-to-POS request has been added.
- Crucial blocker: FloCafe `/channel-orders` is `pay_later`; it must not receive a WooCommerce checkout already paid externally. A separate payment reconciliation contract is needed before paid web orders may enter POS.


### Channel bridge hardening

- Upstream compatibility tests now read the pinned FloCafe submodule and guard the channel route schema, idempotency middleware, source binding, pay-later restriction, Demo gate, dedupe query, POS-derived estimate and mapping drift detection.
- The payload builder now accepts FloCafe's actual `GET /mappings` `{data:[...]}` response and validates row structure plus `in_sync`.
- FloCafe limits `gateway_order_id` to 100 chars; the builder rejects requests that exceed the limit after adding the Koffein prefix.
- Delivery is blocked: the current channel order DTO has no delivery address. Dine-in requires an owner-verified table mapping.
- Staging approval requires a documented WooCommerce/POS price-parity evidence reference. This dry-run flag is human-approved, not a live comparison; a future server relay must perform fresh price checks on every submission.


## AJV procurement lifecycle gate and read-only ledger reconciliation — 2026-12-07

### Procurement contract hardening

- The procurement JSON Schema now constrains the full stock-posting outbox lifecycle, not only object shape:
  - `PURCHASE_RECEIPT` requires `receiptId` and `INCREASE`.
  - `SUPPLIER_RETURN` requires `returnId` and `DECREASE`.
  - `IN_FLIGHT`, `POSTED` and `NEEDS_RECONCILIATION` each require their corresponding worker/time or remote-evidence fields.
  - `FOUND_REMOTE_MOVEMENT` must resolve to `POSTED`; `CONFIRMED_ABSENT` must resolve to `PENDING`.
- AJV 8 + `ajv-formats` validates domain-generated suppliers, supplier items, purchase orders, receipts, returns, reorder proposals and actual outbox lifecycle objects. Negative cases reject inconsistent movement direction and incomplete state evidence.
- Latest Procurement workflow at branch head `3d1f77ef3737125892e000ffcb97c1c5d6a94841`: run [47914000039](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47914000039) — **48/48 PASS, 0 failures**.

### Read-only outbox reconciliation slice

- Added `integrations/flocafe/procurement/procurement-reconciliation.mjs` to compose the Procurement outbox with the existing GET-only FloCafe supply ledger adapter.
- An exact matching remote movement resolves an unknown outbox event to `POSTED` with its remote movement ID, actor and reconciliation timestamp.
- A missing movement in the current ledger snapshot remains `NEEDS_RECONCILIATION`; the read snapshot is not proof that an earlier request did not commit, and it does not make the event retryable.
- Duplicate markers, conflicting type/unit/quantity, missing remote IDs and unknown adapter responses fail closed.
- Added an integrated synthetic test for both purchase receipt and supplier return, including the corresponding positive `receive` and negative `adjustment` ledger movements. The adapter uses GET only; the reconciler reports `writesPerformed: false`.
- FloCafe source at pinned commit `5efbb9e8ce332e896fed9fc355f938ed1e8aaf62` confirms `receive` applies a positive delta and `adjustment` accepts a signed non-zero delta, so a supplier return can be represented as a negative adjustment without inventing a new movement type.
- The current manual supply route still does not persist the Koffein external reference fields. The adapter therefore checks the exact `KOFFEIN_OS_PROCUREMENT:<idempotencyKey>` marker in the movement reason. No automated inventory write is enabled.

### Channel bridge regression fixes

- Corrected the approved product mapping lookup to use the normalized current FloCafe mapping rows rather than an undefined variable.
- Corrected the read adapter's decimal-to-minor-unit regular expressions, restoring exact MXN price parity checks and precision-loss detection.
- Corrected tests that previously supplied valid table data as an invalid case, or expected a delivery/table error after delivery had already been blocked for lack of an address contract.
- Corrected upstream route-block extraction so tests inspect the intended FloCafe route rather than an earlier route with a similar path.

### Previous complete CI gate — read-only reconciliation slice

All relevant workflows completed successfully against the earlier branch code head `3d1f77ef3737125892e000ffcb97c1c5d6a94841`:

- Procurement Domain: [run 47914000039](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47914000039) — **48/48 PASS**.
- Channel Order Bridge: [run 47913999878](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47913999878) — **44/44 PASS**.
- Core Contracts: [run 47914000049](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47914000049) — SUCCESS.
- Premium Experience: [run 47913999989](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47913999989) — SUCCESS.
- FloCafe Integration: [run 47914000372](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47914000372) — SUCCESS.
- Windows demo setup workflow — PowerShell parser step SUCCESS; it **parses** the script and does not launch FloCafe or perform a complete local workstation smoke test.

### Current Git safety state

- Current `main` SHA remains `ccfa1b87d4da32326cfcd060c8e972352c76934f`.
- PR #21 remains **open / draft / unmerged**, based on that exact `main` SHA. The latest application-code head validated by CI is `15ef5cbdf3a946c46a2f13e349aea118a82efbf8`. A GitHub comparison confirms the five later commits only modify the Procurement README and the two OS audit/adapter documents; no application code changed after the green CI run.
- The branch is ahead of the base and has no behind commits; no PR merge, live POS write, live payment, supplier order or production deployment was performed.
- Koffein 0.3.4 storefront/plugin and production configuration remain untouched.


## Transactional FloCafe supply posting and controlled outbox — 2026-12-07

### Koffein write transport

- Added `integrations/flocafe/adapters/supply-write-adapter.mjs`. It defaults to `DISABLED`; `STAGING` requires explicit owner approval, staging verification, `liveEnabled=false`, `externalSystem=koffein`, and a Procurement event labelled `VERIFIED`. `SIMULATION` and `UNCONFIRMED` events are refused before any network request.
- Before POST, the adapter reads FloCafe OpenAPI and requires the exact capability contract: `supplies:write`, `transactional-ledger-v1`, and `integration_supply_posting`.
- Each `supplyId` must have a separate approved entry in `approval.supplyMappings` with the exact FloCafe ID, approver, timestamp and evidence from the POS supply catalogue. A syntactically valid but unmapped Koffein ID cannot be written.
- Receipt writes use positive `receive` quantities and integer `total_cost_minor`. Supplier returns use negative `adjustment` quantities; `credit_total_minor` remains audit evidence and does not rewrite purchase cost.
- The success response must include the movement ID, exact supply, movement type, signed quantity, unit, and durable `reference_type=integration_supply_posting` / `reference_id=koffein:<Idempotency-Key>`. An inconsistent success response is treated as an unknown remote outcome, never as a safe retry.
- The separate read adapter remains GET-only. It can reconcile legacy/manual movements by the exact `reason` marker when both reference columns are null; any non-null reference must match the same external system and idempotency key.

### Outbox reliability

- Added `procurement-posting-executor.mjs`: a single attempt maps a pending event to `POSTED`, `BLOCKED`, or `NEEDS_RECONCILIATION`.
- A definite preflight/authorization refusal or 4xx non-application is `BLOCKED`, with code and reason. Timeout, 409, 5xx, or a contradictory/unreadable post-response is `NEEDS_RECONCILIATION` because a remote commit may have happened.
- Neither state retries automatically. A blocked event can return to `PENDING` only through an accountable operator requeue with actor, timestamp and reason; its original idempotency key is preserved.
- Procurement JSON Schema + AJV now validate `BLOCKED` and manual requeue transitions in addition to the existing receipt/return/outbox lifecycle.
- The local demo console exposes the blocked state and an explicitly simulated manual requeue; it still performs no network requests.

### Prepared FloCafe upstream v141 extension — not installed

- `integrations/flocafe/upstream-extension/migration-v141.sql` creates a permanent `integration_supply_postings` ledger keyed by `(external_system, idempotency_key)`, storing request hash, movement ID and exact response. It also adds a unique partial index to the supply movement reference columns.
- `atomic-supply-postings.ts` is the source-ready synchronous service. Its SQLite transaction includes durable claim, existing FloCafe supply movement, audit evidence and replay response. It bypasses only the generic one-day response-cache idempotency for this route; other Integration API routes remain unchanged.
- `INTEGRATION-API-ROUTE.md` documents the least-privilege `supplies:write` scope mapped to `supplies.manage`, OpenAPI capability metadata, atomic route and required upstream acceptance tests.
- The extension has **not** been applied to the pinned FloCafe submodule or a running POS. Koffein's adapter therefore stays `DISABLED` until a maintained FloCafe staging build advertises the capability handshake and passes real replay, concurrency, timeout, rollback and restore tests.

### Complete CI evidence — code head `8325741cdd1b74fa807939560897bfe52a98c08e`

All relevant workflows completed successfully against this code head:

- Procurement Domain [run 47923738419](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47923738419): **77/77 PASS, 0 failures**. Includes the exact approved FloCafe supply mapping, base-unit mismatch rejection, adapter contract, outbox transitions, AJV lifecycle, reconciliation and demo UI.
- Channel Order Bridge [run 47923746448](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47923746448): **44/44 PASS, 0 failures**.
- Core Contracts [run 47923746594](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47923746594): SUCCESS.
- FloCafe Integration [run 47923746575](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47923746575): SUCCESS.
- Premium Experience [run 47923746486](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47923746486): SUCCESS.
- Windows demo setup PowerShell parser [run 47923746575](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47923746575): SUCCESS. It parses the setup script; it does not launch FloCafe on the workstation.

Subsequent commits on the PR branch only update documentation/PR description; no application code changed after this green CI head.


### Git safety state

- `main` remains `ccfa1b87d4da32326cfcd060c8e972352c76934f`.
- PR #21 remains open, draft and unmerged. The above CI evidence is for the code head `15ef5cbdf3a946c46a2f13e349aea118a82efbf8`; any later documentation-only commits are not represented as code test runs.
- No real supply movement, purchase order, supplier notification, payment or production deployment was performed. Koffein 0.3.4 storefront/plugin remains untouched.



## Follow-up engineering — FloCafe atomic supply installer (7 Dec 2026)

### Issues discovered and addressed

- FloCafe's existing `recordSupplyMovement()` converts input quantities into each supply's configured `base_unit`. The original Koffein writer contract expected the stored unit and quantity to remain equal to the request, creating a risk of a committed movement being misclassified as an unknown response. The source-ready writer now loads the actual supply inside the SQLite transaction and rejects a unit mismatch with HTTP 422 before changing stock.
- The durable idempotency lookup now happens before checks against mutable tenant currency or supply metadata. A committed same-key/same-payload replay returns the original persisted response even after those settings change; a key reused with another payload remains a conflict.
- Currency mismatch and unsupported currency precision are definite pre-write failures (HTTP 422), avoiding collision with the Koffein client's conservative interpretation of HTTP 409 as potentially ambiguous.
- `supplies:write` is mapped only to the existing `supplies.manage` permission and must be included in `SENSITIVE_SCOPES`; it is not automatically granted to existing API keys or preselected for new ones.

### Reproducible upstream installer

- Added `integrations/flocafe/upstream-extension/apply-to-pinned-flocafe.mjs`. Default invocation is a dry run; `--apply` is explicit.
- It verifies the exact FloCafe source pin `5efbb9e8ce332e896fed9fc355f938ed1e8aaf62`, a clean submodule working tree, a non-upstream writable fork origin before applying, and exact single-match source anchors. It refuses version drift and partial installations.
- The installer prepares changes to `shared/integrations.ts`, `shared/audit.ts`, `main/services/integrations/openapi.ts`, `main/routes/integration-api.ts`, `main/db.ts`, and the new `main/services/integrations/supply-postings.ts`. It registers migration v141 but does not execute the migration, commit or push.
- Updated `.github/workflows/koffein-procurement.yml` to checkout submodules and execute that dry run against the actual pinned FloCafe checkout. The workflow also watches `integrations/flocafe/upstream-extension/**`.

### Verification — code head `9324dd072086f4f5f45c2988f44f0bee26a922b9`

- Procurement Domain [run 47930432527](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47930432527): **80/80 PASS, 0 failures**.
- Channel Order Bridge [run 47930432508](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47930432508): **44/44 PASS, 0 failures**.
- Core Contracts [run 47930432450](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47930432450): **8/8 PASS, 0 failures**.
- FloCafe Integration [run 47930432561](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47930432561): **12/12 PASS, 0 failures**; Windows PowerShell setup parser succeeded.
- Premium Experience [run 47930432452](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47930432452): **56/56 PASS, 0 failures**.
- FloCafe isolated install/build/SQLite suite [PR run 47930432473](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47930432473) and [push run 47930421349](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47930421349): both succeeded. They applied the extension to a disposable checkout, validated the diff, installed dependencies/Electron, compiled FloCafe and ran the SQLite + HTTP acceptance suite.

### SQLite and HTTP acceptance coverage

The isolated test `tests/integration-supply-posting.test.ts` passed against a temporary real SQLite database:

- Receipt creates one positive movement and a durable response; same-key/same-payload replay returns the exact saved response even after API-key rotation and test changes to current currency/supply metadata.
- Reusing a key with a different payload returns 409 and never creates a second movement.
- Unknown/deleted supply returns 404 `supply_not_found`; unit and currency mismatches return 422. All rejected operations leave no durable claim or stock delta.
- Supplier return is a negative adjustment; its credit amount is captured as audit evidence and is not added as positive inventory cost.
- An injected SQLite trigger fails the audit INSERT after the stock movement is attempted. The transaction rolls back the movement, stock change and idempotency claim as one unit.
- Actual Express HTTP route checks: a key without `supplies:write` receives 403; OpenAPI advertises `x-required-scope`, `x-idempotency-mode` and `x-durable-ledger-reference`; two concurrent same-process HTTP POSTs with one key leave one stock movement and return one original response plus one replay; changed payload returns 409; unknown supply returns 404.

Successful output: `Koffein atomic supply posting acceptance passed (SQLite replay, conflict, rollback, missing supply, unit, currency, returns, audit failure, HTTP scope, OpenAPI and concurrent duplicate requests).`

This proves the transaction/service and mounted HTTP route against the pinned FloCafe source in an isolated database. Same-process concurrent HTTP requests are covered; a separate multi-process/host concurrency test and an upgrade/restore test using a copy of an already-running v140 database remain outstanding before staging.

### Remaining external installation gate

The source extension is still **not installed in a FloCafe fork or running POS**. The linked GitHub connection has read-only permission on `FreeOpenSourcePOS/FloCafe` and no fork-creation operation; no writable FloCafe fork exists in the connected account search. The next required actions are to create a user-owned FloCafe fork, set the submodule's `origin` to that fork, run the guarded installer with `--apply`, build and test the fork, then commit/push that extension and update Koffein's `.gitmodules` URL and submodule gitlink. Only after the fork passes real replay, concurrency, rollback, timeout, backup/restore and staging write tests may Koffein's adapter be configured for staging.

No production inventory movement, purchase order, supplier notification, payment, or migration against a live database has been performed. The Koffein write adapter remains `DISABLED`; PR #21 remains draft/unmerged and `main` remains untouched.


### Compilation issue discovered and closed

The first isolated build found that `recordAudit()` accepts only IDs from FloCafe's typed `AuditActionId` registry. The new action `supply.integration_movement_posted` was initially absent and caused TS2322. The installer now adds this action to `shared/audit.ts`; the isolated FloCafe build passed after that correction.
