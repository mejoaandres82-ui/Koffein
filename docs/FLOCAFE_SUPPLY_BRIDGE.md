# Koffein → FloCafe Supply Bridge

**Plugin:** Koffein Coffee Experience 0.3.5  
**Estado de código:** fusionado en \`Koffein/main\`; endpoint v141 fusionado en \`FloCafe/main\`  
**Modo:** manual, staff-only, server-to-server; deshabilitado por defecto  
**Estado operativo:** paquete construido; staging y aceptación del cliente pendientes

## Propósito y límite

Permitir que un operador autorizado registre una recepción aceptada o una devolución a proveedor en un insumo ya existente en FloCafe. El puente llama:

\`POST /api/integrations/v1/supplies/{id}/movements\`

con Authorization: Bearer, Idempotency-Key y scope \`supplies:write\`.

No convierte el menú WooCommerce en un inventario de materias primas. No crea proveedores, órdenes de compra, recetas, conversiones de unidades, cuentas por pagar, conteos ni automatizaciones de reabastecimiento. Tampoco escucha los cambios de stock de WooCommerce. El operador debe conocer el ID estable del insumo en FloCafe y su unidad base exacta.

## Topología de despliegue

- Koffein WordPress/WooCommerce se aloja en el hosting HTTPS del negocio.
- FloCafe se instala y opera en el equipo/servidor local del restaurante; su POS sigue siendo offline-first.
- El servidor HTTP de FloCafe usa el puerto \`3001\` por defecto (configurable con \`PORT\`) y enlaza a la interfaz de red local.
- WordPress debe poder alcanzar la API de FloCafe mediante una URL HTTPS estable y restringida. No se debe publicar el puerto 3001 directamente a Internet.
- Para una instancia detrás de NAT, el operador debe provisionar un túnel privado/seguro con un hostname HTTPS estable y controles de acceso adecuados. Un quick tunnel temporal no es una dirección de producción.
- La API de integraciones permanece deshabilitada por defecto; se habilita en FloCafe solo después de respaldar la base y verificar el host.

## Configuración

En FloCafe:
1. Actualiza/instala la versión que contiene la migración v141. La migración crea el ledger durable; debe ejecutarse con respaldo previo.
2. En Settings → Integrations, habilita la Integration API.
3. Crea una API key dedicada a Koffein con el scope mínimo \`supplies:write\`; no reutilices una clave de administrador ni una clave de otro sistema.
4. Conserva la clave una sola vez en el gestor seguro del sitio WordPress.

En WordPress:
1. Abre **WooCommerce → FloCafe Bridge**.
2. Configura el origen HTTPS de FloCafe, sin ruta adicional. HTTP plano no está permitido.
3. Pega la API key dedicada con scope \`supplies:write\`.
4. Guarda y habilita el puente únicamente después de validar la conexión y los IDs/unidades de insumos.
5. La API key se cifra con AES-256-GCM usando una clave derivada del auth salt de WordPress. Si se rotan los salts o la URL del sitio, hay que volver a introducir la API key.
6. El secreto no aparece en el HTML público, no se envía en \`wp_localize_script\` y nunca se registra en logs.

## Registrar una recepción o devolución

Cada operación pide:
- ID estable del insumo FloCafe.
- Referencia única de documento (factura, remisión, nota de devolución u otro folio).
- Tipo de operación y cantidad positiva.
- Unidad base exacta (máximo 16 caracteres) y moneda ISO.
- Importe en unidades menores de la moneda. Para MXN, 12500 equivale a $125.00.

Recepción: \`movement_type = receive\`, cantidad positiva, \`total_cost_minor\` obligatorio.

Devolución: \`movement_type = adjustment\`, cantidad negativa, \`credit_total_minor\` obligatorio.

La referencia de documento, ID de insumo y tipo forman una clave de idempotencia determinista local (SHA-256). Repetir la misma referencia no crea otra fila ni envía un segundo movimiento. Si un mismo documento tiene varias líneas para el mismo insumo/tipo, agrega el número de línea o sufijo al folio. La referencia no se añade al body de FloCafe; queda en la outbox local y forma parte de la clave idempotente.

## Outbox y recuperación

Antes de cualquier llamada HTTP, la operación y el payload exacto se guardan en una tabla propia de WordPress. WP-Cron dispara el primer envío y los reintentos conservan la misma clave idempotente y el mismo JSON.

- 2xx: acknowledged.
- Error de transporte, HTTP 429 o 5xx: retry con backoff exponencial y la misma clave.
- HTTP 409 y demás 4xx: needs_review; no se reintenta automáticamente.
- Un proceso interrumpido puede reclamar un envío con lock vencido y repetirlo con la misma Idempotency-Key.
- La pantalla permite procesar pendientes y reintentar operaciones elegibles en estado retry. Esto también cubre instalaciones con WP-Cron desactivado.

Un estado acknowledged significa que FloCafe respondió 2xx; no sustituye la conciliación física del operador. Los créditos de devolución siguen siendo evidencia de auditoría en FloCafe, no un asiento de cuentas por pagar.

## Aceptación del bridge en staging

1. Crear un insumo de prueba en FloCafe con unidad base conocida y saldo inicial documentado.
2. Habilitar el bridge con URL HTTPS y una API key de staging \`supplies:write\`.
3. Recibir una cantidad de prueba; verificar un solo movimiento y el saldo esperado en FloCafe.
4. Reenviar la misma referencia; verificar que no aparece un segundo movimiento.
5. Confirmar el conflicto de idempotencia con payload distinto y cero mutación adicional.
6. Registrar una devolución válida; conciliar el saldo y el crédito de auditoría.
7. Simular caída temporal/5xx y confirmar que el reintento conserva payload y clave.
8. Conciliar inventario físico y guardar evidencia antes de habilitar el bridge en producción.

No se deben habilitar escrituras productivas ni migrar la base real antes de completar la aceptación en staging.
