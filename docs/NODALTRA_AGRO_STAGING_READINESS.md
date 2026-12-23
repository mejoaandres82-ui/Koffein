# NODALTRA Agro — estado real de staging y gates de salida

Fecha de auditoría: 22–23 de diciembre de 2026. Entorno inspeccionado: proyecto Supabase `nodaltra-staging` (PostgreSQL 17.12), rama `feat/nodaltra-cloudflare-edge-runtime`.

## Lo que sí quedó aplicado y comprobado en staging

Migraciones de seguridad versionadas en este repositorio:

- `022_agro_runtime_privileges_and_public_views.sql`
- `023_agro_public_views_security_invoker.sql`
- `024_agro_public_view_select_only.sql`

La ejecución se registró en la historia de migraciones de Supabase. La tabla interna `nodaltra_schema_migrations` todavía registra hasta `021_agro_reference_data_permissions.sql`; el runner del repositorio, al ejecutar 022–024, debe aplicar/registrar esas versiones en su ledger con sus checksums. No insertes hashes manualmente ni saltes la verificación de checksum.

Comprobaciones realizadas después de aplicar:

- Las tablas operativas `nodaltra_agro_*`, `nodaltra_b2b_*` y `nodaltra_logistics_*` mantienen RLS habilitado y FORCE RLS.
- `anon` y `authenticated` ya no tienen SELECT/INSERT/UPDATE/TRUNCATE sobre las tablas operativas privadas.
- `nodaltra_app` tiene SELECT/INSERT/UPDATE limitado en las tablas operativas; las tablas append-only de pérdida, trazabilidad y eventos B2B no permiten UPDATE. No tiene DELETE ni TRUNCATE.
- Las tablas de datos oficiales de referencia conservan SELECT público; los logs de ingestión no son públicos.
- Existen tres proyecciones públicas: `nodaltra_agro_public_supply`, `nodaltra_agro_public_demand` y `nodaltra_b2b_public_listings`.
- Las proyecciones tienen `security_barrier=true` y `security_invoker=true`; exponen campos comerciales mínimos y referencias opacas, no tenant IDs, location IDs, lot IDs, IDs internos de oferta/demanda, autoría ni notas privadas.
- Las vistas sólo conceden SELECT a `anon` y `authenticated`; INSERT/UPDATE/DELETE/TRUNCATE están denegados.
- Las consultas como `anon` sobre las vistas se ejecutaron correctamente. Los accesos a columnas privadas de las tablas base fueron denegados.
- El linter de seguridad de Supabase devolvió cero hallazgos de severidad warning/critical después de estas migraciones.

## Estado de los roles

`nodaltra_app` y `nodaltra_agro_ingest` siguen siendo roles de grupo `NOLOGIN`, `NOSUPERUSER`, `NOBYPASSRLS`. Esto es intencional. Ninguno tiene actualmente un usuario login miembro.

Antes de conectar el runtime se requiere:
1. Crear un rol login separado, por ejemplo `nodaltra_runtime`, sin superuser ni BYPASSRLS, sin ownership de tablas y miembro de `nodaltra_app`.
2. Generar su password directamente en el secret manager; nunca guardarlo en Git, chat o logs.
3. Crear por separado una identidad de ingestión sólo cuando el pipeline oficial de datos esté listo, miembro de `nodaltra_agro_ingest`.
4. Probar RLS con esas identidades reales y con contextos tenant/location/user configurados por transacción.

No conviertas `nodaltra_app` en LOGIN ni uses `service_role` como conexión del Worker.

## Desfase de migraciones que sigue pendiente

La base contiene dos historiales:
- La tabla `nodaltra_schema_migrations` (ledger del runtime) llega a `021_agro_reference_data_permissions.sql`.
- El historial de migraciones de Supabase tiene además la serie Agro/B2B 017–028 y las correcciones 022–024 de esta auditoría.

Los SQL originales 017–021 se recuperaron de ramas históricas de GitHub y sus SHA-256 coinciden con los checksums del ledger de staging. El branch ahora contiene la serie completa 001–024 y el preflight comprueba que no existan huecos. Las migraciones 022–024 ya están en la historia de Supabase; el ledger interno `nodaltra_schema_migrations` continúa hasta 021 y se actualizará con checksums cuando el runner del repositorio ejecute 022–024 en el siguiente despliegue.

## Cloudflare no está conectado a este staging

El Worker actual `nodaltra-api` y su Hyperdrive `nodaltra-postgres` apuntan a otro proyecto Supabase, no a `nodaltra-staging`. El Worker existente usa un contrato de API anterior y no tiene las rutas Agro de esta rama. No se cambió el binding ni se reemplazó el Worker.

El siguiente despliegue debe ser un runtime Agro separado (por ejemplo `nodaltra-agro-api`) o un despliegue paralelo con rutas probadas, con Hyperdrive separado al proyecto staging. No reutilices ni redirijas el binding actual hasta que el runtime Agro esté listo y haya pasado pruebas de integración.

## Gates concretos que faltan para producción

- [x] Recuperar y versionar 017–021 con SHA-256 coincidente y registrar la secuencia 001–024 en el runner.
- [ ] Ejecutar el runner del repositorio en staging para registrar 022–024 en `nodaltra_schema_migrations` y comprobar los checksums.
- [ ] Crear usuario runtime login miembro de `nodaltra_app`; credencial almacenada en secret manager.
- [ ] Crear usuario de ingestión separado cuando proceda.
- [ ] Implementar rutas Agro/pecuarias sobre el esquema canónico `nodaltra_agro_*`, `nodaltra_b2b_*`, `nodaltra_logistics_*`. No desplegar la app de referencia que usa otro esquema `producers/offers/marketplace_orders` sobre esta base.
- [ ] Crear Hyperdrive independiente hacia `nodaltra-staging` y un Worker Agro separado.
- [ ] Prueba E2E en staging con el login real y dos tenants: alta de producción, lote, pérdida/calidad, oferta/demanda, matching, orden, reserva, evento de embarque, recepción, conciliación e historial/auditoría.
- [ ] Importar archivos oficiales SIAP y configurar series/token INEGI verificados. SNIIM, SENASICA/SINIIGA/REEMO, SAT Carta Porte/CFDI y transportistas necesitan integraciones/autorizaciones reales.
- [ ] Configurar dominio, rate limit, alertas, backups y ensayo de restauración.

## Regla de seguridad

No apliques `sql/agri-saas-schema.sql` ni `sql/agri-operations-schema.sql` del repositorio de referencia `nodaltra-economic-acquisition-os` contra `nodaltra-staging`. Ese esquema usa nombres y modelo diferentes y crearía una segunda arquitectura paralela. La fuente canónica de este staging es el esquema `nodaltra_*` documentado en este repositorio.
