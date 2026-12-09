# Koffein Control — AI Database Studio

Database Studio is a local schema-evolution workflow for SQLite. It introspects the live schema, sends only schema metadata plus the user's requested goal to a configured AI-compatible endpoint, validates the returned structured plan, and stores it as a pending proposal. Nothing is applied until a human explicitly chooses **Aplicar migración**.

## Configure the AI provider

Set these environment variables before starting the local server:

- `KOFFEIN_AI_ENDPOINT`: full HTTPS endpoint for an OpenAI-compatible chat-completions API.
- `KOFFEIN_AI_API_KEY`: secret API key. Never commit it or expose it to browser code.
- `KOFFEIN_AI_MODEL`: model identifier supported by the endpoint.

If these are absent, schema inspection remains available and proposal generation returns `AI_NOT_CONFIGURED`. SQLite is still usable without AI.

## Safety contract

The AI can return only declarative `create_table`, `add_column`, and `create_index` operations. The server generates SQL itself. SQL strings, DROP, DELETE, UPDATE, triggers, views, foreign-key rewrites, system-table edits and arbitrary operations are rejected. Column types are restricted to TEXT, INTEGER, REAL and BLOB. Every accepted proposal is stored with status pending; application is a separate explicit POST. Migrations execute inside one SQLite transaction and are recorded in `schema_migrations` and `schema_audit`.

Before applying a migration, make a database backup. This initial release does not yet provide automatic rollback of already-applied DDL, semantic validation of business rules, tenant-aware migration orchestration, or cloud synchronization. It is an engineering assistant, not an autonomous production DBA.

## Business-to-Database Intelligence

The operational workspace remains a versioned JSON snapshot. Every accepted snapshot save now derives a metadata-only domain event ledger in `domain_events`.

- Typed events cover service/orders, catalog, inventory, purchasing, recipes and cash.
- Snapshot persistence and derived event inserts share one SQLite transaction.
- Event rows store a hashed entity reference, domain/type, workspace version, timestamp and demo flag; they do not copy order totals, product names, customer details or other business payloads.
- Re-saving an unchanged entity emits no event. Changed entities emit typed update events; payment, ticket and purchase-order transitions receive explicit event types.
- `GET /api/database/intelligence` returns per-domain event coverage, aggregate counts, persistence mode and explicit findings.
- AI database audits receive this coverage context and must distinguish demo activity from real operations.

A domain marked **no activity** is not automatically a schema defect. The current persistence model is explicitly reported as snapshot-backed; converting it into normalized domain tables remains a separately justified migration, not an automatic assumption.
