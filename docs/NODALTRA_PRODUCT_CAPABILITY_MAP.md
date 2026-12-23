# NODALTRA — mapa funcional y contratos de producto

Estado de referencia: 10 de diciembre de 2026. Este documento separa capacidades verificadas en código de capacidades planeadas. Ninguna función se considera lista por tener únicamente una pantalla o un endpoint.

## 1. Objetivo de producto

Construir una plataforma SaaS multiempresa para operación de restaurantes y comercios, con una instalación reproducible por cliente. Cada negocio administra sus sucursales, personal, catálogo, pedidos, producción e inventario desde una aplicación rápida, con datos aislados por tenant/location.

Principios:
- PostgreSQL es la autoridad transaccional; el navegador nunca decide precios, permisos, saldos ni estados finales.
- Toda escritura sensible valida identidad, origen, scope, permiso y versión/idempotencia en servidor.
- Las operaciones que afectan dinero o existencias son atómicas y auditables.
- El diseño visual consume contratos estables; no inventa reglas de negocio.
- El stack prioriza Cloudflare Workers + Hyperdrive + Supabase PostgreSQL/Auth, dentro de cuotas gratuitas verificadas. No se asume capacidad ilimitada ni SLA gratuito.

## 2. Estado funcional verificado

| Módulo | Implementado en la rama | Brecha antes de declararlo producto terminado |
|---|---|---|
| Identidad y sesión | Supabase Auth, JWT/JWKS, cookies seguras, refresh/logout | Recorrido E2E con usuario real y correo confirmado |
| Organización y sucursales | Bootstrap de primer propietario, scopes y RLS; pantalla Organización y configuración versionada del perfil de negocio añadidas en esta rama | Administración completa de sucursales, entidades legales y jerarquía de grupos; migración 015 y API del perfil aún requieren CI, staging y despliegue manual |
| Roles y equipo | Propietario/Gerente/Operador/Lectura, invitaciones de un uso, suspensión | Edición granular de roles y flujo de correo transaccional |
| Catálogo | Lectura activa; alta/edición y activación de productos en modo manual; modo de origen por sucursal (manual/externo); snapshots HMAC bloqueados al tomar control interno; permiso catalog.manage para propietario/gerente | Categorías, variantes, modificadores, imágenes, historial de precio, bitácora de actor, conector externo por tenant/location y pruebas E2E de navegador |
| Modelos de negocio dinámicos | 6 perfiles por giro con canales y ajustes por defecto; pantalla Organización, API owner-only, revisión optimista, RLS e historial append-only; migración 015 con backfill para tenants existentes; el runtime exige módulo implementado y habilitado en cada ruta operativa | CI completo aprobado en la rama, incluido backfill, RLS y pruebas de historial; perfil solo tenant-wide, sin herencia por entidad/sucursal; inventario comercial/mixto, franquicias y multi-entidad siguen bloqueados |
| Pedidos | Alta con precio calculado por servidor, ledger e idempotencia | Estados comerciales completos, notas, descuentos autorizados, impresión/recibo |
| Cocina/KDS | Recepción, tickets, transición de estado, Outbox/Inbox | Vista de producción validada en dispositivos reales, estaciones y tiempos |
| Inventario | Ingredientes, ledger append-only, entradas/ajustes/mermas, recetas y consumo/reversión atómica | Proveedores, compras, conteos, alertas y costos históricos completos |
| Terminales | Registro/revocación por sucursal | Vinculación guiada y soporte periférico POS |
| Continuidad | Backup cifrado age y prueba automatizada con PostgreSQL temporal | Backup real de Supabase + restauración real + RPO/RTO documentados |
| Pagos y caja | No implementado | Cobro, métodos, caja, conciliación y reembolsos |
| Fiscal | No implementado | CFDI 4.0 y PAC real |
| Analítica | Resumen operativo básico | Ventas, márgenes, turnos, cohortes y reportes exportables |

## 2.1 Registro de modelos dinámicos

Perfiles definidos en `@nodaltra/business-models`:
- Cafetería/tostador (`cafe`).
- Restaurante (`restaurant`).
- Panadería/obrador (`bakery`).
- Proveedor/distribuidor (`supplier_distributor`).
- Productor/fabricante (`producer_manufacturer`).
- Operación híbrida/red alimentaria (`hybrid_food_network`).

Estructuras organizacionales:
- Negocio independiente: disponible.
- Multi-sucursal: parcial; falta administración integral de ubicaciones.
- Franquicia y grupo multi-entidad: planeados y bloqueados.

El perfil es configuración versionada y validada, no DDL dinámico. La API persiste a nivel tenant y conserva historial por revisión. Los cambios concurrentes requieren `expectedRevision`; las capacidades planeadas y los módulos no incluidos se rechazan en servidor. Las rutas de cocina, pedidos, catálogo, inventario y sync firmado verifican su módulo después de RBAC. CI está aprobado en esta rama; la migración 015 y la integración API/UI todavía no equivalen a producción desplegada.

## 3. Contratos funcionales que no deben romperse

### Identidad y alcance
- El usuario se identifica por JWT validado contra issuer/audience/JWKS.
- tenantId/locationId del navegador solo seleccionan scope; nunca conceden acceso.
- La autorización se resuelve en PostgreSQL a partir de membership + role bindings + permisos.
- Toda consulta de negocio corre dentro de transacción con contexto RLS establecido.
- Un usuario puede pertenecer a varias organizaciones y sucursales.

### Catálogo y precio
- Cada artículo tiene ID estable, nombre, precio en unidades menores (centavos), moneda y estado.
- El precio enviado por el navegador se ignora; el servidor calcula el importe desde el catálogo vigente.
- Los pedidos conservan snapshot inmutable de nombre/precio/moneda/versiones.
- La sincronización externa actual es snapshot completo, firmado con HMAC y monotónico.
- No mezclar escritura manual y sincronización externa hasta definir una sola autoridad por tenant/location.

