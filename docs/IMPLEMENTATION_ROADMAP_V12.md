# KOFFEIN V12 — Cinematic Interactive Menu

**Estado:** plan aprobado para implementación  
**Base:** Koffein Segmented Premium Menu V11 + catálogo transcrito por el usuario  
**Dirección visual:** referencia cinematográfica compartida el 5 de diciembre de 2026  
**Objetivo:** una experiencia de menú segmentada, fotográfica, interactiva y conectada a la tienda WooCommerce existente.

---

## 1. Configuración confirmada

| Decisión | Selección aprobada | Aplicación |
|---|---|---|
| Logotipo | Logotipo oficial | Usar el PNG transparente oficial de Koffein, sin regenerarlo con IA. |
| Fotografía | Generada | Crear fotografía de producto editorial y uniforme; no generar texto ni logotipo dentro de las imágenes. |
| Pedidos | WooCommerce | Sincronizar catálogo, precio, variaciones y disponibilidad; carrito/checkout de la tienda. |
| 3D | Híbrido | Fotografía con movimiento 2.5D para cada producto; escenas/modelos 3D reales en productos protagonistas. |
| Diseño | Nuevo archivo Figma | Diseñar Foundations, pantallas desktop/mobile, componentes y storyboard de motion. |
| Carta | Transcripción proporcionada | Mantener la estructura y los precios transcritos como datos provisionales hasta conciliarlos con WooCommerce y Koffein. |

## 2. Auditoría del punto de partida

El prototipo V11 está disponible en `koffein_segmented_premium_menu_v11.html`, con su catálogo en `koffein_menu_catalog_v11.json`.

- 62 registros de producto en el catálogo.
- 4 segmentos principales: Bebidas, Alimentos, Café en grano y Extras.
- Bebidas: 37 productos en 10 subcategorías.
- Alimentos: 14 productos en 3 subcategorías.
- Café en grano: 6 registros en 2 subcategorías.
- Extras: 5 registros.
- El catálogo reporta 43 precios transcritos pendientes de confirmar vigencia y 19 datos/precios marcados por confirmar.

### Hallazgo técnico que debe resolverse antes de evolucionar

En el V11 inspeccionado, el código llama `renderSubTabs()` al cargar, pero no llama `renderMenu()` en el arranque inicial. Las pruebas de humo observaron 0 tarjetas al entrar por primera vez a Bebidas y sí observaron 14 tarjetas al cambiar a Alimentos. La primera tarea técnica será corregir el render inicial y repetir pruebas por segmento.

También se debe encapsular el acceso a `localStorage` con manejo de excepciones. La prueba anterior bajo `page.set_content()`/contexto tipo `file://` generó errores de acceso a `localStorage`; el entorno final será HTTPS, pero la interfaz debe tener fallback seguro.

Las pruebas de navegador anteriores fueron de humo, no una validación integral de compra: el entorno de prueba bloqueó recursos CDN. Se repetirá QA desde un servidor local y luego en staging HTTPS.

## 3. Arquitectura de experiencia

### Navegación primaria

1. **Bebidas**
2. **Alimentos**
3. **Café en grano**
4. **Extras**

La navegación primaria se mantiene visible y comprensible. Cada segmento dispone de filtros secundarios y su propio encabezado editorial.

### Subcategorías

- **Bebidas:** Espresso, Métodos, Té, Tisanas, Bebidas calientes, Refrescos, Frappé, Smoothies, Matcha y Cacao.
- **Alimentos:** Bagels, Bowls y Postres.
- **Café en grano:** Cafés de origen y presentaciones a granel.
- **Extras:** Helado, carga de espresso, leche vegetal, aderezos y complementos que estén confirmados.

### Plantilla de segmento

