# FloCafe supply-ledger adapter decision

## Exact upstream surface inspected

At the pinned FloCafe source, raw supplies are managed through the staff-authenticated main API:

- `GET /api/supplies` — list raw supplies, including `stock_quantity`, `base_unit`, `unit_cost` and low-stock state.
- `GET /api/supplies/:id` — one raw supply.
- `GET /api/supplies/movements` — movement ledger with `quantity_delta`, `movement_type`, `unit`, `stock_after`, nullable `reference_type`/`reference_id`, and `reason`.
- `POST /api/supplies/:id/movements` — manual ledger write. Staff JWT + `supplies.manage` required. Supported manual types: `receive`, `count`, `adjustment`, `waste`. A receive increases stock; waste decreases stock; adjustment accepts a signed quantity. The route records an audit row. The current handler passes `reason` to the service but does **not** pass `reference_type` or `reference_id` from the request body.

Sources: [supplies router](https://github.com/FreeOpenSourcePOS/FloCafe/blob/main/main/routes/supplies.ts), [supply service](https://github.com/FreeOpenSourcePOS/FloCafe/blob/main/main/services/supplies.ts), [route registration](https://github.com/FreeOpenSourcePOS/FloCafe/blob/main/main/routes/index.ts).

## Why not call the route to write automatically yet?

The inspected manual movement endpoint does not accept an idempotency key and does not enforce uniqueness of an external reference. A client-side preflight query reduces duplicate risk but cannot make the server mutation atomic. If a request commits in SQLite and the response is lost, blindly retrying could create a second movement. The current write route also omits `reference_type`/`reference_id` from its call to the supply service, so a Koffein idempotency key cannot be reconciled through those columns.

The public Integration API's `POST /api/integrations/v1/products/:id/stock` manages finished-product stock, not raw supply stock. It must not be used for coffee beans, milk or packaging.

## Current implementation

`supply-read-adapter.mjs` is deliberately read-only:
- Uses staff JWT from a caller-owned token callback; never stores or logs credentials.
- Restricts base URLs to localhost and private/LAN hosts.
- Reads supply records and movement pages.
- Reconciles a Procurement outbox event by an exact deterministic marker in FloCafe's `reason` field.
- The manual supply movement route accepts `reason` but does not accept `reference_type` or `reference_id` in its POST body. Those reference fields may be null even when reading the movement ledger.
- The operator must enter the exact marker `KOFFEIN_OS_PROCUREMENT:<idempotencyKey>` as the full movement reason when manually recording a Koffein-originated receipt or return. The marker is designed to fit FloCafe's 500-character reason limit.
- The local Procurement DEMO outbox displays this exact marker per event. Copy it into the reason field in FloCafe; do not append another description to the same field, or exact matching will fail.
- Confirms a matching ledger row only after checking supply, exact reason marker, movement type, quantity direction, and unit. A marker match is evidence of a matching row, not cryptographic proof of origin. A match is evidence of a matching ledger row, not proof of how it was created.
- Treats a missing movement in the current read snapshot as **not proof of absence**, not permission to retry.
- Exposes `writeMovements: false` and contains no write method.
- Surfaces the built-in Demo guard as `DEMO_MODE_GUARD`; it never bypasses a 403.

## Write-enablement gate

Before adding a write transport, the FloCafe server needs an owner-reviewed, atomic operation that:
1. Accepts a globally unique idempotency key and movement payload.
2. In one SQLite transaction, inserts the idempotency record and invokes the existing supply movement logic.
3. Returns the original movement for an identical replay and a conflict for the same key with a different payload.
4. Audits actor, reference, direction, quantity, unit and before/after stock.
5. Is unavailable in built-in Demo mode and gated by `supplies.manage`.
6. Has concurrency, restart-after-commit-before-response, duplicate-delivery and rollback tests.

Until this server-side contract exists, Procurement events stay in the Koffein outbox and the operator uses the read adapter for reconciliation. No automatic stock post or claim of remote mutation is allowed.
