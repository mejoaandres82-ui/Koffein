# FloCafe atomic supply-posting extension — v1

## Why this extension exists

The pinned FloCafe revision is `5efbb9e8ce332e896fed9fc355f938ed1e8aaf62`.

The current external Integration API's general `runIdempotent()` routine writes an `integration_idempotency` claim before awaiting the route handler and stores the response afterwards. The supply stock movement itself is committed by the supply service in a SQLite transaction. These are separate commits. A process failure after the movement commit but before response persistence can therefore leave the generic key with an unknown outcome.

FloCafe already provides the right primitives:

- `withTxn()` uses better-sqlite3's synchronous transaction wrapper.
- `supply_movements` already has `reference_type` and `reference_id`.
- `recordSupplyMovement()` forwards those two references into the movement ledger.
- The integration API key model has accountable permissions and scope filtering.
- `supply_movements` is an append-only movement history; a unique reference can protect the ledger independently of the HTTP response cache.

The current manual route does not forward external references. This extension adds a narrowly scoped integration route instead of changing the manual UI/API. Its successful response includes `reference_type=integration_supply_posting` and the exact `reference_id`, and Koffein refuses to mark the event POSTED if either value is absent or inconsistent.

## Files in this extension bundle

- `migration-v141.sql`: durable idempotency table and unique movement-reference index.
- `atomic-supply-postings.ts`: upstream service implementation intended for `main/services/integrations/supply-postings.ts`.
- This README: exact source changes still required in FloCafe's integration route, scopes, OpenAPI builder and migration registry.

## Required upstream changes

1. Add `supplies:write` to `INTEGRATION_SCOPES`; map it to the existing `supplies.manage` permission in `SCOPE_PERMISSIONS`. Do not reuse `inventory:write`: that scope currently maps to `inventory.manage`, not the supply ledger permission.
2. Add `idempotencyMode?: string` and `durableLedgerReference?: string` to `ApiRoute` in `main/services/integrations/openapi.ts`. Emit them as `x-idempotency-mode` and `x-durable-ledger-reference` on each OpenAPI operation.
3. Add `atomic?: false | true` to the integration route union. The atomic route writer must be synchronous and return `{status, body, replayed}`.
4. In `serve()`, keep API-key authentication, scope refresh, rate limits, per-external-system `inTurn()` serialization and the required `Idempotency-Key` header. For `atomic: true` routes, bypass the generic `runIdempotent()` wrapper and call the synchronous writer. Do not wrap it in an asynchronous handler before the SQLite transaction completes.
5. Register `POST /supplies/:id/movements` with:
   - scope `supplies:write`
   - `atomic: true`
   - `idempotencyMode: 'transactional-ledger-v1'`
   - `durableLedgerReference: 'integration_supply_posting'`
   - body fields `movement_type`, `quantity`, `unit`, `currency`, and one of `total_cost_minor` (receive) or `credit_total_minor` (supplier return).
6. Add migration 141 from `migration-v141.sql` to `MIGRATIONS` in `main/db.ts`.
7. Add upstream integration tests for response loss/replay, same key/different payload, concurrent requests, key rotation within one `external_system`, currency mismatch, and rollback after movement validation failure.

## Transaction invariant

For a new event, the first SQL write is `INSERT OR IGNORE` into `integration_supply_postings`. That acquires SQLite's writer lock on the unique `(external_system, idempotency_key)` key. Then, in the *same* `withTxn()` callback:

1. Validate whether the key already exists and compare the canonical request hash.
2. Insert the supply movement with `reference_type='integration_supply_posting'` and `reference_id='<external_system>:<idempotency_key>'`.
3. Insert an audit entry with the accountable API-key actor and integer-minor financial evidence.
4. Persist the movement ID and exact response JSON in `integration_supply_postings`.
5. Commit all four changes together.

If any step throws, SQLite rolls the entire transaction back: no movement and no idempotency record survive. If the process crashes after commit but before the HTTP response reaches Koffein, the retry finds the durable record and replays the original response. The unique partial index on the movement ledger is an additional defense against writing the same integration reference twice.

The permanent posting table is intentionally not purged with the general one-day `integration_idempotency` retention cleanup. Procurement receipts and supplier returns can be replayed long after a day.

## Restricted movement semantics

- Receipt: `movement_type='receive'`, quantity must be positive, `total_cost_minor` is converted using the POS tenant currency minor-unit factor. This updates FloCafe's weighted-average supply cost through its existing supply service.
- Supplier return: `movement_type='adjustment'`, quantity must be negative, `credit_total_minor` is preserved in the audit log but is not applied as a positive inventory cost.
- Other movement types, manual counts, waste, payments, order writes and menu writes are not exposed through this endpoint.
- Currency must match the FloCafe tenant currency before movement creation.

## OpenAPI capability handshake

The route's OpenAPI operation must advertise:

- `x-required-scope: supplies:write`
- `x-idempotency-mode: transactional-ledger-v1`
- `x-durable-ledger-reference: integration_supply_posting`

Koffein's write adapter refuses to POST unless all three values match. This prevents a normal FloCafe integration API with only the generic response-cache idempotency from being mistaken for the atomic extension.

## Rollout

1. Apply this extension to a maintained FloCafe fork/build and upgrade a disposable staging database to schema v141.
2. Create a dedicated API key with only `supplies:write`, external_system `koffein`, and an accountable staff user who has `supplies.manage`.
3. Confirm the OpenAPI handshake, then run the receipt/return/replay/concurrency/timeout acceptance suite against staging.
4. Keep Koffein's adapter in `DISABLED` mode until a human approves the staging map and event labels.
5. Do not enable production writes until the business owner accepts the staging evidence and backup/restore recovery has been tested.

The bundle does not alter the pinned third-party submodule or any running FloCafe installation. It is a source-ready extension, not a claim that the upstream endpoint is already installed.


## Koffein client contract

The Koffein write adapter will only acknowledge success when FloCafe returns:
- the inserted movement ID;
- the requested supply ID, movement type, signed quantity and unit;
- `reference_type=integration_supply_posting`;
- `reference_id=koffein:<Idempotency-Key>`.

This lets a lost-response retry reconcile a committed movement using both the permanent idempotency record and the movement ledger. Legacy manually entered reason markers remain supported by the separate read-only reconciliation tool, but are not accepted as proof of success for the atomic write path.

## Additional hardening before upstream application

The service now checks for a prior durable idempotency row before consulting mutable tenant configuration. A same-key/same-payload replay returns the stored response even if the branch later changes its tenant currency or the supply metadata. Different payloads still receive an idempotency conflict.

For a new posting, the service fetches the actual supply row inside the transaction and requires the event unit to equal the current base_unit. It rejects mismatches with HTTP 422 (supply_unit_mismatch) before stock changes. FloCafe's normal supply service can convert units, but the Koffein bridge intentionally does not use that implicit conversion: Procurement quantity is already represented in its approved base unit. Currency mismatch and unsupported currency precision are also pre-write 422 refusals, so Koffein can mark them BLOCKED rather than treating them as uncertain 409 outcomes.

The new supplies:write scope must also be added to SENSITIVE_SCOPES. It is mapped only to supplies.manage and is not preselected when a new API key is created.

The installer also registers `supply.integration_movement_posted` in FloCafe's typed inventory audit-action registry (`shared/audit.ts`). This is required for `recordAudit()` to compile and for the action to remain part of the first-party audit taxonomy.
