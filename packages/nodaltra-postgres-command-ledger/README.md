# PostgreSQL command ledger

First server-side persistence boundary for NODALTRA. It uses an injected pg-compatible pool and passes the same transaction client to the domain handler.

- migrations/001_command_ledger.sql: device registry, aggregate versions, durable idempotency receipts, append-only domain events, transactional outbox and tenant/location RLS.
- src/command-ledger.mjs: device verification, canonical request hashing, duplicate replay, optimistic concurrency, atomic commit and rollback.
- migrations/002_order_vertical_slice.sql and src/order-submit.mjs: catalog-backed order creation with immutable line snapshots and initial `received` status.

The API must validate the envelope, authenticate the HttpOnly session, resolve current membership and permissions, then pass trusted tenantId/locationId/userId as context. Never derive scope or actor from the command payload. Device registration is an authenticated administrative task and is not exposed here.

The applyDomainCommand handler must enforce command-specific permissions and business invariants, perform canonical domain writes using the supplied transaction client, and throw on invalid transitions. Never open a second connection inside that handler.

Target PostgreSQL 16+. Apply migrations through a controlled deployment job, not application startup. Use a non-superuser role that does not own tables and cannot bypass RLS. Set transaction-local tenant/location/actor settings on every transaction. RLS is defense in depth, not authorization.

Outbox publishing, domain-specific handlers, production API routing, SQLite migration, multi-device browser sync and live financial/inventory enablement are intentionally not included. The Control server remains loopback-only.


## First order command

The `order.submit` handler accepts only product IDs and integer quantities. It reads active catalog rows inside the same transaction, computes prices server-side, stores a catalog snapshot, and creates order lines. Client-provided price fields are ignored. The catalog must be populated by a trusted synchronization process before the command can succeed. The handler does not capture payment, decrement stock, create kitchen tickets, or advance delivery status.
