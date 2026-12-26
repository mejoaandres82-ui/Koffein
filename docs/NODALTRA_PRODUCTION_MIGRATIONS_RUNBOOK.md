# NODALTRA — migraciones de producción

## Credencial requerida

El despliegue aplica migraciones PostgreSQL versionadas antes de publicar el Worker. Para ello requiere el secreto de GitHub Actions:

- Nombre: `SUPABASE_MIGRATION_DATABASE_URL`
- Tipo: Repository secret (Settings → Secrets and variables → Actions → Secrets).
- Usuario esperado: `postgres` del proyecto Supabase, o un rol administrativo equivalente con permisos DDL y capacidad de otorgar permisos a `nodaltra_app`.
- Conexión validada en el workflow: Supabase Session pooler (`*.pooler.supabase.com`), puerto 5432, usuario `postgres.<PROJECT_REF>`, base `postgres`. No uses el Transaction pooler. El flujo actual ya aplicó migraciones correctamente con esta URI.

El formato es una URI PostgreSQL, por ejemplo:

```text
postgresql://postgres:<PASSWORD_URL_ENCODED>@db.<PROJECT_REF>.supabase.co:5432/postgres?sslmode=require
```

No copies la contraseña en el repositorio, issues, PR, ni conversaciones. Si contiene caracteres reservados en una URI, codifícalos antes de guardarla.

## Separación de credenciales

- `SUPABASE_MIGRATION_DATABASE_URL`: solo para aplicar migraciones versionadas durante el despliegue.
- `SUPABASE_BACKUP_DATABASE_URL`: solo para crear backups cifrados.

No se debe reutilizar automáticamente una credencial de backup como credencial de migración. Una autenticación fallida bloquea el despliegue antes de actualizar el Worker.

## Qué hace el pipeline

1. Ejecuta CI completo: pruebas API, build, budgets, scripts de backup y pruebas PostgreSQL/RLS.
2. Valida la conexión administrativa a PostgreSQL.
3. Ejecuta `npm run migrate`, que aplica únicamente migraciones pendientes y verifica checksums de las ya aplicadas.
4. Si la migración termina correctamente, despliega el Worker y comprueba `/healthz`, la shell SPA y `/readyz`.
5. Si falla la autenticación o una migración, el Worker no se despliega. Los pushes no publican producción; se requiere `workflow_dispatch` desde la rama de infraestructura.

La migración 015 crea perfiles empresariales por tenant y snapshots inmutables de revisión. Para tenants existentes, el backfill asigna un perfil base de restaurante cuando existe una membership activa; el propietario puede ajustar después el giro desde Organización. La migración es aditiva y conserva pedidos, catálogo e inventario históricos.

## Restauración y seguridad

Las migraciones de este paquete deben ser aditivas y compatibles hacia atrás. No se ejecutan migraciones destructivas ni se borra información del negocio automáticamente. Mantén la identidad privada de backups age fuera de GitHub y del repositorio.



## Migración 020 — cierre de exposición en el esquema público

La migración 020 fuerza RLS en `nodaltra_platform_state` y `nodaltra_schema_migrations`. La primera permite al rol `nodaltra_app` leer el estado de bootstrap y completar una única transición desde estado no inicializado; una vez inicializado, la política impide nuevas actualizaciones. La segunda permite únicamente la lectura del registro de checksums al rol de aplicación. Las migraciones siguen ejecutándose con el rol propietario/BYPASSRLS separado del runtime.

También se revoca la ejecución pública (incluidos `anon`, `authenticated` y `service_role`) de las funciones SECURITY DEFINER de dispatch y administración de miembros; el runner de migraciones concede EXECUTE únicamente al rol configurado como `NODALTRA_APP_DB_ROLE`. Se fija `search_path = pg_catalog, public` en las funciones de trigger afectadas.

El pipeline de integración debe comprobar RLS/FORCE RLS para ambas tablas de sistema, lectura de checksums/bootstrap por `nodaltra_app`, y ausencia de EXECUTE para `anon`/usuarios autenticados. No omitir estas verificaciones al promover a producción.



## Migración 024 — permisos del subsistema agro de referencia

Cuando el subsistema opcional `nodaltra_agro_ref_*` existe, la migración 021 exige las cinco tablas completas y una política SELECT pública explícita; de lo contrario falla cerrada ante un esquema parcial o una política de lectura inesperada. Activa y fuerza RLS. Mantiene las referencias oficiales disponibles en lectura, pero elimina DML/TRUNCATE/DDL de `anon`, `authenticated`, `service_role` y del runtime de aplicación. El rol `nodaltra_app` recibe SELECT solamente.

El rol `nodaltra_agro_ingest` debe ser NOLOGIN, NOSUPERUSER y NOBYPASSRLS. Si no existe, la migración lo crea con esos atributos; si existe, valida esos atributos y aborta si no son seguros (no intenta alterar roles administrados de Supabase). Solo recibe INSERT/UPDATE en `nodaltra_agro_ref_ingestion_runs` y `nodaltra_agro_ref_livestock_production`; las demás tablas agro permanecen en solo lectura para ese rol.

La migración es opcional para despliegues que no tengan ninguna de esas cinco tablas; si solo existe una parte del subsistema, no sigue adelante. El runner concede SELECT al runtime y excluye el prefijo `nodaltra_agro_ref_` del grant genérico de escritura.


## Migraciones 027–033 — red agropecuaria, privilegios y proyecciones públicas

La secuencia se integra después de la migración 026 que ya existe en `main`. Las migraciones agro de referencia y SIAP que aparecían con números 021–027 en la rama de consolidación fueron verificadas contra las migraciones 021–026 de `main`: sus contenidos son idénticos y no se vuelven a aplicar.

- **027 — red de producción y comercialización agropecuaria:** unidades productivas, ciclos, lotes, mermas, controles de calidad, trazabilidad, ofertas, solicitudes de demanda, coincidencias y reservas. Activa RLS y FORCE RLS, restringe los datos a tenant/ubicación y conserva la inmutabilidad de eventos de merma y trazabilidad.
- **028 — industrias agropecuarias:** amplía los códigos de industria permitidos en los perfiles empresariales.
- **029 — privilegios runtime y vistas públicas:** aplica permisos por clase de tabla y crea proyecciones públicas sanitizadas para oferta y demanda.
- **030 — seguridad de vistas:** configura las vistas de proyección con `security_invoker`, para que respeten los permisos del solicitante.
- **031 — lectura exclusiva:** limita las proyecciones públicas a SELECT.
- **032 — allowlist de privilegios:** revoca concesiones generales heredadas y restaura únicamente permisos explícitos, políticas de ingestión y privilegios de columnas necesarios.
- **033 — referencias públicas:** incorpora identificadores públicos opacos a las proyecciones; evita exponer claves internas como identificadores de oferta, demanda o listado.

El runtime mantiene las tablas oficiales `nodaltra_agro_ref_*` en solo lectura; los eventos de merma y trazabilidad permiten INSERT, pero no UPDATE. Las nuevas migraciones se incluyen en `MIGRATION_FILES` y en la prueba PostgreSQL de CI.