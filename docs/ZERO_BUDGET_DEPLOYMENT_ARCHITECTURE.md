# Arquitectura de despliegue Koffein — estado y siguiente paso

**Actualizado:** 9 de diciembre de 2026.

## Aplicaciones

| App | Estado | Hosting |
|---|---|---|
| Store | **Publicado**; build de producción y deploy correctos. Smoke test HTTP/visual y dominio personalizado pendientes. | Worker independiente `koffein`: `https://koffein.koffein.workers.dev`. KV `VINEXT_KV_CACHE` aprovisionado. |
| Menu | **Worker v10 activo al 100%**. | `https://koffein-digital-menu.koffein.workers.dev` |
| Control | **MVP local 0.1 implementado** como PWA de demostración. No se publica a Cloudflare ni está instalado en la sucursal. | Se ejecuta en loopback/PC local; IndexedDB y cache offline de interfaz. FloCafe/Electron y SQLite local siguen en evaluación. |

## Worker Menu

El Worker de Menu es `koffein-digital-menu`, publicado en Cloudflare Workers Static Assets. La versión 10 está activa con el 100% del tráfico. El bundle incluye el catálogo V15 (62 registros), el hero de grano animado, CSS/JS de la experiencia y recursos SVG necesarios.

Host:
https://koffein-digital-menu.koffein.workers.dev

Comandos desde la raíz:

~~~powershell
npm --prefix apps/koffein-storefront run verify
npm --prefix apps/koffein-storefront run deploy:dry-run
npm --prefix apps/koffein-storefront run deploy
~~~

Límites de Menu:
- No procesa pedido QR a Control.
- No descuenta inventario.
- No procesa pagos ni checkout de café.

## Store — primer slice

La app `apps/koffein-store` está integrada en `main`; usa vinext, React 19, Vite, TypeScript y WooCommerce Store API. El CI dedicado ejecuta:
- pnpm install
- vinext compatibility check
- TypeScript
- unit tests
- Cloudflare Worker build

El artefacto de build de Cloudflare se genera en `.cloudflare/output/v1`. **Store ya está publicado** como Worker `koffein`, versión `4b878697-18c7-4950-96aa-d7c58fa7ef32`, con 100% del tráfico. URL: `https://koffein.koffein.workers.dev`.

Workers Builds ya está conectado a `mejoaandres82-ui/Koffein`, rama `main`, root `/apps/koffein-store`, build `pnpm run build` y deploy `pnpm exec vinext-cloudflare deploy --skip-build`. El trigger y el Build Token `koffein build token` están configurados fuera del repositorio.

La app usa ISR/data cache; `kvDataAdapter()` y `VINEXT_KV_CACHE: bindings.kv()` permiten que Cloudflare aprovisione el namespace `koffein-vinext-kv-cache` al desplegar. El Worker es independiente de `koffein-digital-menu` y el checkout de WooCommerce no se ha modificado.

Pendiente para Store: smoke test HTTP/visual de `/`, `/cafes` y `/cafe/:slug`, validación móvil/desktop de catálogo WooCommerce y configuración posterior de dominio personalizado. No se debe activar carrito/checkout headless hasta completar CORS, sesión, envío, gateway, webhooks y reintentos.

La configuración source-of-truth está en `apps/koffein-store/cloudflare.config.ts` y `apps/koffein-store/vite.config.ts`. No apuntar este despliegue al Worker de Menu.

## Control local-first

El MVP está en `apps/koffein-control`. Para ejecutarlo: `npm --prefix apps/koffein-control start` y abrir `http://localhost:4173`; para validar: `npm --prefix apps/koffein-control run check`. Incluye POS/KDS demo, inventario, procurement, recetas/costos, caja, auditoría y manual, con persistencia IndexedDB y service worker para cache offline de la interfaz. Todos los datos son ficticios; el MVP no administra dinero ni inventario real.

No desplegar este MVP a Workers ni exponerlo en Internet. Es una consola interna de prueba; no tiene autenticación ni API segura. El siguiente paso es runtime local Windows con SQLite/migraciones, roles server-side y piloto con hardware/red LAN. No exponer API/POS/KDS por Internet. Utilizar Cloudflare Tunnel + Access solo con identidad y políticas verificadas. La integración QR futura usará API autenticada, idempotencia y cola/outbox.

La evaluación de FloCafe está en `docs/FLOCAFE_CONTROL_SPIKE.md`. Build Electron, ocho grupos de pruebas y un instalador Windows unsigned pasaron en CI para el commit fijado. El proceso de proveedores/órdenes de compra no está cubierto integralmente; se añadieron contratos propios en `packages/koffein-contracts`. El tax pack México es comunitario y no acredita CFDI/SAT. Antes de fork/uso real siguen pendientes instalación física, impresoras/LAN, restore, flujo de compras y revisión contable. El manual SOP de Koffein sigue siendo borrador.

## Reglas de release

1. Build y tests verdes.
2. Verificar el artefacto de build del app afectado.
3. Desplegar el Worker correcto, nunca sobre el Worker de otra app.
4. Verificar endpoint y recursos de producción. Para Store, el Worker y el KV están publicados; smoke test HTTP/visual sigue pendiente.
5. Probar Store API, checkout real o pedido QR según el flujo habilitado.
6. Probar backups, recuperación y permisos antes de producción.
7. No activar pedidos/pagos/inventario hasta completar pruebas end-to-end.
