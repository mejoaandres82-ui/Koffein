# NODALTRA — plataforma operativa para redes productivas

Este es el monorepo central de NODALTRA. La línea activa prioriza productores agrícolas y pecuarios, pérdidas y producción, inteligencia económica, comercialización B2B, logística y automatización de servicios. La experiencia de campo se desarrolla en la aplicación NODALTRA Edge.

## Capacidades activas del producto

- **NODALTRA Agro:** inteligencia económica y pecuaria con datos oficiales, API protegida y metodologías documentadas.
- **NODALTRA Acompaña:** experiencia guiada para productores en `/campo`, con tareas paso a paso, ayuda contextual, voz opcional, borradores locales y envío de solicitudes con autorización explícita.
- **NODALTRA Edge API:** Cloudflare Workers + Hono, autenticación Supabase, PostgreSQL/Hyperdrive, autorización por organización/sucursal y RLS.
- **Arquitectura:** contratos de dominio, ledger, idempotencia y controles de seguridad documentados.

Especificación de Acompaña: [docs/NODALTRA_ACOMPANA_SPEC.md](docs/NODALTRA_ACOMPANA_SPEC.md).

## Contexto técnico heredado de Koffein — no es la vertical activa de NODALTRA

Los siguientes directorios y documentos conservan trabajo realizado para el cliente Koffein. Se mantienen como contexto técnico/histórico y no definen el alcance comercial actual de NODALTRA. La vertical de restaurantes permanece fuera del alcance activo y no debe ampliarse, desplegarse ni utilizarse en demostraciones de NODALTRA sin autorización expresa.

## Aplicaciones

