# Koffein — arquitectura de comercio

## Sistema autoritativo

WooCommerce sigue siendo la única autoridad de precio vivo, stock, variaciones, comprabilidad, carrito, pedido y checkout. El JSON V15 es una transcripción editorial; no sustituye la tienda.

## Flujo actual

Visitante → shortcode [koffein_experience] → catálogo transcrito de 62 registros + consulta Store API → coincidencia exacta por woocommerceSlug → detalle/filtros → CTA según stock/comprabilidad/variación → Store API cart → checkout WooCommerce.

## Reglas de compra

- Producto simple: puede añadirse cuando el objeto Store API existe, está en stock y es comprable.
- Producto variable: se enlaza a su ficha WooCommerce para elegir atributos; no se añade como variante sin selección.
- Producto sin coincidencia exacta: solo consulta en barra; no se inventa ID.
- Agotado: se informa, no se intenta añadir.
- Precio transcrito: se marca como transcrito/pendiente/conflictivo; nunca se presenta como precio checkout.
- Carrito: los importes provienen de la respuesta viva del carrito.
- Pago: no se declara pagado por un clic o por abrir checkout; el proveedor debe confirmar el resultado en WooCommerce.

## Sesión / seguridad

Store API utiliza sesión del cliente y Nonce Token o Cart Token para operaciones de carrito/checkout. El navegador usa rutas same-origin y tokens de sesión; no guarda consumer_secret/consumer_key ni procesa datos de tarjeta.

## Lo implementado

- Catálogo de menú estructurado y búsqueda.
- Matching de productos de tienda por slug.
- Detalles de producto.
- Carrito Store API: lectura, añadir, actualizar y quitar items.
- Handoff a tienda/checkout.
- Koffein Match con salida de compra basada en la misma verdad WooCommerce.

## Smart Pairing — motor aprobado

Se creó `kcx-pairing-engine.js` y el registro `kcx-pairing-rules.v1.json`. La lista inicial está vacía deliberadamente. Una relación solo aparece si contiene aprobación humana, responsable, fecha, razón editorial, producto principal y producto complementario explícitos, y si ambos productos están vinculados a objetos vivos de WooCommerce. Solo se admite compra directa de artículos complementarios simples, disponibles y comprables; los productos variables se excluyen del CTA directo. Los precios mostrados provienen de WooCommerce. El esquema rechaza descuentos y sobrescrituras de precio.

La interfaz permanece oculta cuando no hay reglas aprobadas. La incorporación de una relación requiere revisión explícita de Koffein; el motor no aprende maridajes automáticamente ni concede descuentos.

## Lo que no está demostrado

- Instalación en la instancia real de WordPress.
- Compatibilidad con theme/plugins/cache/security del sitio.
- Impuestos, shipping/fulfillment, cupones y pagos.
- Compra en staging o real.
- Reintentos/idempotencia de creación de pedidos del lado servidor.
- Personalización avanzada de bebidas y precio de add-ons.
- Estado de pedido, pickup/delivery, historial o recompra.

## Reglas para siguientes módulos

Pairing y upsell deben usar relaciones comerciales aprobadas, disponibilidad viva y precio calculado por WooCommerce. Los descuentos requieren regla explícita. La membresía no debe crear puntos/saldos hasta existir backend y ledger verificable. No recopilar datos que el checkout no requiera.
