# Koffein → FloCafe Supply Bridge

**Plugin:** Koffein Coffee Experience 0.3.5  
**Estado de código:** implementado en rama de integración; requiere instalación y validación en staging  
**Modo:** manual, staff-only, server-to-server; deshabilitado por defecto

## Propósito y límite

Permitir que un operador autorizado registre una recepción aceptada o una devolución a proveedor en un insumo ya existente en FloCafe. El puente llama:

POST /api/integrations/v1/supplies/{id}/movements

con Authorization: Bearer, Idempotency-Key y scope supplies:write.

No convierte el menú WooCommerce en un inventario de materias primas. No crea proveedores, órdenes de compra, recetas, conversiones de unidades, cuentas por pagar, conteos ni automatizaciones de reabastecimiento. Tampoco escucha los cambios de stock de WooCommerce. El operador debe conocer el ID estable del insumo en FloCafe y su unidad base exacta.

## Configuración

En WordPress abre **WooCommerce → FloCafe Bridge**.

1. Configura el origen HTTPS de FloCafe, sin ruta adicional. HTTP plano no está permitido.
2. Pega una API key creada en FloCafe con el scope mínimo supplies:write.
3. Guarda y habilita el puente únicamente en un entorno de staging controlado.
4. La API key se cifra con AES-256-GCM usando una clave derivada del auth salt de WordPress. Si se rotan los salts o la URL del sitio, hay que volver a introducir la API key.
5. El secreto no aparece en el HTML público, no se envía en wp_localize_script y nunca se registra en logs.

## Registrar una recepción o devolución

Cada operación pide:
- ID estable del insumo FloCafe.
- Referencia única de documento (factura, remisión, nota de devolución u otro folio).
- Tipo de operación y cantidad positiva.
- Unidad base exacta (máximo 16 caracteres) y moneda ISO.
- Importe en unidades menores de la moneda. Para MXN, 12500 equivale a $125.00.

Recepción: movement_type = receive, quantity positiva, total_cost_minor obligatorio.

Devolución: movement_type = adjustment, quantity negativa, credit_total_minor obligatorio.

La referencia de documento, ID de insumo y tipo forman una clave de idempotencia determinista local (SHA-256). Repetir la misma referencia no crea otra fila ni envía un segundo movimiento. Si un mismo documento tiene varias líneas para el mismo insumo/tipo, agrega el número de línea o sufijo al folio. La referencia no se añade al body de FloCafe; queda en la outbox local y forma parte de la clave idempotente.

## Outbox y recuperación

Antes de cualquier llamada HTTP, la operación y el payload exacto se guardan en una tabla propia de WordPress. WP-Cron dispara el primer envío y los reintentos conservan la misma clave idempotente y el mismo JSON.

- 2xx: acknowledged.
- Error de transporte, HTTP 429 o 5xx: retry con backoff exponencial y la misma clave.
- HTTP 409 y demás 4xx: needs_review; no se reintenta automáticamente.
- Un proceso interrumpido puede reclamar un envío con lock vencido y repetirlo con la misma Idempotency-Key.
- La pantalla permite procesar pendientes y reintentar operaciones elegibles en estado retry. Esto también cubre instalaciones con WP-Cron desactivado.

Un estado acknowledged significa que FloCafe respondió 2xx; no sustituye la conciliación física del operador. Los créditos de devolución siguen siendo evidencia de auditoría en FloCafe, no un asiento de cuentas por pagar.

## Aceptación requerida en staging

1. Crear un insumo de prueba en FloCafe con unidad base conocida y saldo inicial documentado.
2. Habilitar el puente con URL HTTPS y una API key de staging supplies:write.
3. Recibir una cantidad de prueba; verificar un solo movimiento y el saldo esperado en FloCafe.
4. Reenviar la misma referencia; verificar que no aparece un segundo movimiento.
5. Confirmar el conflicto de idempotencia con payload distinto y cero mutación adicional.
6. Registrar una devolución válida; conciliar el saldo y el crédito de auditoría.
7. Simular caída temporal/5xx y confirmar que el reintento conserva payload y clave.
8. Conciliar inventario físico y guardar evidencia antes de habilitar el puente en producción.

No habilitar producción ni realizar una migración productiva desde esta PR. No hay URL ni credenciales de staging de Koffein conectadas a este cambio; esos pasos requieren el entorno real del operador.
