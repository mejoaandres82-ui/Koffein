# NODALTRA — Red económica multiempresa

## Alcance implementado en el runtime

La red económica conecta operaciones locales de cada organización con comercio entre organizaciones. Los registros privados se aíslan por tenant y sucursal; las órdenes B2B exponen únicamente el snapshot transaccional a comprador y vendedor.

### Compras y proveedores
- Directorio privado por sucursal de proveedores, datos fiscales/contacto y estado de verificación.
- Catálogo de artículos del proveedor con unidad de compra, conversión a unidad de inventario, precio, moneda, mínimo y plazo.
- Órdenes de compra con idempotencia, snapshot de precio, envío, aprobación, emisión y cancelación.
- Recepciones parciales con cantidades aceptadas/rechazadas y trazabilidad de recepción.
- Si una línea está vinculada a un ingrediente existente, la recepción aceptada crea el movimiento de inventario y actualiza costo promedio en la misma transacción.

### Transportistas y logística
- Registro de transportistas propios o terceros.
- Rutas planificadas con paradas secuenciadas y snapshots de dirección.
- Despacho, estados de parada y eventos de envío append-only.
- Los envíos pueden asociarse a una orden de compra, orden B2B o una operación manual.

### Pagos y conciliación
- Libro operativo de cuentas por pagar/cobrar con método, moneda, referencia externa, idempotencia y transiciones de estado.
- Lotes de conciliación con diferencias, pendientes y coincidencias exactas.
- La plataforma registra y concilia movimientos; no mueve dinero ni suplanta una pasarela, banco o adquirente.

### Marketplace B2B
- Publicación voluntaria de artículos con precio, unidad, mínimo, disponibilidad declarada y región.
- Búsqueda pública solo de listados publicados y activos.
- Orden B2B entre tenants distintos con snapshot de producto/precio, aceptación/rechazo del vendedor, cancelación limitada del comprador y ciclo de cumplimiento.
- RLS permite leer la orden a ambos participantes, pero no entrega al comprador acceso a proveedores, inventario, miembros, finanzas ni operaciones privadas del vendedor.

## Endpoints

Todas las rutas privadas requieren sesión Supabase y cabeceras `x-nodaltra-tenant-id` / `x-nodaltra-location-id`; el servidor vuelve a comprobar RBAC y módulo habilitado.

| Dominio | Endpoints |
|---|---|
| Proveedores | `GET/POST /api/economic/suppliers`, `GET /suppliers/:supplierId/items`, `POST /suppliers/:supplierId/items` |
| Compras | `GET/POST /purchase-orders`, `GET /purchase-orders/:id`, `POST /purchase-orders/:id/{submit,approve,order,cancel,receive}` |
| Transportistas | `GET/POST /carriers` |
| Rutas | `GET/POST /routes`, `GET /routes/:id/stops`, `POST /routes/:id/stops`, `POST /routes/:id/stops/:stopId/status`, `POST /routes/:id/dispatch` |
| Envíos | `GET/POST /shipments`, `POST /shipments/:id/status` |
| Pagos | `GET/POST /payments`, `POST /payments/:id/status` |
| Conciliación | `GET/POST /reconciliations` |
| Marketplace | `GET /marketplace/listings` (público), `POST /marketplace/listings`, `POST /marketplace/listings/:id/publish`, `GET/POST /marketplace/orders`, `POST /marketplace/orders/:id/{decision,status}` |

## Límites explícitos

No se afirma que existan todavía: ejecución bancaria, procesamiento de tarjetas, dispersión, escrow, crédito comercial, facturación CFDI/PAC, contratación automática de transportistas, cálculo de rutas con tráfico/mapas, EDI, inventario de mercancía/producto terminado ni gestión aduanal. Los precios y disponibilidad de listados son snapshots declarados por el vendedor; no son una verificación automática de stock. La salida a producción requiere aplicar las migraciones 017–019 en un entorno aislado, probar dos tenants con el rol runtime real y validar backup/restore antes de tocar la base productiva compartida.
