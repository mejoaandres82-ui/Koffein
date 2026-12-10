# NODALTRA — investigación de repositorios para capacidades pendientes

**Fecha de corte:** 9 de diciembre de 2026  
**Umbral solicitado:** más de 2,000 estrellas en GitHub.  
**Criterio:** estrellas + actividad reciente + licencia revisada + pruebas/documentación + encaje con la arquitectura actual. Las estrellas son un filtro de descubrimiento, no una certificación de calidad.

## 1. Diagnóstico del estado real de Koffein/NODALTRA

La inspección de `main` confirma que el repositorio ya tiene tres experiencias separadas (Store, Menu y Control), un blueprint empresarial, un SQLite local, un modelo inicial de tenant/entidad/unidad/ubicación, nueve contratos JSON Schema y despliegues Worker separados para Store y Menu. Eso no equivale a tener un backend empresarial operativo.

### Gaps de implementación comprobados

| Dominio | Estado observado | Qué falta |
|---|---|---|
| Identidad | Core schema de users/memberships/roles; primitivas de auth en PR abierta, no en main | Login/logout HTTP, bootstrap seguro del owner, invitaciones, recuperación, MFA/passkeys, rotación y revocación, gestión de sesiones |
| Autorización | Resolver tenant/location en PR abierta | Middleware en cada ruta, autorización por objeto, enforcement de permisos, pruebas HTTP cross-tenant y cross-location |
| API | Servidor Node HTTP propio con rutas API | Contrato OpenAPI versionado, validación runtime, paginación, errores consistentes, versionado, límites, correlación, webhooks firmados |
| Datos | SQLite y proyecciones normalizadas; snapshots/workspaces aún son camino operativo | PostgreSQL central, migraciones versionadas, RLS, claves compuestas tenant, backups, restore drills y separación dev/staging/prod |
| Multi-tenant | Jerarquía lógica y tablas base | Todas las tablas de negocio con tenant_id, constraints, RLS, tenant context transaccional, aislamiento en caché/archivos/jobs |
| Contratos | Nueve JSON Schemas validados en CI | Conectar esquemas a cada entrada/salida runtime, OpenAPI, compatibilidad y versionado de eventos |
| Eventos | Operaciones y domain events locales | Transactional outbox/inbox, consumidores idempotentes, reintentos, DLQ y trazabilidad |
| Offline | PWA/IndexedDB y SQLite local; comportamiento offline de interfaz | Nodo/dispositivo registrado, outbox local duradero, sincronización real, resolución de conflictos, cursor/ack, revocación de dispositivos. RxDB aparece como candidato técnico >2k estrellas; falta spike con comandos de dominio y conflictos de inventario/caja |
| Inventario | Ledger/proyección inicial y flujos demo | Almacenes/ubicaciones, lotes/caducidad, reservas, conteos, transferencias, valoración FIFO/promedio, reversas |
| Compras/proveedores | Contratos y prototipos locales | Alta/validación proveedor, artículos y listas de precio, RFQ, comparación, aprobación, PO real, recepción, devoluciones, factura y AP |
| Producción | Recetas versionadas y consumo básico | BOM/semielaborados, órdenes de producción, lotes, rendimiento, calidad, genealogía y costo real |
| Finanzas | Caja y pagos simulados | Payment intents/captures/refunds reales, conciliación, AP/AR, libro mayor doble partida, cierres y períodos |
| México fiscal | No hay integración SAT/CFDI certificada | Adaptador PAC, timbrado, cancelaciones, complementos, catálogos SAT, pruebas y validación de contador/especialista |
| Clientes/CRM | Parcial en Store | Customer master, consentimientos, historial, fidelización, segmentos y preferencias |
| Inteligencia | BI derivada de datos locales/demo | Modelo analítico, datos reales, métricas gobernadas, previsión y trazabilidad de recomendaciones |
| Integraciones | WooCommerce en Store y Workers independientes | Hub de conectores, webhooks, credenciales por tenant, reintentos, monitor de sync, marketplace/API keys |
| Archivos | Sin plataforma documental empresarial | Object storage, metadatos, retención, antivirus, permisos tenant y URLs firmadas |
| Seguridad | PR DevSecOps y PR de auth abiertas | Escáneres ejecutados, branch protection, secretos, auth HTTP, rate limiting, CSRF, RLS, pentest autorizado, runbooks |
| Observabilidad | Logs básicos/health local | Logs estructurados, métricas, trazas, alertas, SLO, errores frontend/backend y auditoría |
| Calidad | CI de contratos/Control/Windows spike | E2E navegador, contract tests runtime, carga, caos/recuperación y pruebas multi-tenant |
| Plataforma comercial | No hay SaaS comercial completo | Planes, entitlements, límites, billing de suscripción, provisioning, onboarding y soporte |

