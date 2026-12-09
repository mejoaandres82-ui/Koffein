# Koffein Store

**Estado:** especificación de producto; frontend independiente aún no implementado.

## Propósito

La tienda vende café en grano y presentaciones publicadas por Koffein. No duplica el menú de bebidas/alimentos del local ni crea un segundo sistema de pagos.

## Autoridad comercial

- Fuente de producto/precio/variación/stock: WooCommerce de Koffein.
- API pública de experiencia: WooCommerce Store API.
- Carrito y checkout: sesión o Cart-Token de WooCommerce.
- Pago: gateway configurado actualmente en WooCommerce.
- Administración: nunca desde el navegador; las claves REST administrativas no se exponen.

La página oficial ya presenta el café El Mirador con opciones de presentación y flujo de carrito. El primer sprint debe inspeccionar todos los productos reales y el gateway activo, sin inventar stock ni precios.

## Stack propuesto

- Next.js + React + TypeScript para SEO, rutas de producto y páginas de colección.
- shadcn/ui + Radix como primitives accesibles, con diseño editorial propio.
- Motion para microinteracciones y GSAP únicamente para una secuencia narrativa de portada/producto si la prueba demuestra valor.
- WooCommerce Store API para catálogo, variaciones, carrito y checkout.
- Cloudflare para deploy cuando el build SSR/SSG elegido pase una prueba real.

## Pantallas

- Home / identidad de casa tostadora.
- Colección / cafés publicados y filtros.
- Producto / origen, proceso, presentación, molienda si existe, disponibilidad y precio real.
- Guía / molienda, preparación y conservación.
- Cart / checkout / confirmación real de pedido.

## Criterios de aceptación

1. El producto y las variaciones se obtienen del backend, no de un array de precios manual.
2. Añadir/quitar/cambiar cantidad actualiza el mismo carrito WooCommerce.
3. El checkout completa con el gateway ya configurado y muestra el resultado real.
4. No se simulan pagos, pedidos, reseñas, stock, descuentos ni suscripciones no configuradas.
5. Mobile, teclado, reduced motion, accesibilidad, SEO y rendimiento quedan probados.
6. Un error de red o pago permite reintentar sin duplicar órdenes.

## No objetivos de esta primera versión

- Reemplazar WooCommerce por Medusa.
- Implementar pagos con claves en el frontend.
- Inventar suscripciones, membresías o programas de puntos.
- Compartir cesta de café en grano con la orden de alimentos de mesa.
