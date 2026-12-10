# NODALTRA Edge API

Worker de API independiente para NODALTRA. No reemplaza Store, Menu ni el Control Node/SQLite local.

## Runtime

- Cloudflare Workers + Hono para HTTP, validación y autorización.
- Vite + Cloudflare Vite plugin para build reproducible.
- PostgreSQL es la autoridad. Hyperdrive administra el pool de conexiones al PostgreSQL externo. El Worker crea un cliente corto de \`pg@8.16.3\` por operación; no conserva un Node Pool global.
- Supabase Auth verifica contraseñas y rota refresh tokens. El Worker valida JWT asimétricos localmente mediante JWKS. No utiliza service_role.
- PostgreSQL RLS, memberships, roles, scope bindings y permisos autorizan tenant y location.
- Commands reutiliza envelope, ledger de idempotencia, precios calculados en servidor, eventos append-only y Outbox.
- Cron proyecta \`order.accept\` al KDS mediante la Consumer Inbox. El primer adaptador procesa una ubicación piloto configurada; antes de muchos tenants se debe implementar un dispatcher global limitado.
- El Control SQLite existente permanece en loopback y no se empaqueta en este Worker.

## Dependencias externas

No hay proyecto PostgreSQL ni credenciales suministradas en esta sesión. Crea un proyecto Supabase Free, selecciona su región y configura un Hyperdrive en Cloudflare apuntando a PostgreSQL.

Variables y bindings:
- \`HYPERDRIVE\`: binding de Hyperdrive.
- \`SUPABASE_URL\`: URL del proyecto Supabase.
- \`SUPABASE_PUBLISHABLE_KEY\`: publishable key, nunca service_role.
- \`APP_ORIGIN\`: origen HTTPS exacto del navegador.
- \`BOOTSTRAP_SECRET\`: secreto de un solo uso de al menos 32 bytes.
- \`CATALOG_SYNC_SECRET\`, \`CATALOG_SYNC_TENANT_ID\`, \`CATALOG_SYNC_LOCATION_ID\`: opcionales para sincronización firmada del catálogo.
- \`NODALTRA_TENANT_ID\`, \`NODALTRA_LOCATION_ID\`: alcance del primer Cron del KDS.

Sirve \`/api/*\` en el mismo sitio/origen de la aplicación de navegador. Las cookies son HttpOnly, Secure y SameSite=Strict. No expongas secrets en Git, en Vite ni en el bundle del navegador.

## Configuración inicial

1. Crea el proyecto Supabase Free y elige la región PostgreSQL. Free puede pausar proyectos inactivos y no incluye respaldos diarios automáticos: sirve para desarrollo/piloto, no como garantía de disponibilidad.
2. Crea Hyperdrive apuntando a PostgreSQL. Protege el origen para aceptar conexiones de Hyperdrive y conserva las credenciales dentro de la configuración de Hyperdrive.
3. Ejecuta las migraciones 001–009 con una conexión propietaria separada:
   \`npm --prefix packages/nodaltra-postgres-command-ledger run migrate\`.
   Usa un rol runtime diferente, NOSUPERUSER, NOBYPASSRLS y sin propiedad de las tablas NODALTRA.
4. Configura \`CLOUDFLARE_HYPERDRIVE_ID\` para generar la configuración y crea en Cloudflare las variables/secrets de runtime. Usa secretos de Cloudflare para \`SUPABASE_PUBLISHABLE_KEY\`, \`BOOTSTRAP_SECRET\` y la firma de catálogo. La publishable key no es service_role.
5. Invita o crea el primer usuario desde Supabase Auth Dashboard. Inicia sesión en la aplicación y llama autenticado a \`POST /api/platform/bootstrap\` con \`bootstrapToken\`, \`tenantName\` y \`locationName\`. El endpoint crea tenant, sucursal, membership, rol owner y permisos en una transacción. Retira \`BOOTSTRAP_SECRET\` inmediatamente después.
6. Verifica \`/healthz\`, \`/readyz\`, \`/api/auth/me\`, registro de terminal, orden aceptada, ticket KDS, y pruebas de aislamiento antes de activar operaciones reales.

## Comandos

Requiere Node.js 22.23+.

\`\`\`sh
npm install --no-audit --no-fund
npm test
npm run build
npm run dev
\`\`\`

El deploy es fail-closed. Debe existir una conexión Hyperdrive real y valores de configuración de Supabase antes de ejecutar \`npm run deploy\`.

## API

- \`GET /healthz\`, \`GET /readyz\`
- \`POST /api/auth/login\`, \`POST /api/auth/refresh\`, \`POST /api/auth/logout\`
- \`GET /api/auth/me\`, \`GET /api/auth/scopes\`, \`GET /api/auth/bootstrap-status\`
- \`POST /api/platform/bootstrap\` (autenticado y de un solo uso)
- \`POST /api/commands\`
- \`GET /api/kitchen/overview\`, \`GET /api/kitchen/tickets\`, \`GET /api/kitchen/incoming-orders\`
- \`GET /api/devices\`, \`POST /api/devices/register\`, \`POST /api/devices/:deviceId/revoke\`
- \`POST /api/catalog/sync\` (HMAC con timestamp)

El cliente no puede enviar tenant, actor, usuario ni permisos en el sobre de comandos. Los headers de tenant/location solo seleccionan el scope; PostgreSQL comprueba que el usuario tenga membership activo y permisos. El actor procede del JWT verificado.

## Velocidad y consistencia

- La carga inicial del navegador debe ser independiente de PostgreSQL; este Worker es solo API y no renderiza la interfaz.
- Sirve archivos hashados desde la capa Static Assets o los Workers de Store/Menu existentes, no desde rutas Worker-first.
- Hyperdrive pooling reduce el costo de conexiones; no coloca automáticamente el Worker junto a PostgreSQL. Cuando conozcamos región de DB, configurar placement explícito.
- No cachear permisos, inventario, precios de confirmación, órdenes, caja ni estado de pagos.
- KDS overview entrega tickets y pedidos entrantes desde una sola sentencia SQL.
- Consultas parametrizadas, límites de filas, tiempo máximo de consulta y tamaño acotado de payload.

## Límites declarados

- El primer usuario debe existir previamente en Supabase Auth. No se expone auto-registro público ni se almacenan contraseñas en NODALTRA.
- El Cron se limita a una ubicación piloto hasta construir un dispatcher multi-tenant.
- No incluye captura de pago, CFDI/PAC, consumo de inventario, drivers de periféricos, respaldo automático, alertas ni consola de replay dead-letter.
- El KDS HTML existente sigue dentro del Control local; este Worker API no lo sirve ni publica Control.
- Las cuotas gratuitas tienen límites, pausas y sin SLA. Recalcula costos antes de convertir un piloto gratuito en un servicio comercial dependiente.