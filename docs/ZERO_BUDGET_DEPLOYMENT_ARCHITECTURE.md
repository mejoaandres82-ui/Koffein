# Arquitectura de despliegue Koffein — estado actual y siguiente paso

**Actualizado:** 9 de diciembre de 2026.

## Aplicaciones y despliegue

| Aplicación | Estado | Hosting previsto | Fuente de verdad |
|---|---|---|---|
| Koffein Store | La tienda oficial está en koffein.mx; este repositorio aún no contiene una nueva Store headless. | Mantener WooCommerce mientras se desarrolla un frontend premium conectado a Store API. | WooCommerce |
| Koffein Menu | App V15 publicada en Cloudflare Worker. | Workers Static Assets; Worker actual: koffein-digital-menu. | Catálogo V15 con estados de validación y futura API de Control |
| Koffein Control | Aún no desplegado ni conectado. | Local-first en el equipo/servidor del restaurante; acceso remoto solo detrás de Cloudflare Tunnel + Access. | Base operativa de Control |

## Worker actual

Host público del menú:
https://koffein-digital-menu.koffein.workers.dev

Configuración:
- apps/koffein-storefront/wrangler.jsonc
- assets generados desde apps/koffein-storefront/source-assets
- build script: apps/koffein-storefront/build.mjs
- Wrangler fijado en 4.171.1 por los scripts del paquete.

Comandos desde la raíz:

~~~powershell
npm --prefix apps/koffein-storefront run verify
npm --prefix apps/koffein-storefront run deploy:dry-run
npm --prefix apps/koffein-storefront run deploy
~~~

## Contenido del paquete de Menu

- Catálogo canónico V15 con 62 productos.
- HTML/CSS/JS y recomendaciones.
- SVG del grano de café y motion 2D propio.
- Sin modelos GLB, Three.js o model viewers en el paquete actual.
- Sin WooCommerce cart/checkout, pagos o pedido QR a Control.
- Sin movimientos automáticos de inventario.

Precios y disponibilidad transcritos no se convierten por sí solos en autorización comercial. La compra en línea de café sucede en la tienda oficial de Koffein; el menú del local permanece informativo hasta conectar y probar pedidos.

## Dominio y DNS

El Worker workers.dev es el host de Menu por ahora. Los nombres store.koffein.mx, menu.koffein.mx o control.koffein.mx son destinos propuestos, no dominios ya configurados. Antes de asignarlos hay que confirmar que la zona DNS de Koffein está disponible en la cuenta Cloudflare correcta y que no se interrumpe el sitio oficial.

## Control local-first y acceso remoto

- No exponer el puerto local del POS, API, SQLite, KDS o impresoras directamente a Internet.
- Para acceso remoto, instalar Cloudflare Tunnel en el servidor local y proteger la aplicación con Cloudflare Access, identidad y MFA.
- El QR público debe llamar a una API autenticada; nunca a SQLite ni a un endpoint de inventario abierto.
- Diseñar sincronización con outbox/idempotencia, log de errores y reintentos. Si el Internet cae, caja y cocina deben seguir operando y sincronizar después.
- Backups automáticos locales y remotos; probar la restauración antes de producción.

## Reglas de despliegue

1. Build y tests verdes.
2. Wrangler deploy --dry-run aprobado.
3. Verificar manifest y assets del release.
4. Desplegar el Worker de menú sin alterar la tienda oficial.
5. Verificar URL pública, scripts, CSS, manifiesto V15 y caché.
6. Store requiere una prueba de producto/variación/carrito/checkout con el gateway real.
7. Control requiere pruebas en red local, backup/restore, permisos y caída de Internet antes de conectarse con Menu.
8. No activar un flujo de pedido/pago/inventario hasta recorrerlo end-to-end en staging.

No subir tokens, API keys, credenciales de Cloudflare, claves WooCommerce o secretos de pago al repositorio ni al navegador.
