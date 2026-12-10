# NODALTRA PostgreSQL command ledger

This package contains the server-side command receipt/event/outbox transaction, the server-priced order vertical slice, device registry operations and a signed catalog snapshot adapter.

## Device registry

Use `registerDevice(pool, { tenantId, locationId, deviceId })` and `revokeDevice(...)` only after resolving the authenticated administrator's authorized scope. Never accept tenant or location identifiers from the device request. Revoked identifiers cannot be reactivated; issue a fresh device ID after re-enrollment. The command ledger checks active status on every command.

## Catalog synchronization

`applyCatalogSnapshot` is an integration adapter, not a public browser endpoint. The caller must resolve tenant/location from trusted server-side integration configuration and provide a secret of at least 32 bytes. Signature format is HMAC-SHA256 over `timestamp.rawBody`, with a five-minute clock window. Catalog versions must increase monotonically; use sortable version identifiers (for example padded sequence numbers or ISO timestamps). Payload tenant/location fields are ignored; item IDs, names, integer minor-unit prices, currencies and status are validated. Each snapshot is applied in one transaction. This package does not connect to WooCommerce or store credentials; a deployment-specific adapter must fetch the authoritative WooCommerce catalog and sign/forward the snapshot.

## Migrations

Apply migrations in numeric order: `001_command_ledger.sql`, `002_order_vertical_slice.sql`, `003_device_registry_catalog_sync.sql`, `004_outbox_delivery.sql`. Run with a non-superuser application role and verify RLS policies. The runtime must use transaction-local `app.tenant_id` and `app.location_id` settings. The CI integration test starts PostgreSQL 16, applies all migrations, creates a `NOSUPERUSER NOBYPASSRLS` role, verifies RLS/FORCE RLS across protected tables, tests tenant and location isolation, and confirms domain-event UPDATE/DELETE are rejected by the append-only trigger. Run it locally with `NODALTRA_TEST_DATABASE_URL` set and the `pg` package available.

## Boundaries

No production PostgreSQL pool, WooCommerce credentials, payment, tax/CFDI, inventory consumption, kitchen workflow, delivery or outbox publisher is configured by this package. Control remains loopback-only. Tests are contract/unit tests unless a separately provisioned PostgreSQL integration suite is added.


## Transactional outbox publisher

`src/outbox-publisher.mjs` implements a bounded at-least-once publisher:
- Claims rows in a short transaction using `FOR UPDATE SKIP LOCKED`, tenant/location RLS scope and expiring worker leases.
- Calls a deployment-supplied `deliver(event, { idempotencyKey: eventId })` adapter outside the database transaction.
- Marks published only when the same worker still owns the lease.
- On failure, releases the lease and schedules capped exponential backoff; only a validated error code is persisted, never raw error messages or secrets.
- A crashed worker's lease expires and another worker can reclaim the event.

Delivery is deliberately at-least-once, not exactly-once. A crash after downstream acceptance but before the database acknowledgement can redeliver the event. Every downstream adapter MUST deduplicate using the stable `eventId` idempotency key. No broker, email, webhook or external consumer is configured by default.
