# Koffein Control

**Estado:** El workspace local 0.1 sigue siendo una demostración y no está aprobado para operar con dinero o inventario real. El KDS conectado es una pantalla separada que solo funciona cuando se configura PostgreSQL, autenticación y dispositivos registrados.

## KDS conectado a PostgreSQL\n\nLa pantalla independiente `http://localhost:4173/kds.html` consume `GET /api/kitchen/incoming-orders` y `GET /api/kitchen/tickets`; acepta pedidos `received` mediante `order.accept` y envía transiciones autenticadas a `POST /api/commands`. Los pedidos aceptados permanecen visibles como pendientes de proyección hasta que el worker crea el ticket de cocina. Requiere `KOFFEIN_REQUIRE_AUTH=true`, `DATABASE_URL`, ocho migraciones aplicadas, rol runtime de mínimo privilegio, permisos `operations.read` y `operations.manage`, y un dispositivo activo registrado en la sucursal. El propietario puede registrar el ID de la terminal desde la propia pantalla si su cuenta tiene `platform.organization.manage`; después el ID queda guardado en ese navegador. Los tickets se actualizan cada 8 segundos; las transiciones usan `aggregateVersion`, se rechazan si hay concurrencia y el servidor registra actor y auditoría. La pantalla no crea órdenes ni mezcla los tickets ficticios del tablero local.\n\n## Ejecutar el MVP

Requiere Node.js 22.13+ y no instala dependencias:

```bash
cd apps/koffein-control
npm start
```

Abre `http://localhost:4173`. Para validación automatizada:

```bash
npm run check
```

En Windows PowerShell también funciona `npm start` desde esta carpeta. La app se instala como PWA desde el navegador compatible. Los datos de prueba permanecen en IndexedDB de ese navegador; localStorage funciona como respaldo cuando IndexedDB no está disponible. El botón **Exportar respaldo** descarga el estado local como JSON; **Restaurar respaldo** valida formato, versión, estructura y rangos básicos antes de reemplazar los datos del navegador, con confirmación explícita. Las mutaciones operativas se aplican sobre una copia de trabajo y solo se publican al estado local después de que todas las validaciones pasan. **Restablecer demo** elimina los cambios locales y vuelve a cargar los datos de ejemplo.

## Módulos implementados

| Módulo | Funciones del MVP |
|---|---|
| Resumen | Ventas de muestra, órdenes activas, alertas de stock, compras por recibir y actividad reciente. |
| Servicio / POS | Crear órdenes para mesa, mostrador y para llevar desde un catálogo de productos ficticio. |
| Barra & cocina | Tablero local de demostración por cola, preparación y listo; confirmar entrega. |\n| KDS conectado | Pantalla independiente autenticada; tickets PostgreSQL, terminal registrada, transiciones versionadas y auditoría de servidor. |
| Inventario | Existencias por unidad base, entradas, mermas y libro de movimientos. |
| Compras | Directorio de proveedores, órdenes, aprobación y recepción parcial; el stock aumenta solo por la cantidad aceptada. |
| Recetas & costos | Desglose ilustrativo por porción y estimación de costo de insumos. |
| Caja | Abrir turno, fondo, entradas/retiros, efectivo esperado, arqueo y cortes históricos simulados. |
| Auditoría | Eventos locales de acciones operativas y exportación del respaldo. |
| Manual | Diez plantillas SOP iniciales que requieren aprobación del establecimiento. |

### Invariantes ya modelados en los flujos demo

- Antes de iniciar preparación se suman los requerimientos de todas las recetas de la orden y se valida el stock completo.
- Si falta un ingrediente, el ticket no inicia y no se realiza ningún descuento parcial.
- El consumo de receta se registra una sola vez por orden; un reintento no duplica movimientos.
- Las entradas, consumos por receta y mermas generan eventos separados en el libro de movimientos.
- Una recepción parcial no cierra una orden hasta registrar todo el saldo; solo la cantidad aceptada se suma al stock.
- Una orden queda completada cuando está entregada y el cobro de prueba está marcado como capturado.
- Los cortes de caja conservan esperado, contado y diferencia.

## Estado de datos: demostración

**Todos los registros visibles son ficticios.** Productos, importes, recetas, cantidades, ventas, proveedores, órdenes y pagos no fueron confirmados por Koffein. No usar los datos ni los costos para operar, comprar, preparar bebidas, informar al cliente o tomar decisiones financieras.

## Qué falta antes de un piloto real