- Barra superior Koffein con logo oficial, navegación de segmento y botón Pedir.
- Selector de categorías secundarias compacto.
- Escena protagonista con fotografía, nombre y descripción editorial breve.
- Lista o carrusel de productos con precio y estado de disponibilidad.
- Ficha de producto en modal/drawer: foto, descripción, ingredientes confirmados, historia/ciencia en paneles breves, experimentación sensorial opcional y CTA de pedido.
- Carrito accesible sin perder contexto del menú.

### Interacciones

- Cambiar segmento sin recargar la página.
- Filtros secundarios, búsqueda y estado activo visible.
- Tarjetas clicables con foco de teclado y hover sutil.
- Modal con navegación accesible, cierre por Escape y restauración de foco.
- Añadir, quitar y modificar cantidad en carrito.
- Guardar notas sensoriales localmente solo como función opcional; no bloquear la compra.
- Cada interacción debe tener respuesta visible: estado activo, confirmación, contador, error o vacío.

## 4. Sistema visual

### Dirección de arte

Tomar como referencia estructural la imagen entregada por el usuario:

- Fondo espresso casi negro, con gradientes cálidos y profundidad.
- Tipografía serif editorial para titulares y sans legible para controles, precios y descripciones.
- Marfil cálido para texto principal; cobre/dorado para acentos, bordes y estados activos.
- Composición amplia: fotografía protagonista, descripción breve y lista de productos visible.
- Carruseles de producto con nombre y precio; no usar tarjetas pequeñas densas para todo.
- Espaciado generoso, lectura rápida y pocas etiquetas simultáneas.

Los valores finales de color y tipografía se definirán en Figma y se almacenarán como tokens. Cualquier texto funcional debe mantener contraste suficiente; los textos secundarios no se resolverán con tonos demasiado claros sobre fondo claro ni con cobre tenue sobre negro.

### Tokens iniciales a explorar

- Espresso profundo: `#110E0B`
- Superficie tostada: `#211811`
- Marfil cálido: `#F1E4D3`
- Cobre: `#B87945`
- Dorado crema: `#D8B78E`
- Texto secundario: `#B9A999`

Son valores de arranque para pruebas de contraste, no una reproducción de un manual de marca oficial.

## 5. Fotografía y movimiento por bebida

### Producción fotográfica

- Generar tomas individuales para productos que requieren identificación visual propia; usar encuadres y luz consistentes.
- No generar logotipos, nombres ni etiquetas legibles dentro de las imágenes. El logo oficial se compone como recurso real por encima de la fotografía.
- Usar únicamente ingredientes confirmados como elementos explícitos de la toma. Para descripciones no confirmadas, generar una imagen editorial neutral y mantener la nota “imagen ilustrativa / receta por confirmar”.
- No presentar una bebida generada como fotografía documental del producto real. Antes de publicación, Koffein debe aprobar cada imagen y confirmar que representa la preparación servida.
- Fotografías de bolsas/productos empacados: preferir fotografía oficial de los empaques; si se usa escena generada, integrar la fotografía oficial como producto recortado o mantener un empaque neutro sin simular etiquetas reales.

### Lenguaje de movimiento por familia

| Familia | Movimiento fotográfico | Interacción útil |
|---|---|---|
| Espresso y bebidas calientes | Vapor fino, luz cálida, micro-acercamiento | Seleccionar bebida y abrir explicación de extracción. |
| Métodos | Movimiento de vertido/flujo como recurso editorial, sin fingir una receta exacta | Explorar Chemex, V60, AeroPress y prensa francesa. |
| Cold Brew y frías | Condensación, refracción y burbujas discretas | Cambiar entre frío, tónica/mineral solo donde esté en la carta. |
| Té y tisanas | Hojas/pétalos y vapor sutil | Explorar familia, ingredientes confirmados y perfil cultural. |
| Matcha | Polvo suspendido, giro de luz y textura | Seleccionar Usucha, Koicha, caliente o frappé. |
| Cacao | Polvo fino, textura y vapor | Elegir clásico, fermentado o cardamomo. |
| Frappé y smoothies | Textura cremosa, gotas y movimiento de fruta | Filtrar sabores y seleccionar. |
| Alimentos | Fotografía gastronómica cercana, iluminación lateral | Abrir ingredientes, extras y variantes. |
| Café en grano | Giro/parallax de bolsa y granos | Explorar origen, proceso, presentación y tienda. |

