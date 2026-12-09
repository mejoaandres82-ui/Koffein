# Koffein Store

**Estado:** primer slice headless implementado en esta rama; pendiente de CI, despliegue y validación de la API real desde el Worker.

## Autoridad comercial

- WooCommerce de Koffein en `https://koffein.mx` es la autoridad de productos, variaciones, precios, disponibilidad, carrito, checkout, envío y pagos.
- La tienda oficial ya publica al menos tres cafés de especialidad con precio variable por presentación. Las fichas oficiales exponen SKU y atributos de peso/molienda.
- La app consulta catálogo mediante la WooCommerce Store API pública: `/wp-json/wc/store/v1/products`.
- No se usan claves administrativas ni claves de pago en el frontend.
- En esta primera fase, los botones de compra abren la página oficial del producto; ahí se eligen peso/molienda y se usa el checkout existente.
- No se declara pago realizado, carrito sincronizado ni pedido confirmado desde esta app.

## Stack

- Next.js App Router API sobre vinext + Vite + Cloudflare Workers.
- React 19, TypeScript y Cloudflare Workers.
- CSS editorial propio, tipografías Bodoni Moda, Manrope y Space Mono.
- WooCommerce Store API para catálogo y páginas de producto.
- Node 22 para CI/build.

Cloudflare recomienda vinext para nuevas aplicaciones Next.js en Workers; vinext está en desarrollo activo, por lo que el proyecto tiene una validación aislada de compatibilidad/build y no comparte runtime con Menu o Control.

## Rutas entregadas en esta fase

- `/`: identidad de casa tostadora y colección destacada.
- `/cafes`: colección, búsqueda y precios publicados.
- `/cafe/:slug`: ficha del producto, atributos y acceso a la compra oficial.

## Integración de datos

- `WOOCOMMERCE_STORE_API_URL` puede apuntar a una Store API compatible; por defecto usa `https://koffein.mx/wp-json/wc/store/v1`.
- Los precios vienen de `prices.price` / `prices.price_range` y se convierten usando `currency_minor_unit`.
- Las imágenes, nombres, atributos y descripciones son los publicados por WooCommerce.
- Se cachea el GET de catálogo durante 120 segundos.
- Si Store API falla, la app muestra un estado de error y un enlace a la tienda oficial; no presenta datos de demostración.

## Lo que todavía no está habilitado

- Carrito headless con Cart-Token.
- Checkout headless, gateway, envío o creación de pedidos desde este Worker.
- Suscripciones, membresías, descuentos o stock compartido con inventario de barra.

## Próxima fase

1. Pasar CI, compatibilidad de vinext y build reproducible.
2. Publicar en un Worker separado del Menu.
3. Probar productos/variantes, disponibilidad y precios contra la tienda.
4. Implementar carrito headless con Cart-Token y checkout solo después de probar CORS/sesión, shipping, gateway, webhook y reintentos en staging.
5. Mantener el checkout oficial como rollback hasta que la prueba end-to-end sea aprobada.

## Comandos

~~~powershell
npm install --prefix apps/koffein-store
npm run check:compat --prefix apps/koffein-store
npm run build --prefix apps/koffein-store
~~~
