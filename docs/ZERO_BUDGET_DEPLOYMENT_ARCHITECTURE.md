# Arquitectura de despliegue Koffein — estado y siguiente paso

**Actualizado:** 9 de diciembre de 2026.

## Aplicaciones

| App | Estado | Hosting |
|---|---|---|
| Store | Primer slice headless compilado y validado en CI; aún no publicado. | Worker independiente `koffein-store` pendiente de conexión GitHub en Workers Builds. |
| Menu | **Worker v10 activo al 100%**. | `https://koffein-digital-menu.koffein.workers.dev` |
| Control | Especificación y manual SOP borrador; no desplegado ni instalado. | Evaluación de FloCafe en Windows; local-first. |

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

El artefacto de build de Cloudflare se genera en `.cloudflare/output/v1`. No se ha publicado el Worker.

**Bloqueo observado:** Workers Builds API de la cuenta responde que el proyecto está desconectado de GitHub (`This project is disconnected from your Git account`) al intentar crear la conexión del repositorio. No hay repo connections ni build tokens registrados para esta cuenta. No se ha creado un secreto ni un token ficticio.

Para publicar Store:
1. En Cloudflare, conectar GitHub y seleccionar `mejoaandres82-ui/Koffein`.
2. Crear Worker Build para el nombre `koffein-store`.
3. Root directory `/`, branch `main`.
4. Build command: `pnpm --dir apps/koffein-store install --no-frozen-lockfile && pnpm --dir apps/koffein-store run build`.
5. Deploy command: `pnpm --dir apps/koffein-store exec vinext-cloudflare deploy`.
6. Confirmar el Build Token/trigger y probar el Worker público.

La configuración de source-of-truth de Worker está en `apps/koffein-store/cloudflare.config.ts`. No apuntar este despliegue al Worker de Menu.

## Control local-first

Control sigue como sistema interno. No exponer API/POS/KDS por Internet. Utilizar Cloudflare Tunnel + Access solo con identidad y políticas verificadas. La integración QR futura usará API autenticada, idempotencia y cola/outbox.

La evaluación de FloCafe está en `docs/FLOCAFE_CONTROL_SPIKE.md`; requiere prueba local en Windows antes de decidir fork. El manual SOP de Koffein es borrador y requiere validación del personal.

## Reglas de release

1. Build y tests verdes.
2. Verificar el artefacto de build del app afectado.
3. Desplegar el Worker correcto, nunca sobre el Worker de otra app.
4. Verificar endpoint y recursos de producción.
5. Probar Store API, checkout real o pedido QR según el flujo habilitado.
6. Probar backups, recuperación y permisos antes de producción.
7. No activar pedidos/pagos/inventario hasta completar pruebas end-to-end.
