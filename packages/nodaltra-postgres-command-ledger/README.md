# NODALTRA PostgreSQL command ledger

This package contains the server-side command receipt/event/outbox transaction, the server-priced order vertical slice, device registry operations and a signed catalog snapshot adapter.

## Device registry

Use `registerDevice(pool, { tenantId, locationId, deviceId })` and `revokeDevice(...)` only after resolving the authenticated administrator's authorized scope. Never accept tenant or location identifiers from the device request. Revoked identifiers cannot be reactivated; issue a fresh device ID after re-enrollment. The command ledger checks active status on every command.

## Catalog synchronization

`applyCatalogSnapshot` is an integration adapter, not a public browser endpoint. The caller must resolve tenant/location from trusted server-side integration configuration and provide a secret of at least 32 bytes. Signature format is HMAC-SHA256 over `timestamp.rawBody`, with a five-minute clock window. Catalog versions must increase monotonically; use sortable version identifiers (for example padded sequence numbers or ISO timestamps). Payload tenant/location fields are ignored; item IDs, names, integer minor-unit prices, currencies and status are validated. Each snapshot is applied in one transaction. This package does not connect to WooCommerce or store credentials; a deployment-specific adapter must fetch the authoritative WooCommerce catalog and sign/forward the snapshot.

## Migrations

Apply migrations in numeric order: `001_command_ledger.sql`, `002_order_vertical_slice.sql`, `003_device_registry_catalog_sync.sql`, `004_outbox_delivery.sql`, `005_outbox_fencing_and_dead_letter.sql`, `006_consumer_inbox.sql`. Run with a non-superuser application role and verify RLS policies. The runtime must use transaction-local `app.tenant_id` and `app.location_id` settings. The CI integration test starts PostgreSQL 16, applies all migrations, creates a `NOSUPERUSER NOBYPASSRLS` role, verifies RLS/FORCE RLS across protected tables, tests tenant and location isolation, and confirms domain-event UPDATE/DELETE are rejected by the append-only trigger. Run it locally with `NODALTRA_TEST_DATABASE_URL` set and the `pg` package available.

## Boundaries

No production PostgreSQL pool, WooCommerce credentials, payment, tax/CFDI, inventory consumption, kitchen workflow, delivery transport or deployed outbox worker is configured. Control remains loopback-only. Tests are contract/unit tests unless a separately provisioned PostgreSQL integration suite is added.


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
