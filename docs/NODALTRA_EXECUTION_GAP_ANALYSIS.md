# NODALTRA — auditoría de brechas y ruta de ejecución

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
