# Koffein Café OS — modelo de dominio y contratos de API

**Estado:** contrato propuesto; todavía no implementado.  
**Versión de API objetivo:** `/api/v1`.  
**Objetivo:** mantener consistencia entre menú, POS, servicio, producción, inventario, pagos y reportes.

## 1. Convenciones

- IDs internos: UUID/ULID opacos; no usar IDs de WooCommerce como identidad primaria.
- Fechas: timestamps UTC en almacenamiento; presentar en zona `America/Mexico_City`.
- Dinero: integer minor units + ISO 4217; no usar float. Ejemplo: MXN $125.50 = 12550 centavos.
- Cantidades: decimal de precisión definida + unidad base. No convertir gramos, mililitros y piezas sin regla versionada.
- Estado: enumeración explícita, transiciones validadas en servidor.
- Auditoría: `created_at`, `updated_at`, `created_by`, `updated_by`; transacciones financieras/inventario usan ledger y no se sobrescriben.
- Versiones: `version` optimista para recursos editables.
- Tenant/sucursal: `organization_id` y `location_id` obligatorios desde el inicio, aun cuando el primer despliegue solo use uno.
- Borrado: soft delete para catálogos; no borrar pedidos, pagos, caja o movimientos de inventario.

## 2. Entidades principales

| Dominio | Entidad | Campos esenciales |
|---|---|---|
| Organización | Organization | id, name, timezone, currency, status |
| Sucursal | Location | id, organization_id, name, address, timezone, status |
| Usuario | User | id, email/username, display_name, status |
| Acceso | Role / Permission / UserRole | role, permission, scope, granted_by |
| Catálogo | Product | id, sku, name, description, category_id, status, tax_category |
| Variante | ProductVariant | id, product_id, option_values, sku, status |
| Modificador | ModifierGroup / ModifierOption | cardinality, price_delta, availability |
| Oferta | PriceList / Price | product_variant_id, amount_minor, currency, valid_from/to |
| Disponibilidad | AvailabilityRule | scope, channel, schedule, pause_state, reason |
| Pedido | Order | id, public_number, source, status, location_id, totals, idempotency_key |
| Línea | OrderLine | product_id, variant_id, qty, price_snapshot, tax_snapshot |
| Pago | Payment / Refund | provider, provider_ref, amount, status, idempotency_key |
| Caja | CashSession / CashMovement | opening_float, movement_type, amount, reason, closed_at |
| Mesa | Table / TableSession / Account | table_code, session_status, opened_by |
| Producción | Station / ProductionTicket / TicketLine | station_id, order_line_id, status, timestamps |
| Inventario | StockItem / StockLocation / StockMovement | item_id, qty_delta, unit, movement_type, source_ref |
| Receta | Recipe / RecipeVersion / RecipeIngredient | product_variant_id, version, yield, item_id, qty |
| Compra | Supplier / PurchaseOrder / Receipt | supplier_id, status, expected_at, received_qty |
| Cliente | Customer / ConsentRecord | contact_hash/reference, channel, purpose, status, timestamp |
| Auditoría | AuditEvent | actor, action, entity, before/after summary, reason |
| Outbox | OutboxEvent | event_id, aggregate_id, type, payload, published_at |

No todos los campos personales deben capturarse. Identidad de cliente solo se incorpora cuando haya finalidad, consentimiento/base legítima, política de retención y proceso de acceso/borrado definidos.

## 3. Contratos por dominio

### Catalog
- Define identidad interna del producto y estructura de variantes/modificadores.
- Contenido editorial tiene ciclo `draft → review → approved → published → retired`.
- Producto vendible exige SKU/mapeo, precio vigente, impuesto configurado y elegibilidad de canal.

### Pricing & Availability
- Una oferta tiene moneda, vigencia, canal, sucursal y regla de impuesto explícita.
- Cambios de precio crean nueva vigencia y quedan auditados.
- El frontend nunca manda el total final como autoridad.
- Disponibilidad combina estado de catálogo, horario, pausas y fuente de stock. Si alguna condición es desconocida, se usa la política segura definida por el negocio.

