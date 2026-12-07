# FloCafe integration API route changes

These are the small route/OpenAPI changes that install the v141 service. Apply them to the pinned FloCafe source tree together with `migration-v141.sql` and `atomic-supply-postings.ts`.

## 1. Add a least-privilege scope

In `shared/integrations.ts`:

```ts
// INTEGRATION_SCOPES
  'supplies:write',

// SENSITIVE_SCOPES — never preselect supply-ledger write access
export const SENSITIVE_SCOPES = ['payments:record', 'supplies:write'] as const;

// SCOPE_PERMISSIONS
  'supplies:write': 'supplies.manage',
```

Do not map it to `inventory.manage`. The existing manual Supplies routes require `supplies.manage`; the integration key must be accountable to a staff user who currently retains this permission.

## 2. Advertise the atomic contract in OpenAPI

In `main/services/integrations/openapi.ts`, add optional metadata to `ApiRoute`:

```ts
idempotencyMode?: 'transactional-ledger-v1';
durableLedgerReference?: 'integration_supply_posting';
```

In `operation(route)`, include:

```ts
...(route.idempotencyMode ? { 'x-idempotency-mode': route.idempotencyMode } : {}),
...(route.durableLedgerReference
  ? { 'x-durable-ledger-reference': route.durableLedgerReference }
  : {}),
```

The resulting operation path is `/supplies/{id}/movements` under the OpenAPI server `/api/integrations/v1`. Koffein checks the relative path and both extension fields before it will send a POST.

## 3. Add the atomic-writer route type

In `main/routes/integration-api.ts`, import `postSupplyMovement` from `../services/integrations/supply-postings`.

Use a synchronous writer type for the special transactional route:

```ts
type AtomicReply = { status: number; body: unknown; replayed: boolean };
type AtomicWriter = (context: WriteContext, req: ApiRequest) => AtomicReply;
type Route = ApiRoute & (
  | { method: 'get'; read: Reader }
  | { write: Writer; created?: boolean; atomic?: false }
  | { write: AtomicWriter; created?: boolean; atomic: true }
);
```

Register this route in `INTEGRATION_ROUTES`:

```ts
{
  method: 'post',
  path: '/supplies/:id/movements',
  scope: 'supplies:write',
  summary: 'Record an idempotent external supply receipt or supplier return',
  created: true,
  atomic: true,
  idempotencyMode: 'transactional-ledger-v1',
  durableLedgerReference: 'integration_supply_posting',
  body: {
    movement_type: { type: 'string', enum: ['receive', 'adjustment'] },
    quantity: number,
    unit: text,
    currency: { type: 'string', minLength: 3, maxLength: 3 },
    total_cost_minor: { type: 'integer', minimum: 0 },
    credit_total_minor: { type: 'integer', minimum: 0 },
  },
  required: ['movement_type', 'quantity', 'unit', 'currency'],
  write: (context, req) => postSupplyMovement(context, id(req), req.body),
},
```

The service further enforces: positive quantity + total cost for `receive`; negative quantity + credit amount for supplier-return `adjustment`; and exact tenant-currency equality. No count, waste, payment or product-inventory operation is exposed.

## 4. Bypass only the generic idempotency wrapper for this route

Keep the existing authentication, refreshed scope check, per-external-system `inTurn()` queue and required `Idempotency-Key` validation.

Inside the callback passed to `inTurn()`, after constructing `context`, branch before the generic `runIdempotent()` call:

```ts
if (route.atomic) {
  // This call is synchronous. Its own withTxn() includes the durable claim,
  // supply_movements row, audit entry and exact response JSON.
  return Promise.resolve(route.write(context, request));
}
return runIdempotent(
  key.id,
  idempotencyKey,
  requestFingerprint(req.method, req.path, req.body),
  async () => ({
    status: route.created ? 201 : 200,
    body: await route.write(context, request),
  }),
);
```

The outer response code already sets `Idempotent-Replayed: true` when `reply.replayed` is true and serializes `reply.status`/`reply.body`. The atomic writer must not return a Promise: never await an operation from inside its synchronous SQLite transaction.

## 5. Register schema migration v141

Add the SQL in `migration-v141.sql` as migration `version: 141` after v140. The migration is additive: it creates a durable external posting ledger and a partial unique index on the Koffein-owned movement reference pair. Do not use the one-day cleanup job for this table.

## 6. Acceptance tests required before merging the upstream extension

- First receipt creates one movement and one durable idempotency row.
- Same key + same payload replays the exact response and does not change stock.
- Same key + different payload returns 409 and does not change stock.
- Same external_system + same key across two API keys replays the original movement (credential rotation).
- Concurrent identical requests create one movement.
- A validation error rolls the transaction back so no incomplete claim or movement remains.
- A simulated response loss after commit can be retried after the generic 24-hour cache horizon and still replays the same movement.
- Supplier return is stored as a negative `adjustment`; the credit amount is auditable but does not increase/decrease unit cost.
- Wrong tenant currency is rejected before inventory changes.
- Built-in Demo mode and missing `supplies:write` scope continue to refuse writes.

No scope is pre-granted to existing API keys. Owners must explicitly issue a key with `supplies:write`; the key issuer must have `supplies.manage`.

## Mandatory correctness guards

### Replay before mutable environment checks

Inside the same SQLite transaction, claim the (external_system, idempotency_key) key and inspect any existing row first. When the key exists with the same request hash, return its exact stored response immediately. Do not re-check current tenant currency or current supply metadata for a committed replay. When the key exists with a different hash, return an idempotency conflict.

Only a newly claimed event proceeds to current business validation. A failed validation must throw inside the transaction so the claim rolls back with no stock movement and no permanent posting row.

### Exact base-unit invariant

For a new event, load the target with getSupply(db, supplyId) and require the requested unit to equal supply.base_unit (case-normalized) before calling recordSupplyMovement. Return HTTP 422 with code supply_unit_mismatch when the units differ. Do not rely on FloCafe's generic automatic unit conversion for a procurement posting: Koffein quantities are already expressed in the event's approved base unit, so implicit conversion could make the ledger delta differ from the event delta.

Currency mismatch and unsupported currency precision are also definite pre-write refusals and should use HTTP 422, not 409. Koffein treats 409 as potentially ambiguous because it can represent an idempotency conflict.

### Sensitive-scope default

The new supplies:write scope must be part of SENSITIVE_SCOPES, so API-key creation never preselects it. Existing keys receive no new permission automatically.

## Audit action registry

Add the dedicated action id to the inventory section of shared/audit.ts:

`'supply.integration_movement_posted': action('inventory', 'notable'),`

The action id is part of the typed AuditActionId union. Do not call recordAudit with an unregistered string; the TypeScript build will reject it.
