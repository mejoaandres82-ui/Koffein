# Estándar premium de diseño — Koffein v2

Este estándar cubre Store, Menu y Control. Comparten identidad; no comparten densidad, navegación ni objetivo.

## Sistema de marca compartido

- Carbón/espresso: #100b08.
- Espresso secundario: #1b120d.
- Cobre: #9e704b.
- Oro cálido: #bd946b.
- Arena: #c3a080.
- Crema: #f2e8dc.
- Texto secundario: #b6a18b.
- Tipografía display editorial: Bodoni Moda.
- Interfaz/lectura: Manrope.
- Datos, códigos y microetiquetas: Space Mono.
- Evitar tipografías display en números, tablas, controles o texto largo.

## Store — marca y venta

- Fotografía real del café, tostadora, bolsa y origen como elemento principal.
- Composición editorial, tipografía amplia y espacios generosos.
- Las fichas deben hacer evidente origen, proceso y presentación cuando estén confirmados.
- El precio, stock, variaciones y checkout se leen de WooCommerce; nada de valores comerciales duplicados en el frontend.
- Animación cinematográfica limitada a la narrativa de marca y producto. La compra nunca puede quedar retrasada por motion.

## Menu — exploración gastronómica

- Diseñar primero a 390 px; probar también 768 y 1440 px.
- Fotografía por producto, jerarquía de nombre/precio, hook, valor, detalle, ingredientes y ficha alimentaria integrados en una tarjeta coherente.
- Categorías y filtros visibles; no ocultar la acción principal en hover.
- Las tarjetas pueden desplegar ingredientes y especificaciones sin superponerse ni bloquear scroll.
- Etiquetar fotografías temporales y datos no confirmados.
- Pedido QR debe mostrar claramente estado, mesa y siguiente acción; no sugerir pago/aceptación si Control no lo confirmó.

## Control — herramienta de trabajo

- La operación manda sobre el espectáculo visual: prioridad a lectura, rapidez, densidad y accesibilidad.
- Sidebar compacto, encabezado consistente, contenido en rejilla, tablas con columnas ajustables y filtros persistentes.
- Estados diferenciados por texto además de color; foco visible; botones táctiles y keyboard friendly.
- Los KPI indican fuente, intervalo, timestamp y si son reales o simulados.
- Formularios con validación por campo; acciones destructivas con confirmación y rastro de auditoría.
- Animaciones cortas de apertura/cambio de estado; sin parallax, hero narrativo, desplazamiento obligatorio ni elementos flotantes que oculten datos.

## Movimiento y microinteracciones

Selección técnica base:
- GSAP para una secuencia narrativa limitada de Store o una animación de marca que lo justifique.
- Motion para transiciones de UI, gestos y microinteracciones de Store/Control.
- dotLottie para ilustraciones 2D originales y aprobadas.
- Lenis solo como experimento opcional; nunca bloquear el scroll nativo.
- No Three.js, React Three Fiber ni modelos GLB en el piloto.

Reglas:
1. Respetar prefers-reduced-motion y ofrecer fallback estático.
2. No ocultar texto/contenido hasta que termine una animación.
3. Pausar animación fuera de pantalla si el runtime lo permite.
4. Animar transform/opacity cuando sea suficiente; evitar layout thrash.
5. No iniciar sonido sin acción expresa.
6. Evitar parallax en Control y en móviles de bajo rendimiento.
7. No usar assets de terceros sin verificar licencia, autoría y derecho de uso comercial.

## Aceptación visual

- 390, 768, 1024 y 1440 px sin scroll horizontal no intencional.
- Ningún texto o botón se solapa con imagen, navegación u otra tarjeta.
- Nombres y precios se leen en todos los estados; contenido expandible no se corta.
- Contraste, teclado, foco, texto alternativo y reduced motion aprobados.
- Las fotografías temporales están etiquetadas; las imágenes oficiales tienen derechos/atribución confirmados.
- No se usan reseñas, premios, claims sensoriales, precios, existencia o beneficios no documentados.
- Ejecutar tests/build y deploy dry-run del app que cambia antes de publicar.

