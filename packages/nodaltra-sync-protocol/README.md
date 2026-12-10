# NODALTRA Sync Protocol

Transport-neutral, versioned envelope for commands created by a client while offline.

## Purpose

This package defines the shape and client-side structural validation of a command request. It is deliberately independent of RxDB, IndexedDB, SQLite, HTTP, Fastify and PostgreSQL so that NODALTRA can evaluate and replace transport/storage technology without changing domain semantics.

## Command envelope

A command carries:
- `schemaVersion`: protocol version.
- `requestId`: UUID used by the server as an idempotency key within the authenticated tenant/device scope.
- `deviceId`: untrusted device claim; the server must verify that the device is registered and active.
- `aggregateType` and `aggregateId`: target domain aggregate.
- `expectedVersion`: optimistic concurrency precondition.
- `commandType`: domain action, not a document replacement.
- `occurredAt`: client-reported UTC timestamp for diagnostics; never authoritative ordering or permission evidence.
- `clientSequence`: optional local sequence for diagnostics/recovery.
- `payload`: JSON command data.

## Deliberately excluded

The envelope rejects `tenantId`, `branchId`, `actorId`, `userId` and client-supplied permissions. The server derives tenant, location, actor and authorization from the authenticated session and registered device. A client cannot grant itself a scope by adding fields to a request.

## Server acceptance contract (not implemented by this package)

1. Authenticate session; verify active device and current tenant/location membership.
2. Derive actor, tenant and location from trusted server-side context.
3. Construct a scoped idempotency key from server-derived tenant + device + requestId.
4. Return the prior result for an already accepted request; never execute the effect twice.
5. Load the aggregate and compare `expectedVersion`.
6. Validate the domain command against current canonical state (price, recipe version, inventory, cash, permissions and state transitions).
7. Commit domain ledger/event, aggregate version, idempotency result and transactional outbox in one PostgreSQL transaction.
8. Return canonical accepted state/version or a structured rejection. Never merge stock/cash/payment quantities using last-write-wins.

## Command result

The server responds with a versioned outcome (`accepted`, `rejected` or `conflict`) defined by `schemas/command-result.schema.json` and validated by `validateCommandResult()`:
- **accepted** includes canonical aggregate identity and committed version; only this outcome confirms the command took effect.
- **rejected** includes a stable error code, safe message and retryability flag. A rejection never implies a partial effect.
- **conflict** includes the current canonical aggregate version and is retryable only after reconciling state and constructing a valid new command.

The result echoes `requestId` to match the durable outbox entry. Structural validation does not authenticate the response; transport integrity and server authentication remain mandatory.

## RxDB integration boundary

If NODALTRA adopts RxDB, use it first for local read models, cached reference data and a durable local command outbox. Do **not** connect RxDB document replication directly to authoritative order, inventory, cash, payment or procurement aggregates. RxDB's replication protocol resolves document conflicts on the client; NODALTRA's financial and stock conflicts must be decided by server-side domain validation and atomic PostgreSQL transactions. The client submits each pending command through an authenticated command endpoint and receives an accepted/rejected/conflict result. Server-confirmed read models can then be pulled into local collections.

### Storage and licensing check

RxDB's current installation guide lists the Dexie storage plugin under `rxdb/plugins/storage-dexie`, while IndexedDB, OPFS and SQLite storage plugins are listed under `rxdb-premium/plugins/*`. Before choosing RxDB, compare the open-source Dexie-backed storage against the premium storage options, their current terms, browser support, performance and operational cost. The 23k+ repository stars do not imply every storage adapter is free.

## Important limitation

`validateCommandEnvelope()` is only structural validation. It does not authenticate users, authorize a tenant, guarantee idempotency, validate a business operation, persist a command, or provide synchronization. Do not interpret a locally valid command as accepted by NODALTRA.

## Run tests

```sh
npm --prefix packages/nodaltra-sync-protocol run check
```