### Orders
- Orden inmutable como registro de venta; cambios tardíos son eventos/ajustes.
- Snapshot de nombre, SKU, variante, precio, impuesto y modificadores al confirmar pedido.
- Validar de nuevo precio y disponibilidad en el servidor al aceptar.
- Una orden crea tickets de producción de forma idempotente.

### Payments
- La transacción local mantiene provider, referencia externa, estado y monto.
- Los números de tarjeta/CVV no pasan por la API Koffein ni se almacenan.
- Los webhooks se validan por firma y se deduplican por ID externo.
- Reembolso siempre referencia transacción y actor autorizado.

### Cash
- Movimientos append-only: apertura, venta efectivo, retiro, gasto aprobado, reembolso, cierre y ajuste.
- Totales por método de pago separados.
- Diferencia de caja se registra; no se altera el movimiento que la originó.

### Inventory & Recipes
- Ledger append-only con `qty_delta`, unidad, source_type, source_id, event_id y actor.
- Un movimiento de consumo se deduplica por `event_id + order_line_id + recipe_version_id`.
- Movimientos de compra/recepción, consumo, merma, devolución y conteo son tipos distintos.
- Receta versionada y aprobada; pedidos históricos conservan su snapshot.
- Unidad base y conversiones requieren precisión y factor explícitos.

### Procurement
- PO y recepción son conceptos diferentes.
- Se puede recibir parcialmente; la entrada de stock proviene de recepción aceptada.
- Diferencia de precio/cantidad debe permanecer visible.
- La compra requiere autorización por umbral/rol.

## 4. API HTTP propuesta

API JSON bajo `/api/v1`; nombres finales se congelan al crear OpenAPI.

| Método | Ruta propuesta | Uso |
|---|---|---|
| GET | /catalog/products | Catálogo filtrado por sucursal/canal |
| GET | /catalog/products/{id} | Detalle, variantes y modificadores |
| GET | /offers | Precio vigente y condiciones |
| GET | /availability | Estado de venta |
| POST | /orders | Crear pedido con idempotencia |
| GET | /orders/{id} | Estado autorizado del pedido |
| POST | /orders/{id}/accept | Aceptar/validar pedido |
| POST | /orders/{id}/cancel | Cancelar según política |
| POST | /payments/intents | Crear intento mediante proveedor |
| POST | /payments/webhooks/{provider} | Webhook firmado del proveedor |
| GET/POST | /cash-sessions | Abrir y consultar caja |
| POST | /cash-sessions/{id}/movements | Registrar movimiento |
| POST | /cash-sessions/{id}/close | Cerrar con conteo y diferencias |
| GET | /production/tickets | Cola por estación |
| POST | /production/tickets/{id}/transitions | Cambiar estado permitido |
| GET | /inventory/items | Artículos y saldo calculado |
| POST | /inventory/counts | Crear conteo |
| POST | /inventory/movements | Ajuste/merma/recepción autorizado |
| GET/POST | /purchase-orders | Consultar/crear PO |
| POST | /purchase-orders/{id}/receipts | Registrar recepción |
| GET | /reports/daily-summary | Resumen calculado |
| GET | /audit/events | Consulta auditada por permiso |

La API de webhooks debe ser independiente del navegador y validar firma, antigüedad, replay y deduplicación. Las operaciones sensibles requieren autenticación de staff y autorización por sucursal.

## 5. Ejemplo de creación de pedido

```json
{
  "location_id": "loc_01HX...",
  "source": "qr_table",
  "table_session_id": "tblsess_01HX...",
  "idempotency_key": "client-generated-unique-key",
  "lines": [
    {
      "product_id": "prd_01HX...",
      "variant_id": "var_01HX...",
      "quantity": 2,
      "modifier_option_ids": [],
      "notes": ""
    }
  ]
}
```

Respuesta de diseño:

```json
{
  "order_id": "ord_01HX...",
  "public_number": "K-1042",
  "status": "placed",
  "payment_status": "pending",
  "currency": "MXN",
  "total_minor": 12500,
  "created_at": "2026-12-07T18:00:00Z"
}
```

Los identificadores y montos del ejemplo son demostrativos. El servidor calcula `total_minor` a partir de precios vigentes y snapshots; rechaza IDs, cantidades, impuestos o modificadores inválidos.

## 6. Eventos de dominio