Las animaciones serán cortas, no interferirán con el nombre/precio y respetarán `prefers-reduced-motion`. En móvil no dependerán de hover.

### Capa 3D híbrida

- **Cada producto:** fotografía propia + animación CSS/GSAP + profundidad 2.5D.
- **Piezas 3D protagonistas:** priorizar una taza de espresso, vaso de Cold Brew y bolsa de café de origen. Añadir otras escenas solo si los modelos y el rendimiento lo justifican.
- Usar Three.js y modelos GLB/GLTF optimizados; cargar al entrar en viewport o al abrir la ficha, no al cargar toda la carta.
- El 3D será una mejora opcional; la imagen y el botón de pedido deben funcionar si WebGL falla o el dispositivo prefiere reducir movimiento.
- Para modelos exactos de producto se requieren referencias reales, medidas/fotos de empaque y aprobación de Koffein. No se simulará la etiqueta real con texto generado.

## 6. Figma — nuevo archivo

**Nombre propuesto:** `Koffein — Cinematic Interactive Menu`.

Páginas:
1. `00 — Reference & Art Direction`
2. `01 — Foundations & Tokens`
3. `02 — Desktop 1440`
4. `03 — Mobile 390`
5. `04 — Product & Cart Interactions`
6. `05 — Motion / 3D Storyboard`
7. `06 — Components`

Componentes base: Header, PrimaryTab, SubcategoryTab, ProductCard, HeroProduct, ProductListRow, ProductDrawer, CartDrawer, Search, QuantityControl, StatusLabel y CTA.

### Acceso Figma detectado

La conexión informa una sola organización/equipo: `El equipo de Andrés Mejoa`, plan Starter, seat `View`, role `admin`, `code_layers_enabled: true`. El seat `View` puede limitar la creación/edición del archivo aunque la cuenta sea administradora; validar permisos al crear el archivo. Si la creación o edición es rechazada, se requerirá un seat con permisos de edición o un destino de diseño editable.

No se ha creado todavía el archivo Figma; esta entrega es el plan de implementación.

## 7. WooCommerce — integración de pedidos

### Estrategia técnica

- Fuente de verdad para precio, moneda, variaciones, stock y disponibilidad: WooCommerce.
- Catálogo de la experiencia: mapear cada registro V11 a `product_id`, `variation_id` cuando aplique, SKU, URL de producto y categoría de tienda.
- Para las funciones públicas de tienda usar WooCommerce Store API (`/wp-json/wc/store/v1/`): lectura de productos, carrito y checkout.
- El Store API es público para capacidades customer-facing; no expone datos sensibles ni permite leer pedidos de otros clientes. Los endpoints de escritura de carrito/checkout requieren Nonce Token o Cart Token.
- No colocar claves REST privadas en JavaScript del navegador. La API REST autenticada, si se necesita para sincronizar catálogo administrativo o inventario, debe correr del lado servidor y con privilegios mínimos.
- Conectar carrito, actualización de cantidades, eliminación, cupones si existen, checkout y confirmación de orden.
- El pedido final se procesa en WooCommerce; la web de Koffein no afirmará “pedido enviado” hasta recibir una respuesta exitosa.

### Reglas de conciliación

1. Si un producto está mapeado, mostrar precio y disponibilidad actuales de WooCommerce.
2. Si no está mapeado, no permitir añadirlo a carrito; mostrar “Consultar en barra” o el estado autorizado por Koffein.
3. Si el precio transcrito difiere del precio de WooCommerce, no sobrescribir el precio real con el transcrito.
4. Si la variación/tamaño no está configurada en WooCommerce, no inventar opciones.
5. Los cafés empacados deben enlazar a sus productos reales; los tres cafés de origen tienen rangos oficiales publicados en la web, sujetos a revisar variaciones y disponibilidad en la tienda.

