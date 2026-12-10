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
| Organización y sucursales | Bootstrap de primer propietario, scopes, RLS | Alta/edición de sucursales y configuración de negocio |
| Roles y equipo | Propietario/Gerente/Operador/Lectura, invitaciones de un uso, suspensión | Edición granular de roles y flujo de correo transaccional |
| Catálogo | Lectura activa; alta/edición y activación de productos en modo manual; modo de origen por sucursal (manual/externo); snapshots HMAC bloqueados al tomar control interno; permiso catalog.manage para propietario/gerente | Categorías, variantes, modificadores, imágenes, historial de precio, bitácora de actor, conector externo por tenant/location y pruebas E2E de navegador |
| Pedidos | Alta con precio calculado por servidor, ledger e idempotencia | Estados comerciales completos, notas, descuentos autorizados, impresión/recibo |
| Cocina/KDS | Recepción, tickets, transición de estado, Outbox/Inbox | Vista de producción validada en dispositivos reales, estaciones y tiempos |
| Inventario | Ingredientes, ledger append-only, entradas/ajustes/mermas, recetas y consumo/reversión atómica | Proveedores, compras, conteos, alertas y costos históricos completos |
| Terminales | Registro/revocación por sucursal | Vinculación guiada y soporte periférico POS |
| Continuidad | Backup cifrado age y prueba automatizada con PostgreSQL temporal | Backup real de Supabase + restauración real + RPO/RTO documentados |
| Pagos y caja | No implementado | Cobro, métodos, caja, conciliación y reembolsos |
| Fiscal | No implementado | CFDI 4.0 y PAC real |
| Analítica | Resumen operativo básico | Ventas, márgenes, turnos, cohortes y reportes exportables |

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
