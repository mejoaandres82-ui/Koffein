# NODALTRA — stack gratuito y línea base de rendimiento

**Decisión:** 10 de diciembre de 2026.

## Stack

| Capa | Selección | Función |
|---|---|---|
| Entrega web | Cloudflare Workers Static Assets | HTML/CSS/JS/medios desde edge |
| API | Cloudflare Workers + Hono | HTTP breve, auth, permisos, comandos |
| Build | Vite + Cloudflare Vite plugin | Árbol muerto, chunks y assets con hash |
| Base de datos | Supabase PostgreSQL Free (piloto de baja carga) | Datos transaccionales |
| Conexión | Cloudflare Hyperdrive | Pooling y caché opcional de lecturas |
| Identidad | Supabase Auth + JWT asimétrico/JWKS | Passwords y rotación de sesiones |
| Archivos | Cloudflare R2 | Medios, exportaciones y backups |
| Proyección | Cron + Outbox/Inbox PostgreSQL | Procesamiento KDS |
| Calidad | node:test, Playwright, Lighthouse, k6 | Contratos, navegador, rendimiento y carga |

Es una solución sin costo inicial dentro de las cuotas gratuitas, no infraestructura ilimitada ni SLA gratuito. Supabase Free puede pausar proyectos inactivos y no incluye backup diario automático. Workers Free tiene un presupuesto finito de CPU y solicitudes.

## Velocidad por diseño

1. Vite compila y divide por rutas; archivos hashados se sirven directamente desde Static Assets, sin forzar cada request al Worker.
2. La primera pintura no depende de consultar PostgreSQL.
3. El API Worker es pequeño; usa Hono y reduce round-trips.
4. Hyperdrive administra el pool de conexiones al origen. El Worker crea clientes pg efímeros por operación; no mantiene un pool global.
5. Lecturas de permisos, stock, pedidos, precios para confirmar pedidos, caja y pagos son frescas.
6. Caché solo en lecturas públicas tolerantes a staleness, después de diseñar invalidación y medición.
7. Cuando se elija región de PostgreSQL, colocar cómputo de Cloudflare cerca del origen. Hyperdrive no configura placement por sí mismo.
8. KDS obtiene tickets y pedidos entrantes con una sola sentencia y una sola petición de lectura.
9. Evitar bundles globales, N+1, crypto pesada síncrona, imágenes procesadas en Worker y payloads sin límite.

## Presupuestos de ingeniería (metas, no resultados medidos)

- JavaScript inicial principal: <=150 KB gzip.
- CSS crítico: <=30 KB gzip.
- LCP: <=2.5 s en p75.
- INP: <=200 ms en p75.
- CLS: <=0.1 en p75.
- API lectura p95: <=300 ms desde Querétaro.
- API escritura p95: <=500 ms desde Querétaro.
- Cero stale reads para permisos, stock, importes, caja y confirmación de pago.
- Una llamada de lectura KDS por polling, con respuesta limitada.

## Seguridad

- No service_role en navegador ni Worker.
- JWT verificado localmente contra JWKS asimétrico, issuer y audience.
- Cookies HttpOnly, Secure, SameSite=Strict; Origin exacto en rutas mutables; API same-site.
- Tenant/location del cliente nunca se consideran autoridad: membership, sucursal activa y permiso se verifican en PostgreSQL.
- El actor viene del JWT; envelope rechaza user/tenant/actor/permissions suministrados por el cliente.
- Runtime PostgreSQL: NOSUPERUSER, NOBYPASSRLS, no owner de tablas protegidas.
- Catálogo: HMAC timestamped, ámbito desde configuración, snapshot completo y transaccional.
- Control local SQLite permanece loopback-only.

## Estado real verificado — auditoría del 10 de diciembre de 2026

- Existe un Worker NODALTRA en Cloudflare y una configuración Hyperdrive. Esto sustituye el supuesto histórico de que la cuenta no tenía Hyperdrive, pero no prueba conectividad con PostgreSQL.
- PR #76 está abierto en borrador y apilado sobre #75; #75 depende de #70. Ninguno se fusionó a main durante esta auditoría.
- HEAD inspeccionado: 79b782e4bbd503f0b2dc57216060f5993fc1d7b6. CI 48699456160 y verificación PR 48699462893 aprobaron build, API, perfiles, assets, scripts y PostgreSQL 16/RLS.
- La versión activa observada del Worker era la 13, desplegada con el commit 7d346263c1e4d9bfced712c4655df82ff5d21f3c a las 02:01 UTC del 11 de diciembre. El HEAD inspeccionado pasó CI alrededor de las 02:36 UTC. El despliegue observado, por tanto, no coincide con el HEAD auditado.
- Hyperdrive reportó un límite de cinco conexiones al origen y caché desactivada. Logs y traces están configurados; eso no demuestra alertas ni correlación operativa.
- El workflow de producción se ejecuta solo mediante workflow_dispatch, aplica migraciones y tiene smoke test de /healthz, shell SPA y /readyz. En el CI auditado el despliegue fue omitido.
- La release integrada en main contiene 16 migraciones (001–016), probadas en PostgreSQL 16 efímero con RLS/FORCE RLS y aislamiento tenant/location. No se comprobó el estado de la base productiva.
- El backup del workflow principal usa age y artefactos Actions con retención de 14 días. El job fue omitido en el run auditado. La ruta R2 adicional solo existe en la rama de desarrollo y debe ser opcional/manual.

## Bloqueos de despliegue y rendimiento

