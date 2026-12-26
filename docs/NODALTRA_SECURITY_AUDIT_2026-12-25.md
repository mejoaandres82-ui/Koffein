# NODALTRA — auditoría de seguridad y fiabilidad

**Fecha:** 25 de diciembre de 2026 (hora local de Querétaro).  
**Alcance:** repositorio Koffein/NODALTRA, Worker de Cloudflare, los dos proyectos Supabase accesibles y estado de ramas/migraciones.  
**Objetivo funcional:** NODALTRA Agro. La vertical de restaurantes permanece fuera del alcance.

## Dictamen ejecutivo

**NODALTRA Agro no está desplegado.** Existe un staging agrícola con datos de referencia y esquema, pero no hay un Worker Agro en la cuenta Cloudflare ni una identidad login de runtime para ese staging. El Worker llamado `nodaltra-api` apunta a otro proyecto Supabase y ejecuta una versión anterior. No se debe redirigirlo ni lanzar tráfico Agro a ese Worker.

Se encontraron dos problemas reales de permisos:
1. En el proyecto Supabase conectado al Worker legacy, dos tablas de plataforma no tenían RLS/FORCE RLS.
2. En `nodaltra-staging`, los privilegios predeterminados de PostgreSQL concedían acceso amplio a `anon` y `authenticated` sobre tablas nuevas/privadas. RLS impedía ver filas sin scope, y las tablas sensibles inspeccionadas estaban vacías, pero el principio de mínimo privilegio no se cumplía.

**Correcciones aplicadas y verificadas:**
- Endurecimiento RLS/FORCE RLS en las dos tablas del proyecto legacy y fijación de search_path en tres funciones trigger.
- Allowlist de permisos públicos en staging: solo lectura de los cuatro datasets de referencia y las tres proyecciones públicas.
- Revocación de permisos de tabla/secuencias para `PUBLIC`, `anon` y `authenticated` sobre el resto del esquema público.
- Corrección de los default privileges para futuras tablas, secuencias y funciones creadas por el rol `postgres`.
- Políticas de ingestión limitadas al rol `nodaltra_agro_ingest`.
- Referencias públicas UUID separadas de los IDs internos; `anon` ya no puede leer los IDs internos de oferta/demanda/listing.
- Pruebas como rol `anon` y consulta de los asesores de seguridad de Supabase.

**La corrección de seguridad no equivale a autorización de lanzamiento.** Siguen faltando runtime Agro, identidad login, conciliación de los historiales de migraciones, pruebas E2E multi-tenant con un runtime real, protección de ramas y validación/restauración de backups.

## 1. Entornos encontrados

| Recurso | Estado comprobado | Consecuencia |
|---|---|---|
| Supabase `upjnqzfwujoebzwekpiw` | Proyecto usado por el Hyperdrive de `nodaltra-api` | No es el proyecto llamado `nodaltra-staging`. |
| Supabase `xsiwxnjrfnnlujgfctsn` | Proyecto `nodaltra-staging`, PostgreSQL 17.12 | Es el staging que contiene el esquema Agro y los datos oficiales de referencia. |
| Cloudflare Worker `nodaltra-api` | 100% de tráfico en una versión creada el 11 de diciembre de 2026 | Es el runtime legacy; no desplegar Agro aquí. |
| Cloudflare Workers | Solo se encontraron `koffein`, `koffein-digital-menu` y `nodaltra-api` | No existe un Worker `nodaltra-agro-api` en esta cuenta. |
| Hyperdrive `nodaltra-postgres` | Apunta a `upjnqzfwujoebzwekpiw`, usuario `nodaltra_app`, mTLS `verify-full` | No apunta a `nodaltra-staging`. |
| Código de desarrollo | Rama `feat/nodaltra-cloudflare-edge-runtime`, con cambios posteriores al despliegue del Worker | Código nuevo y runtime remoto no coinciden. |

La rama de desarrollo está muy divergida de `main` (547 commits por delante y 69 por detrás según GitHub). No abrir ni fusionar un PR de esa rama completa contra `main` sin reconciliar antes la historia. Tanto `main` como la rama de desarrollo reportaron protección de rama deshabilitada y sin required status checks.

## 2. Hallazgos y correcciones

### SEC-001 — RLS ausente en tablas de plataforma del proyecto legacy

**Severidad:** alta como hardening; no se confirmó lectura anónima.  
**Evidencia anterior:** `public.nodaltra_platform_state` y `public.nodaltra_schema_migrations` tenían RLS deshabilitado. `anon` y `authenticated` no tenían SELECT sobre ellas; por ello no se concluye que hubiera una fuga pública.  
**Corrección aplicada:** RLS y FORCE RLS activados; políticas limitadas a `nodaltra_app`; privilegios revocados de `PUBLIC`, `anon` y `authenticated`. Tres funciones trigger recibieron search_path fijo `pg_catalog, public`.  
**Verificación:** ambas tablas muestran RLS=true y FORCE RLS=true; `nodaltra_app` conserva SELECT y los roles de navegador no tienen SELECT.

