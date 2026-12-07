# KOFFEIN — Neuro Motion Commerce V13

**Estado:** prototipo implementado en rama; pendiente de QA de navegador, validación de producto y conexión de tienda.  
**Base:** prototipo V10 preservado + capa comercial V13.  
**Objetivo:** convertir el menú en una experiencia sensorial, editorial y explorable que facilite la decisión sin ocultar información ni simular una compra.

## 1. Qué cambia en V13

- Se conserva la base HTML/CSS/JavaScript nativa y el contenido editorial de V10.
- Se aplica un sistema visual espresso oscuro con texto marfil y acentos cobre; las superficies, textos secundarios y CTA conservan contraste legible.
- Las tarjetas reciben estados de profundidad y luz; se corrige el comportamiento para tarjetas recreadas al cambiar filtros.
- Cada tarjeta ofrece dos rutas claras: **Descubrir** abre la ficha; **Guardar** agrega el producto a una selección local opcional.
- La selección permanece diferenciada de un carrito real. No cobra, no reserva y no confirma disponibilidad.
- El registro de impresiones usa visibilidad real del producto en viewport y evita contar repetidamente el mismo ID durante la sesión.
- Se añade una ranura de visor GLB en la ficha. Permanece oculta hasta que el manifiesto incluya un modelo aprobado.
- La transferencia al sitio de Koffein y los CTA editoriales generan eventos de medición.
- Los eventos solo se envían a dataLayer cuando existe una concesión explícita mediante `window.KOFFEIN_ANALYTICS_CONSENT === true`; el evento personalizado local no requiere red.
- Se mantiene el fallback 2D, el desplazamiento nativo y el respeto a `prefers-reduced-motion`.

## 2. Modelo de comportamiento: no existe un “botón de dopamina”

La arquitectura usa conceptos de atención, imaginación sensorial, expectativa, confianza y fricción. El modelo de recompensa distingue *wanting* (motivación incentivada) y *liking* (experiencia placentera); la dopamina no se interpreta como sinónimo de placer ni como un control directo sobre las compras.

El diseño persigue una experiencia agradable y clara, no la manipulación de estados neuroquímicos. Las animaciones deben ayudar a percibir forma, material, textura y variedad; el contenido debe poder comprenderse sin activar una animación.

## 3. Recorrido del consumidor

| Etapa | Interfaz | Función de experiencia | Señal medible |
|---|---|---|---|
| Descubrir | Hero editorial + objeto 3D de café | Captar atención y explicar identidad | `menu_open`, `hero_cta_click` |
| Explorar | Categorías y tarjetas | Reducir coste de búsqueda | `menu_category_select`, `menu_search` |
| Imaginar | Fotografía, movimiento 2.5D, fichas | Comunicar cualidades sensoriales verificables | `product_impression`, `menu_item_view` |
| Comparar | Notas breves, método, origen | Ayudar a valorar diferencias | Interacciones del panel y selección |
| Elegir | Guardar en selección | Mantener una intención sin presión | `selection_add`, `selection_open` |
| Comprar | Enlace hacia la tienda existente | Continuar por canal real | `shop_outbound_click` |
| Convertir | WooCommerce, cuando se integre | Carrito, checkout y confirmación real | Eventos de Store API / GA4 ecommerce, no implementados aquí |

## 4. Reglas de diseño

1. Nombre y precio permanecen visibles; el usuario no debe abrir una ficha para conocer el costo.
2. Ninguna animación oculta ingredientes, precio, disponibilidad o CTA.
3. Educación sensorial opcional; nunca es requisito para guardar o continuar.
4. Un solo foco protagonista por escena. Evitar movimiento simultáneo en cada bloque.
5. No usar urgencia falsa, contadores inventados, escasez simulada, autoplay con audio ni fricción de salida.
6. La selección local se etiqueta como selección, nunca como pedido, carrito o reserva.
7. Imágenes y modelos de producto solo se presentan como representación fiel cuando Koffein los aprueba.
8. Las métricas se analizan con resultados reales; no se da por hecho que más tiempo en página signifique más ventas.

## 5. Arquitectura técnica

- **HTML/CSS/JS nativo:** estructura, catálogo, estados y comportamiento de la experiencia.
- **GSAP + ScrollTrigger:** secuencia editorial ya existente en V10, conservada de forma progresiva.
- **Lenis:** mejora opcional de scroll ya existente; el navegador conserva scroll nativo como fallback.
- **Three.js 0.187.0:** escena WebGL existente del grano y visor GLB diferido para productos con modelo.
- **CSS transforms:** microinteracciones de tarjeta con baja amplitud; no se crean renderers WebGL por tarjeta.
- **IntersectionObserver:** impresiones por producto y reveals progresivos.
- **Product model manifest:** los modelos GLB se activan solo cuando la ruta del archivo y la aprobación están presentes.