### Endpoints iniciales a comprobar

- `GET /wp-json/wc/store/v1/products`
- `GET /wp-json/wc/store/v1/cart`
- `POST /wp-json/wc/store/v1/cart/add-item`
- `POST /wp-json/wc/store/v1/cart/update-item`
- `POST /wp-json/wc/store/v1/cart/remove-item`
- `GET /wp-json/wc/store/v1/checkout`
- `POST /wp-json/wc/store/v1/checkout`

La disponibilidad efectiva de pago, retiro/envío, campos adicionales y extensiones deberá verificarse en la instalación de Koffein.

## 8. Fases de implementación y entregables

### Fase 0 — Auditoría y saneamiento del V11

- Corregir render inicial vacío y manejo de almacenamiento local.
- Revisar navegación, filtros, búsqueda, modal, selección y estados vacíos.
- Congelar el catálogo base y separar datos confirmados de simulaciones.
- Definir mapa de WooCommerce para los 62 registros.

**Entregables:** V11 corregido como baseline; catálogo normalizado; reporte de QA y lista de discrepancias.

### Fase 1 — Diseño Figma

- Crear archivo nuevo y páginas indicadas.
- Diseñar desktop y mobile con referencia del usuario.
- Definir tokens, componentes, estados y jerarquías.
- Prototipar transición de segmentos, carrusel y drawer de producto/carrito.

**Entregables:** archivo Figma editable, biblioteca de componentes y prototipo navegable.

### Fase 2 — Producción de fotografía

- Crear manifiesto de assets por `product_id`/`photoKey`.
- Generar fotografía individual para bebidas y alimentos.
- Producir escenas de origen y métodos.
- Aplicar crop, color grading, peso WebP/AVIF y variantes responsive.
- Revisión editorial y de fidelidad por Koffein.

**Entregables:** biblioteca de fotografías optimizadas y mapa de assets.

### Fase 3 — Frontend V12

- Reorganizar navegación principal en cuatro segmentos.
- Implementar filtros secundarios, búsqueda y estados persistentes accesibles.
- Diseñar hero de segmento, listas, carruseles y fichas de producto.
- Implementar responsive y estados de carga/error/agotado.

**Entregables:** frontend funcional conectado al catálogo normalizado.

### Fase 4 — Motion y 3D

- Aplicar animaciones específicas por familia de bebida.
- Implementar GSAP/ScrollTrigger para entradas, transiciones y escenas.
- Mantener Lenis opcional y sin interferencia en accesibilidad.
- Integrar Three.js y GLB para piezas protagonistas.
- Añadir fallback de imagen para WebGL no disponible.

**Entregables:** capa cinematográfica, objetos 3D protagonistas y control de movimiento reducido.

### Fase 5 — WooCommerce

- Conciliar productos, SKUs, variaciones, precios e inventario.
- Conectar Store API, carrito, checkout y pasarela instalada.
- Manejar nonce/cart token, errores y respuesta real de WooCommerce.
- Validar una compra de prueba en staging y reembolsos/cancelaciones según flujo del comercio.

**Entregables:** integración de tienda, matriz de mapeo y pruebas de pedido.

### Fase 6 — Calidad, rendimiento y accesibilidad

- Pruebas en móvil, desktop y navegadores principales.
- Contraste, teclado, lector de pantalla, foco, alt text y movimiento reducido.
- Medir peso de imágenes, carga diferida, rendimiento WebGL y fallback.
- Revisar SEO, enlaces, privacidad, consentimiento y analítica.

**Entregables:** reporte QA, lista de correcciones y versión candidata.

### Fase 7 — Staging y publicación

- Desplegar en staging HTTPS y revisión del equipo Koffein.
- Reconciliar carta, fotos, precios, disponibilidad y textos finales.
- Probar compra completa, pago y notificación de pedido.
- Definir ruta final (`/menu` o subdominio), QR y plan de reversión.
- Publicar tras aprobación expresa de Koffein.

