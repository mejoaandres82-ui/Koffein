# Koffein — ecosistema digital

Koffein se desarrolla como tres aplicaciones conectadas, no como una única interfaz que mezcla clientes y operación.

## Aplicaciones

| Producto | Público | Propósito | Estado |
|---|---|---|---|
| [Koffein Store](apps/koffein-store/README.md) | Clientes | Marca, café en grano, presentaciones, carrito y checkout sobre la tienda WooCommerce existente. | Especificación; frontend independiente pendiente. |
| [Koffein Menu](apps/koffein-storefront/) | Clientes del local | Menú gastronómico, 62 registros V15, filtros, favoritos, recomendaciones y QR preparado para integración futura. | App publicada en Cloudflare Workers; compra web deshabilitada dentro del menú. |
| [Koffein Control](apps/koffein-control/README.md) | Propietario y equipo | POS, mesas, cocina, compras, inventario, recetas, proveedores, caja, merma, finanzas, auditoría y manual operativo. | Especificación; evaluación de FloCafe como base. |

## Decisiones principales

- La tienda oficial ya tiene productos de café en grano y flujo de carrito. WooCommerce sigue como fuente de verdad de producto, variación, precio comercial, checkout y pago mientras no exista una razón real para migrarlo.
- Menu y Store son dos recorridos diferentes: una bebida preparada en barra es un pedido del restaurante; una bolsa de café es una compra online.
- Control es autoridad de servicio/inventario/caja. El navegador público no descuenta existencias ni declara pagos.
- No se vuelve a incluir Three.js, visores 3D ni modelos GLB en la experiencia pública actual.
- Los datos transcritos, precios conflictivos, ingredientes y especificaciones alimentarias permanecen marcados para validación.
- Cualquier aplicación interna debe verificar permisos en servidor, dejar auditoría y poder operar en modo local si cae Internet.

## Investigación y arquitectura

- [Investigación de repositorios GitHub, estrellas y licencias](docs/GITHUB_REPOSITORY_RESEARCH_2026-12-09.md)
- [Arquitectura del ecosistema de tres aplicaciones](docs/KOFFEIN_ECOSYSTEM_ARCHITECTURE.md)
- [Estándar premium de diseño](docs/KOFFEIN_PREMIUM_DESIGN_STANDARD.md)
- [Guía de contenido del menú](docs/KOFFEIN_MENU_CONTENT_GUIDE.md)
- [Transcripción y estados de validación del menú](docs/MENU_TRANSCRIPTION.md)
- [Seguridad](docs/SECURITY_AUDIT.md)
- [Despliegue actual en Cloudflare](docs/ZERO_BUDGET_DEPLOYMENT_ARCHITECTURE.md)

## Menú digital actual

La ruta de código se llama históricamente apps/koffein-storefront aunque representa **Koffein Menu**, no la tienda de café en grano. Contiene:
- Catálogo V15 con 62 registros.
- Filtros por segmento y subcategoría, búsqueda, favoritos y recomendaciones.
- Tarjetas con hook, valor, ingredientes y ficha alimentaria.
- Carga progresiva de 8 productos por página.
- Motion 2D propio en SVG/CSS, parallax suave y fallback reduced-motion.
- Cero modelos GLB o runtime 3D en el paquete publicado.

Límites actuales:
- No procesa pedidos QR a Control.
- No descuenta inventario de cocina.
- No está conectado al carrito o checkout de WooCommerce.
- Los precios/datos transcritos deben validarse por el establecimiento.

## Desarrollo y validación del menú

Requiere Node.js 20 o superior.

Desde la raíz del repositorio:

~~~powershell
npm --prefix apps/koffein-storefront run verify
npm --prefix apps/koffein-storefront run deploy:dry-run
~~~

Para publicar el Worker actual:

~~~powershell
npm --prefix apps/koffein-storefront run deploy
~~~

Nunca subas credenciales a GitHub ni las pegues en chat. Los nuevos proyectos Store y Control tendrán instrucciones y pipelines separados cuando se implemente su primer código ejecutable.

## Contratos compartidos

packages/koffein-contracts contiene esquemas iniciales para producto, pedido de servicio y movimiento de inventario. Son contratos de diseño; aún no están conectados al runtime. Deben validarse, versionarse y probarse antes de ser consumidos por Store, Menu o Control.
