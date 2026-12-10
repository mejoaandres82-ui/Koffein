# NODALTRA Edge Application

Worker de aplicación de NODALTRA: sirve la SPA mediante Static Assets y expone la API Hono en el mismo origen. No reemplaza Store, Menu ni el Control Node/SQLite local.

## Runtime

- Cloudflare Workers + Hono para HTTP, validación y autorización.
- Vite + Cloudflare Vite plugin para build reproducible.
- PostgreSQL es la autoridad. Hyperdrive administra el pool de conexiones al PostgreSQL externo. El Worker crea un cliente corto de \`pg@8.16.3\` por operación; no conserva un Node Pool global.
- Supabase Auth verifica contraseñas y rota refresh tokens. El Worker valida JWT asimétricos localmente mediante JWKS. No utiliza service_role.
- PostgreSQL RLS, memberships, roles, scope bindings y permisos autorizan tenant y location.
- Commands reutiliza envelope, ledger de idempotencia, precios calculados en servidor, eventos append-only y Outbox.
- Cron ejecuta un dispatcher multiempresa que descubre scopes activos con `order.accept` pendiente mediante una función SQL de metadatos mínimos y proyecta a KDS mediante Consumer Inbox.
- El Control SQLite existente permanece en loopback y no se empaqueta en este Worker.

## Dependencias externas

No hay proyecto PostgreSQL ni credenciales suministradas en esta sesión. Crea un proyecto Supabase Free, selecciona su región y configura un Hyperdrive en Cloudflare apuntando a PostgreSQL.

Variables y bindings:
- \`HYPERDRIVE\`: binding de Hyperdrive.
- \`SUPABASE_URL\`: \`https://upjnqzfwujoebzwekpiw.supabase.co\` (proyecto conectado para NODALTRA).
- \`SUPABASE_PUBLISHABLE_KEY\`: la clave \`sb_publishable_...\` de ese proyecto. Se envía únicamente en el encabezado \`apikey\`; el JWT del usuario viaja por separado en \`Authorization: Bearer\`. Nunca sustituyas esta clave por \`sb_secret_\` ni por \`service_role\`.
- \`APP_ORIGIN\`: origen HTTPS exacto del navegador.
- \`BOOTSTRAP_SECRET\`: secreto de un solo uso de al menos 32 bytes.
- \`CATALOG_SYNC_SECRET\`, \`CATALOG_SYNC_TENANT_ID\`, \`CATALOG_SYNC_LOCATION_ID\`: opcionales para sincronización firmada del catálogo.

El proyecto Supabase y el tipo de clave publishable ya están identificados. Configura ambos valores en el entorno del Worker; la clave publishable no concede privilegios de administrador, pero se mantiene fuera del repositorio para que la configuración sea reproducible por entorno. El preflight de deploy ahora rechaza claves que no comiencen con \`sb_publishable_\`.

Sirve \`/api/*\` en el mismo sitio/origen de la aplicación de navegador. Las cookies son HttpOnly, Secure y SameSite=Strict. No expongas credenciales administrativas, claves \`sb_secret_\`, contraseñas PostgreSQL ni secretos de bootstrap en Git, Vite ni el bundle del navegador.
## Configuración inicial

1. Crea el proyecto Supabase Free y elige la región PostgreSQL. Free puede pausar proyectos inactivos y no incluye respaldos diarios automáticos: sirve para desarrollo/piloto, no como garantía de disponibilidad.
2. Crea Hyperdrive apuntando a PostgreSQL. Protege el origen para aceptar conexiones de Hyperdrive y conserva las credenciales dentro de la configuración de Hyperdrive.
3. Ejecuta las migraciones 001–013 con una conexión propietaria separada:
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

## Backups cifrados en R2

Se incluye `.github/workflows/nodaltra-postgres-backup.yml` (diario a las 06:17 UTC y manual) y scripts de backup/restore. No está activo hasta agregar estos GitHub Secrets/Variables:
- Secrets: `SUPABASE_BACKUP_DATABASE_URL`, `NODALTRA_BACKUP_AGE_RECIPIENT`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY`.
- Variable: `NODALTRA_BACKUP_BUCKET`.
- Crea previamente un bucket R2 y una clave S3 con permisos de lectura/escritura/listado/borrado solo para ese bucket. La clave de cifrado `age` privada debe permanecer offline; solo su recipient público se configura en GitHub.
- El script genera formato custom de pg_dump, cifra antes de salir del runner, sube el objeto cifrado y conserva 14 días. El borrado por retención se limita al prefijo `postgresql/` y el proceso falla si no puede completar el listado o si la retención supera 9 GiB. Antes de cifrar valida el archivo con `pg_restore --list`; después de subirlo, consulta `head-object` y compara tamaño y metadata SHA-256 del objeto remoto. Esto verifica el archivo almacenado, pero no sustituye un ensayo de restauración real.
- Para restaurar: instala `age`, `awscli` y `postgresql-client`; define `NODALTRA_AGE_IDENTITY_FILE` con la clave privada offline, `BACKUP_OBJECT_KEY`, credenciales R2 y una base de datos vacía/desechable como `RESTORE_DATABASE_URL`. Exige `RESTORE_CONFIRMATION=RESTORE_TO_EMPTY_OR_DISPOSABLE_DATABASE`. Después recrea el rol runtime y vuelve a aplicar permisos; no conecta el Worker automáticamente.

