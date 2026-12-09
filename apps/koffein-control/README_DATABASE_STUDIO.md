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

## Esquema relacional de dominio · adaptación MVP

La selección de patrones de dominio toma como referencia comparativa sistemas de restaurante consolidados (especialmente el desglose de inventario, recetas, lotes, compras, órdenes y caja de OrderRestro/URY), pero **no copia código ni importa sus frameworks**. El modelo SQL de Koffein es una implementación propia sobre SQLite.

Cada guardado aceptado del workspace mantiene el snapshot de compatibilidad y proyecta, dentro de la misma transacción SQLite, las colecciones actuales a tablas relacionales. Los snapshots preexistentes se proyectan automáticamente en su primera lectura después de actualizar Control, sin cambiar su versión ni reconstruir eventos históricos:

- Catálogo: `menu_categories`, `menu_items`.
- Costeo: `ingredients`, `recipes`, `recipe_versions`, `recipe_components`.
- Abastecimiento: `suppliers`, `purchase_orders`, `purchase_order_lines`.
- Servicio: `orders`, `order_lines`, `payments` (los cobros actuales quedan marcados como simulados).
- Control de existencias: `stock_movements`, `waste_records`.
- Caja y trazabilidad: `cash_shifts`, `cash_movements`, `audit_logs`.

La proyección es idempotente: movimientos, mermas, pagos y auditoría no se duplican al guardar de nuevo el mismo workspace. Las recetas conservan versiones históricas; cada nueva línea de pedido captura la versión de receta usada. Si esa versión ya no está disponible, el consumo de inventario se bloquea en vez de usar una receta distinta. Un cambio de composición sin incrementar la versión rechaza y revierte todo el guardado. Los registros demo conservan su marca de procedencia.

**Delimitaciones deliberadas del MVP:** una sucursal por instalación local; unidades base sin motor de conversiones; una línea por orden de compra en la interfaz actual aunque el esquema admite varias; sin lotes/caducidad ni recepciones históricas completas porque el workspace actual no conserva esos datos; sin CFDI/SAT, pasarela de pago, usuarios autenticados o sincronización multi-dispositivo. No se inventan datos para rellenar esos módulos.

El snapshot sigue siendo la fuente de escritura de la UI durante esta fase. Las tablas normalizadas ya se generan y validan como proyección transaccional; la migración de la interfaz a consultas relacionales se hará por módulos, después de pruebas de equivalencia, sin eliminar todavía el formato de compatibilidad.
