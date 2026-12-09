# Estándar premium de diseño — Koffein

## Identidad visual
- Preservar la identidad cálida: carbón `#110e0b`, crema `#f1e4d3`, cobre `#b87945`, superficie `#1c1712` y líneas cálidas.
- DM Serif Display para titulares y Figtree para interfaz y lectura.
- Fotografía real del establecimiento como protagonista. Hero: fotografía publicada en el dominio oficial de Koffein.
- No presentar los renders conceptuales 3D como fotografía real. Mantener la etiqueta «Concepto 3D» y su aclaración mientras no exista fotografía aprobada.
- Evitar halos, anillos, partículas, marcos decorativos, tarjetas clónicas y etiquetas artificiales en inglés.

## Recorrido
- Jerarquía: Hero → Visita → Carta → Encuentra tu café → Tostadora → Coffee Lab → Pie.
- Primera acción: «Explorar la carta». Segunda acción prioritaria: «Cómo llegar».
- Español mexicano natural. Evitar copy de plantilla.
- No inventar reseñas, premios, precios, existencias, recetas ni atributos sensoriales.
- La compra web sigue deshabilitada; no declarar que un pedido o pago ocurrió.

## Fotografía y datos
- Cada producto puede añadir `photoUrl`, `photoAlt` y `editorialDescription` al manifiesto.
- Prioridad: fotografía aprobada del manifiesto → imagen real de WooCommerce → póster conceptual 3D.
- Toda foto debe tener texto alternativo descriptivo. Un render debe identificarse como visualización conceptual.
- No añadir URL inventadas o imágenes genéricas en el manifiesto.

## Legibilidad, accesibilidad y movimiento
- Diseñar primero a 390 px; revisar también 768 y 1440 px, sin desbordamiento horizontal.
- Texto de lectura de al menos 16 px, interlineado cómodo y botones/controles táctiles de al menos 44 px.
- Contraste accesible, foco visible, navegación por teclado y textos alternativos descriptivos.
- Respetar `prefers-reduced-motion`; el contenido nunca dependerá de animaciones para ser visible.
- Hover solo para dispositivos con puntero fino. Transiciones específicas y discretas; sin rebotes ni escalados exagerados.

## Aceptación antes de publicación
1. Confirmar correspondencia y derechos de cada foto.
2. Revisar español, datos transcritos y notas de validación.
3. Probar 390, 768 y 1440 px, contraste, teclado y movimiento reducido.
4. Probar manifiesto, filtros, favoritos y fichas de producto.
5. Ejecutar `npm --prefix apps/koffein-storefront run verify` y `npm --prefix apps/koffein-storefront run deploy:dry-run`.