- Determinar si el runtime definitivo reutilizará FloCafe/Electron o será una app local propia con SQLite.
- Validar físicamente catálogo, gramajes, rendimientos, unidades, stock inicial, proveedores, precios y políticas.
- Migraciones SQLite, API local autenticada, usuarios individuales, roles por acción y sucursal.
- Ledger/auditoría protegido en backend, idempotencia transaccional, backups y restauración probada.
- Impresoras, KDS, red LAN, operación sin Internet y recuperación.
- Validación de impuestos, recibos, CFDI/SAT y cierres con el responsable contable.
- Contrato autenticado para Menu QR; no está habilitado.

## Decisiones técnicas

El MVP es estático, sin dependencias y no se despliega a Cloudflare. La persistencia de navegador sirve para validar la experiencia; no equivale a una base de datos local de escritorio con garantías transaccionales. No tiene autenticación ni permisos reales. Los puertos POS/KDS no están expuestos a Internet y no deben publicarse.


## Núcleo local SQLite · fase 1

El servidor ahora inicializa una base SQLite persistente fuera del repositorio, por defecto en `~/.koffein-control/control.sqlite` (Windows: carpeta de usuario `.koffein-control`). Puedes cambiar la ruta con `KOFFEIN_CONTROL_DB`. Requiere Node.js **22.13+**; no instala paquetes externos. SQLite usa WAL, claves foráneas y transacciones `BEGIN IMMEDIATE`.

### API local

- `GET /api/health`: salud de SQLite y modo de journal.
- `GET /api/workspace?branchId=...&branchName=...`: carga el workspace persistido.
- `PUT /api/workspace`: guarda el workspace completo con versión optimista.
- `GET /api/operations?branchId=...`: versión de sucursal y libro de operaciones reciente.
- `POST /api/operations`: agrega una operación con `requestId` idempotente y `expectedVersion` optimista.

Tipos de evento aceptados: `order.created`, `order.sent_to_station`, `order.started`, `order.ready`, `order.delivered`, `payment.recorded`, `cash.opened`, `cash.movement_recorded`, `cash.closed`, `inventory.received`, `inventory.consumed`, `inventory.wasted`, `purchase_order.created`, `purchase_order.approved`, `purchase_order.received` y `recipe.versioned`.

La API escucha por defecto únicamente en `127.0.0.1`; rechaza hosts no locales y exige un Origin local exacto en escrituras. El payload tiene límite de 48 KB, y cada sucursal conserva una versión monotónica. Reintentar el mismo `requestId` devuelve la operación original; una versión desactualizada produce HTTP 409 sin escribir. No habilites `HOST=0.0.0.0` ni publiques este puerto.

**Alcance honesto de esta fase:** la interfaz ya utiliza SQLite local como almacenamiento primario del workspace. IndexedDB/localStorage conservan una copia de lectura y recuperación; si SQLite no está disponible, la interfaz entra en modo de solo lectura y rechaza mutaciones para no crear estados divergentes. Los endpoints del libro de operaciones son una base append-only, todavía no se emite un evento de dominio por cada acción de la interfaz. No existe autenticación individual de empleados, permisos por rol, sincronización remota ni validación de datos reales. Antes de un piloto se debe agregar identidad local, autorización por acción y eventos de dominio específicos.

## Evaluación FloCafe

