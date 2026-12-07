# Koffein — especificación de analítica

## Principio

Medir interacción sin convertir clics en ventas, ni usar tiempo de permanencia como prueba de persuasión. El estado analítico remoto solo se activa si el sitio declara consentimiento explícito.

## Ruta de eventos actual

El plugin emite CustomEvents locales:
- koffein:analytics (evento agregado por kcx-neuro-analytics.js)
- window.dataLayer recibe kcx_* únicamente cuando window.KOFFEIN_ANALYTICS_CONSENT === true.

La nueva rama incorpora:
- recommendations_rendered: familia, temperatura y número de recomendaciones.
- recommendation_selected: slug de producto, posición de resultado y filtros elegidos.

Los eventos existentes incluyen carga de catálogo, impresión de tarjeta, detalle visto, búsqueda (longitud únicamente), selección de categoría, apertura de carrito y add_to_cart tras respuesta exitosa de Store API. Coffee Lab añade `coffee_lab_loaded` y `coffee_lab_entry_opened` para aprendizaje opcional; ambos usan la misma compuerta de consentimiento remoto.

Smart Pairing añade `pairings_rendered`, `pairing_selected` y `pairing_add_to_cart_confirmed`. El último evento solo se emite después de una respuesta exitosa de Store API. La atribución conserva el producto principal y la regla aprobada. Favorites añade `favorite_saved` y `favorite_removed` con slug del producto y estado de persistencia local; no representan compra, cuenta o recompra. Todos respetan la compuerta de consentimiento remoto existente.

## Contrato de evento

Cada evento debe registrar:
- event_name
- occurred_at (al integrarse un colector persistente)
- source/component
- product_slug o product_id cuando sea necesario
- category/family/rank según corresponda
- consent state / legal basis
- session/experiment IDs únicamente cuando exista mecanismo y finalidad aprobados

No registrar: texto de búsqueda, nombres/email/teléfono, dirección, datos de pago ni ingredientes/restricciones sensibles. No crear perfiles personales a partir de la navegación.

## Embudo objetivo

catalog_loaded → product_impression → product_detail_view → recommendation_selected → add_to_cart → checkout_start → order_paid.

Los cuatro primeros eventos son interacciones. add_to_cart solo ocurre cuando WooCommerce responde. checkout_start requiere instrumentación del sitio. order_paid requiere confirmación fiable del backend/proveedor; no está implementado en el plugin actual.

## Métricas

- Conversión de catálogo a detalle.
- Conversión de detalle a add-to-cart.
- Checkout start / paid cuando haya fuente verificada.
- Ticket promedio solo con datos de pedidos confirmados.
- Pairing attach rate solo cuando exista motor y compra atribuida.
- Retención/recompra solo con identidad y consentimiento legalmente válidos.

## Límites actuales

No existe colector de eventos, base persistente, dashboard, cohortes ni atribución de ventas integrada. La entrega dataLayer depende de un CMP externo; el plugin no genera consentimiento. Los eventos deben probarse en staging y reconciliarse con las órdenes reales.
