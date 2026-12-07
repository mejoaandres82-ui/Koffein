# Procurement domain and local demo console

This is first-party Koffein code, separate from the pinned FloCafe upstream submodule.

## Domain

`procurement-domain.mjs` implements:
- Supplier identity, active state and supplier-item catalogue (SKU, mapped supply, pack size, MOQ, purchase/base unit conversion, quoted cost, currency, effective date and quote reference).
- Reorder proposals from base-unit on-hand, average daily consumption, minimum stock, supplier lead time and safety days; conversion back to purchase units, then rounding to pack size and MOQ. Every proposal is approval-required and cannot auto-submit.
- Purchase-order snapshot and currency checks, including pack-size multiples.
- Draft → approved → ordered → partially received → received/cancelled.
- Partial receipt, over-receipt prevention and immutable receipt history.
- Purchase-to-base-unit conversion at 0.001 precision.
- Integer minor-unit cost calculations.
- Receipt replay detection via canonical receipt payload comparison and deterministic stock posting keys.
- Supplier returns/credit references: quantity is capped at received-not-yet-returned stock, credit uses the original PO cost snapshot, reasons and document reference remain auditable.
- Return replay is idempotent; conflicting return IDs/content are rejected.
- Inventory events distinguish `PURCHASE_RECEIPT / INCREASE` from `SUPPLIER_RETURN / DECREASE`.
- Outbox: PENDING → IN_FLIGHT → POSTED, or NEEDS_RECONCILIATION after an unknown network result.
- An unknown stock-posting result is never blindly retried: verify the remote FloCafe supply movement and explicitly resolve found/confirmed-absent first.

## Open the local demo console

From the repository root:
```bash
python -m http.server 8787 --directory integrations/flocafe/procurement-demo
```
Open `http://localhost:8787`.

The console:
- Stores synthetic supplier, PO, receipt and outbox state in this browser's localStorage.
- Creates and approves purchase orders.
- Marks an approved order as sent.
- Records complete or partial receipts.
- Records supplier returns, return reasons and synthetic credit-note references.
- Manages supplier SKUs/pack sizes and suggests replenishment quantities without placing an order.
- Generates stock-posting events.
- Simulates success, timeout, and operator reconciliation.
- Persists state locally; use browser storage reset to reset the demo.

Every value is synthetic. The console **does not** call FloCafe, change its database, create real purchase orders, or post inventory. The "Simular publicación" action changes only the local demo state. An isolated, separately gated write adapter now exists in the OS layer; this local console still does not invoke it.

### FloCafe built-in Demo safety

FloCafe's CSV import, database restore, online integrations and other external-write routes are intentionally blocked once built-in Demo mode is active. To seed a Koffein catalogue, use a separate disposable preparation database with no real data or credentials, import the generated CSV there using preview/confirm, then enter **Settings → Demo mode → Start → Copy of this store**. FloCafe will create a separate demo database containing the permitted catalogue/configuration tables. Never bypass the Demo guard or use a real store as the preparation database.

## Precision and audit

Money is integer minor units (centavos); quantities are thousandths of a unit. Each receipt stores a stable receipt ID and canonical payload. The same receipt ID with the same payload is a no-op; the same ID with different quantities is an idempotency conflict.

## Not yet implemented

This domain and console do not yet provide persistent server-side PO storage, multi-user concurrency, supplier invoice/PAC validation, statutory accounting or payroll. A separate authenticated write adapter and posting executor now exist, but they default to DISABLED and cannot post unless FloCafe advertises the owner-approved atomic v141 extension. The extension source is prepared in `integrations/flocafe/upstream-extension/`; it has not been installed in the pinned FloCafe submodule or a live POS. Do not claim remote inventory changed until staging confirms it.


## Manual FloCafe ledger reconciliation (read-only connector)

FloCafe's manual `POST /api/supplies/:id/movements` route accepts `reason`, but the current route does not persist Koffein's `reference_type`/`reference_id`. The local outbox therefore shows an exact per-event reason marker:

`KOFFEIN_OS_PROCUREMENT:<idempotencyKey>`

