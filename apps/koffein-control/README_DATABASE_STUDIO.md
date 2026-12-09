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
