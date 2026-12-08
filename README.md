# Koffein Digital Menu

Producto independiente de menú digital de Koffein, preparado para Cloudflare Workers Static Assets.

## Producto incluido
- Experiencia web V15 y sus módulos funcionales.
- Catálogo estructurado de 62 productos (transcripción pendiente de validación comercial).
- 91 modelos GLB conceptuales y sus manifiestos.
- Coffee Lab, favoritos, recomendaciones, filtros y experiencia responsive.
- Configuración de Cloudflare Workers y pruebas de compilación.

## Límites funcionales actuales
- Es un menú exploratorio; no procesa pedidos, pagos ni checkout.
- No sincroniza inventario ni se conecta a FloCafe.
- Los precios y disponibilidad son datos transcritos y deben ser confirmados por Koffein.
- Los modelos 3D son conceptos/prototipos, no fotografías ni réplicas verificadas.

## Desarrollo y validación

Requiere Node.js 20 o superior.

Desde la raíz:

```powershell
npm --prefix apps/koffein-storefront run verify
npm --prefix apps/koffein-storefront run deploy:dry-run
```

## Publicación

Autentica Wrangler una sola vez y publica:

```powershell
npx --yes wrangler@4.171.1 login
npm --prefix apps/koffein-storefront run deploy
```

El Worker se llama `koffein-digital-menu`. Host previsto: `https://koffein-digital-menu.koffein.workers.dev`.

No subas credenciales al repositorio ni las compartas por chat. Consulta [la guía de despliegue](docs/ZERO_BUDGET_DEPLOYMENT_ARCHITECTURE.md).

## Estructura

- `apps/koffein-storefront/`: aplicación, build, pruebas y configuración Wrangler.
- `apps/koffein-storefront/source-assets/`: únicamente los activos consumidos por la experiencia web.
- `docs/`: documentación operativa, procedencia del menú, seguridad y aceptación.

Se retiraron del árbol de producto los prototipos históricos, investigación, generadores 3D y adaptadores de WordPress/WooCommerce. Su historial permanece en Git; no forman parte del paquete funcional.