| Producto | Público | Propósito | Estado real |
|---|---|---|---|
| [Koffein Store](apps/koffein-store/README.md) | Clientes | Marca, cafés en grano, presentaciones y acceso al checkout comercial. | Primer slice Next.js/vinext conectado a WooCommerce; **Worker `koffein` publicado** en [koffein.koffein.workers.dev](https://koffein.koffein.workers.dev), con caché ISR en Workers KV. Smoke test visual y dominio personalizado pendientes. |
| [Koffein Menu](apps/koffein-storefront/) | Clientes del local | Carta gastronómica, 62 registros V15, filtros, favoritos, recomendaciones y QR preparado. | **Cloudflare Worker v10 publicado al 100%**: [Abrir Menu](https://koffein-digital-menu.koffein.workers.dev/). No procesa pedidos QR ni pagos. |
| [Koffein Control](apps/koffein-control/README.md) | Propietario y equipo | POS, mesas, cocina, inventario, recetas, compras, caja, merma, finanzas y manual. | **MVP local implementado** en `apps/koffein-control`: PWA instalable, POS/KDS demo, inventario ledger, compras con recepción parcial, recetas/costos, caja, auditoría, IndexedDB y modo offline de interfaz. No publicado ni habilitado para operación real. |

## Decisiones técnicas del trabajo heredado de Koffein

- La tienda oficial ya tiene café en grano, variaciones y checkout. WooCommerce sigue como fuente de verdad de producto, precio comercial, disponibilidad, carrito, envío y pago.
- Store y Menu son dos recorridos distintos: una bolsa de café es una compra online; una bebida preparada en barra es un pedido de restaurante.
- Control es autoridad de servicio/inventario/caja. El navegador público no descuenta existencias ni declara pagos.
- No se vuelve a incluir Three.js, visores 3D ni modelos GLB en la experiencia pública actual.
- Los datos transcritos, precios conflictivos, ingredientes y especificaciones alimentarias permanecen marcados para validación.
- Cualquier aplicación interna debe verificar permisos en servidor, dejar auditoría y poder operar en modo local si cae Internet.

## Investigación y arquitectura de NODALTRA

- [NODALTRA Enterprise Architecture Blueprint](docs/NODALTRA_ENTERPRISE_ARCHITECTURE_BLUEPRINT.md) — arquitectura objetivo multiempresa, dominios, modelo de datos, integridad, seguridad, infraestructura, operación offline, fases y criterios de aceptación.
- [NODALTRA execution gap analysis](docs/NODALTRA_EXECUTION_GAP_ANALYSIS.md) — auditoría del repositorio, CI, Worker/Hyperdrive, brechas priorizadas, dependencias y ruta de ejecución.
- [NODALTRA Agro — inteligencia económica oficial](docs/NODALTRA_AGRO_OFFICIAL_ECONOMIC_INTELLIGENCE.md) — INPC, INPP, SIAP, SNIIM Querétaro, PIBE, ITAEE, EAIM, metodología y API de solo lectura.
- [NODALTRA Agro — inteligencia pecuaria oficial](docs/NODALTRA_AGRO_LIVESTOCK_INTELLIGENCE.md) — producción por especie/producto, valor SIACON, IVF, INPC/INPP y API protegida.

- [Perfil comercial de Koffein y catálogo inicial de cafés](docs/KOFFEIN_BUSINESS_PROFILE.md)
- [Investigación de repositorios GitHub, estrellas y licencias](docs/GITHUB_REPOSITORY_RESEARCH_2026-12-09.md)
- [Arquitectura del ecosistema de tres aplicaciones](docs/KOFFEIN_ECOSYSTEM_ARCHITECTURE.md)
- [Evaluación técnica de FloCafe y spike Windows automatizado](docs/FLOCAFE_CONTROL_SPIKE.md)
- [Manual operativo Control v0.1 — borrador](docs/KOFFEIN_CONTROL_OPERATING_MANUAL_DRAFT.md)
- [Estándar premium de diseño](docs/KOFFEIN_PREMIUM_DESIGN_STANDARD.md)
- [Guía de contenido del menú](docs/KOFFEIN_MENU_CONTENT_GUIDE.md)
- [Transcripción y estados de validación del menú](docs/MENU_TRANSCRIPTION.md)
- [Contratos compartidos de catálogo, pedidos, inventario, compras, recetas y auditoría](packages/koffein-contracts/README.md)
- [Seguridad](docs/SECURITY_AUDIT.md)
- [Despliegue Cloudflare y estado de cada app](docs/ZERO_BUDGET_DEPLOYMENT_ARCHITECTURE.md)

## Menu — aplicación publicada

La ruta de código se llama históricamente `apps/koffein-storefront`, pero representa **Koffein Menu**, no la tienda de café en grano. Contiene:
- Catálogo V15 con 62 registros.
- Filtros por segmento y subcategoría, búsqueda, favoritos y recomendaciones.
- Tarjetas con hook, valor, ingredientes y ficha alimentaria.
- Carga progresiva de 8 productos por página.
- Hero del grano ilustrado, motion 2D SVG/CSS, parallax suave y fallback reduced-motion.
- Sin modelos GLB ni runtime 3D en el paquete publicado.

Límites:
- No procesa pedidos QR a Control.
- No descuenta inventario de cocina.
- No está conectado al carrito o checkout de WooCommerce.
- Los precios/datos transcritos deben validarse por el establecimiento.

## Store — primer slice integrado

La app independiente vive en `apps/koffein-store` y consulta la WooCommerce Store API del sitio oficial. Tiene:
- Home editorial.
- Colección y búsqueda de cafés publicados.
- Fichas por slug con precio, imágenes, descripción y atributos de WooCommerce.
- CTA que abre la página oficial del producto para seleccionar peso/molienda y usar checkout actual.
- Fallback cuando la API falla; no utiliza precios demo ni afirma pagos ficticios.

Build, compatibilidad vinext, TypeScript y pruebas unitarias pasan en CI. **Publicado** en `https://koffein.koffein.workers.dev` como Worker independiente. La compilación de producción y el despliegue de Cloudflare finalizaron correctamente; el smoke test HTTP/visual y dominio personalizado siguen pendientes. El Worker del Menu permanece separado y sin cambios.

## Control — MVP local implementado; piloto pendiente

El primer MVP funcional vive en `apps/koffein-control`. Incluye nueve espacios operativos: resumen, POS/servicio, KDS, inventario, compras, recetas/costos, caja, auditoría y manual. Permite crear órdenes demo, iniciar preparación con consumo de receta protegido contra doble descuento, generar entradas/mermas, emitir órdenes de compra, recibir parcial y conservar cortes de caja. Persiste en IndexedDB del navegador, tiene respaldo JSON y cache offline de la interfaz. Ejecuta `npm --prefix apps/koffein-control start` y abre `http://localhost:4173`; valida con `npm --prefix apps/koffein-control run check`.

**Límite importante:** todo catálogo, precio, stock, receta, proveedor, venta y pago está sembrado como demostración. La app no tiene autenticación, backend SQLite, sincronización, terminal, impresoras, impuestos, CFDI/SAT ni conexión al menú real. No debe usarse para operar el establecimiento ni publicarse como servicio público.

FloCafe (MIT, offline-first) sigue siendo el candidato de código base para evaluación del runtime de escritorio. El workflow Windows fijado al commit `d56d1494fda7275ce42138ee3f2d4db631055c0d` compiló frontend y runtime Electron, pasó ocho grupos de pruebas y generó un instalador Windows no firmado como artefacto de evaluación. Esto no equivale a instalación física, validación de proveedores/órdenes de compra ni aprobación fiscal mexicana. FloCafe cubre POS, inventario de insumos, recetas, costo de ingredientes, backup y operación offline; no se encontró un módulo integral de proveedores/órdenes de compra en el código inspeccionado. El paquete fiscal mexicano es comunitario y limitado, no certifica CFDI/SAT ni sustituye revisión contable.

El manual operativo v0.1 es un borrador de SOPs; no debe tratarse como una instrucción vigente hasta que Koffein valide los parámetros y lo apruebe.

## Desarrollo y validación del Menu

Requiere Node.js 20 o superior.

~~~powershell
npm --prefix apps/koffein-storefront run verify
npm --prefix apps/koffein-storefront run deploy:dry-run
~~~

Para publicar el Worker de Menu:

~~~powershell
npm --prefix apps/koffein-storefront run deploy
~~~

## Desarrollo y validación de Store

Requiere Node.js 22+ y pnpm 11.1.1.

~~~powershell
pnpm --dir apps/koffein-store install
pnpm --dir apps/koffein-store run check:compat
pnpm --dir apps/koffein-store run typecheck
pnpm --dir apps/koffein-store test
pnpm --dir apps/koffein-store run build
~~~

Store se despliega automáticamente desde Workers Builds con root `/apps/koffein-store`, build `pnpm run build` y deploy `pnpm exec vinext-cloudflare deploy --skip-build`. Su Worker independiente es `koffein`; no apuntar este build al Worker del Menu.

Nunca subas credenciales a GitHub ni las pegues en chat.

## Contratos compartidos

`packages/koffein-contracts` contiene nueve esquemas iniciales: producto, pedido de servicio, movimiento de inventario, proveedor, artículo de proveedor, orden de compra, recepción, receta versionada y evento de auditoría. Son contratos de diseño validados en CI; aún no están conectados al runtime. Deben versionarse y probarse antes de ser consumidos por Store, Menu o Control.


## NODALTRA authenticated command ingress

The Control API now includes an opt-in `POST /api/commands` ingress boundary. It is available only when `KOFFEIN_REQUIRE_AUTH=true` and a PostgreSQL-compatible command runtime is explicitly injected by the host process. The endpoint derives tenant, location and actor from the authenticated session; it rejects identity/scope fields in the client envelope.

The first domain handler is `order.submit`. It reads current active prices from the tenant/location catalog in PostgreSQL, ignores client-supplied price values, writes an immutable catalog snapshot and starts orders in `received` status. It does not mark orders as preparing, paid, or delivered. Catalog ingestion and device registration are separate trusted administrative workflows and are not exposed by this endpoint.

Apply migrations 001 and 002 in order to a dedicated PostgreSQL 16+ database using a controlled migration process. The catalog must be populated by a trusted catalog synchronization process before orders can be accepted. Do not expose Control outside loopback or enable live operations until real PostgreSQL/RLS integration tests, device registration, permission-specific domain policy, catalog reconciliation and operational monitoring are complete.
