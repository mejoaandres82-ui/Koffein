# KOFFEIN — Measurement & Experiment Plan V13

## Objetivo

Comprobar qué componentes de la experiencia ayudan a elegir y comprar. No inferir dopamina ni intención de compra a partir de tiempo en pantalla, hover o interacción 3D.

## Eventos disponibles en el prototipo

| Evento | Disparador | Parámetros permitidos | Interpretación |
|---|---|---|---|
| `menu_open` | Inicialización de la carta | prototype | Visita al menú |
| `hero_cta_click` | CTA del hero | target | Navegación desde el hero |
| `menu_category_select` | Cambio de categoría | category | Exploración de catálogo |
| `menu_search` | Cambio de búsqueda | query_length | Uso de búsqueda; no almacenar texto |
| `product_impression` | Tarjeta visible al menos 50% | product_id | Exposición real a producto |
| `menu_item_view` | Apertura de ficha | product_id | Interés en detalle |
| `selection_add` | Añadir a lista local | product_id, source | Preferencia/shortlist; no es carrito |
| `selection_open` | Abrir lista | — | Revisión de selección |
| `shop_outbound_click` | Salida a koffein.mx | destination | Intención de continuar en tienda |
| `directions_click` / `phone_click` | Acciones de visita | — | Contacto físico |

Los eventos se despachan localmente con el evento personalizado `koffein:analytics`. Solo se envían a `window.dataLayer` cuando `window.KOFFEIN_ANALYTICS_CONSENT === true`. Este prototipo no instala un gestor de consentimiento ni envía datos a un servicio analítico por defecto.

## Métricas de embudo

1. **Descubrimiento:** sesiones de menú, selección de categoría.
2. **Producto:** impresiones, apertura de ficha, ratio ficha/impresión.
3. **Interés:** selección por producto, ratio selección/ficha.
4. **Tienda:** clic saliente hacia koffein.mx.
5. **Compra real:** add-to-cart, checkout iniciado y compra confirmada, solo después de conectar WooCommerce Store API/analítica ecommerce y validar el consentimiento.

Las tasas se calculan con eventos válidos y denominadores explícitos. No usar “tiempo medio en página” como proxy único de interés o conversión.

## Experimentos recomendados

### E1 — Tarjeta estática vs tarjeta con micro-movimiento
- Control: tarjeta sin tilt ni glare.
- Variante: tilt de baja amplitud con puntero fino.
- Principal: ratio de apertura de ficha por impresión.
- Guardrails: INP, abandono, accesibilidad, errores, preferencia de movimiento.
- Cambiar solo el movimiento, no copy, precio ni posición.

### E2 — Hero estático vs secuencia editorial
- Control: contenido visible inmediatamente.
- Variante: secuencia de entrada breve (sin retrasar interacción).
- Principal: clic en “Descubre la carta”.
- Guardrails: LCP, tiempo hasta primer input, salida temprana.
- El contenido debe seguir visible sin GSAP/CDN.

### E3 — Foto 2D vs modelo 360° en una pieza protagonista
- Control: imagen/foto aprobada.
- Variante: modelo 3D manipulable con fallback estático.
- Principal: selección del producto o clic de tienda.
- Guardrails: carga de página, consumo de memoria, errores WebGL, usuarios con reduced motion.
- No desplegar a todo el catálogo de inicio.

### E4 — Ficha breve vs educación desplegable
- Control: descripción, precio, ingredientes confirmados y CTA.
- Variante: los mismos elementos + ciencia/origen opcional.
- Principal: selección o salida a tienda.
- Guardrail: tiempo para encontrar precio y CTA.

## Método

- Establecer baseline durante un periodo estable antes de cambiar UI.
- Asignar usuarios al azar solo después de definir consentimiento, persistencia y tamaño de muestra.
- Pre-registrar hipótesis, métrica primaria y duración antes de observar resultados.
- No detener una prueba por una oscilación temprana.
- Reportar tamaño de muestra, intervalos de confianza, exclusiones y cualquier cambio de campaña/horario.
- Segmentar móvil/desktop y reduced-motion sin inferir características sensibles.

## Límites antes de producción

- No existe integración WooCommerce en esta rama.
- El evento `selection_add` no equivale a un pedido.
- No existe fuente de verdad de disponibilidad/precio en este HTML.
- La medición remota requiere consentimiento y configuración del sistema analítico aprobado por Koffein.