**Entregables:** release de producción, QR final, documentación operativa y plan de rollback.

## 9. Criterios de aceptación

- Los cuatro segmentos aparecen en primera carga; ningún segmento inicia vacío.
- Todos los 62 registros están contabilizados y sus estados de confirmación son visibles internamente.
- No se muestra precio inventado ni se permite comprar un producto sin mapeo.
- Las fichas de producto abren/cerran por mouse, touch y teclado.
- Los cambios de segmento y filtros son claros; el usuario no pierde contexto sin aviso.
- El movimiento no bloquea la lectura, la selección ni el pedido.
- Cada imagen tiene fallback, texto alternativo y tamaño responsive.
- Los modelos 3D se cargan de forma diferida y cuentan con alternativa 2D.
- El carrito refleja precios de WooCommerce y el checkout se completa en el entorno de prueba.
- No se exponen llaves privadas ni se almacenan datos sensibles en localStorage.
- `prefers-reduced-motion` y contraste legible están verificados.

## 10. Accesos e insumos necesarios para ejecutar

### Ya disponibles

- Logo oficial PNG transparente: `https://koffein.mx/wp-content/uploads/2026/09/Koffein-logo-trans.png`.
- Sitio y tienda: `https://koffein.mx/`.
- Dirección y teléfono compartidos por el usuario.
- Transcripción del menú y catálogo V11 con 62 registros.
- Imagen de inspiración cinematográfica.
- Conexión Figma detectada (con la limitación de seat indicada).

### Necesarios antes de conectar y publicar

1. **Permiso de Figma editable:** resolver el seat `View` si impide crear/editar el archivo.
2. **Acceso técnico WooCommerce:** crear un usuario colaborador limitado o una vía segura de acceso del equipo. No compartir contraseña ni llaves en el chat. Para Store API pública no se usan claves REST privadas; para operaciones administrativas, secretos solo del lado servidor.
3. **Entorno staging HTTPS:** subdominio o entorno de prueba, no intervenir producción mientras se desarrolla.
4. **Pasarela y logística:** confirmar métodos de pago, retiro en sucursal, envío/entrega y comportamiento actual del checkout.
5. **Aprobación de catálogo:** confirmar precios, nombres pendientes, ingredientes, tamaños, presentaciones y disponibilidad.
6. **Aprobación de imágenes:** revisar que cada fotografía generada represente de manera fiel la bebida/alimento que Koffein sirve.
7. **Modelos 3D:** para modelos exactos de vasos/bolsas, aportar fotos de referencia de varios ángulos y medidas; de lo contrario, se usarán objetos 3D genéricos de ambientación claramente visuales.
8. **Dominio de publicación:** confirmar si el menú final vivirá en `koffein.mx/menu` o en un subdominio.

## 11. Límites explícitos

- Este plan no supone que el pedido ya esté integrado ni que el prototipo V11 esté listo para producción.
- Las fotografías generadas son material visual de demostración hasta aprobación de Koffein.
- La carta transcrita no sustituye la carta actual ni el catálogo vivo de WooCommerce.
- La integración no debe declarar una venta hasta que WooCommerce confirme el pedido.
- Los servicios B2B, eventos, suscripciones o promociones no se publicarán sin aprobación del negocio.

## 12. Referencias técnicas oficiales

- WooCommerce Store API: https://developer.woocommerce.com/docs/apis/store-api/
- WooCommerce Cart API: https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/cart/
- WooCommerce Checkout API: https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/checkout/
- Figma MCP tools: https://developers.figma.com/docs/figma-mcp-server/tools-and-prompts/
- Figma `create_new_file` skill: https://github.com/figma/mcp-server-guide/blob/main/skills/figma-create-new-file/SKILL.md
- Referencia principal del diseño: imagen suministrada por el usuario en esta conversación.