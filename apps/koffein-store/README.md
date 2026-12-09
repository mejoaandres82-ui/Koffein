# Koffein Store

**Estado:** primer slice implementado e integrado en `main`. Compatibilidad vinext, TypeScript, pruebas unitarias y build de Cloudflare pasan en GitHub Actions. **Publicado en Cloudflare Workers** como `koffein`, versión `4b878697-18c7-4950-96aa-d7c58fa7ef32`, con `VINEXT_KV_CACHE` aprovisionado. URL pública: `https://koffein.koffein.workers.dev`. El smoke test visual/HTTP desde un navegador externo sigue pendiente de confirmación.

## Autoridad comercial

- WooCommerce de Koffein en `https://koffein.mx` es la autoridad de productos, variaciones, precios, disponibilidad, carrito, checkout, envío y pagos.
- Las fichas oficiales publican cafés con precio variable por presentación y atributos de peso/molienda.
- La app consulta catálogo mediante la WooCommerce Store API pública: `/wp-json/wc/store/v1/products`.
- No se usan claves administrativas ni claves de pago en el frontend.
- En esta primera fase, los botones de compra abren la página oficial del producto; ahí se eligen peso/molienda y se usa el checkout existente.
- No se declara pago realizado, carrito sincronizado ni pedido confirmado desde esta app.

## Stack

- Next.js App Router API sobre vinext + Vite + Cloudflare Workers.
- React 19, TypeScript y Cloudflare Workers.
- CSS editorial propio, Bodoni Moda, Manrope y Space Mono.
- WooCommerce Store API para catálogo y páginas de producto.
- Node 22 + pnpm 11.1.1 en CI/build.

Cloudflare recomienda vinext para nuevas aplicaciones Next.js en Workers; vinext está en desarrollo activo. El proyecto queda aislado del runtime de Menu y Control y tiene CI dedicado.

## Rutas implementadas

- `/`: identidad de casa tostadora y colección destacada.
- `/cafes`: colección, búsqueda y precios publicados.
- `/cafe/:slug`: ficha del producto, atributos y acceso a la compra oficial.

## Integración de datos

- `WOOCOMMERCE_STORE_API_URL` puede apuntar a una Store API compatible; por defecto usa `https://koffein.mx/wp-json/wc/store/v1`.
- Los precios vienen de `prices.price` / `prices.price_range` y se convierten usando `currency_minor_unit`.
- Las imágenes, nombres, atributos y descripciones son los publicados por WooCommerce.
- Se cachea el GET de catálogo durante 120 segundos. Vinext usa `kvDataAdapter()` y el binding `VINEXT_KV_CACHE` en Workers KV para persistir el data cache/ISR.
- Si Store API falla, la app muestra un estado de error y un enlace a la tienda oficial; no presenta datos de demostración.
- El enlace de compra se valida para que solo abra `https://koffein.mx` y solo aparece para productos disponibles y comprables según WooCommerce.

## Lo que todavía no está habilitado

- Dominio personalizado de Store (el Worker ya responde en `workers.dev`; no se ha configurado `store.koffein.mx`).
- Carrito headless con Cart-Token.
- Checkout headless, gateway, envío o creación de pedidos desde este Worker.
- Suscripciones, membresías, descuentos o stock compartido con inventario de barra.

## Estado de publicación

Workers Builds está conectado a `mejoaandres82-ui/Koffein`, rama `main`, con root `/apps/koffein-store`. El Worker de Store se llama `koffein` y permanece separado de `koffein-digital-menu`. El primer build detectó la falta de caché persistente para ISR; se añadió `kvDataAdapter()` y Cloudflare aprovisionó `VINEXT_KV_CACHE` automáticamente. El despliegue final terminó con `Success: Build completed` y la versión quedó al 100% del tráfico del Worker.

Configuración de Workers Builds activa para esta app:
- Root directory: `/apps/koffein-store`
- Build command: `pnpm run build`
- Deploy command: `pnpm exec vinext-cloudflare deploy --skip-build`
- Worker name: `koffein` (Worker ya creado en Cloudflare; dedicado a Store y separado de `koffein-digital-menu`)
- Branch: `main`
- Build Token: `koffein build token`; el UUID se conserva únicamente en la configuración de Cloudflare.

`@vinext/cloudflare` compila y genera el Cloudflare Build Output; `--skip-build` permite que el comando de despliegue reutilice la salida validada por el Build command. La conexión GitHub, el trigger y el Build Token están configurados en Cloudflare, fuera del repositorio.

## Próxima fase

1. Ejecutar smoke test HTTP y visual de `/`, `/cafes` y `/cafe/:slug` en escritorio/móvil.
2. Validar producto/variantes, stock, precio e imágenes con datos reales de WooCommerce.
3. Configurar dominio personalizado de Store después del smoke test.
4. Implementar carrito headless con Cart-Token solo después de probar CORS/sesión, envío, gateway, webhook y reintentos en staging.
5. Mantener el checkout oficial como rollback hasta que la prueba end-to-end sea aprobada.

## Comandos

~~~powershell
pnpm --dir apps/koffein-store install
pnpm --dir apps/koffein-store run check:compat
pnpm --dir apps/koffein-store run typecheck
pnpm --dir apps/koffein-store test
pnpm --dir apps/koffein-store run build
~~~