[Evaluación técnica y pruebas Windows](../../docs/FLOCAFE_CONTROL_SPIKE.md) · [Repositorio upstream FloCafe](https://github.com/FreeOpenSourcePOS/FloCafe).

FloCafe sigue siendo candidato para el runtime local de escritorio. La build automatizada y las pruebas upstream pasaron en Windows CI, pero falta instalación física, periféricos, red LAN, compras/proveedores, revisión fiscal mexicana y restauración en equipo separado. El instalador unsigned de evaluación no es un producto personalizado aprobado para Koffein.


## AI Database Studio · fase 2

Abre `http://127.0.0.1:4173/database.html` o usa **Database Studio** en la navegación de Control. El módulo inspecciona el esquema SQLite y prepara propuestas de evolución con IA. Requiere configurar en el entorno del servidor:

- `KOFFEIN_AI_ENDPOINT`: URL HTTPS completa de un endpoint compatible con Chat Completions.
- `KOFFEIN_AI_API_KEY`: clave privada del proveedor (solo servidor).
- `KOFFEIN_AI_MODEL`: modelo disponible en ese proveedor.

Sin estas variables, la introspección funciona y la generación de propuestas queda deshabilitada con un mensaje explícito. La clave nunca se envía al navegador.

La IA solo puede proponer `create_table`, `add_column` y `create_index` mediante JSON estructurado; el servidor genera SQL y rechaza SQL libre, borrados, operaciones destructivas y cambios a tablas internas. Una persona debe aplicar cada propuesta. Antes de ejecutar una migración, SQLite crea automáticamente una copia consistente con `VACUUM INTO` en la misma carpeta de la base; la ruta se guarda en el historial. La migración y su auditoría se registran dentro de una transacción.


### Auditoría evolutiva automática

Database Studio añade un diagnóstico de solo lectura que comprueba integridad SQLite, claves foráneas, índices de columnas relacionales, tamaños agregados de tablas y distribución de eventos. No lee ni envía filas de clientes, pedidos o pagos al proveedor.

- Manual: botón **Auditoría IA** en Database Studio.
- Automático: el servidor ejecuta una auditoría 15 segundos después del arranque y luego cada 24 horas (ajustable con `KOFFEIN_DB_AUDIT_INTERVAL_HOURS`, entre 6 y 168 horas).
- La auditoría puede guardar recomendaciones y crear una propuesta estructurada. **Nunca aplica migraciones automáticamente**; la aprobación sigue siendo humana.
- Si SQLite detecta un problema crítico de integridad, la auditoría bloquea la generación de cambios.
- Los análisis quedan guardados en `database_analyses` para consultar el historial.

La auditoría automática solo se activa cuando las tres variables del proveedor de IA están configuradas. La herramienta sigue funcionando en modo de inspección local sin credenciales.

La cobertura automatizada incluye el upgrade del ledger de migraciones y la validación del monitor de salud de SQLite.


## NODALTRA Enterprise Core · foundation 1

La base SQLite local incorpora la primera proyección del núcleo empresarial:

- Tenant, entidad legal, unidad de negocio y ubicación.
- Identidad global de usuario y membresía por tenant.
- Catálogo de permisos, roles por tenant y asignaciones con ámbito de tenant o ubicación.
- Claves foráneas compuestas para impedir que una membresía de una organización reciba un rol o una ubicación de otra.
- Migración idempotente de sucursales existentes hacia el tenant de demostración de Koffein.
- Roles iniciales de demostración: propietario, gerencia y operación.

**Límite de seguridad:** esta entrega crea el modelo relacional y valida integridad entre tenants; todavía no implementa inicio de sesión, gestión de sesiones, autenticación de empleados ni middleware de autorización. El API continúa siendo local y no debe exponerse a Internet. Los roles sembrados son datos de referencia, no controles activos sobre las acciones del POS. No es todavía multi-tenancy de producción.

La migración conserva las sucursales y workspaces existentes. Cada sucursal heredada se asigna explícitamente al tenant koffein-demo; no se inventan usuarios ni membresías. Las nuevas sucursales creadas por el runtime local también quedan asociadas al entorno demo hasta que exista el flujo autenticado de alta de organizaciones.


## Identity & Access · HTTP foundation

La rama de autenticación incorpora rutas locales para completar el primer ciclo de identidad:

- `GET /api/auth/bootstrap-status`: indica si falta crear el primer usuario y si el servidor tiene configurada la credencial de bootstrap y la sucursal.
- `POST /api/auth/bootstrap`: crea **una sola vez** al primer propietario, su membresía activa, el rol owner y la credencial scrypt dentro de una transacción. El secreto de bootstrap nunca se devuelve.
- `POST /api/auth/login`: verifica correo y contraseña, aplica el bloqueo incremental ya definido por Identity Access y emite una sesión opaca.
- `GET /api/auth/me`: valida la cookie de sesión; opcionalmente recibe `tenantId` y `locationId` para resolver la membresía y permisos del lado servidor.
- `POST /api/auth/logout`: revoca la sesión y expira la cookie.

### Configuración de primer arranque

Configura estas variables **solo en el entorno local del servidor**, antes de arrancarlo:

- `KOFFEIN_BOOTSTRAP_TOKEN`: secreto aleatorio de al menos 32 caracteres; se usa una sola vez.
- `KOFFEIN_BOOTSTRAP_LOCATION_ID`: ID de una ubicación activa existente en el tenant elegido.
- `KOFFEIN_BOOTSTRAP_TENANT_ID`: opcional; por defecto `tenant-koffein-demo`.
- `KOFFEIN_COOKIE_SECURE=true`: activa el atributo Secure cuando se sirve detrás de HTTPS. En localhost HTTP se omite para permitir desarrollo.

La cookie es host-only, HttpOnly, SameSite=Strict y Path=/api; el token no se persiste en claro. El bootstrap exige Origin local y compara el secreto en tiempo constante. El usuario inicial recibe el rol owner del tenant configurado. No envíes el secreto de bootstrap desde una página pública ni lo guardes en el repositorio.

### Límite importante de esta entrega

Esta fase implementa y prueba las rutas de identidad y la resolución de contexto, **pero todavía no instala middleware de sesión/permiso sobre las rutas operativas preexistentes**. Esas rutas siguen siendo parte del MVP local de demostración y no deben considerarse protegidas por el simple hecho de que exista login. Mantén Control enlazado a loopback y no lo publiques por Tunnel, proxy o LAN. El siguiente cambio debe proteger cada endpoint con permisos explícitos, sustituir los actor IDs enviados por el cliente por la identidad autenticada y probar el aislamiento tenant/location antes de cualquier piloto.


### Middleware de autorización por endpoint

Configura `KOFFEIN_REQUIRE_AUTH=true` para activar el enforcement en la API local. Con esta opción:

- `GET /api/health` permanece público y no revela identidad.
- Las rutas de bootstrap/login/logout conservan sus controles propios.
- Cualquier otra ruta API exige sesión activa y los headers `x-tenant-id` y `x-location-id`.
- El servidor resuelve la membresía y permisos desde SQLite. Los headers solo seleccionan el ámbito solicitado; nunca conceden acceso.
- Las lecturas operativas requieren `operations.read`; las escrituras requieren `operations.manage`.
- Las rutas `/api/database/*` requieren `platform.organization.manage`.
- Las rutas por sucursal comprueban que el branch pertenezca exactamente al tenant y ubicación seleccionados.
- En `POST /api/operations`, el actor del registro se sustituye por el ID del usuario autenticado; el actor enviado por el navegador se ignora. Las decisiones de aplicar/rechazar propuestas también registran el usuario autenticado.

La opción permanece desactivada por defecto para no romper la demo local existente mientras se integra el login de interfaz. Antes de activarla para usuarios finales, la aplicación cliente debe implementar pantalla de inicio de sesión y selección de tenant/ubicación. Aunque el middleware esté disponible, sigue sin ser una autorización de producción: el backend es SQLite local, las rutas no representan todavía un dominio completo de políticas, y el servicio debe permanecer en loopback.


### Login de navegador

Cuando `KOFFEIN_REQUIRE_AUTH=true`, Control y Database Studio cargan el módulo local `auth-ui.mjs` antes de inicializar sus vistas. La interfaz presenta el formulario de login o el alta inicial de propietario, conserva únicamente la selección no secreta de tenant/ubicación en sessionStorage y añade los headers de ámbito a las solicitudes locales. Si hay varias sucursales autorizadas, el operador debe elegir una. La cookie de sesión permanece HttpOnly y nunca se expone a JavaScript.

La pantalla no se activa cuando el enforcement está desactivado; así la demo heredada conserva su comportamiento. El selector no concede permisos: el servidor vuelve a validar la membresía, el rol y la sucursal en cada solicitud.


El servidor asegura que la sucursal demo `branch-queretaro-demo` y su ubicación existan antes del bootstrap inicial. El cliente Control actual todavía opera una sola sucursal demo; por eso filtra el selector de sesión a la ubicación correspondiente. La selección multi-sucursal completa será parte del workspace multi-branch, no se simula en esta pantalla.


## Runtime PostgreSQL opcional (NODALTRA)

El MVP local continúa funcionando sin dependencias PostgreSQL cuando no existe `DATABASE_URL`. Para habilitar el backend de comandos, instala la dependencia del paquete ledger y configura un rol runtime dedicado:

- PostgreSQL 16.
- Rol de aplicación `NOSUPERUSER NOBYPASSRLS`; no uses el propietario ni un superusuario en Control.
- Ejecuta primero las migraciones desde `packages/nodaltra-postgres-command-ledger` con `NODALTRA_MIGRATION_DATABASE_URL` y `NODALTRA_APP_DB_ROLE`.
- Instala dependencias del paquete ledger con `npm install` en esa carpeta.
- En Control define `DATABASE_URL` con el usuario runtime y `KOFFEIN_REQUIRE_AUTH=true`.

Al iniciar, Control comprueba que el usuario PostgreSQL no sea superusuario ni tenga `BYPASSRLS`, y que las ocho migraciones estén presentes con sus checksums originales. Si alguna condición falla, Control no inicia el runtime de comandos. El proceso continúa enlazado a loopback; no lo expongas mediante túneles públicos. El pool se cierra durante SIGINT/SIGTERM.

La configuración no activa pagos, CFDI, consumo de inventario ni despliega el worker de cocina. Esos flujos permanecen deshabilitados hasta integrar sus fuentes de verdad y supervisión.
