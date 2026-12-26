# NODALTRA PostgreSQL command ledger

This package contains the server-side command receipt/event/outbox transaction, the server-priced order vertical slice, device registry operations and a signed catalog snapshot adapter.

## Device registry

Use `registerDevice(pool, { tenantId, locationId, deviceId })` and `revokeDevice(...)` only after resolving the authenticated administrator's authorized scope. Never accept tenant or location identifiers from the device request. Revoked identifiers cannot be reactivated; issue a fresh device ID after re-enrollment. The command ledger checks active status on every command.

## Catalog synchronization

`applyCatalogSnapshot` is an integration adapter, not a public browser endpoint. The caller must resolve tenant/location from trusted server-side integration configuration and provide a secret of at least 32 bytes. Signature format is HMAC-SHA256 over `timestamp.rawBody`, with a five-minute clock window. Catalog versions must increase monotonically; use sortable version identifiers (for example padded sequence numbers or ISO timestamps). Payload tenant/location fields are ignored; item IDs, names, integer minor-unit prices, currencies and status are validated. Each snapshot is applied in one transaction. This package does not connect to WooCommerce or store credentials; a deployment-specific adapter must fetch the authoritative WooCommerce catalog and sign/forward the snapshot.

## Migrations

Apply migrations with the checksum-tracked runner; it acquires a PostgreSQL advisory lock, applies each SQL file transactionally and refuses checksum drift. Create a dedicated runtime role first, with `NOSUPERUSER NOBYPASSRLS`, then run `NODALTRA_MIGRATION_DATABASE_URL=... NODALTRA_APP_DB_ROLE=nodaltra_app npm run migrate` from this package. The runner grants privileges by table class: SELECT only on official agro reference tables, SELECT and INSERT on append-only event tables, and SELECT/INSERT/UPDATE on mutable business tables; it never grants DELETE, and migration metadata remains read-only to the runtime role. Required sequence usage is granted separately. Set `DATABASE_URL` in Control to the runtime role's connection string, not the migration owner's URL. The runtime verifies all 33 migration checksums (migrations 001–033) before opening command routes. The runtime must use transaction-local `app.tenant_id` and `app.location_id` settings. The CI integration test starts PostgreSQL 16, applies all migrations, creates a `NOSUPERUSER NOBYPASSRLS` role, verifies RLS/FORCE RLS across protected tables, tests tenant and location isolation, and confirms domain-event UPDATE/DELETE are rejected by the append-only trigger. Run it locally with `NODALTRA_TEST_DATABASE_URL` set and the `pg` package available. The same PostgreSQL 16 suite exercises the migration runner and verifies that the runtime role can read migration state while remaining subject to FORCE RLS.

## Boundaries

A PostgreSQL runtime can be enabled in Control with `DATABASE_URL` and `KOFFEIN_REQUIRE_AUTH=true`; it fails closed if migrations are missing or checksums differ. The normal local-first demo remains unchanged when `DATABASE_URL` is absent. No production credentials, WooCommerce connector, payment, tax/CFDI, inventory consumption, KDS visual UI, process supervisor, monitoring or production deployment is configured. Control remains loopback-only.


## Transactional outbox publisher

`src/outbox-publisher.mjs` implements a bounded at-least-once publisher:
- Claims rows in a short transaction using `FOR UPDATE SKIP LOCKED`, tenant/location RLS scope and expiring worker leases.
- Calls a deployment-supplied `deliver(event, { idempotencyKey: eventId })` adapter outside the database transaction.
- Marks published only when the same worker still owns the lease.
- On failure, releases the lease and schedules capped exponential backoff; only a validated error code is persisted, never raw error messages or secrets.
- Each claim receives a unique fencing token, so an old invocation cannot acknowledge a later reclaim even if it reuses the same worker ID. Long deliveries renew their lease while the callback is active.\n- A crashed worker's lease expires and another worker can reclaim the event.\n- Failed events use capped exponential backoff and move to a dead-letter state after the configured maximum attempts (default 12); dead-lettered events are not automatically retried.\n- `runOutboxWorker` supplies a polling lifecycle and graceful AbortSignal shutdown.\n- `getOutboxHealth` reports tenant/location-scoped pending, leased, published and dead-letter counts plus the oldest pending timestamp, without returning event payloads. It defaults to one event per batch, waits when idle, and exposes batch/error callbacks for deployment-specific metrics and logging.

