# Koffein Contracts

**Estado:** paquete de contratos inicial; todavía no conectado a las tres aplicaciones.

## Propósito

Definir los identificadores y snapshots que Store, Menu y Control intercambian. No usar el nombre visible de un producto como clave de integración.

## Dominios

- Catalog: producto, variante, categoría, modificadores y disponibilidad por canal.
- Commerce: carrito/orden de tienda, variación, dirección y estado de pago provenientes de WooCommerce.
- Service: mesa, sesión, pedido, línea, ticket de cocina, estado de preparación y pago.
- Inventory: ingrediente, unidad, conversión, receta versionada, movimiento, recepción, merma y conteo.
- Procurement: proveedor, artículo de proveedor, lista de precio, orden de compra y recepción.
- Identity: sucursal, usuario, rol, permiso y auditoría.

## Reglas de contrato

- ID estable e independiente del nombre visible.
- Dinero en unidades menores enteras (centavos), moneda explícita y precio snapshot.
- Cantidad con unidad base explícita y conversión versionada.
- Fecha/hora en ISO 8601 UTC; interfaz presenta la zona local del negocio.
- Eventos con ID, tipo, versión de esquema, actor, sucursal, occurred_at e idempotency_key.
- Los estados se enumeran; no enviar textos libres que cambien por idioma.
- Las especificaciones no confirmadas son explícitamente unknown/pending, nunca false o true por inferencia.

## Esquemas previstos

- catalog-product.schema.json
- service-order.schema.json
- stock-movement.schema.json

Antes de usarlos en runtime hay que agregar validadores, pruebas de compatibilidad y versionado. Ninguna app debe implementar su propio significado para precio, pedido, consumo o pago.
