# Koffein Contracts

**Estado:** contratos JSON Schema iniciales para Store, Menu y Control. No significan que los flujos runtime ya estén conectados.

## Dominios

- Catalog: producto, variante, categoría, modificadores y disponibilidad por canal.
- Service: mesa, sesión, pedido, línea, ticket de cocina, estado de preparación y pago.
- Inventory: ingrediente, unidad, conversión, receta versionada, movimiento, recepción, merma y conteo.
- Procurement: proveedor, artículo de proveedor, lista de precios, orden de compra y recepción.
- Identity: sucursal, usuario, rol, permiso y auditoría.

## Esquemas

| Esquema | Uso |
|---|---|
| catalog-product | Producto común y estado de verificación por canal |
| service-order | Pedido de servicio con precio snapshot e idempotencia |
| stock-movement | Ledger de inventario con actor, fuente y reversión |
| supplier | Identidad, contactos y estado de validación del proveedor |
| supplier-item | Relación proveedor–insumo, unidad de compra y conversión |
| purchase-order | Orden de compra, aprobación, líneas y recepción parcial |
| goods-receipt | Recepción aceptada/rechazada y movimiento generado |
| recipe-version | Receta versionada, rendimiento e ingredientes críticos |
| audit-event | Actor, acción, entidad, motivo y snapshots antes/después |

## Reglas

- ID estable e independiente del nombre visible.
- Dinero en unidades menores enteras (centavos), moneda explícita y precio snapshot.
- Cantidad decimal como string con unidad explícita; nunca asumir conversión implícita.
- Fecha/hora en ISO 8601; interfaz presenta zona local del negocio.
- Eventos con ID, tipo, versión de esquema, actor, sucursal, occurred_at e idempotency_key.
- Los estados se enumeran; no enviar textos libres que cambien por idioma.
- La información no confirmada debe quedar en pending/unknown, nunca inferirse.
- Una recepción parcial no puede cerrar una orden con saldo pendiente.
- El stock solo cambia al contabilizar una recepción validada; reintentos no duplican movimientos.
- Una receta publicada es inmutable: los cambios generan una nueva versión.
- Los contratos requieren validación runtime y pruebas de compatibilidad antes de conectarse a las aplicaciones.
