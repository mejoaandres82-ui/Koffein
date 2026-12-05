# Implementación V12 — Registro de ejecución

**Fecha:** 2026-12-05  
**Rama:** \`feat/v12-segmented-menu-foundation\`  
**Estado:** primera base frontend implementada; no es todavía una tienda conectada a producción.

## Fuente y alcance

El plan de implementación V12 del proyecto identifica un prototipo \`koffein_segmented_premium_menu_v11.html\` y un catálogo V11 de 62 registros. Esos dos archivos no aparecen entre los artefactos accesibles al ejecutar esta implementación. Se conservó el V10 histórico y se implementó una base nueva a partir de la arquitectura V11/V12, la carta transcrita por el propietario y las referencias visuales disponibles.

## Implementado

- Menú nativo HTML/CSS/JavaScript, sin framework ni dependencias obligatorias.
- Navegación primaria: Bebidas, Alimentos, Café en grano y Extras.
- 62 registros con 37 bebidas, 14 alimentos, 6 registros de café y 5 extras.
- 10 subcategorías de bebidas, 3 de alimentos, 2 de café y 1 de extras.
- Filtros, búsqueda, tarjetas, detalle accesible, cantidades y selección local persistida con fallback seguro cuando localStorage no está disponible.
- Fotografía conceptual generada en un atlas WebP liviano; recortes 2.5D y tilt discreto en tarjetas.
- Logo oficial cargado como recurso externo, sin recrearlo con IA.
- Los conflictos de precios, nombres y datos ilegibles quedan señalados.
- Café de origen con enlace a la ficha oficial de cada producto.

## No conectado / pendiente

- WooCommerce Store API, IDs de producto/variación, Nonce/Cart Token, checkout y pagos.
- Pedido real. La selección actual es local y solo copia una consulta para la barra.
- Figma editable.
- Modelos GLB/GLTF y escenas Three.js. El primer corte utiliza fotografía 2.5D.
- Fotografía final aprobada por Koffein; las imágenes integradas son conceptuales.
- Verificación completa de responsive, teclado, lectores de pantalla y navegación en un entorno HTTPS público.

## Validación

Ejecutar \`npm test\` para verificar integridad y conteos del catálogo. Ejecutar \`npm run dev\` para abrir el prototipo en \`http://127.0.0.1:4173\`.