### Visor GLB

El visor está en `assets/js/koffein-product-3d-viewer.v13.js`. La fuente de modelos es `assets/models/koffein-product-models.v13.json`. El GLB final vive en `assets/products/<product_id>/exports/<product_id>.glb`; no se registra manualmente. El workflow de producción aprobada invoca `tools/glb/sync-approved-to-v13-viewer.mjs`, que vuelve a verificar el gate y el handoff SHA-256, exige un GLB no vacío, ejecuta Khronos Validator y solo entonces agrega la entrada. La ausencia de un modelo aprobado no rompe la ficha ni carga Three.js adicional.

## 6. Integración comercial pendiente

- Fuente de verdad de precio, variantes y disponibilidad: WooCommerce.
- El V13 no añade llaves REST al navegador ni afirma que Store API esté conectada.
- La selección actual sirve como lista de interés local, no como carrito.
- Antes de publicar se requiere mapear los SKU/ID de producto y las variaciones reales, conectar Store API/checkout, probar staging HTTPS y comprobar una compra de prueba real.
- El enlace “Explorar tienda” conserva el destino existente; no se inventan URLs de producto para los artículos sin mapeo.

## 7. Calidad y accesibilidad

- Teclado: fichas y acciones accesibles; foco pasa a cerrar la ficha y regresa al control que la abrió.
- `prefers-reduced-motion`: se deshabilita inclinación/rotación decorativa, y el modelo conserva manipulación manual cuando está disponible.
- Touch: no depende de hover ni de gestos obligatorios.
- Rendimiento: el visor GLB no carga hasta existir un modelo y abrir la ficha; renderer de bajo consumo y pixel ratio limitado.
- Fallback: página, selección, navegación y ficha siguen funcionando cuando WebGL o los CDN fallan.
- Privacidad: eventos sin nombre, email, teléfono, texto libre ni identificadores personales.

## 8. Criterios para declarar V13 listo

- El script de validación pasa en CI.
- QA manual desktop y móvil, incluidos teclado y movimiento reducido.
- No hay consola roja por fallos de módulo/CDN; si Three.js no está disponible, el resto sigue operativo.
- Ningún producto con receta/precio pendiente se publica como confirmado.
- La selección indica claramente que no es un pedido.
- Los modelos GLB están aprobados y optimizados antes de activar su entrada de manifiesto.
- WooCommerce y sus eventos solo se declaran conectados después de completar staging y prueba de compra.

## 9. Referencias de implementación

- GSAP: https://gsap.com/docs/v3/
- ScrollTrigger: https://gsap.com/docs/v3/Plugins/ScrollTrigger/
- Lenis: https://github.com/darkroomengineering/lenis
- Three.js: https://threejs.org/docs/
- Codrops experiments: https://tympanus.net/codrops/
- WooCommerce Store API: https://developer.woocommerce.com/docs/apis/store-api/


## 10. Online store handoff

The origin collection now links to the three official Koffein product detail pages. The online-store mapping is in `catalog/koffein-online-store-mapping.v13.json`, keyed by the published product SKUs. The live product pages expose weight and grind options and a real WooCommerce add-to-cart action. Their published price ranges were checked on 6 December 2026.

Do not confuse the in-café shortlist with the online store cart. The shortlist remains local and is only for remembering drinks to order at the café. The three packaged coffee products go to their official product detail pages.

Numeric product IDs and variation IDs are intentionally null until they can be reconciled through the live Store API or an authorized WooCommerce admin export. The Store API endpoint/CORS behavior could not be validated via public page inspection; do not claim that a headless cart is connected.

See [Online Store Connection Status V13](ONLINE_STORE_CONNECTION_STATUS_V13.md).


## 11. Integrated product 3D pipeline

The V13 branch now includes the GitHub-first product factory, source-provenance dossier, per-product scene schemas, Blender scene builder and Khronos GLB validator.

- Reference discovery is not product identity. External images remain E2 visual inspiration.
- The espresso pilot remains `pending`, with `geometry-spec.status=draft_blocked`, unresolved scale and no approved identity photos.
- The Blender final adapter currently supports only the `espresso_beverage` archetype. Do not infer support for the other archetypes from their schema profiles.
- `tools/glb/sync-approved-to-v13-viewer.mjs` is the only automated handoff into the browser viewer. It verifies the hash-bound approved production handoff, checks a non-empty final GLB, runs Khronos validation, and only then registers the relative GLB path.
- The approved production workflow adds the manifest to the branch only after `build_assets=true`; without an approved GLB, the viewer remains on its static fallback.

The factory, research, QA and approved-production workflows are enabled on the V13 branch. They are not enabled as a production deployment on `main`.
