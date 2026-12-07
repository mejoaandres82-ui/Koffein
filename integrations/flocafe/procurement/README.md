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

Every value is synthetic. The console **does not** call FloCafe, change its database, create real purchase orders, or post inventory. The "Simular publicación" action changes only the local demo state. Production transport is a later, separately gated adapter.

### FloCafe built-in Demo safety

FloCafe's CSV import, database restore, online integrations and other external-write routes are intentionally blocked once built-in Demo mode is active. To seed a Koffein catalogue, use a separate disposable preparation database with no real data or credentials, import the generated CSV there using preview/confirm, then enter **Settings → Demo mode → Start → Copy of this store**. FloCafe will create a separate demo database containing the permitted catalogue/configuration tables. Never bypass the Demo guard or use a real store as the preparation database.

## Precision and audit

Money is integer minor units (centavos); quantities are thousandths of a unit. Each receipt stores a stable receipt ID and canonical payload. The same receipt ID with the same payload is a no-op; the same ID with different quantities is an idempotency conflict.

## Not yet implemented

This domain and console do not yet provide persistent server-side PO storage, multi-user concurrency, authenticated FloCafe transport, supplier invoice/PAC validation, statutory accounting, payroll, or real inventory posting. Those require dedicated adapters and live acceptance. Do not claim remote inventory changed until FloCafe confirms it.


## Manual FloCafe ledger reconciliation (read-only connector)

FloCafe's manual `POST /api/supplies/:id/movements` route accepts `reason`, but the current route does not persist Koffein's `reference_type`/`reference_id`. The local outbox therefore shows an exact per-event reason marker:

`KOFFEIN_OS_PROCUREMENT:<idempotencyKey>`

When recording a synthetic/manual movement in an isolated FloCafe test store, enter that marker as the **entire reason**. The read-only adapter can then find the row and verify supply, movement type, quantity delta and unit. Do not append free text to this reason. Missing marker in the current ledger is not permission to retry; an unknown result remains blocked for operator reconciliation.

The adapter has no write method. A future write capability requires a server-side atomic idempotency key in the same SQLite transaction as stock movement insertion.


## Read-only stock-posting reconciliation

`procurement-reconciliation.mjs` composes the Procurement outbox state machine with the FloCafe supply-ledger read adapter:

- A single matching ledger movement resolves an unknown outbox event to `POSTED` with the remote movement ID and reconciliation actor/time.
- A missing row in the current ledger snapshot remains `NEEDS_RECONCILIATION`; absence is not treated as proof that a prior write did not commit.
- Duplicate markers, conflicting movement type/unit/quantity, missing remote IDs and unknown adapter responses fail closed.
- The reconciliation module performs no network writes and cannot make an event retryable. An operator must separately confirm remote absence before the outbox returns to `PENDING`.

The isolated tests use synthetic ledger responses; they do not connect to a live FloCafe store.
