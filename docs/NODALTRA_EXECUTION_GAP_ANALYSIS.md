# NODALTRA — auditoría de brechas y ruta de ejecución

## Actualización de release — 23 de diciembre de 2026

**Código integrado:** PR [#77](https://github.com/mejoaandres82-ui/Koffein/pull/77), mergeado en `main` como `29ae008b7c94d02e3746768e1aaa0af24a21abc9`. El árbol de Git del merge coincide con el árbol de release validado; no hubo pérdida de archivos durante la consolidación.

**Validación del mismo árbol de código antes del merge:**
- [NODALTRA Cloudflare Edge API](https://github.com/mejoaandres82-ui/Koffein/actions/runs/51245639112): success; API 20/20, perfiles de negocio 11/11, integración PostgreSQL 16 65/65, build Worker, asset budget y scripts de backup/restore.
- [Koffein Control MVP](https://github.com/mejoaandres82-ui/Koffein/actions/runs/51245639092): success.
- [Architecture and contracts](https://github.com/mejoaandres82-ui/Koffein/actions/runs/51245639079): success.
- [FloCafe Windows evaluation](https://github.com/mejoaandres82-ui/Koffein/actions/runs/51245639146): evaluación separada de escritorio; no constituye prueba ni despliegue del SaaS web.

**Estado de Cloudflare observado después del merge:**
- El Worker `nodaltra-api` sigue sirviendo la versión desplegada el 11 de diciembre de 2026; su deployment activo continúa asociado al commit `7d346263c1e4d9bfced712c4655df82ff5d21f3c`, no al merge `29ae008`.
- El binding Hyperdrive `nodaltra-postgres` apunta al PostgreSQL del proyecto Supabase ya existente. No se ha comprobado un entorno PostgreSQL/Auth separado de staging.
- Los bindings observados incluyen `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `APP_ORIGIN`, `HYPERDRIVE`, assets y rate limiters. No se observó un binding `BOOTSTRAP_SECRET`; por ello no se declara disponible el alta inicial del propietario.
- No se completó un despliegue del nuevo SHA, un bootstrap real, login contra Auth real, E2E de navegador contra el nuevo Worker ni una restauración desde backup. Los tests de integración usan PostgreSQL 16 efímero de CI, no la base Supabase conectada.

**Dictamen:** el código multiempresa está integrado en `main` y sus pruebas automatizadas pasan. NODALTRA **todavía no está liberado como SaaS multiempresa de producción**. El Worker activo no ha sido actualizado y el proyecto de base de datos observado es compartido con el entorno previo. No ejecutar migraciones 001–016 ni bootstrap en esa base compartida hasta contar con staging aislado, respaldo/restauración comprobados y credenciales separadas de migración/runtime.

### Bloqueos P0 para activar SaaS

1. Crear un proyecto/branch de Supabase independiente para staging, con PostgreSQL y Auth separados; crear su Hyperdrive y Worker/preview propios.
2. Configurar credenciales separadas: propietario de migraciones y rol runtime `NOSUPERUSER NOBYPASSRLS`, no propietario de tablas protegidas; configurar la clave publishable y un `BOOTSTRAP_SECRET` de un solo uso de al menos 32 bytes.
3. Aplicar las 16 migraciones versionadas (001–016) **solo en staging**, comprobar checksums y `/readyz`.
4. Crear dos tenants y usuarios reales de prueba; validar login/refresh/logout, invitaciones, permisos y denegación cruzada tenant/location contra PostgreSQL real.
5. Ejecutar backup cifrado y restauración en una base desechable; medir RPO/RTO.
6. Desplegar exactamente el SHA aprobado en staging; verificar `/healthz`, `/readyz`, SPA, login, comandos, inventario, órdenes y KDS.
7. Solo después de la aceptación anterior, promover el mismo artefacto a producción con canary y plan de rollback.

### Alcance que sigue fuera del release

Compras y proveedores como flujo transaccional completo, inventario comercial/lotes/caducidades, rutas y transportistas, pagos/caja/conciliación, CFDI/PAC, billing SaaS y marketplace B2B no están implementados como dominios operativos. Los módulos y perfiles existentes no equivalen a esas capacidades.

---


**Fecha:** 10 de diciembre de 2026 (hora local de Querétaro).  
**Repositorio:** mejoaandres82-ui/Koffein  
**Rama:** feat/nodaltra-cloudflare-edge-runtime  
**HEAD inspeccionado antes de esta actualización:** 79b782e4bbd503f0b2dc57216060f5993fc1d7b6  
**PR:** [#76 — Cloudflare Edge Runtime](https://github.com/mejoaandres82-ui/Koffein/pull/76)

> Este informe separa evidencia observada de objetivos. Un archivo, una pantalla o un CI exitoso no acreditan por sí solos un despliegue operativo.

## 1. Dictamen

NODALTRA ya tiene una base técnica real: Worker Hono/Vite, autenticación Supabase, PostgreSQL/Hyperdrive, aislamiento tenant/location, catálogo básico, comandos de pedido, KDS, ledger de ingredientes, Outbox/Inbox y seis perfiles de negocio. El CI de la rama pasa, incluyendo PostgreSQL 16 efímero con pruebas de migraciones, RLS/FORCE RLS y aislamiento.

Todavía no es el sistema operativo económico integral del blueprint ni una instalación empresarial validada. La brecha prioritaria es cerrar la diferencia entre rama, entorno y operación real: el Worker observado está en un commit anterior al HEAD probado; el job de despliegue fue omitido. No se encontró evidencia de staging aislado, E2E real con usuarios de Auth ni restauración de Supabase.

**Estrategia:** mantener el modular monolith y PostgreSQL como fuente de verdad. Primero paridad de release, staging, seguridad real, E2E, backup/restore y observabilidad; después ampliar compras, proveedores, inventario comercial y finanzas. No crear microservicios prematuros.

## 2. Estado de GitHub y CI

| Elemento | Estado |
|---|---|
| main | HEAD ae77d84138f2f87f1063a1fcf0085b0a00646a82 |
| PR #70 | Abierto contra main; fundación de identidad |
| PR #75 | Abierto en borrador; apilado sobre #70 |
| PR #76 | Abierto en borrador; apilado sobre #75 |
| HEAD inspeccionado PR #76 | 79b782e4bbd503f0b2dc57216060f5993fc1d7b6 |
| CI HEAD | [48699456160](https://github.com/mejoaandres82-ui/Koffein/actions/runs/48699456160): aprobado |
| CI PR | [48699462893](https://github.com/mejoaandres82-ui/Koffein/actions/runs/48699462893): aprobado |
| Deploy de producción en ese CI | Omitido intencionalmente |
| Merge a main en esta auditoría | Ninguno |

La cadena de integración es **#70 → #75 → #76**. No tratar un PR en borrador como release ni fusionar #76 antes de sus dependencias.

CI validó instalación, tests API, perfiles, build Worker, budgets de assets, scripts de backup/restore y PostgreSQL 16/RLS. La suite aplica 15 migraciones, crea un rol NOSUPERUSER NOBYPASSRLS, comprueba RLS/FORCE RLS sobre 28 tablas, aislamiento tenant/location, backfill e historial append-only.

CI no validó PostgreSQL de Supabase, staging, Auth real, E2E de navegador contra el Worker actualizado, periféricos, backup/restore real ni métricas de latencia.

## 3. Estado técnico verificado

### Runtime y seguridad
- La aplicación de borde vive en apps/nodaltra-api, con Hono, Vite y Workers Static Assets.
- API y varios paquetes de dominio están en JavaScript ESM (.mjs); no es un backend TypeScript homogéneo.
- PostgreSQL es fuente transaccional; el Worker abre clientes pg de vida corta mediante Hyperdrive.
- Supabase Auth administra credenciales/refresh; JOSE valida JWT asimétricos vía JWKS. El código inspeccionado no usa service_role para estas operaciones.
- El servidor resuelve memberships, roles, permisos y scopes; el cliente no puede concederse tenant/location.
- Las escrituras usan validación server-side, idempotencia y transacciones según flujo.

### Worker desplegado
Cloudflare confirmó un Worker nodaltra-api con versión activa 13, asociado al commit 7d346263c1e4d9bfced712c4655df82ff5d21f3c, desplegado el 11 de diciembre a las 02:01 UTC. El HEAD 79b782e inspeccionado pasó CI alrededor de las 02:36 UTC. El despliegue observado no coincide con el HEAD de la rama. El smoke test de /healthz, shell SPA y /readyz existe, pero no corrió en el CI auditado porque deploy se omitió.

Cloudflare reportó logs/traces habilitados y Hyperdrive con límite de cinco conexiones al origen y caché desactivada. Esto acredita configuración, no conectividad real ni cumplimiento de p95.

### PostgreSQL y eventos
La rama contiene las migraciones **001–015**. El runner usa advisory lock, checksums y aplicación transaccional. CI las prueba contra PostgreSQL 16 efímero; el estado de Supabase no se consultó.

El flujo más completo es **pedido aceptado → Outbox → Inbox → ticket KDS**. La entrega es at-least-once y exige deduplicación por eventId. El cron descubre scopes activos mediante función SQL restringida que devuelve identificadores, no payloads; limita fan-out y procesa order.accept. Esto no es todavía un motor de automatización general para todos los dominios.

## 4. Matriz de capacidades

| Dominio | Estado real | Brecha |
|---|---|---|
| Organization/Identity | Tenant, location, membership, roles, permisos, invitaciones, bootstrap y perfil versionado | Administración integral de sucursales/entidades/grupos y E2E |
| Catalog | CRUD básico, origen manual/externo, snapshots HMAC | Variantes, modificadores, historial y conector externo real |
| Restaurant/Orders | Orden básica, precio del servidor, receipt, idempotencia y aceptación | POS/caja completa, mesas, descuentos, pagos y conciliación |
| Kitchen | Tickets KDS, lifecycle, Outbox/Inbox | Validación en dispositivos reales, alertas y DLQ operable |
| Inventory | Ledger de ingredientes, saldos, mínimos, recetas, consumo/reversión | Mercancía, lotes, caducidad, transferencias, conteos y compras |
| Production | Recetas y consumo | Órdenes/lotes/rendimiento/capacidad |
| Procurement | No operativo | Proveedores, cotizaciones, órdenes, recepción y CxP |
| Finance | No implementado como módulo transaccional | Caja, pagos, reembolsos, conciliación, flujo de efectivo |
| Workforce | No implementado | Personal, turnos, asistencia, tareas y costo laboral |
| Commerce/CRM | Perfiles definen canales; Store/Menu/Control están separados | WhatsApp, CRM, reservaciones, recompra y pedidos omnicanal |
| Logistics | No implementado | Rutas, transportistas, seguimiento |
| Compliance | No implementado | Temperaturas, limpieza, mantenimiento, inspecciones |
| Intelligence | Perfil por giro y resumen básico | Pronóstico, anomalías, margen, agentes trazables |
| B2B Network | Perfil proveedor/productor, sin transacciones | Catálogo mayorista, precios, pedidos y cumplimiento |
| Offline/Sync | Hay piezas/protocolos locales; sync distribuido no demostrado | Replay idempotente, conflictos y pruebas multi-dispositivo |

Los seis perfiles (café, restaurante, panadería, proveedor, productor e híbrido) parametrizan valores iniciales. No equivalen a tener los dominios correspondientes implementados.

## 5. Brechas priorizadas

| Prioridad | Brecha | Criterio de cierre |
|---|---|---|
| P0 | Paridad rama/entorno | SHA de staging = SHA aprobado por CI; versión y smoke test registrados |
| P0 | Staging y secretos aislados | Supabase, Worker y Hyperdrive separados de producción |
| P0 | DB/Auth/RLS reales | /readyz, login real, rol runtime seguro y pruebas cruzadas |
| P1 | E2E de flujos críticos | Login → tenant → catálogo → pedido → aceptación → consumo → KDS |
| P1 | Backup/recuperación | Dump real, restore en DB desechable, RPO/RTO medidos |
| P1 | Observabilidad | requestId/traceId API→DB→Outbox/Inbox, alertas y replay DLQ |
| P1 | Capacidad | k6, p50/p95/p99 y presión de cinco conexiones Hyperdrive |
| P2 | Inventario y abastecimiento | Proveedor → cotización → orden → recepción → stock |
| P2 | POS/caja/pagos | Venta → pago → caja → devolución/conciliación |
| P3 | Workforce/fiscal/compliance | Turnos, PAC CFDI, inspecciones y evidencia |
| P3 | Red B2B/inteligencia | Catálogo, precio, disponibilidad, pedidos y métricas |

## 6. Ruta de ejecución

### Fase 0 — Release
1. Mantener secuencia #70 → #75 → #76.
2. Crear staging separado y proteger el environment.
3. Registrar SHA Git, versión Worker, versión de esquema y smoke test.
4. Desplegar a staging solo el commit aprobado por CI.

**Aceptación:** SHA desplegado = SHA probado; /healthz y /readyz correctos.

### Fase 1 — Seguridad real
1. Ejecutar migraciones en staging con credencial propietaria separada.
2. Usar rol runtime NOSUPERUSER/NOBYPASSRLS y no propietario.
3. Probar dos tenants y dos sucursales con denegación cruzada.
4. Crear usuarios Supabase de prueba y validar login/refresh/logout/invitaciones.
5. Probar perfil de giro, expectedRevision y módulos no habilitados.

**Aceptación:** migraciones 001–015, checksums, RLS positivo/negativo y Auth real.

### Fase 2 — Vertical slice
Pedido → precio autoritativo → receipt/idempotencia → aceptación → consumo/reversión → Outbox → Inbox → KDS. Probar timeout, doble envío, falta de stock/receta, cancelación, leases, DLQ y tenant equivocado.

**Aceptación:** Playwright + PostgreSQL de staging; sin doble consumo/ticket; fallos auditables.

### Fase 3 — Recuperación/operación
1. Backup age con rol de lectura.
2. Restore en DB desechable.
3. Medir RPO/RTO; retención mayor a 14 días solo con destino aprobado.
4. Alertas Worker, Outbox, scopes, DLQ y backup.
5. Runbooks de incidente, restauración y replay.

**Aceptación:** restore reproducible, identidad privada protegida y alertas probadas.

### Fase 4 — Producto gastronómico
Catálogo/precios → pedido/POS → KDS → inventario ingredientes/mercancía → proveedores/compras/recepción → caja/pagos/conciliación.

**Aceptación:** recorrido diario real con datos propios, roles, backup/restore, onboarding reproducible y métricas.

### Fase 5 — Red económica
CRM/WhatsApp, reservaciones, producción por lotes, workforce, logística, CFDI con PAC real, compliance, analítica y agentes gobernados, catálogo y pedidos B2B.

## 7. Decisiones técnicas
- Mantener modular monolith; evitar microservicios prematuros.
- PostgreSQL como única fuente de verdad transaccional.
- Outbox/Inbox, idempotencia y entrega at-least-once.
- Mantener cron KDS acotado; evaluar Queues/Workflows solo con necesidad medida.
- R2 para objetos/retención aprobada, no como fuente transaccional.
- No cachear permisos, stock, precios de confirmación, caja o pagos.
- Ajustar concurrencia solo tras medir DB region, Hyperdrive y p95.
- No declarar offline-first operativo hasta probar replay/conflictos E2E.
- IA explicable; operaciones sensibles requieren autorización y aprobación.

## 8. Intervención manual requerida
No pegar tokens, passwords, JWT o URI de base de datos en commits/issues/chat.

| Requisito | Uso |
|---|---|
| Supabase staging | DB y Auth aislados |
| SUPABASE_MIGRATION_DATABASE_URL de staging | Migraciones con rol propietario |
| SUPABASE_PUBLISHABLE_KEY de staging | Auth de staging |
| CLOUDFLARE_API_TOKEN y variables Cloudflare/Hyperdrive de staging | Worker staging |
| Usuarios de prueba Supabase | E2E |
| SUPABASE_BACKUP_DATABASE_URL y NODALTRA_BACKUP_AGE_RECIPIENT | Backup cifrado |
| Identidad privada age offline | Restore; nunca subirla al repo |

No se solicita ningún valor ahora. Se necesita cuando se abra staging.

## 9. Criterios de término por módulo
1. Contrato/modelo versionado.
2. PostgreSQL y migración checksum.
3. RLS/FORCE RLS y RBAC con denegación probada.
4. Validación server-side, idempotencia y transacción.
5. Integración con dominios productores/consumidores.
6. E2E y casos de error/reintento.
7. Logs/traces correlacionados y métricas.
8. Backup/restore y runbook.
9. Build, pruebas y despliegue del mismo SHA.
10. Rendimiento medido.

## 10. Resultado de esta auditoría

Se corrigieron en esta rama: preflight dinámico basado en el catálogo real de migraciones; test del preflight para 001–015; línea base de stack con estado real de Worker/Hyperdrive; y este documento de brechas enlazado desde el README.

No se fusionó ningún PR, no se aplicaron migraciones productivas, no se alteró Cloudflare/Supabase, no se rotaron secretos y no se desplegó ningún Worker. El siguiente gate es abrir staging aislado y verificar el mismo SHA contra PostgreSQL/Auth reales.

**Conclusión:** la base técnica ya existe. La siguiente fase debe convertir el vertical slice en una operación segura, recuperable, observable y repetible; después ampliar inventario comercial, compras/proveedores y finanzas.


---

## Actualización de release — 23 de diciembre de 2026: red económica multiempresa

La auditoría anterior conserva el estado histórico de diciembre 9–11. La brecha de compras, proveedores, logística, pagos operativos y comercio B2B se redujo con **PR #79**, fusionado en `main` mediante el commit `e95784ee3a3ddabbbe4f9d2d5ee1b0cd28bcf2fc`.

### Estado de código integrado

Se agregaron las migraciones **017–019** y el router `/api/economic`, con permisos RBAC y políticas `ENABLE/FORCE ROW LEVEL SECURITY` por tenant y sucursal.

| Dominio | Estado en el runtime | Alcance operativo actual |
|---|---|---|
| Proveedores | Implementado — básico | Cuentas privadas por sucursal, contraparte y artículos/precios/unidades |
| Compras | Implementado — núcleo | Orden, envío/aprobación/emisión, idempotencia y recepción parcial; recepción aceptada puede alimentar el ledger de ingredientes |
| Transportistas | Implementado — básico | Transportista propio o tercero |
| Logística | Implementado — planificación manual | Rutas, paradas, despacho, envíos y eventos de seguimiento |
| Pagos | Implementado — registro/conciliación | Cuentas por pagar/cobrar, estados y conciliación; no ejecuta dinero |
| Marketplace B2B | Implementado — transacción básica | Listados publicados y orden entre dos tenants con snapshot; acceso de comprador/vendedor restringido a su sucursal participante |

Se incorporaron 12 JSON Schemas versionados para estos dominios y el validador de contratos los comprueba en CI. Los módulos son opcionales y se habilitan explícitamente por tenant; no se activan automáticamente a todas las organizaciones.

### Evidencia CI

El último commit de la rama aprobado antes del merge fue `3088e0000d7df62b0aed6f673792559855d881b6`:

- NODALTRA Cloudflare Edge API — run [#51249799566](https://github.com/mejoaandres82-ui/Koffein/actions/runs/51249799566): éxito en tests API, modelos, build Worker, presupuesto de assets, validación de backup/restore y PostgreSQL 16 con RLS.
- Arquitectura y contratos — run [#51249799522](https://github.com/mejoaandres82-ui/Koffein/actions/runs/51249799522): éxito, incluidos los 12 esquemas económicos.

### Límites todavía abiertos

La entrega implementa el núcleo API/datos, no todas las capacidades empresariales del sector ni el recorrido visual completo:

- Compras todavía no incluye RFQ/cotizaciones competitivas, facturas de proveedor, devoluciones, acuerdos de suministro ni flujos de aprobación configurables.
- Proveedores todavía no verifica automáticamente RFC/identidad fiscal, listas de sanciones o solvencia.
- Rutas son secuenciación manual; no hay optimizador geográfico/tráfico ni contratación automática de fletes.
- Pagos son registros/conciliación; no hay SPEI, adquirente, pasarela, dispersión, escrow ni liquidación.
- Marketplace no incluye crédito, disputas, reputación verificada, reserva real de inventario ni cobro/liquidación automática.
- No se agregaron todavía pantallas de frontend dedicadas para estos dominios; se entregó runtime/API, datos, permisos y contratos compartidos.
- La disponibilidad de listados es declarada por el vendedor y no descuenta ni reserva existencias automáticamente.

### Producción y siguiente gate

**No se desplegó el Worker ni se aplicaron migraciones a la base Supabase compartida.** Cloudflare confirmó que `nodaltra-api` conserva al 100% la versión `7749c42e-7812-4590-9346-850536e8f022`, desplegada el 11 de diciembre de 2026. El código fusionado aún no es el código que atiende tráfico productivo.

Antes de promoverlo se requiere staging separado de Supabase/Auth/Hyperdrive/Worker, aplicar allí 001–019, probar usuarios reales de al menos dos tenants y dos sucursales con el rol runtime, validar bootstrap/invitaciones, realizar backup y restore en una base desechable, ejecutar smoke tests y registrar SHA = versión desplegada. No se debe usar la base compartida actual como staging ni ejecutar las nuevas migraciones directamente sobre ella sin esa evidencia.



## Actualización de ejecución — 23 de diciembre de 2026: staging creado y migración 020

Se creó `nodaltra-staging` en la organización NODALTRA Free, región `ca-central-1`, con cotización de $0/mes. Ref: `xsiwxnjrfnnlujgfctsn`. El proyecto está `ACTIVE_HEALTHY`, aislado del proyecto actual de producción y sin copia de datos de clientes.

Se ejecutaron las migraciones 001–020 en orden. La base contiene 50 tablas NODALTRA; las 50 tienen RLS y FORCE RLS, y `nodaltra_schema_migrations` registra 20 versiones con checksum. La prueba transaccional de rol `nodaltra_app` pasó para aislamiento por tenant/location; se verificó `rolbypassrls=false`. Los fixtures usados se revirtieron.

La migración 020 corrige dos exposiciones críticas detectadas por Supabase Security Advisor: activa RLS en `nodaltra_platform_state` y `nodaltra_schema_migrations`, y retira permisos públicos sobre las funciones SECURITY DEFINER de administración/dispatch. También fija el `search_path` de seis funciones. El lint dejó de reportar RLS público deshabilitado, ejecución anónima/autenticada de esas funciones y search_path mutable. Quedan advertencias de rendimiento documentadas en `NODALTRA_FREE_STACK_AND_PERFORMANCE.md`.

**Bloqueos P0 restantes:** crear el login seguro del rol de staging sin compartir contraseñas en código/chat; configurar Hyperdrive apuntando únicamente a `xsiwxnjrfnnlujgfctsn`; definir Worker de staging y sus secretos; conectar Supabase Auth de staging; ejecutar E2E reales de login/bootstrap/invitaciones con dos tenants y dos sucursales; realizar backup + restauración en base desechable. No aplicar 015–020 a producción ni promover Worker hasta completar estos controles.

La producción no fue modificada: el Worker `nodaltra-api` sigue sirviendo el despliegue anterior. El código de hardening 020 está en PR y requiere CI antes de integrarse en `main`.



## Resultado de integración del hardening — 23 de diciembre de 2026

PR #80 quedó integrado en `main` mediante squash, commit `cccc25e35f27c0360379728e16f4406415d8cf01`. CI aprobó el workflow NODALTRA Cloudflare Edge API (API tests, modelos, build, budgets, scripts de backup/restore y PostgreSQL 16/RLS 65/65) y Architecture & Contracts (11/11). La suite PostgreSQL modela explícitamente los roles `anon`, `authenticated` y `service_role` de Supabase en el runner vanilla para validar las ACL del hardening 020.

Staging permanece en `xsiwxnjrfnnlujgfctsn`, con 001–020 aplicadas, 50/50 tablas con RLS+FORCE RLS, aislamiento y transición de bootstrap probados con `nodaltra_app` NOSUPERUSER/NOBYPASSRLS. Producción no se modificó.

El siguiente gate ya no es integrar el hardening: es configurar credenciales de conexión de staging de forma segura, crear el Hyperdrive independiente, configurar Auth y secretos del Worker, desplegar y ejecutar E2E reales. La contraseña del rol debe configurarse directamente en Supabase y Cloudflare, no enviarse por chat ni almacenarse en Git. No existe aún un Worker de staging ni se ha promovido producción.



## Estado final del staging gratuito — 23 de diciembre de 2026

PR #81 integró la migración 021 y el ajuste de grants del rol runtime; PR #82 corrigió compatibilidad con roles administrados de Supabase. Ambos pasaron CI y quedaron integrados. El HEAD resultante es `f6fcfe45dd3d6d19969d1ed2480db18feab5e932` antes de esta actualización documental.

Staging `nodaltra-staging` (proyecto `xsiwxnjrfnnlujgfctsn`, organización NODALTRA Free, `ca-central-1`) registra 21 migraciones. Tiene 55 tablas NODALTRA y 55/55 con RLS + FORCE RLS, sin tablas del prefijo NODALTRA fuera de esa protección. La 021 también limita las cinco tablas agro de referencia: lectura pública solamente, API read-only, sin TRUNCATE para anon/authenticated/service_role y escritura limitada al rol no-login `nodaltra_agro_ingest` en las dos tablas de ejecución/producción previstas.

Datos agro de referencia conservados: 17 fuentes, 69 indicadores, 11 cotizaciones y 30 observaciones pecuarias. Los roles `nodaltra_app` y `nodaltra_agro_ingest` se verificaron como NOSUPERUSER/NOBYPASSRLS/NOLOGIN. Pruebas de staging y CI cubren aislamiento tenant/location, bootstrap one-time, grants, funciones SECURITY DEFINER y acceso agro.

Supabase Advisor mantiene advertencias no críticas de rendimiento: 51 políticas RLS con InitPlan, 14 políticas permisivas múltiples y un índice duplicado. No se deben confundir con los hallazgos críticos de RLS deshabilitado y funciones privilegiadas públicas, que ya están corregidos en staging.

**La base staging está preparada, pero el Worker staging aún no está conectado ni desplegado.** Falta habilitar un login PostgreSQL seguro para `nodaltra_app`, crear Hyperdrive independiente hacia `db.xsiwxnjrfnnlujgfctsn.supabase.co`, configurar Auth/secretos del Worker y ejecutar E2E de login/invitaciones con dos tenants. La contraseña debe generarse y cargarse directamente en Supabase/Cloudflare, nunca en GitHub ni en el chat. Producción no fue modificada; su Worker sigue siendo la versión anterior del 11 de diciembre.