Formato común: `event_id`, `event_type`, `occurred_at`, `organization_id`, `location_id`, `aggregate_id`, `aggregate_version`, `actor_id`, `correlation_id`, `payload`.

Eventos iniciales:

- `catalog.product_published`
- `pricing.offer_changed`
- `availability.paused` / `availability.resumed`
- `order.placed` / `order.accepted` / `order.cancelled` / `order.fulfilled`
- `payment.captured` / `payment.failed` / `payment.refunded`
- `production.ticket_created` / `production.ticket_started` / `production.ticket_ready` / `production.ticket_blocked`
- `inventory.movement_recorded` / `inventory.count_variance_detected`
- `procurement.order_approved` / `procurement.receipt_accepted`
- `cash.session_opened` / `cash.session_closed` / `cash.variance_recorded`

Eventos publicados desde el backend salen mediante transactional outbox. Los consumidores guardan `event_id` procesados y hacen operaciones idempotentes. No diseñar “exactly once” como promesa de transporte: diseñar al menos una entrega + consumidores idempotentes.

## 7. Consistencia e invariantes

1. Una línea de pedido conserva snapshot de producto, SKU, variante, cantidad, precio y tasa de impuesto al confirmar.
2. Un pedido no se puede cobrar con un total recalculado desde el cliente.
3. Un pago capturado no prueba que el pedido esté preparado o entregado.
4. Un pedido no se confirma como pagado sin confirmación del proveedor/terminal.
5. Un movimiento de inventario nunca se ejecuta dos veces para el mismo evento de consumo.
6. Un ajuste de inventario exige unidad, motivo, actor y permiso.
7. Un cierre de caja es inmutable; correcciones se registran como nuevos movimientos.
8. Un usuario solo accede a sucursales y acciones autorizadas.
9. Los reportes separan venta bruta, descuentos, impuestos, reembolsos, neto, costos y gastos.
10. Datos no aprobados o de simulación no entran a transacciones de clientes.

## 8. Integraciones

| Integración | Contrato | Regla |
|---|---|---|
| WooCommerce (piloto) | Adapter de catálogo/oferta/cart/checkout | Su Store API es autoridad de compra mientras siga activo; no sincronizar precios por dos vías |
| Terminal/pasarela | Payment provider adapter | Tokenización y webhooks firmados; nunca almacenar tarjeta |
| WhatsApp/email | Notification adapter | Enviar solo con finalidad/consentimiento y proveedor aprobado |
| Analítica | Event export | Solo datos permitidos; consentimiento y minimización |
| Contabilidad/facturación | Export/API adapter futuro | No afirmar integración fiscal hasta validarla |
| Proveedores | Manual/CSV al inicio | No publicar marketplace ni compras automáticas |

## 9. Seguridad y privacidad

- Sesiones staff con expiración, MFA para gerencia si la plataforma lo soporta y revocación.
- RBAC por organización, sucursal, estación y acción.
- Rate limiting en endpoints públicos; validación y sanitización de inputs.
- CSRF/origin protection según tipo de sesión; CORS restringido si el frontend está separado.
- Secrets solo en vault/environment protegido; rotación y separación staging/producción.
- Cifrado en tránsito; cifrado administrado en reposo donde aplique.
- Logs sin contraseñas, tokens, datos de tarjeta o contenido privado innecesario.
- Consent records separados de preferencias de marketing.
- Retención, exportación y borrado de datos personales documentados.
- Backups cifrados y prueba periódica de restauración.
- Auditoría para cambios de precio, receta, inventario, reembolso, usuario y permisos.

## 10. Persistencia y despliegue

Base relacional propuesta: PostgreSQL. Transacciones para crear pedido + outbox; restricciones únicas para idempotencia y eventos procesados; índices por location/status/created_at para consultas operativas.

Estructura de despliegue inicial: frontend canales → API modular → PostgreSQL + worker; archivos estáticos/3D en almacenamiento/CDN. Mantener entornos dev, staging y prod separados. La topología exacta y proveedor quedan sujetos a presupuesto, privacidad, latencia y competencias técnicas del operador.

No incorporar Redis, Kafka, warehouse o microservicios hasta que una medida de operación justifique complejidad adicional.
