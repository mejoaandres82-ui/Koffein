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