No se ha ejecutado un backup: no existen las credenciales Supabase/R2 en el entorno actual. La inclusión del workflow no equivale a contar con una copia verificada. Antes de datos reales se debe hacer una restauración de ensayo y registrar su resultado.

## Rate limiting

The Worker declares two native Cloudflare Rate Limiting bindings:

- `AUTH_LOGIN_LIMITER`: 10 login attempts per 60 seconds per Cloudflare client IP.
- `MUTATION_LIMITER`: 60 sensitive POST operations per 60 seconds per Cloudflare client IP, sharing one bucket across commands, bootstrap, terminal administration, inventory and invitation writes.

The middleware uses `cf-connecting-ip` supplied by Cloudflare and does not trust client-provided `X-Forwarded-For`. Requests over the threshold receive HTTP 429 with `Retry-After`. If a configured limiter fails, protected login/write paths fail closed with HTTP 503.

Cloudflare's in-Worker rate limiter is approximate and scoped to each Cloudflare location, not a globally strict counter. Treat it as an abuse-resistance layer, not as authorization, account-level fraud control or a billing quota. Keep the provider's own authentication protections and add zone-level WAF rules when a production hostname is configured. Local unit tests may omit bindings; production configuration declares both bindings unconditionally.

## API

- \`GET /healthz\`, \`GET /readyz\`
- \`POST /api/auth/login\`, \`POST /api/auth/refresh\`, \`POST /api/auth/logout\`
- \`GET /api/auth/me\`, \`GET /api/auth/scopes\`, \`GET /api/auth/bootstrap-status\`
- \`POST /api/platform/bootstrap\` (autenticado y de un solo uso)
- \`POST /api/commands\`
- \`GET /api/kitchen/overview\`, \`GET /api/kitchen/tickets\`, \`GET /api/kitchen/incoming-orders\`
- \`GET /api/devices\`, \`POST /api/devices/register\`, \`POST /api/devices/:deviceId/revoke\`
- `GET /api/inventory/overview`, `POST /api/inventory/items`, `POST /api/inventory/recipes`, `POST /api/inventory/movements`
- `GET /api/members`, `POST /api/members/:membershipId/suspend`
- `GET /api/members/roles`, `GET /api/members/invitations`, `POST /api/members/invitations`, `POST /api/members/invitations/:invitationId/revoke`, `POST /api/members/invitations/accept`
- \`POST /api/catalog/sync\` (HMAC con timestamp)

El cliente no puede enviar tenant, actor, usuario ni permisos en el sobre de comandos. Los headers de tenant/location solo seleccionan el scope; PostgreSQL comprueba que el usuario tenga membership activo y permisos. El actor procede del JWT verificado.


## Administración de miembros

La migración 013 añade funciones SQL SECURITY DEFINER para listar miembros por alcance y suspender membresías. La lista exige team.manage y limita a Gerente a su sucursal (más miembros con alcance tenant); el Propietario puede ver toda la organización. La suspensión exige platform.organization.manage con binding tenant-wide, no permite suspender la propia sesión y protege al último propietario activo. El runtime recibe EXECUTE únicamente, nunca BYPASSRLS ni propiedad de tablas.

## Dispatcher multiempresa de eventos

La migración 012 instala la función PostgreSQL nodaltra_list_dispatch_scopes. Es SECURITY DEFINER, fija search_path, fuerza row_security=off y devuelve únicamente tenant/location IDs activos que tienen eventos order.accept vencidos en Outbox; nunca devuelve payloads. PUBLIC no puede ejecutarla; el runner concede EXECUTE al rol runtime. El rol de migración debe ser propietario/BYPASSRLS para crear esta función; el rol runtime sigue siendo NOSUPERUSER/NOBYPASSRLS y no propietario de tablas.


## Membresías e invitaciones

La migración 011 agrega invitaciones por organización con token aleatorio de 256 bits; PostgreSQL almacena únicamente SHA-256 del token, nunca el enlace en claro. Cada invitación tiene rol, alcance tenant/sucursal, expiración de siete días, revocación y aceptación de un solo uso. El invitado debe tener una cuenta Supabase Auth y confirmar el mismo correo al que se envió el enlace. El token viaja en el fragmento URL (#), no en query strings ni en solicitudes HTTP/Referer. El bootstrap crea roles Propietario, Gerente, Operador y Solo lectura. La gestión de equipo requiere team.manage; el Gerente puede invitar/revocar solo dentro de su sucursal y no puede asignar permisos que no posee. El Propietario puede invitar a toda la organización. El panel Equipo permite crear invitaciones, copiar el enlace y revocar pendientes. El envío de correo no está conectado: el propietario comparte manualmente el enlace generado. Los permisos del rol asignado no pueden superar los permisos que posee quien invita.

Endpoints: GET /api/members/roles, GET /api/members/invitations, POST /api/members/invitations, POST /api/members/invitations/:invitationId/revoke y POST /api/members/invitations/accept. La aceptación verifica el correo confirmado consultando Supabase Auth y crea membership + role binding + aceptación de invitación en una sola transacción.

## Inventario transaccional

La migración 010 incorpora ingredientes por sucursal, saldos, puntos mínimos de reposición, recetas versionadas y un ledger append-only de movimientos. Las cantidades se guardan con seis decimales en unidades base (g, ml, unit); el dashboard marca los ingredientes cuyo saldo positivo configurado cayó por debajo del punto de reposición. las conversiones deben realizarse antes de registrar movimientos. Las recetas marcan explícitamente los productos del catálogo como inventario-controlado. Al aceptar una orden de un producto controlado, exige receta y descuenta sus ingredientes dentro de la misma transacción que cambia su estado, guarda receipt, evento y outbox; receta ausente o stock insuficiente revierte la aceptación completa. La orden puede permanecer en estado received mientras se verifica disponibilidad. Si el ticket se cancela antes de ready, la misma transacción cancela la orden y registra movimientos de reversión por cada consumo, conservando producto y versión de receta. Las claves de idempotencia de movimientos son únicas por tenant/sucursal y se revalidan después de bloquear el saldo para cubrir reintentos concurrentes.

Flujo de configuración: crear ingrediente con POST /api/inventory/items (incluye reorderPoint); registrar existencia inicial con POST /api/inventory/movements (movementType: receipt, direction: in, quantity, unitCostMinor, idempotencyKey); asociar receta con POST /api/inventory/recipes (productId, components: [{ingredientId, quantity}]). Las salidas manuales y mermas requieren dirección out. Consultar saldos e historial con GET /api/inventory/overview. Todas las rutas requieren sesión, scope de sucursal y operations.read u operations.manage; las escrituras exigen Origin válido y rate limit de borde.
## Velocidad y consistencia

- La carga inicial del navegador es independiente de PostgreSQL. La shell SPA y sus archivos hashados se sirven desde Static Assets; las rutas `/api/*`, `/healthz` y `/readyz` ejecutan el Worker.
- `APP_ORIGIN` debe coincidir exactamente con el origen público desde el que se sirve la SPA; en el despliegue inicial es `https://nodaltra-api.koffein.workers.dev`.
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

## CI/CD y despliegue verificado

El workflow `.github/workflows/nodaltra-cloudflare-api.yml` ejecuta automáticamente pruebas unitarias, compilación, presupuesto de assets, validación de scripts y pruebas de integración PostgreSQL/RLS. El job de despliegue solo se habilita cuando la variable de repositorio `NODALTRA_ENABLE_DEPLOY=true`; siempre depende de que `verify` termine correctamente.

Configuración requerida en GitHub → Settings → Secrets and variables → Actions:

- Secrets: `CLOUDFLARE_API_TOKEN`, `SUPABASE_PUBLISHABLE_KEY`; `BOOTSTRAP_SECRET` es opcional y solo se necesita durante el alta inicial del primer propietario.
- Variables: `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_HYPERDRIVE_ID`, `NODALTRA_ENABLE_DEPLOY=true`.

El job despliega con la versión de `cf` fijada en `package.json`, escribe el archivo temporal de secretos fuera del repositorio y ejecuta `scripts/smoke-test-deployment.mjs`. El smoke test exige que la shell SPA responda, que `/healthz` confirme el Worker y que `/readyz` confirme una consulta real a PostgreSQL a través de Hyperdrive. Si cualquiera falla, el job queda en error.

No se debe habilitar el despliegue hasta haber agregado y revisado los Secrets y Variables indicados. Nunca se deben guardar tokens, claves ni archivos `.env` en Git.
