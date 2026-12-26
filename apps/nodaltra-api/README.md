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

Proyecto Supabase conectado: `https://upjnqzfwujoebzwekpiw.supabase.co`. Hyperdrive `nodaltra-postgres` ya está creado en Cloudflare y apunta al PostgreSQL de ese proyecto. No recrees estos recursos; conserva el ID configurado en GitHub Actions.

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

1. El proyecto Supabase y Hyperdrive ya existen; verifica su estado antes de realizar cambios de infraestructura.
2. Las migraciones 001–016 están versionadas; confirma el estado real con el runner antes de asumir que la base está actualizada. Para futuras migraciones, usa una conexión propietaria separada:
   \`npm --prefix packages/nodaltra-postgres-command-ledger run migrate\`.
   Usa un rol runtime diferente, NOSUPERUSER, NOBYPASSRLS y sin propiedad de las tablas NODALTRA.
4. Configura \`CLOUDFLARE_HYPERDRIVE_ID\` para generar la configuración y crea en Cloudflare las variables/secrets de runtime. Usa secretos de Cloudflare para \`SUPABASE_PUBLISHABLE_KEY\`, \`BOOTSTRAP_SECRET\` y la firma de catálogo. La publishable key no es service_role.
4. Invita o crea el primer usuario desde Supabase Auth Dashboard. Inicia sesión en la aplicación y llama autenticado a \`POST /api/platform/bootstrap\` con \`bootstrapToken\`, \`tenantName\` y \`locationName\`. El endpoint crea tenant, sucursal, membership, rol owner y permisos en una transacción. Retira \`BOOTSTRAP_SECRET\` inmediatamente después.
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

## Backups PostgreSQL cifrados en GitHub Actions

El flujo vigente utiliza GitHub Actions y artefactos cifrados con `age`. No requiere activar R2 ni agregar una tarjeta.

Configuración en GitHub → Settings → Secrets and variables → Actions:
- Secret `SUPABASE_BACKUP_DATABASE_URL`: URI PostgreSQL de Supabase con SSL y permisos de lectura para los esquemas/tablas que deban respaldarse.
- Variable `NODALTRA_BACKUP_AGE_RECIPIENT`: recipient público `age1...` correspondiente a una identidad privada generada y guardada fuera de GitHub.
- La identidad privada `age` se conserva offline y solo se usa para restaurar. Si se pierde, los respaldos no podrán descifrarse.

El workflow genera un dump PostgreSQL en formato custom, valida su estructura, cifra antes de subirlo, y verifica SHA-256/tamaño mediante un manifiesto. Los artefactos expiran a los 14 días.

**Aviso de privacidad:** este repositorio es público. Los artefactos de Actions pueden ser accesibles para personas con acceso de lectura al repositorio; por eso solo se sube el ciphertext cifrado, nunca dumps en claro, claves privadas ni credenciales. El nombre, tamaño y manifiesto del respaldo no son confidenciales. Si no se acepta esa exposición de metadatos/ciphertext, no debe ejecutarse este flujo mientras el repositorio siga público.

El schedule diario (06:17 UTC) y `workflow_dispatch` solo pueden ejecutarse cuando el workflow esté disponible en la rama por defecto de GitHub. La rama de desarrollo actual valida scripts y CI, pero no activa el schedule por sí sola. Una ejecución exitosa que suba el artefacto tampoco demuestra recuperación: antes de declarar recuperación validada debe completarse un restore en una base separada y desechable.

Para restaurar, descarga el artefacto completo, extrae el dump cifrado y el manifiesto, y ejecuta `scripts/restore-postgres-from-artifact.sh` con `RESTORE_DATABASE_URL`, `BACKUP_ARTIFACT_DIR`, `NODALTRA_AGE_IDENTITY_FILE` y `RESTORE_CONFIRMATION=RESTORE_TO_EMPTY_OR_DISPOSABLE_DATABASE`. El script verifica manifiesto, nombre, tamaño y SHA-256 antes de descifrar y restaurar.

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
- `GET /api/agro/economic-intelligence?state=MX-QRO` (usuario autenticado + scope + `operations.read`; lectura de referencias INEGI/SIAP/SNIIM)
- `GET /api/agro/livestock?state=MX-QRO` (usuario autenticado + scope + `operations.read`; lectura de producción pecuaria SIAP e indicadores INEGI)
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

## Modelos de negocio configurables

El paquete `@nodaltra/business-models` ofrece perfiles iniciales para cafetería/tostador, restaurante, panadería/obrador, proveedor/distribuidor, productor/fabricante y operación híbrida. Cada perfil define canales, ajustes e inventario por giro. Los cambios se guardan por tenant con versión e historial inmutable mediante la migración 015. Las rutas operativas comprueban en servidor que el módulo requerido esté implementado y habilitado; los módulos planeados no se pueden activar. El inventario comercial/de mercancía y el modo mixto siguen pendientes.

## Límites declarados

- El primer usuario debe existir previamente en Supabase Auth. No se expone auto-registro público ni se almacenan contraseñas en NODALTRA.
- El Worker tiene un dispatcher Outbox multi-tenant programado con fan-out limitado; la entrega se prueba en CI y requiere validación operacional con tráfico real.
- No incluye pagos/caja, CFDI/PAC, inventario de mercancía/producto terminado, compras B2B, producción por lotes ni drivers de periféricos. El inventario disponible es ledger de ingredientes/recetas. No hay restore real de Supabase probado ni SLO/RPO/RTO garantizados.
- El KDS HTML existente sigue dentro del Control local; este Worker API no lo sirve ni publica Control.
- Las cuotas gratuitas tienen límites, pausas y sin SLA. Recalcula costos antes de convertir un piloto gratuito en un servicio comercial dependiente.

## CI/CD y despliegue verificado

El workflow `.github/workflows/nodaltra-cloudflare-api.yml` ejecuta automáticamente pruebas unitarias, compilación, presupuesto de assets, validación de scripts y pruebas de integración PostgreSQL/RLS. Los pushes y PRs ejecutan verificación; el job de producción se reserva para `workflow_dispatch` desde la rama de infraestructura y siempre depende de que `verify` termine correctamente.

Configuración requerida en GitHub → Settings → Secrets and variables → Actions:

- Secrets: `CLOUDFLARE_API_TOKEN`, `SUPABASE_PUBLISHABLE_KEY`. El secreto `BOOTSTRAP_SECRET` no forma parte del despliegue rutinario.
- Variables: `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_HYPERDRIVE_ID`.

El job de producción solo se ejecuta mediante `workflow_dispatch` desde la rama de infraestructura; los pushes ejecutan verificación, no despliegan. El job despliega con la versión de `cf` fijada en `package.json`, escribe el archivo temporal de secretos fuera del repositorio y ejecuta `scripts/smoke-test-deployment.mjs`. El smoke test exige que la shell SPA responda, que `/healthz` confirme el Worker y que `/readyz` confirme una consulta real a PostgreSQL a través de Hyperdrive. Si cualquiera falla, el job queda en error.

No se debe habilitar el despliegue hasta haber agregado y revisado los Secrets y Variables indicados. Nunca se deben guardar tokens, claves ni archivos `.env` en Git.


## Inteligencia económica Agro (referencias oficiales)

La migración 021 incorpora un corte de INPC, INPP, SIAP, PIBE, ITAEE, EAIM, canasta alimentaria y cotizaciones SNIIM del Mercado de Abasto de Querétaro. Consulta el diseño, los valores iniciales, fuentes y metodología en [NODALTRA Agro — inteligencia económica oficial](../../docs/NODALTRA_AGRO_OFFICIAL_ECONOMIC_INTELLIGENCE.md).

La ruta `GET /api/agro/economic-intelligence?state=MX-QRO` es de solo lectura, requiere sesión y `operations.read`, devuelve fechas de corte y conserva separados precios al consumidor, precios al productor y cotizaciones mayoristas. Los valores cargados son snapshots oficiales fechados, no un feed en tiempo real. Los conectores automáticos de actualización aún no están desplegados.


## Inteligencia pecuaria oficial

La migración 022 agrega `nodaltra_agro_ref_livestock_production`, con especies, productos, etapas, volumen, precio medio rural, valor, peso vivo/canal, sacrificio e inventario. La primera carga incluye valor SIACON 2025 nacional/Querétaro, volúmenes IVF de diciembre de 2025 y los indicadores oficiales de 2026. Ver [NODALTRA Agro — inteligencia pecuaria oficial](../../docs/NODALTRA_AGRO_LIVESTOCK_INTELLIGENCE.md).

La ruta `GET /api/agro/livestock?state=MX-QRO` es de solo lectura, requiere sesión, scope y `operations.read`. Conserva las unidades y periodos originales; no confunde INPC, INPP y precio medio rural. La descarga e importación completa del CSV municipal de cierre pecuario 2025 y la programación de actualizaciones quedan pendientes.


## NODALTRA Acompaña — experiencia guiada para productores

La ruta `/campo` sirve una experiencia móvil simplificada y separada de la consola operativa `/`. Reutiliza la sesión Supabase Auth, memberships, scope de tenant/sucursal y PostgreSQL del Worker; no crea otro sistema de identidad ni otra base.

Capacidades de la primera entrega:
- Inicio con cuatro tareas expresadas en lenguaje cotidiano: preparar una solicitud de venta, registrar producción, solicitar transporte y pedir ayuda.
- Flujos guiados paso a paso con instrucciones breves, botones grandes, progreso, volver atrás, omitir campos opcionales y resumen antes de enviar.
- Resaltado del control activo con «Muéstrame dónde tocar» y lectura de las instrucciones mediante SpeechSynthesis del navegador.
- Dictado opcional mediante Web Speech Recognition, cuando el navegador lo soporte y el usuario pulse el botón. La disponibilidad y el tratamiento del audio dependen del navegador/proveedor; NODALTRA no guarda grabaciones.
- Borradores locales en el dispositivo para continuar después. No se sincronizan ni cifran en esta versión; en teléfonos compartidos, otros usuarios del mismo perfil del navegador podrían verlos.
- Envío explícito tras revisión y consentimiento, incluyendo el nombre y correo verificado de la cuenta para seguimiento. La solicitud recibida no crea una oferta publicada, no confirma comprador, precio, contrato, pago ni transporte.

API: `POST /api/field/intakes`. Requiere sesión autenticada, correo verificado por Supabase, Origin permitido, scope activo y permiso específico `field.intake.submit`. El rol `Productor` no recibe permisos operativos ni administrativos. Las invitaciones asignadas a ese rol generan un enlace que abre `/campo` directamente; el enlace se comparte por el responsable de la organización y caduca a los siete días. El destinatario necesita una cuenta Supabase con correo verificado; la invitación actual no crea ni envía automáticamente una cuenta. La bandeja `GET /api/field/intakes` requiere `team.manage`; solo usuarios con `team.manage` (propietarios/gerentes) pueden revisar solicitudes y datos de contacto. Los usuarios operativos pueden ver sus propios registros por RLS, pero no consultar la bandeja global. El servidor valida una lista blanca de cuatro tipos, límites de texto/tamaño, unidades, cantidades y fechas. Tenant, sucursal y usuario se obtienen de la sesión/scope autorizado, no del cuerpo. Los registros se guardan en `nodaltra_field_intakes` mediante la migración 027, con RLS por tenant/sucursal/creador, claves idempotentes y privilegios runtime solo SELECT/INSERT.

Límites deliberados: esta versión no usa un LLM, no ejecuta agentes autónomos, no busca ni contacta compradores, no calcula ofertas, no gestiona pagos, no carga fotografías y no funciona sin conexión para el primer inicio. Los flujos son deterministas y versionables; una integración de modelos podrá añadirse después detrás de contratos de herramientas autorizadas, nunca con acceso SQL libre. La consola administrativa incorpora una bandeja de solicitudes limitada al permiso `team.manage` y al tenant/sucursal seleccionados.

Para probar localmente:
```sh
npm test
npm run build
npm run check:budget
``

La experiencia está en desarrollo en una rama independiente. No se ha desplegado en producción.