Delivery is deliberately at-least-once, not exactly-once. A crash after downstream acceptance but before the database acknowledgement can redeliver the event. Every downstream adapter MUST deduplicate using the stable `eventId` idempotency key. No broker, email, webhook or external consumer is configured by default. Deployments must provide the PostgreSQL pool, a durable process supervisor, a delivery adapter, alerting for dead-lettered events and an operator workflow for controlled replay.


## Consumer inbox and duplicate-safe projections

`src/consumer-inbox.mjs` exposes `consumeEventOnce(pool, { context, consumerName, eventId, event, handle })`. It inserts a tenant/location/consumer-scoped inbox receipt and executes the consumer handler inside the same PostgreSQL transaction. A duplicate with the same canonical JSON SHA-256 hash is acknowledged without running the handler again; reuse of an eventId with different content is rejected. If the handler fails, both the receipt and its database writes roll back.

The handler receives the transaction client and must perform database-only side effects through that client. Do not make network calls, send email, or call another service from inside it: an external side effect cannot be rolled back. Use a separate outbox for any further external delivery. The inbox migration has FORCE RLS and is included in the PostgreSQL 16 integration suite.


## Kitchen display system (KDS) vertical slice

- `order.accept` is the explicit hand-off from a received order to kitchen. The `kitchen.order-accepted` inbox consumer creates one queued ticket per source order and copies immutable item-name/quantity snapshots.
- `createKitchenTicketLifecycleHandler` supports `kitchen.ticket.start` (queued → preparing), `kitchen.ticket.ready` (preparing → ready), `kitchen.ticket.serve` (ready → served), and `kitchen.ticket.cancel` (queued/preparing → cancelled). Skips, repeated transitions and client-supplied state are rejected.
- Each transition locks the ticket row and writes actor, request, previous state, next state and server timestamp to `nodaltra_kitchen_ticket_transitions` in the same command transaction. The transition ledger is append-only (UPDATE/DELETE triggers), with tenant/location RLS enabled and forced.
- Authenticated Control API: `GET /api/kitchen/tickets` (optional `?status=queued|preparing|ready|served|cancelled`) returns at most 200 scoped tickets with line snapshots. Commands use `POST /api/commands` with aggregateType `kitchen_ticket` and the ticket UUID as aggregateId.
- `runKitchenOutboxWorker` subscribes only to `order.accept` and uses the inbox projection. It requires an explicitly injected PostgreSQL pool and tenant/location scope; it is not started by Control or deployed automatically. The separate process entrypoint is `npm run kitchen:worker`; it validates the runtime role and migration checksums, claims only `order.accept`, logs event IDs/statuses without payloads, and handles SIGINT/SIGTERM gracefully. Set `DATABASE_URL`, `NODALTRA_TENANT_ID` and `NODALTRA_LOCATION_ID` in its environment.
- Topic-filtered outbox claims ensure the kitchen worker does not consume unrelated topics. Delivery remains at-least-once; the inbox makes the internal database projection duplicate-safe.

The KDS visual UI, actual PostgreSQL instance/credentials, process supervisor deployment, dead-letter alerting/replay, payment/CFDI and inventory consumption remain separate work and are not represented as live functionality.


## PostgreSQL runtime setup

1. Provision PostgreSQL 16 and create a dedicated `NOSUPERUSER NOBYPASSRLS` role for Control. Do not use the database owner or a superuser as the runtime identity.
2. Run the migration CLI with the separate owner connection: `NODALTRA_MIGRATION_DATABASE_URL` and `NODALTRA_APP_DB_ROLE`.
3. Set `DATABASE_URL` to the runtime role URL and `KOFFEIN_REQUIRE_AUTH=true` in the Control process.
4. Start Control. Startup checks migration versions and checksums; if any migration is missing or changed, it exits rather than accepting commands.
5. Keep Control bound to loopback. Do not publish the local Control UI through a public tunnel or Cloudflare Worker.

The migration CLI does not create database roles or invent credentials. A database administrator must provision the role and secrets. The migration-owner URL is used only by the migration command; never set it as Control's runtime `DATABASE_URL`.


## Dynamic business model profiles (migration 015)

- Business profile configuration is stored per tenant in `nodaltra_business_model_profiles`; each change appends an immutable snapshot to `nodaltra_business_model_profile_revisions`.
- RLS and FORCE RLS enforce tenant isolation. The API derives the tenant from an authenticated, authorized scope; clients cannot write another tenant's profile.
- The profile schema is versioned and normalized by the `@nodaltra/business-models` package. Arbitrary DDL and per-customer table creation are intentionally not supported.
- The runtime role can read/write the current profile and insert revision history, but cannot update or delete historical revisions.