**Hallazgo crítico:** el `server.mjs` de Control valida Host y Origin, pero las rutas API todavía no exigen sesión ni autorización. PR #70 añade primitivas de identidad/sesión, autorización y una barrera de arranque que impide enlazar Control a interfaces no loopback; aún no integra login/logout ni middleware por endpoint. Los IDs de sucursal/actor llegan desde el cliente en varias operaciones. Esto es aceptable únicamente como entorno local de desarrollo; no debe publicarse.

**Otro límite crítico:** el contrato compartido aún no gobierna el runtime. El README lo declara expresamente. No debemos dar por terminada una capacidad porque exista un JSON Schema o una tabla.

## 2. Repositorios que superan el umbral y sí merecen evaluación

Estrellas aproximadas observadas en GitHub al corte de investigación; pueden variar. En cada adopción se debe volver a comprobar release, actividad, licencia y dependencias antes de fijar versión.

| Repositorio | Estrellas aprox. | Licencia / modelo | Capacidad demostrada | Decisión NODALTRA |
|---|---:|---|---|---|
| [frappe/erpnext](https://github.com/frappe/erpnext) | 42k | GPL-3.0 | ERP con contabilidad, órdenes, stock, compras, fabricación, RR. HH. y CRM | **Benchmark funcional prioritario**, no importar como núcleo: Python/Frappe, arquitectura y GPL requieren una decisión legal/técnica explícita |
| [odoo/odoo](https://github.com/odoo/odoo) | 56k | Community/Enterprise; revisar licencia por módulo y versión | ERP amplio: POS, inventario, compras, contabilidad, manufactura, CRM | **Benchmark funcional**, no copiar módulos ni asumir que todo es libre; el repositorio declara licencia "Other" |
| [Dolibarr/dolibarr](https://github.com/Dolibarr/dolibarr) | 7.9k | GPL-3+ | ERP/CRM con proveedores, cotizaciones, pedidos, compras, stock, lotes, BOM, manufactura, facturas y POS | **Benchmark de procurement/ERP**, especialmente proveedores y compras; no importar código al core sin análisis GPL y de modelo de datos |
| [tastyigniter/TastyIgniter](https://github.com/tastyigniter/TastyIgniter) | 3.9k | MIT | Plataforma restaurant-native para pedidos online, menú, reservas y gestión de mesas; Laravel/PHP, 2.4k+ commits y suite de pruebas | **Benchmark prioritario de experiencia y flujos restaurant-native** (menú→pedido→reserva); no importar como núcleo por stack PHP y diferencias de POS/ledger multi-tenant |
| [medusajs/medusa](https://github.com/medusajs/medusa) | 37.7k | Core MIT; algunos paquetes Enterprise comerciales | Commerce modules, catálogo, carrito, órdenes, pagos, B2B/marketplace extensible; integración tests con PostgreSQL | **Candidato para Commerce B2B futuro**; evaluar módulos de catálogo/precio/órdenes, no reemplazar POS/KDS/ledger |
| [better-auth/better-auth](https://github.com/better-auth/better-auth) | 31k | MIT | Auth TypeScript; plugin oficial de organizaciones con miembros, invitaciones, equipos y permisos custom; soporta SQLite/PostgreSQL y adaptador Drizzle ([org plugin](https://better-auth.com/docs/plugins/organization), [DB adapters](https://better-auth.com/docs/installation)) | **Candidato preferente para sustituir auth artesanal** después de un spike. Usar autenticación/sesiones; mapear cuidadosamente tenant/membership propios para no duplicar la jerarquía LegalEntity/BusinessUnit/Location |
| [fastify/fastify](https://github.com/fastify/fastify) | 37.5k | MIT | Framework HTTP Node de bajo overhead, plugins, schemas y ecosistema de producción | **Candidato para API Control**; migración incremental después de cubrir las rutas actuales con tests |
| [drizzle-team/drizzle-orm](https://github.com/drizzle-team/drizzle-orm) | 36.4k | Apache-2.0 | ORM TypeScript ligero, PostgreSQL y SQLite, migraciones/type safety | **Candidato preferente para persistencia** cuando se construya PostgreSQL; no introducir una capa ORM encima del snapshot actual sin migración |
| [openfga/openfga](https://github.com/openfga/openfga) | 6.3k | Apache-2.0 | Motor de autorización relacional inspirado en Zanzibar (RBAC/ReBAC/ABAC) | **Fase posterior** si roles por tenant/location y relaciones proveedor-cliente requieren permisos relacionales; hoy basta enforcement propio sencillo y probado |
| [temporalio/temporal](https://github.com/temporalio/temporal) | 25k | MIT | Workflows durables, reintentos, timers, compensaciones y recuperación de procesos | **Fase de escala** para onboarding, abastecimiento, pagos, facturas y sincronización de larga duración; demasiado operativo para el MVP |
| [taskforcesh/bullmq](https://github.com/taskforcesh/bullmq) | 9.7k | MIT | Colas y procesamiento de jobs para Node, principalmente con Redis | **Candidato para workers** si se acepta operar Redis; primero implementar outbox y jobs simples. No usar como fuente de verdad |
| [electric-sql/electric](https://github.com/electric-sql/electric) | 10.4k | Apache-2.0 | Sincroniza datos desde PostgreSQL mediante Shapes y protocolo HTTP | **Spike de sincronización de lectura**; no asumir que resuelve escritura offline bidireccional o conflictos de inventario |
| [pubkey/rxdb](https://github.com/pubkey/rxdb) | 23.5k | Apache-2.0; algunos plugins premium | Base local-first reactiva para JS, storages IndexedDB/OPFS/SQLite y Sync Engine con pull/push/checkpoints/conflict handlers | **Candidato principal para spike offline** en PWA/desktop; usar como réplica/proyección local y outbox de comandos, nunca como autoridad de inventario, pagos o ledger. Conflictos deben resolverse con reglas de dominio en servidor |
| [dexie/Dexie.js](https://github.com/dexie/Dexie.js) | 14.7k | Apache-2.0; Dexie Cloud es servicio separado | Capa madura sobre IndexedDB, schema migrations y consultas reactivas; sincronización comercial separada en Dexie Cloud | **Alternativa para almacenamiento local web**, no motor de sync abierto completo por sí solo |
| [Nozbe/WatermelonDB](https://github.com/Nozbe/WatermelonDB) | 11.8k | MIT | Base reactiva/asíncrona para React Native/React con protocolo de sincronización y backend propio | **No priorizar**: encaje menor con la PWA actual y requiere implementar backend sync; útil como referencia del protocolo |
| [opensourcepos/opensourcepos](https://github.com/opensourcepos/opensourcepos) | 4.5k | MIT | POS web funcional con ventas, inventario, recibos, clientes, reportes, migraciones y releases; PHP/CodeIgniter/MySQL | **Benchmark de POS/retail**, no importar como núcleo: no es restaurant-native y no comparte stack TypeScript/PostgreSQL. Extraer patrones funcionales y de operación, no código sin análisis de arquitectura |
| [supabase/supabase](https://github.com/supabase/supabase) | 116k | Apache-2.0 para el repositorio principal; revisar componentes | Plataforma Postgres con Auth, Realtime, Storage y APIs | **Referencia/posible proveedor**, no adoptar toda la plataforma ni acoplar el dominio a Supabase; PostgreSQL debe seguir siendo portable |
| [postgrest/postgrest](https://github.com/PostgREST/postgrest) | 27.7k | MIT | API REST generada desde PostgreSQL, OpenAPI, constraints e idempotencia | **No como API principal**: NODALTRA requiere casos de uso, permisos, snapshots y reglas de negocio en aplicación. Puede servir para lectura interna limitada |
| [grafana/grafana](https://github.com/grafana/grafana) | 78.6k | AGPL-3.0 y oferta comercial | Dashboards, métricas y observabilidad | **Herramienta de observabilidad futura**; no instalar el stack completo en el primer piloto |
| [open-telemetry/opentelemetry-collector-contrib](https://github.com/open-telemetry/opentelemetry-collector-contrib) | 5.1k | Apache-2.0 | Recolección y exportación de telemetría | **Adoptar estándares/SDKs OTel primero**; Collector cuando haya varios servicios/entornos |
| [getsentry/sentry](https://github.com/getsentry/sentry) | >2k (verificar snapshot actual) | Licencia por componentes/edición | Error tracking y performance monitoring | **Evaluar SDK/servicio**, revisar autohospedaje y licencias antes de incorporarlo |
| [Infisical/infisical](https://github.com/Infisical/infisical) | 33.4k | Licencia y límites Community/Enterprise por revisar | Secretos, certificados, acceso privilegiado y credenciales | **No autohospedar todavía**; usar secrets del proveedor en Workers y secretos de CI; evaluar si se multiplican entornos/personas |
| [meilisearch/meilisearch](https://github.com/meilisearch/meilisearch) | >2k (verificar snapshot actual) | Community MIT/OpenLDAP; Enterprise BUSL/comercial | Búsqueda full-text, typo-tolerance, facetas y búsqueda híbrida | **Fase Network** para catálogos de proveedores; empezar con búsqueda PostgreSQL |
| [metabase/metabase](https://github.com/metabase/metabase) | 50.9k | AGPL fuera de enterprise; componentes comerciales dentro de enterprise | BI y dashboards sobre fuentes SQL | **Candidato para BI interno** después de tener PostgreSQL real; revisar licencia de embedding comercial |
| [n8n-io/n8n](https://github.com/n8n-io/n8n) | 213k | Fair-code / Sustainable Use License, no OSI open source | Automatización e integraciones visuales | **Herramienta externa de operaciones**, nunca core transaccional; revisar licencia de uso comercial y despliegue |
| [microsoft/playwright](https://github.com/microsoft/playwright) | 102k | Apache-2.0 | E2E real en Chromium, Firefox y WebKit | **Adoptar en CI** para recorridos de venta, cocina, inventario, compras y aislamiento multi-tenant |
| [vitest-dev/vitest](https://github.com/vitest-dev/vitest) | 17.4k | MIT | Unit, component e integration testing para TS/JS | **Evaluar como estándar de tests** si el repo migra de node:test; no cambiar solo por popularidad |
| [grafana/k6](https://github.com/grafana/k6) | 32.5k | AGPL-3.0 | Load testing con JavaScript para HTTP/WebSocket/gRPC | **Adoptar en fase de pruebas de carga**, revisando licencia y evitando pruebas contra producción sin autorización |

## 3. Qué sí montaría y en qué orden

### P0 — antes de cualquier piloto remoto

1. Ejecutar un spike de Better Auth frente a las primitivas de la PR #70: SQLite/Drizzle, cookies, sesiones, bloqueo/rate limit, MFA/passkeys, invitaciones y migración de usuarios. El plugin Organization trae su propio modelo Organization/Member/Invitation; no duplicar el Tenant/Membership de NODALTRA sin una estrategia explícita de mapeo. Si la integración no respeta el modelo, conservar solo las primitivas que superen la revisión y documentar por qué.
2. Middleware de autorización y aislamiento por tenant/location; tests negativos de todas las rutas y recursos.
3. Bootstrap de primer owner seguro, invitaciones, recuperación, MFA/passkeys y revocación de dispositivos.
4. Validación runtime de los nueve JSON Schemas y contratos OpenAPI.
5. Protección de ramas, CodeQL, Gitleaks, OSV, Scorecard, Dependabot y revisión de findings.
6. E2E con Playwright; CI debe probar flujos completos, no solo funciones aisladas.
7. Auditoría con actor derivado de sesión, CSRF, rate limiting y errores seguros.
8. No habilitar Tunnel/Access para Control hasta cumplir lo anterior.

### P1 — convertir Control en sistema empresarial real

1. PostgreSQL como fuente central, migraciones versionadas y RLS.
2. Drizzle como candidato para consultas y migraciones TypeScript, con constraints SQL explícitas.
3. Sacar snapshots/workspace del camino autoritativo; conservar proyecciones para lectura/UI.
4. Completar ledger de inventario, compras, recepción, transferencias, lotes y valoración.
5. Completar pagos/refunds/conciliación y libro mayor de doble partida.
6. Outbox/inbox, idempotencia, workers y observabilidad OTel.
7. Backups cifrados y restauración ensayada; métricas, alertas y SLO básicos.
8. Spike de sincronización offline con RxDB como candidato que sí supera 2k estrellas; comparar su protocolo con Electric (lectura desde PostgreSQL) y no confundir replicación de documentos con aceptación de comandos financieros/de inventario. PowerSync JS tiene menos de 2k estrellas en la revisión actual y queda fuera del filtro solicitado.

### P2 — plataforma de comercio gastronómico

1. Medusa como candidato para marketplace/catálogos B2B, con tenant boundaries propios.
2. Portal de proveedores, catálogo, disponibilidad, cotizaciones, listas de precio y pedidos.
3. Meilisearch solo cuando la búsqueda entre miles de proveedores/productos lo justifique.
4. Temporal o BullMQ para procesos de larga duración y colas; elegir uno según los casos de uso, no ambos desde el inicio.
5. Metabase para analítica interna; Grafana/OTel para observabilidad de plataforma.
6. Adaptadores de pagos mexicanos, PAC/CFDI/SAT, facturas y conciliación.
7. Workforce, CRM, fidelización, forecasting, recomendaciones y agentes con permisos y aprobaciones.

### Hallazgos adicionales del filtro de popularidad

- **FloCafe** está siendo inspeccionado en un workflow de Windows, pero el repositorio ronda las 206 estrellas y **no supera el umbral**. Ese workflow es una evaluación exploratoria; no califica como candidato adoptable bajo el criterio solicitado.
- **PowerSync JS** ronda las 741 estrellas en la revisión actual; queda fuera del umbral aunque su sincronización SQLite↔backend sea técnicamente interesante.
- **RxDB** sí supera el umbral y es el candidato más fuerte encontrado para una capa local-first en TypeScript. Su protocolo permite pull/push y manejo de conflictos, pero exige endpoints backend correctos; su handler por defecto puede preferir el estado maestro. No debe resolver por sí mismo conflictos de comandas, caja, stock o pagos.
- **CFDI/SAT México:** la búsqueda ampliada no encontró un repositorio que supere 2,000 estrellas y cubra timbrado PAC, cancelaciones, complementos y cumplimiento end-to-end. Los proyectos identificados son de nicho: `nodecfdi/credentials` ronda 1.7k estrellas y gestiona eFirma/CSD; `nodecfdi/cfdi-to-pdf` ronda 25 estrellas y solo genera PDF desde XML; `FacturAPI/facturapi-node` ronda 34 estrellas y es un SDK MIT para consumir el servicio alojado de FacturAPI (las facturas de prueba no tienen validez fiscal). Son piezas/adaptadores potenciales, no una plataforma fiscal autónoma. Se requiere proveedor PAC, contrato/costo, pruebas reales controladas y validación fiscal especializada.

## 4. No integrar como núcleo

- **ERPNext/Odoo/Dolibarr:** excelentes referencias de funcionalidad; importar el ERP completo acoplaría NODALTRA a otra arquitectura, otro lenguaje y un modelo de datos que no controlamos. ERPNext y Dolibarr son GPL; Odoo requiere revisar edición/módulo.
- **TastyIgniter:** benchmark fuerte para ordering y reservas restaurant-native, pero Laravel/PHP y no sustituye el núcleo transaccional TypeScript/PostgreSQL.
- **Supabase entero:** no reemplazar el diseño portable PostgreSQL ni delegar reglas críticas al API generado.
- **PostgREST:** no debe permitir que clientes evadan los casos de uso y reglas de dominio.
- **n8n:** automatizaciones pueden llamar APIs de NODALTRA, pero no deben decidir saldos, capturar pagos ni alterar ledgers por fuera del core.
- **Temporal + BullMQ a la vez:** duplicaría operación. Primero outbox y workers; luego elegir una plataforma.
- **Grafana/Metabase/Infisical autohospedados:** no sumar carga de infraestructura sin necesidad, presupuesto ni operador.
- **Meilisearch antes de PostgreSQL:** búsqueda inicial en Postgres es suficiente.
- **MinIO/SeaweedFS:** no operar almacenamiento propio si Cloudflare R2/S3 administrado resuelve el caso con menor carga.

## 5. Decisiones de arquitectura que deben quedar estables

- TypeScript/JavaScript como lenguaje principal del producto.
- Modular monolith + PostgreSQL como fuente central transaccional.
- SQLite solo como nodo local/offline o runtime de desarrollo, no como autoridad multi-tenant central.
- Drizzle es candidato; SQL constraints, migrations y RLS siguen siendo explícitos.
- Mejor Auth es candidato para autenticación; autorización de negocio permanece bajo el modelo NODALTRA, con OpenFGA solo si se demuestra necesidad relacional.
- Contratos JSON Schema + OpenAPI como interfaces versionadas.
- Outbox/inbox y ledger inmutable para operaciones críticas.
- Workers y herramientas externas no pueden convertirse en autoridad de pagos, inventario o contabilidad.
- Cloudflare es edge/conectividad; no sustituye autenticación de aplicación ni autorización multi-tenant.
- Todo componente se evalúa por licencia, costo de operación, exportabilidad, compatibilidad y posibilidad de sustituirlo.

## 6. Criterios para aceptar un repositorio

No se agrega al stack solo por tener muchas estrellas. El expediente de evaluación debe incluir:

- Repositorio oficial, propietario y licencia exacta por componente.
- Estrellas >2,000 al momento de revisión.
- Actividad reciente, releases, política de seguridad, vulnerabilidades abiertas relevantes y soporte.
- Pruebas de integración/E2E o despliegue demostrable.
- Dependencias, tamaño operacional, requisitos de infraestructura y coste de hosting.
- Encaje con Node/TypeScript/PostgreSQL/Cloudflare y arquitectura modular.
- Modelo de datos, multi-tenancy, seguridad y extensibilidad.
- Riesgo de lock-in y plan de salida.
- Prueba técnica aislada con datos sintéticos y criterios de aceptación antes de integrar a main.

## 7. Fuentes primarias y referencias

- https://github.com/frappe/erpnext
- https://github.com/odoo/odoo
- https://github.com/Dolibarr/dolibarr
- https://github.com/tastyigniter/TastyIgniter
- https://github.com/nodecfdi/credentials
- https://github.com/nodecfdi/cfdi-to-pdf
- https://github.com/FacturAPI/facturapi-node
- https://github.com/medusajs/medusa
- https://github.com/better-auth/better-auth
- https://github.com/fastify/fastify
- https://github.com/drizzle-team/drizzle-orm
- https://github.com/openfga/openfga
- https://github.com/temporalio/temporal
- https://github.com/taskforcesh/bullmq
- https://github.com/electric-sql/electric
- https://github.com/pubkey/rxdb
- https://github.com/dexie/Dexie.js
- https://github.com/Nozbe/WatermelonDB
- https://github.com/opensourcepos/opensourcepos
- https://github.com/opensourcepos/opensourcepos/releases
- https://rxdb.info/replication.html
- https://rxdb.info/transactions-conflicts-revisions.html
- https://rxdb.info/partial-sync.html
- https://dexie.org/docs/Dexie.js
- https://watermelondb.dev/docs/Sync/Intro
- https://github.com/powersync-ja/powersync-js
- https://github.com/supabase/supabase
- https://github.com/PostgREST/postgrest
- https://github.com/grafana/grafana
- https://github.com/open-telemetry/opentelemetry-collector-contrib
- https://github.com/Infisical/infisical
- https://github.com/meilisearch/meilisearch
- https://github.com/metabase/metabase
- https://github.com/n8n-io/n8n
- https://github.com/microsoft/playwright
- https://github.com/vitest-dev/vitest
- https://github.com/grafana/k6