When recording a synthetic/manual movement in an isolated FloCafe test store, enter that marker as the **entire reason**. The read-only adapter can then find the row and verify supply, movement type, quantity delta and unit. Do not append free text to this reason. Missing marker in the current ledger is not permission to retry; an unknown result remains blocked for operator reconciliation.

The read adapter has no write method. The separate OS write adapter remains DISABLED until FloCafe exposes a server-side atomic idempotency key in the same SQLite transaction as stock movement insertion.


## Read-only stock-posting reconciliation

`procurement-reconciliation.mjs` composes the Procurement outbox state machine with the FloCafe supply-ledger read adapter:

- A single matching ledger movement resolves an unknown outbox event to `POSTED` with the remote movement ID and reconciliation actor/time.
- A missing row in the current ledger snapshot remains `NEEDS_RECONCILIATION`; absence is not treated as proof that a prior write did not commit.
- Duplicate markers, conflicting movement type/unit/quantity, missing remote IDs and unknown adapter responses fail closed.
- The reconciliation module performs no network writes and cannot make an event retryable. An operator must separately confirm remote absence before the outbox returns to `PENDING`.

The isolated tests use synthetic ledger responses; they do not connect to a live FloCafe store.


## Gated staging write adapter and outbox executor

Koffein now contains a separate `supply-write-adapter.mjs` and `procurement-posting-executor.mjs`. The existing `supply-read-adapter.mjs` remains GET-only. Write behavior is **DISABLED by default** and requires all of the following:

- A local/LAN FloCafe base URL and caller-owned Integration API bearer key.
- Owner-approved staging configuration (`ownerApproved=true`, `stagingVerified=true`, `liveEnabled=false`, `externalSystem=koffein`).
- A Procurement event labelled `VERIFIED`; `SIMULATION` and `UNCONFIRMED` events are refused.
- FloCafe OpenAPI advertises `supplies:write`, `transactional-ledger-v1` and `integration_supply_posting`.
- The exact response confirms the requested supply, movement type, signed quantity and unit.

The executor applies three distinct states:

- `POSTED`: the write response contains a matching remote movement ID.
- `NEEDS_RECONCILIATION`: timeout, HTTP 409/5xx or inconsistent success response means a remote write may have committed. No automatic retry is allowed.
- `BLOCKED`: a preflight/capability/approval failure or an explicit non-application response means the write did not occur. Only an accountable operator can return it to `PENDING`, with a reason; the stable idempotency key is retained.

The blocked and requeued state transitions are covered by AJV against the procurement JSON Schema. The executor tests use synthetic adapter responses; they do not call a live POS.

## Prepared FloCafe upstream extension

`integrations/flocafe/upstream-extension/` contains:
- `migration-v141.sql`: permanent idempotency record and unique movement-reference index.
- `atomic-supply-postings.ts`: transaction-bound claim + supply movement + audit + response persistence.
- `INTEGRATION-API-ROUTE.md`: precise scope, route, OpenAPI metadata and middleware integration.
- `README.md`: safety invariants and rollout checklist.

This source bundle is **not yet part of the pinned FloCafe submodule**. It must be applied to a maintained FloCafe build, migrated to schema v141, and validated against a disposable staging database before enabling Koffein's STAGING mode. The Koffein CI checks the bundle's invariants statically; it does not prove the upstream extension is installed or operational.


## Approved FloCafe supply ID mapping

The staging write adapter also requires `approval.supplyMappings[supplyId]`. Each mapping must contain:

- `status: "APPROVED"`
- the exact `supplyId` returned by FloCafe's supply catalogue;
- `approvedBy` and a valid `approvedAt` timestamp;
- non-empty `evidence` identifying the reviewed POS catalogue snapshot.

The procurement item's `supplyId` must therefore be a real FloCafe supply ID, not a Koffein-local placeholder. Unmapped items remain blocked before OpenAPI discovery or any write request. Demo fixtures use synthetic IDs and are not eligible for `VERIFIED` staging writes.


The approved mapping entry must also include `baseUnit` from the FloCafe supply record. Koffein compares it with the event's inventory unit before it performs OpenAPI discovery or any write. A gram-based Procurement event cannot post to a supply mapped with millilitres (and vice versa). The mapping evidence should identify the exact FloCafe `GET /api/supplies/:id` snapshot used by the reviewer.