1. Crear staging aislado para Supabase/PostgreSQL, Worker, Hyperdrive, Auth y secretos.
2. Aplicar 001–015 con el runner; verificar checksums, rol runtime NOSUPERUSER/NOBYPASSRLS/no propietario y /readyz.
3. Desplegar a staging el mismo commit aprobado por CI y registrar SHA y versión del Worker.
4. Ejecutar Playwright con usuarios de prueba: Auth, membresías, scopes, perfil de giro, catálogo, pedido, aceptación, consumo/reversión y KDS, incluyendo aislamiento cruzado.
5. Crear backup real y restaurarlo en una DB desechable; medir RPO/RTO. Un artefacto cifrado no demuestra recuperación.
6. Correlacionar requestId/traceId entre API, DB y Outbox/Inbox; alertar fallos, retraso, scopes, DLQ y backup.
7. Medir región PostgreSQL, latencia desde Querétaro y presión del límite de cinco conexiones Hyperdrive; el dispatcher admite diez scopes concurrentes.
8. No declarar objetivos sin mediciones p50/p95/p99 y error rate. Objetivos: lectura p95 <200 ms y operación API crítica p95 <300 ms desde Querétaro.

## Alcance fuera de la primera entrega

Pagos/caja, conciliación, CFDI/PAC, compras/proveedores, inventario de mercancía/producto terminado, lotes, workforce, logística, CRM/WhatsApp, marketplace B2B, analítica predictiva y agentes IA no deben presentarse como operativos. Los perfiles de negocio no equivalen a esos módulos.

apps/koffein-control mantiene un recorrido local separado; no se debe asumir que está conectado al Worker NODALTRA ni que su modo offline resuelve sincronización distribuida. Replay, idempotencia y conflictos multi-dispositivo requieren pruebas E2E.

## Validación de rendimiento

Medir desde Querétaro TTFB, LCP, INP, CLS, CPU Worker, Hyperdrive y SQL con conexiones frías/calientes. Playwright debe correr contra staging y k6 con datos sintéticos. Registrar p50/p95/p99, error rate, concurrencia y SHA desplegado.


## Actualización — 23 de diciembre de 2026

El release multiempresa se integró en `main` mediante PR #77, commit `29ae008b7c94d02e3746768e1aaa0af24a21abc9`. La validación de NODALTRA sobre el mismo árbol pasó: API 20/20, modelos 11/11, PostgreSQL 16/RLS 65/65 y build Worker. Esto valida el código y las migraciones en CI, no la base Supabase conectada.

El Worker `nodaltra-api` sigue desplegado con el commit anterior del 11 de diciembre y Hyperdrive apunta al proyecto Supabase existente. No se verificó staging independiente, bootstrap/Auth real ni restauración. Por tanto no declarar producción multiempresa hasta completar las compuertas P0 documentadas en `NODALTRA_EXECUTION_GAP_ANALYSIS.md`.



## Actualización — staging gratuito y hardening 020 (23 de diciembre de 2026)

Se creó el proyecto Supabase independiente `nodaltra-staging` (ref `xsiwxnjrfnnlujgfctsn`) en `ca-central-1`, dentro de la organización NODALTRA Free, cotizado en $0/mes. No se copiaron datos de producción.

En staging se aplicaron secuencialmente las migraciones 001–020, con 20 registros y checksums SHA-256 en `nodaltra_schema_migrations`. El esquema tiene 50 tablas NODALTRA y las 50 aplican RLS + FORCE RLS después de la migración 020. La prueba transaccional con `nodaltra_app` confirmó que el rol no tiene BYPASSRLS y solo ve la empresa/sucursal del contexto; el rollback eliminó los datos de prueba.

La migración 020:
- activa y fuerza RLS sobre `nodaltra_platform_state` y `nodaltra_schema_migrations`;
- restringe bootstrap a una transición de una sola vez para el rol de API;
- revoca ejecución pública de las tres funciones SECURITY DEFINER administrativas;
- fija `search_path` en seis funciones.

El lint de Supabase ya no reporta los hallazgos críticos RLS-disabled ni las funciones SECURITY DEFINER ejecutables por `anon`/usuarios autenticados. Persisten avisos de rendimiento (51 políticas con InitPlan, 12 políticas permisivas múltiples y un índice duplicado), además de recomendaciones informativas de índices.

**Todavía no existe un Worker/Hyperdrive de staging desplegado.** El rol `nodaltra_app` en staging permanece NOLOGIN/NOBYPASSRLS. Falta generar/configurar una credencial de conexión segura, crear su Hyperdrive independiente, configurar Supabase Auth y publicar el Worker de staging. Producción permanece intacta.



## Actualización — hardening agro y cadena 021 (23 de diciembre de 2026)

La cadena versionada de `main` alcanza 21 migraciones. Staging independiente `xsiwxnjrfnnlujgfctsn` tiene las 21 aplicadas, 55 tablas NODALTRA y 55/55 con RLS + FORCE RLS. La migración 021 mantiene datos agro oficiales públicos en lectura, quita permisos de escritura/TRUNCATE a roles públicos y limita ingestión a `nodaltra_agro_ingest`; el runtime `nodaltra_app` conserva SELECT únicamente sobre esas tablas.

Las cinco tablas agro existentes conservaron 17 fuentes, 69 indicadores, 11 cotizaciones y 30 observaciones pecuarias. Los roles runtime e ingestión se comprobaron sin LOGIN y sin BYPASSRLS en staging. PR #81 y PR #82 pasaron CI. Quedan advertencias de rendimiento documentadas; staging no tiene Worker/Hyperdrive publicado todavía y producción permanece sin cambios.