### SEC-002 — Grants amplios por defecto en el staging Agro

**Severidad:** alta (riesgo latente de exposición/alteración); los registros sensibles consultados estaban vacíos y RLS no permitía ver tenants sin scope.  
**Causa raíz:** el default ACL de PostgreSQL para el rol `postgres` en el esquema `public` incluía privilegios de tabla/secuencia y EXECUTE para `anon` y `authenticated`. La migración anterior solo revocaba grants en familias concretas `nodaltra_agro_*`, `nodaltra_b2b_*` y `nodaltra_logistics_*`; tablas como tenants, memberships, perfiles y escenarios conservaban permisos demasiado amplios.

**Corrección aplicada en las migraciones 033 y 034:**
- revocar acceso de tabla y secuencias para roles públicos en todo `public`;
- retirar default grants futuros del rol `postgres`;
- permitir SELECT solamente en cuatro tablas oficiales de referencia y tres vistas públicas;
- limitar policies de ingestion a `nodaltra_agro_ingest`;
- mantener grants de columnas mínimos para las vistas `security_invoker`;
- agregar UUID aleatorios `public_ref` independientes y revocar acceso a los IDs internos.

**Verificación como `anon`:**
- lectura de `nodaltra_tenants`: denegada por privilegio;
- inserción en perfiles de modelo de negocio: denegada;
- lectura de `nodaltra_agro_ref_ingestion_runs`: denegada;
- lectura de catálogos oficiales: permitida;
- lectura de las tres vistas públicas: permitida;
- SELECT de los IDs internos de supply/demand/listings: denegado;
- SELECT del campo `public_ref`: permitido;
- vistas mantienen `security_invoker=true` y `security_barrier=true`.

Los datasets de referencia contenían 17 fuentes y 69 indicadores accesibles públicamente. Las proyecciones públicas de oferta/demanda/listings devolvieron cero filas, consistente con que aún no hay listings publicados en staging.

### SEC-003 — Referencias públicas calculadas desde IDs internos

**Severidad:** media.  
**Causa raíz:** las vistas calculaban el identificador público con MD5 de un ID interno y concedían a `anon`/ `authenticated` SELECT de esa columna para que funcionara `security_invoker`. Por tanto, el ID interno era consultable directamente.  
**Corrección aplicada:** las tres tablas tienen `public_ref UUID NOT NULL DEFAULT gen_random_uuid()` con índice único; las vistas devuelven `public_ref` y ya no necesitan seleccionar los IDs internos.  
**Verificación:** los permisos de columna sobre los IDs internos son false; el permiso sobre `public_ref` es true; las vistas públicas siguen respondiendo.

### SEC-004 — Protección de contraseñas comprometidas deshabilitada en el proyecto legacy

**Severidad:** media.  
**Evidencia:** el asesor de Supabase del proyecto `upjnqzfwujoebzwekpiw` reportó `Leaked Password Protection Disabled`.  
**Estado:** pendiente de acción del owner en Supabase Auth. No se cambia desde este parche porque la configuración de Auth del proyecto no está expuesta a la herramienta de base de datos usada en esta auditoría.

### SEC-005 — Falta un runtime Agro y una identidad runtime de staging

**Severidad:** bloqueador de lanzamiento.  
**Evidencia:** no hay Worker Agro en Cloudflare; `nodaltra-api` apunta al otro proyecto; en `nodaltra-staging`, `nodaltra_app` y `nodaltra_agro_ingest` son roles NOLOGIN.  
**Corrección requerida antes de exponer rutas:** construir/desplegar un Worker Agro independiente, crear una identidad login runtime separada (NOSUPERUSER/NOBYPASSRLS y sin ownership), miembro de `nodaltra_app`, y conectar Hyperdrive exclusivamente al proyecto `nodaltra-staging`. La contraseña debe generarse y almacenarse directamente en el secret manager, nunca en el chat o Git.

### SEC-006 — Historiales de migraciones no conciliados

**Severidad:** bloqueador de despliegue.  
**Evidencia:** el ledger interno `nodaltra_schema_migrations` del staging muestra 21 entradas; el historial de Supabase contiene una secuencia mucho más extensa con nombres/versiones históricos duplicados y renumerados. Las correcciones 033/034 ya están aplicadas en Supabase, pero no se debe ejecutar el runner productivo hasta que el ledger interno y los checksums fuente se reconcilien.  
**Acción:** ejecutar un plan de reconciliación por SHA-256 y estado de esquema, sin volver a aplicar ciegamente 022–034 ni reescribir migraciones históricas.