### Pedido y cocina
- Cada comando contiene schemaVersion, requestId, deviceId, aggregateType, aggregateId, expectedVersion, commandType, occurredAt y payload.
- requestId hace idempotente el reintento; expectedVersion evita sobrescrituras concurrentes.
- Aceptar pedido, descontar receta/inventario y registrar eventos se confirma en una transacción.
- Una falta de stock o receta debe revertir la aceptación completa.
- Outbox/Inbox permite entrega repetible sin duplicar tickets.

### Inventario
- Las cantidades se almacenan en unidad base con precisión fija.
- Movimientos son append-only; no se editan ni borran para corregir errores.
- Las correcciones crean un movimiento compensatorio.
- El consumo de recetas y su reversión forman parte del ciclo de vida de la orden.

### Continuidad
- Nunca guardar dump en claro, identidad privada age o credenciales en GitHub.
- El artefacto de Actions está cifrado, pero el repositorio público permite acceso a sus artefactos por lectores autorizados; el cifrado no oculta metadatos.
- La prueba CI con DB efímera no equivale a backup/restauración real del proyecto Supabase.

## 4. Secuencia de construcción

### Fase A — cerrar la plataforma operativa
1. Reconciliar documentación, configuración y PR con la infraestructura que realmente está desplegada.
2. Verificar login/bootstrap en Supabase real, scopes, RLS y permisos.
3. Ejecutar flujo real de extremo a extremo: catálogo → pedido → aceptación → inventario → KDS → listo/entregado/cancelación → reversión.
4. Ejecutar backup de Supabase y restore en base desechable; registrar evidencia y límites.
5. Incorporar pruebas de navegador automatizadas para escritorio y móvil.

### Fase B — contratos de módulos y sistema de diseño
1. Definir tokens, tipografía, espaciado, elevación, estados, iconografía, densidad y responsive.
2. Construir shell de aplicación, navegación, tablas, formularios, filtros, modales, feedback, skeletons y estados vacíos/error.
3. Establecer contratos UI por módulo con permisos, estados, acciones, validaciones y criterios de aceptación.
4. Mantener la UI como cliente de API; no duplicar reglas de negocio en el navegador.

### Fase C — completar funciones comerciales
1. Completar catálogo comercial (categorías, variantes/modificadores, imágenes e historial de precios) sobre el contrato de origen manual/externo ya establecido.
2. Ventas/POS y caja: turnos, pagos, métodos, cierre y conciliación.
3. Compras/proveedores y reabastecimiento de inventario.
4. Reportes operativos y financieros.
5. CFDI/PAC y comunicaciones transaccionales mediante proveedores conectados y aprobados.

## 5. Criterios globales de aceptación

Una función solo pasa a "lista" cuando:
- Existe contrato API validado y versionado.
- Tiene autorización positiva y negativa probada (incluido aislamiento tenant/location).
- Es transaccional e idempotente cuando corresponde.
- Tiene pruebas unitarias, integración PostgreSQL y navegador según aplique.
- Tiene estados de carga, vacío, éxito, error, conflicto y permisos insuficientes.
- Funciona en viewport móvil y escritorio sin bloquear el flujo principal.
- Se registra evidencia de CI; las pruebas reales externas se etiquetan como tales.
- La documentación describe exactamente el comportamiento desplegado.

## 6. Límites y decisiones que requieren intervención

- Credenciales, aprobación de dominios, alta de proveedores/PAC y cualquier costo o plan de pago.
- No desplegar migraciones destructivas ni activar cobros reales sin aprobación.
- No fusionar a main ni alterar el storefront/Workers de Koffein como efecto colateral del trabajo de NODALTRA.


## 7. Infraestructura empresarial: estado y puertas de salida

- Los cambios de esta rama hacen que los pushes ejecuten validaciones y que producción solo se despliegue mediante `workflow_dispatch`. La protección del entorno GitHub y revisores requeridos todavía necesitan revisión.
- Se añadió observabilidad de traces explícita a la configuración del Worker; requiere publicar una versión posterior y confirmar que traces aparecen en Cloudflare.
- Solo existe un runtime y un proyecto de datos de producción. Development/staging aislados siguen pendientes; no se debe probar la migración 015 contra producción como sustituto de staging.
- PostgreSQL 015 agrega la persistencia tenant-scoped del modelo; falta verificarla en un PostgreSQL CI/staging real y desplegarla de forma manual.
- Outbox/Inbox y dispatcher programado ya existen. Queues, Workflows y Durable Objects no están implementados en NODALTRA; introducirlos exige carga/uso justificado, idempotencia, DLQ, límites y validación de coste.
- El backup cifrado con age como artefacto de Actions tiene retención de 14 días. No hay restore real de Supabase validado, ni RPO/RTO medidos.
- Hyperdrive administra conexiones, pero no garantiza proximidad regional. Confirmar región DB y medir antes de cambiar placement.
- El nivel gratuito no constituye SLA empresarial; revisar políticas y precio de backups/PITR antes de ofrecer garantía de continuidad.

### Secuencia priorizada
1. Pasar CI completo, incluida migración 015, RLS, historial inmutable, API y UI.
2. Crear staging realmente aislado; aplicar/restaurar allí 001–015 y ejecutar E2E.
3. Activar traces en el Worker y validar logs, request IDs, latencia, errores y redacción.
4. Automatizar backup externo y ejecutar restore completo medido.
5. Definir SLO/RPO/RTO según volumen, criticidad y plan/coste aprobados.
6. Añadir cola/workflow realtime únicamente a dominios que lo requieran.