### SEC-007 — Ramas sin protección y CI sin required checks

**Severidad:** alta.  
**Evidencia:** GitHub reportó `protected=false` para `main` y para la rama activa; no había required checks. El último commit revisado no reportó checks de estado en la consulta realizada.  
**Acción:** habilitar ruleset de main: PR obligatorio, checks requeridos, bloquear force-push/delete, limitar bypass y exigir revisión. Habilitar secret scanning/push protection en GitHub.

## 3. Estado del esquema y asesores

En `nodaltra-staging`:
- 124 tablas de `public`;
- las 124 tienen RLS habilitado;
- 151 políticas;
- 3 vistas públicas con security invoker/barrier;
- cero findings de seguridad en Supabase después de 033/034.

Persisten avisos de rendimiento, no hallazgos de exposición:
- 61 políticas con llamadas de contexto re-evaluadas por fila (Auth/RLS InitPlan);
- 1 índice duplicado en `nodaltra_outbox`;
- 36 avisos de múltiples políticas permisivas.
Deben optimizarse y volver a probarse antes de escalar, pero no se confunden con una fuga confirmada.

## 4. Auditoría de vibe coding del repositorio comercial separado

Se inspeccionó también `nodaltra-economic-acquisition-os`, que es un repositorio distinto del runtime Agro. En su código hay un panel que pide un ADMIN_TOKEN por prompt y lo conserva en sessionStorage; el backend usa un único bearer token global, expone readiness de conectores y devuelve mensajes de excepción al cliente; el conector Meta coloca el access token en la URL. No se debe reutilizar esa autenticación ni ese backend para NODALTRA Agro.

En una búsqueda limitada del branch por patrones conocidos (Google API key, GitHub PAT, Stripe, Supabase secret/service_role, private key y connection string) no aparecieron coincidencias en los archivos indexados del repo comercial. Eso no sustituye secret scanning de todo el historial y todas las ramas del repositorio Koffein.

## 5. Cambios versionados en la rama de desarrollo

- `packages/nodaltra-postgres-command-ledger/migrations/033_agro_public_privilege_allowlist.sql`
- `packages/nodaltra-postgres-command-ledger/migrations/034_public_projection_refs.sql`
- `docs/NODALTRA_VIBE_CODING_SECURITY_AUDIT_PROMPT.md`

Los cambios se encuentran en `feat/nodaltra-cloudflare-edge-runtime`, no en `main`. No se desplegó un Worker. No se creó ninguna contraseña ni token.

## 6. Acciones exactas pendientes del owner

1. **GitHub:** Settings → Security → Advanced Security. Verificar Secret Scanning y activar Push Protection. En Settings → Rules → Rulesets, proteger `main`: PR requerido, required status checks, bloqueo de force push y eliminación, bypass limitado.
2. **Supabase legacy `upjnqzfwujoebzwekpiw`:** Authentication → Security and Protection → activar Leaked Password Protection. No hace falta pegar ni compartir contraseñas.
3. **No ejecutar aún Deploy/Run workflow de producción.** Primero conciliar el ledger/checksums, crear el login runtime separado para staging, añadir el Worker Agro independiente y pasar integración multi-tenant con dos tenants reales de prueba.
4. **Backups:** antes de datos reales, confirmar credenciales en GitHub Secrets, recipient age fuera de línea y restore completo en una base desechable. Como el repositorio es público, no subir dumps sin cifrar ni metadatos sensibles a Actions artifacts.

## 7. Criterios binarios de habilitación del piloto Agro

- [ ] El Worker Agro existe y su Hyperdrive apunta al project ref correcto.
- [ ] El runtime login no es owner, superuser ni BYPASSRLS.
- [ ] El runtime solo usa una identidad por entorno, guardada en secret manager.
- [ ] El runner confirma checksums y ledger completo; no hay migraciones divergentes.
- [ ] Pruebas E2E demuestran aislamiento A/B de tenant y location para lecturas y escrituras.
- [ ] Anon solo ve las cuatro tablas de referencia y las tres proyecciones públicas.
- [ ] Ningún bundle, log, error o artifact contiene secretos.
- [ ] CI requerido en PR y secret scanning/push protection activos.
- [ ] Backup cifrado y restore probado.
- [ ] Health/readiness, rate limits, observabilidad y límites de costo verificados.

Hasta entonces, el estado correcto es **staging endurecido; runtime Agro no desplegado; piloto con datos reales bloqueado**.
