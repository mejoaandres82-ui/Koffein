# NODALTRA Enterprise Architecture Blueprint
**Documento:** NEAB-001  
**Versión:** 1.0  
**Fecha:** 9 de diciembre de 2026  
**Estado:** propuesta de arquitectura objetivo; requiere implementación y validación por fases  
**Producto de validación inicial:** Koffein Control / Koffein Store / Koffein Menu

---

## 1. Mandato y objetivo

NODALTRA se construirá como una plataforma de infraestructura empresarial especializada en la economía gastronómica. No será únicamente un POS, un menú digital, un ERP genérico ni un marketplace. Su propósito es conectar y coordinar la operación de establecimientos, cadenas, productores, fabricantes, distribuidores y proveedores mediante una plataforma de datos y procesos compartidos.

La arquitectura debe permitir que un negocio individual empiece con pocos módulos y que posteriormente opere múltiples sucursales, almacenes, entidades legales, canales comerciales y relaciones B2B sin migrar a otro producto ni duplicar su información.

**Objetivo arquitectónico:** una plataforma multiempresa, multiubicación, modular, auditable, extensible y preparada para operar procesos físicos y financieros de extremo a extremo.

Este documento es una especificación objetivo. No afirma que las capacidades descritas estén implementadas hoy.

## 2. Principios no negociables

1. **Una plataforma, múltiples experiencias.** Store, Menu, Control, Supplier Portal y herramientas corporativas pueden tener interfaces diferentes, pero consumen contratos y servicios de negocio gobernados.
2. **Los dominios son dueños de sus reglas.** Un módulo no modifica directamente las tablas internas de otro módulo.
3. **El ledger prevalece sobre el saldo.** Inventario, caja y contabilidad se explican mediante movimientos inmutables; los saldos son proyecciones reconstruibles.
4. **Toda operación crítica es trazable.** Actor, organización, sucursal, momento, origen, motivo, referencias y clave de idempotencia.
5. **La transacción y su evento se registran juntos.** El patrón transactional outbox evita publicar eventos de operaciones que no fueron confirmadas.
6. **Aislamiento entre tenants desde el diseño.** Ninguna consulta, caché, archivo, tarea asíncrona o evento puede cruzar organizaciones sin autorización explícita.
7. **Offline es una capacidad controlada, no una segunda verdad.** Los nodos locales registran operaciones con identidad, secuencia y claves idempotentes; la sincronización resuelve conflictos con reglas explícitas.
8. **Modular monolith primero.** Los límites de dominio deben ser reales desde el inicio; los microservicios solo se extraen cuando carga, autonomía de despliegue o aislamiento operativo lo justifiquen.
9. **La IA recomienda con evidencia.** Las acciones de impacto financiero, fiscal, de inventario o de precios requieren reglas, permisos, explicación y aprobación humana.
10. **Compatibilidad contractual.** Los cambios de API y eventos se versionan y se prueban contra consumidores.
11. **La configuración no sustituye al código.** Impuestos, unidades, políticas de costeo, aprobaciones y flujos tienen modelos explícitos, validación y versiones.
12. **La plataforma debe poder exportar los datos del cliente.** Evitar dependencia artificial y mantener formatos de salida documentados.

## 3. Alcance de producto: mapa de capacidades

| Dominio | Responsabilidad principal | Capacidades objetivo |
|---|---|---|
| Platform Core | Identidad y límites empresariales | Tenants, entidades legales, sucursales, usuarios, roles, permisos, planes, configuración, auditoría |
| Master Data | Catálogos maestros | Productos, variantes, unidades, impuestos, categorías, estaciones, almacenes, listas de precios |
| Commerce | Canales y demanda | Storefront, menú, carrito, pedidos, promociones, precios por canal, clientes |
| Restaurant Operations | Servicio | POS, mesas, turnos, órdenes, KDS, estaciones, entrega, cancelaciones |
| Inventory | Existencias físicas | Almacenes, ubicaciones, lotes, caducidad, conteos, transferencias, reservas, movimientos y valoración |
| Procurement | Abastecimiento | Proveedores, artículos proveedor, cotizaciones, aprobaciones, órdenes, recepciones, devoluciones y facturas proveedor |
| Production | Transformación | Recetas/BOM, versiones, órdenes de producción, rutas, centros de trabajo, lotes, rendimiento, calidad y mermas |
| Finance | Consecuencia económica | Caja, pagos, reembolsos, cuentas por pagar/cobrar, conciliación, impuestos, libro mayor |
| Workforce | Operación humana | Empleados, turnos, asistencia, tareas, habilidades y permisos operativos |
| Intelligence | Decisión asistida | Demanda, previsión, margen, anomalías, sugerencias de compra/precio y explicación |
| Network | Comercio entre empresas | Catálogos B2B, disponibilidad, cotizaciones, órdenes, fulfillment y reputación basada en datos |
| Integration Platform | Conectividad | API, webhooks, importadores, conectores, mapeos externos y monitor de sincronización |

No se implementarán todos los dominios en el primer lanzamiento. La arquitectura debe evitar bloquearlos.

## 4. Modelo organizacional y multi-tenancy

### 4.1 Jerarquía

Modelo lógico inicial:

- **Tenant:** cliente/organización que contrata la plataforma.
- **LegalEntity:** entidad legal/fiscal propietaria de operaciones.
- **BusinessUnit:** unidad operativa o marca cuando sea necesario.
- **Location:** sucursal, restaurante, fábrica, almacén o centro de distribución.
- **Warehouse / StorageLocation:** estructura física de almacenamiento.
- **User:** identidad global de una persona.
- **Membership:** relación entre usuario y tenant.
- **Role / Permission:** autorización por acción y ámbito.
- **Device / LocalNode:** terminal o nodo local autorizado.

Un tenant puede tener varias entidades legales, marcas, sucursales y almacenes. Una sucursal puede tener múltiples estaciones, cajas y dispositivos.

### 4.2 Estrategia de aislamiento

Primera etapa: PostgreSQL compartido con columna `tenant_id` obligatoria en todas las tablas de negocio y políticas de Row-Level Security (RLS) en tablas multi-tenant. Las relaciones entre tablas deben incluir tenant en sus claves foráneas compuestas cuando corresponda, evitando referencias cruzadas accidentales.

Requisitos:
- El contexto del tenant se deriva de una sesión autenticada y validada en servidor; nunca se acepta como autoridad desde el body del cliente.
- Toda consulta se ejecuta dentro de un contexto transaccional con tenant establecido.
- Las tareas, eventos, cachés, búsquedas y archivos incluyen tenant y ámbito de autorización.
- Pruebas negativas intentan leer, modificar y referenciar recursos de otro tenant.
- Los accesos de soporte quedan auditados y limitados.
- Se contempla aislamiento dedicado por tenant para contratos empresariales cuando exista justificación regulatoria, contractual o de rendimiento.

**No** se usará una base de datos por tenant como patrón inicial universal: complica operación, migraciones y costos antes de que sea necesario. La estrategia debe permitir particionar o mover tenants grandes posteriormente.

## 5. Arquitectura lógica y despliegue

### 5.1 Patrón inicial

Adoptar un **monolito modular con puertos y adaptadores**:

- Módulos de dominio separados por dependencias y contratos.
- Capa de aplicación que orquesta casos de uso.
- Dominio sin dependencia de UI, proveedor cloud o framework web.
- Adaptadores de persistencia, pagos, fiscalidad, mensajería y hardware.
- API versionada como frontera externa.
- Outbox e inbox para integración asíncrona.
- Trabajadores separados del proceso HTTP, aunque inicialmente compartan repositorio y despliegue.

No crear microservicios prematuros ni permitir imports arbitrarios entre módulos. La extracción de un servicio requerirá evidencia de carga, escalamiento independiente, equipo responsable o aislamiento de fallos.

### 5.2 Componentes de infraestructura objetivo

| Componente | Responsabilidad |
|---|---|
| Web / Edge | Entrega de interfaces, CDN, WAF, rate limiting y rutas públicas |
| API Gateway / BFF | Autenticación, autorización, límites, versionado y composición de respuestas |
| Application Runtime | Casos de uso y dominios del monolito modular |
| PostgreSQL | Fuente central transaccional y relacional |
| Redis o equivalente | Caché, locks breves y coordinación no autoritativa |
| Queue / Workers | Procesos asíncronos, reintentos, importaciones y notificaciones |
| Object Storage | Facturas, comprobantes, exportaciones y archivos |
| Search / Analytics | Búsqueda e informes; réplicas derivadas, nunca autoridad de escritura |
| Observability | Logs estructurados, métricas, trazas, alertas y auditoría |
| Local Runtime | SQLite cifrado/seguro donde aplique, cola local y sincronizador |

Cloudflare puede cubrir edge, DNS, WAF, distribución, Workers y determinados servicios auxiliares. No se elegirá una base de datos central por afinidad con un proveedor: PostgreSQL es la referencia transaccional por relaciones, integridad, concurrencia, extensibilidad y ecosistema. La selección del proveedor administrado dependerá de costo total, backups, restauración, disponibilidad, regiones y operación.

### 5.3 Evolución de despliegue

- **Bootstrap:** desarrollo y pilotos controlados con infraestructura de costo mínimo; datos de demostración separados.
- **Primeros clientes:** PostgreSQL administrado, backups automáticos, entornos separados y observabilidad.
- **Escala:** réplicas de lectura, particionado selectivo, workers escalables, colas y aislamiento de tenants grandes.
- **Servicios independientes:** solo cuando se demuestre que un dominio requiere despliegue o escalado autónomo.

La infraestructura de producción no debe prometer costo cero. El diseño optimiza costos sin ocultar los requisitos reales de operación.

## 6. Dominios críticos y reglas de integridad

### 6.1 Inventario como ledger

Entidades mínimas:
- Item, UnitOfMeasure, UnitConversion
- Warehouse, StorageLocation
- Lot, SerialNumber (cuando aplique)
- StockMovement, StockReservation
- StockCount, StockCountLine
- Transfer, TransferLine
- InventoryValuationEntry

Reglas:
- No actualizar un saldo directamente como operación de negocio. Cada recepción, consumo, merma, ajuste o transferencia genera movimientos con origen documental.
- Las cantidades se almacenan con precisión decimal definida por unidad; no usar float para cantidades o dinero.
- Conversión de unidades requiere dimensión compatible, factor y vigencia. No convertir masa a volumen sin densidad aprobada para el material.
- Las recepciones conservan cantidad pedida, recibida, aceptada, rechazada y pendiente.
- Los lotes conservan proveedor, documento, fecha de recepción, caducidad y genealogía cuando aplique.
- Las reservas no equivalen a consumo físico.
- Los saldos son proyecciones que se pueden reconstruir desde el ledger.
- La valoración debe tener política explícita por organización/ítem (por ejemplo, promedio ponderado o FIFO) y registrar cada ajuste de costo.
- Un movimiento confirmado no se edita ni elimina; se corrige mediante reversa y nuevo movimiento.

### 6.2 Compras y proveedores

Flujo objetivo:

Solicitud interna → cotización → comparación → aprobación → orden de compra → recepción física → inspección/diferencias → factura proveedor → cuenta por pagar → pago/conciliación.

La orden de compra no aumenta existencias. La recepción aceptada crea movimientos de entrada. La factura no debe duplicar recepción ni inventario. Diferencias de precio/cantidad quedan conciliables. Se soportan recepciones parciales, múltiples entregas, devoluciones y sustituciones autorizadas.

### 6.3 Recetas y producción

Una receta es una lista de materiales (BOM) versionada con:
- Producto terminado o semielaborado.
- Componentes, cantidades y unidades.
- Rendimiento esperado y pérdida normal.
- Versión efectiva y estado (borrador, aprobada, vigente, retirada).
- Instrucciones, estaciones y parámetros de calidad.
- Costos calculados con origen y fecha.

Una orden de producción reserva o consume componentes según política, registra lote de salida, rendimiento real, desperdicio, responsable y controles. La genealogía conecta lote terminado con lotes de insumos.

Las líneas de pedido guardan snapshot de la versión de receta utilizada. No se recalcula una venta histórica con una receta nueva.

### 6.4 Pedidos, cocina y pagos

- Un pedido tiene tenant, ubicación, canal, moneda, líneas, snapshots de precio/impuesto/descuento y estados permitidos.
- Cada transición es un comando autorizado y auditable.
- Tickets de cocina se asignan a estaciones y conservan prioridad, tiempos y estado.
- Cancelar una orden genera compensaciones de inventario/pago según lo que ya ocurrió; no borra el evento original.
- Los pagos tienen intentos, autorizaciones, capturas, reembolsos y conciliaciones separados.
- Una pantalla no puede declarar un pago como recibido. La confirmación viene del proveedor o de un flujo de efectivo autorizado y auditado.
- Nunca se almacenan datos sensibles de tarjeta; se utilizan tokens del proveedor.

### 6.5 Finanzas y contabilidad

El dinero se representa en unidades menores enteras o decimal exacto con moneda explícita. Cada movimiento financiero tiene origen, estado y conciliación.

Para contabilidad empresarial, implementar libro mayor de doble partida: asientos balanceados, períodos, cuentas, dimensiones analíticas y reversas. Los indicadores de margen y utilidad deben derivarse de ventas, costo, impuestos y gastos reales; no de fórmulas aisladas en UI.

La localización mexicana (impuestos, CFDI, complementos, cancelaciones y catálogos SAT) será un adaptador fiscal independiente, validado con proveedor autorizado y especialistas. No afirmar cumplimiento fiscal hasta tener pruebas de certificación y operación.

## 7. Modelo de datos conceptual

Núcleo:
- Tenant, LegalEntity, BusinessUnit, Location
- User, Membership, Role, Permission, RoleBinding
- Device, ApiCredential, IntegrationConnection
- Currency, TaxProfile, UnitOfMeasure, UnitConversion
- Product, ProductVariant, Category, PriceList, Channel
- Customer, Supplier, SupplierItem, SupplierPrice

Operación:
- Order, OrderLine, OrderTransition, KitchenTicket, KitchenTicketLine
- Payment, PaymentAttempt, Refund, CashShift, CashMovement
- Warehouse, StorageLocation, Lot, StockMovement, StockReservation
- StockCount, StockCountLine, Transfer, TransferLine
- PurchaseRequest, SupplierQuotation, PurchaseOrder, PurchaseOrderLine
- GoodsReceipt, GoodsReceiptLine, SupplierInvoice, SupplierPayment
- Recipe, RecipeVersion, RecipeComponent, ProductionOrder, ProductionOutput
- QualityInspection, WasteRecord

Plataforma:
- AuditEvent, DomainEvent, OutboxMessage, InboxMessage
- IdempotencyRecord, FileObject, ImportJob, ExportJob
- SyncCursor, SyncConflict, FeatureFlag, Notification

Convenciones:
- UUID/ULID como identificadores globales; nunca depender de nombres visibles.
- `tenant_id` obligatorio en registros de negocio.
- `created_at`, `updated_at`, actor y origen donde corresponda.
- Moneda, unidad y zona horaria explícitas.
- Estados con transiciones validadas; evitar strings libres en procesos críticos.
- Soft delete solo para catálogos cuando sea seguro. Los ledgers y documentos confirmados se corrigen mediante reversas.
- Fechas de negocio almacenadas en UTC y presentadas con zona horaria de la ubicación.

Este mapa es conceptual; el diseño físico se normalizará por módulo y se versionará mediante migraciones SQL revisadas.

## 8. Contratos, API y eventos

### 8.1 API

- REST/JSON versionada inicialmente bajo `/v1`.
- OpenAPI como contrato de endpoints.
- JSON Schema para payloads compartidos donde sea útil.
- Paginación por cursor para colecciones grandes.
- Idempotency-Key obligatoria en comandos que puedan reintentarse.
- Concurrency token/expected version para evitar escrituras perdidas.
- Errores tipados, correlación de requests y límites explícitos.
- Webhooks firmados, con timestamp, id de evento, reintentos y endpoint de replay.

### 8.2 Eventos

Eventos de integración, por ejemplo:
- `order.accepted.v1`
- `payment.captured.v1`
- `inventory.received.v1`
- `inventory.consumed.v1`
- `stock.reserved.v1`
- `purchase_order.approved.v1`
- `production.completed.v1`
- `recipe.version_published.v1`

Cada evento contiene `event_id`, `tenant_id`, `aggregate_id`, `aggregate_version`, `occurred_at`, `schema_version`, `correlation_id` y payload mínimo. No incluir secretos ni datos personales innecesarios.

El evento es una notificación de un hecho confirmado; no reemplaza al documento/ledger transaccional. Los consumidores mantienen inbox/idempotencia. Los eventos se escriben en outbox dentro de la misma transacción del cambio de dominio.

## 9. Seguridad, privacidad y resiliencia

- Autenticación robusta con sesiones/tokens de corta duración y rotación de credenciales.
- RBAC por tenant, ubicación, módulo y acción; posibilidad futura de atributos/ABAC.
- Separación de roles de usuario, servicio, soporte y administración.
- RLS y autorización en capa de aplicación como defensa en profundidad.
- Cifrado en tránsito y en reposo; gestión de secretos fuera del repositorio.
- Rate limiting, validación de entrada, protección CSRF cuando aplique y política CORS estricta.
- Auditoría inmutable para cambios sensibles y exportación de logs.
- Backups cifrados, restauraciones probadas y objetivos RPO/RTO definidos por plan.
- Pruebas de aislamiento tenant, abuso de permisos, replay, doble cobro, doble consumo y concurrencia.
- Retención, exportación y eliminación de datos personales de acuerdo con obligaciones aplicables.
- Incidentes con alertas, runbooks, responsables y registro postmortem.

No se declara certificación SOC 2, ISO 27001 ni cumplimiento legal hasta contar con controles auditados y evidencia.

## 10. Offline-first y sincronización

El runtime local se considera un nodo autorizado, no una base de datos paralela sin gobierno.

Cada operación offline incluye:
- Tenant, location, device y actor.
- Identificador global y clave de idempotencia.
- Secuencia local monotónica.
- Hora local y hora de recepción del servidor.
- Versión del agregado que observó.
- Payload validado y firma/credencial del dispositivo.

Política:
- Ventas y operaciones de servicio pueden admitirse offline dentro de límites configurados.
- Pagos online requieren confirmación del proveedor; efectivo offline queda sujeto a política de caja.
- Inventario offline usa reservas/cupos locales para reducir sobreventa; conflictos se elevan, no se ocultan.
- No se usa last-write-wins para movimientos financieros, inventario ni estados de órdenes.
- Los conflictos tienen estados explícitos, resolución autorizada y auditoría.
- Sincronización usa outbox local, cursor del servidor, reintentos y replay seguro.

## 11. Inteligencia y automatización

La capa de inteligencia se divide en:
1. **Descriptiva:** qué ocurrió, con fuentes y período.
2. **Diagnóstica:** por qué pudo ocurrir, separando evidencia e hipótesis.
3. **Predictiva:** demanda, agotamiento, tiempos y riesgo con intervalos/confianza.
4. **Prescriptiva:** acciones propuestas con impacto estimado, supuestos y alternativas.
5. **Ejecución:** comandos permitidos por política y aprobados por rol.

Toda recomendación debe registrar datos de entrada, modelo/regla, versión, momento, explicación, impacto esperado, aprobación y resultado posterior. No se entrena con datos de un tenant para beneficiar a otro sin base contractual y consentimiento adecuados.

## 12. Observabilidad y operación

Métricas mínimas:
- Disponibilidad y latencia por endpoint/tenant.
- Tasa de errores y reintentos.
- Lag de outbox/colas y fallos de consumidores.
- Conflictos y retraso de sincronización local.
- Integridad de inventario y discrepancias de conteo.
- Órdenes estancadas por estación.
- Diferencias de caja y conciliación.
- Backups completados y restauraciones verificadas.
- Coste de infraestructura por tenant y por transacción.

Logs estructurados con request/correlation ID, tenant y actor pseudonimizado. Los logs no deben almacenar contraseñas, tokens, datos de tarjeta ni información personal innecesaria.

## 13. Estrategia de producto y comercialización

La expansión debe ser incremental:
- **Starter:** un establecimiento, POS/servicio, menú y catálogo.
- **Growth:** recetas, inventario avanzado, compras, costos y analítica.
- **Multi-location:** sucursales, almacenes, transferencias y control central.
- **Enterprise:** entidades legales, aprobaciones, SSO, API, integraciones, controles y soporte.
- **Network:** proveedores, distribuidores, compradores y comercio B2B.

Los planes son empaquetado comercial, no límites rígidos del modelo de dominio. El cliente conserva sus datos y puede exportarlos.

## 14. Referencias externas y política de reutilización

Referencias de producto y proceso:
- **Odoo:** amplitud modular de ERP, compras, inventario, POS, fabricación y contabilidad.
- **ERPNext:** procesos ERP, listas de materiales, compras, inventario y libro contable.
- **OrderRestro:** flujos específicos de restaurante, cocina, recetas y operación POS.
- **TastyIgniter:** patrones de pedidos y experiencia digital de restaurante.

Estas referencias orientan investigación de comportamiento, entidades y flujos; no justifican copiar código, assets, textos o implementaciones sin revisar licencias y obligaciones. La implementación de NODALTRA debe ser propia, con un registro de procedencia de cada componente externo y revisión legal cuando se incorpore software de terceros.

## 15. Estado actual del repositorio Koffein y brecha

Inspección de `main` al 9 de diciembre de 2026:
- Tres aplicaciones: Store, Menu y Control.
- Store está desplegado como Worker y consulta WooCommerce.
- Menu está desplegado como Worker; aún no crea pedidos ni procesa pagos.
- Control es un MVP local; sus datos operativos están sembrados como demostración y no está habilitado para producción.
- Control contiene SQLite, workspace snapshot y proyección a tablas normalizadas. La UI todavía depende del snapshot como modelo de lectura/escritura.
- `packages/koffein-contracts` contiene nueve esquemas iniciales (catálogo, orden de servicio, movimiento de stock, proveedor, artículo proveedor, orden de compra, recepción, receta versionada y auditoría), pero README declara que aún no están conectados al runtime.
- No hay todavía identidad/tenancy real, PostgreSQL central, sincronización multi-dispositivo, RBAC completo, pagos reales integrados, CFDI/SAT, ni cadena de suministro multiempresa operativa.

Por tanto, Koffein es un primer entorno de validación de producto y arquitectura, no una instancia industrial ni una plataforma SaaS multi-tenant desplegada.

## 16. Plan de migración e implementación

### Etapa 0 — Gobierno y contrato arquitectónico
Entregables:
- Este blueprint aprobado y ADRs para decisiones irreversibles.
- Mapa de dominios, owners, dependencias y contratos.
- Registro de licencias y procedencia.
- Matriz de riesgos y aceptación por fase.

Salida: ninguna nueva funcionalidad cruza límites de dominio sin contrato y owner.

### Etapa 1 — Core empresarial y base central
Construir:
- Tenant, LegalEntity, Location, User, Membership, Role, Permission y Device.
- PostgreSQL, migraciones versionadas, RLS y pruebas de aislamiento.
- API autenticada, auditoría, idempotencia y outbox.
- Entornos dev/staging/production, backups y restauración.
- Observabilidad básica.

Salida: dos tenants de prueba no pueden leer ni modificar datos entre sí; las migraciones y restauración pasan en CI/staging.

### Etapa 2 — Fuente de verdad operativa
Orden:
1. Catálogo, unidades, categorías y precios versionados.
2. Ingredientes, recetas/versiones y costos.
3. Inventario ledger, reservas, lotes, caducidad, conteos y valoración.
4. Compras, recepciones parciales, rechazos y devoluciones.
5. Pedidos, tickets de cocina y consumo exacto de receta.
6. Caja, pagos, reembolsos y conciliación.

Salida: cada flujo completo genera documentos y ledgers coherentes; los saldos pueden reconstruirse; reintentos no duplican operaciones.

### Etapa 3 — Integración de aplicaciones
- Menu envía un pedido firmado/idempotente; Control lo acepta o rechaza.
- Store conserva WooCommerce como autoridad del checkout comercial hasta una migración aprobada.
- Control recibe pedidos, coordina KDS, cobro y movimientos.
- Contratos compartidos se consumen desde runtime y CI valida compatibilidad.

Salida: pedido real de extremo a extremo en staging, con cancelación, reintento, caída de red y conciliación probados.

### Etapa 4 — Piloto operativo
- Instalar en un establecimiento con datos reales aprobados.
- Configurar usuarios/roles, caja, impresoras y estaciones.
- Conciliar inventario inicial, recetas, costos y proveedores.
- Ejecutar apertura, ventas, compras, recepción, merma, cierre y restauración.
- Medir soporte, latencia, fallos y diferencias operativas.

Salida: aceptación firmada por el establecimiento; no se sustituye su sistema actual antes de completar pruebas de reversión.

### Etapa 5 — Multiubicación y cadena de suministro
- Transferencias entre almacenes/sucursales.
- Compras centralizadas y políticas por ubicación.
- Producción por lotes y genealogía.
- Consolidados financieros y analíticos.
- Portal de proveedor y catálogo B2B.

Salida: varias ubicaciones completan operaciones sin duplicar maestros ni perder trazabilidad.

### Etapa 6 — Inteligencia y Network
- Forecast y recomendaciones con métricas de precisión.
- Marketplace B2B, cotizaciones y pedidos interempresariales.
- Automatización bajo permisos y aprobación.
- APIs para socios y ecosistema.

Salida: transacciones entre empresas conciliables, soporte y métricas de valor económico demostrados.

## 17. Criterios globales de aceptación

La plataforma no se considera lista para escalar hasta demostrar:
- Aislamiento multi-tenant automatizado y revisado.
- Permisos en servidor para cada acción crítica.
- Migraciones repetibles, backup y restauración probados.
- Ledger inmutable y reconstrucción de saldos.
- Idempotencia en pedidos, pagos, recepciones, consumo y eventos.
- Concurrencia y control de versiones sin pérdida silenciosa.
- Trazabilidad de lote/receta desde compra hasta venta cuando aplique.
- Conciliación de caja/pagos y estados reales de proveedores.
- Modo offline con conflictos visibles y recuperación probada.
- Observabilidad, alertas, runbooks y responsables.
- Pruebas de contrato entre aplicaciones y política de compatibilidad.
- Evidencia de piloto y aceptación del cliente.

## 18. Decisiones que quedan abiertas (no inventar)

Estas decisiones requieren datos de uso, contratos o asesoría especializada:
- Proveedor y región de PostgreSQL administrado.
- Proveedor de identidad y política SSO/MFA.
- Proveedor de pagos y terminales.
- PAC y alcance exacto de integración CFDI/SAT.
- Política contable, fiscal y de valoración por jurisdicción.
- SLA, RPO/RTO y retención por nivel comercial.
- Dispositivos/impresoras soportados y matriz de hardware.
- Política contractual de uso de datos para analítica/IA.
- Umbrales de particionado y extracción de servicios.

## 19. Regla de gobierno del roadmap

Toda propuesta nueva debe responder:
1. ¿Qué dominio es dueño de la capacidad?
2. ¿Qué entidad/documento es la fuente de verdad?
3. ¿Qué invariantes protege?
4. ¿Qué eventos y contratos publica/consume?
5. ¿Qué permisos y auditoría requiere?
6. ¿Qué ocurre sin red, con reintento o con duplicación?
7. ¿Cómo se migra y cómo se revierte?
8. ¿Qué prueba demuestra que funciona?
9. ¿Qué indicador demuestra valor al negocio?

Si no puede responderse, la funcionalidad no entra al roadmap de producción.

---

**Decisión arquitectónica central:** NODALTRA comienza como un monolito modular multi-tenant con PostgreSQL central, ledgers transaccionales, contratos versionados y nodos locales sincronizables. Koffein valida el primer vertical gastronómico. La plataforma se expande por dominios y evidencia operativa, no por acumulación de pantallas.


## 20. Implementación del modelo dinámico de negocio (estado del 10 de diciembre de 2026)

### 20.1 Ejes independientes

El perfil de una organización se compone de cuatro ejes, no de una base de datos distinta por giro:

1. **Giro:** cafetería/tostador, restaurante, panadería/obrador, proveedor/distribuidor, productor/fabricante u operación híbrida.
2. **Estructura:** negocio independiente o multi-sucursal. Franquicia y grupo multi-entidad permanecen bloqueados hasta implementar sus contratos y permisos.
3. **Módulos:** catálogo explícito de capacidades con estado `implemented`, `partial` o `planned`.
4. **Ajustes tipados:** moneda ISO, zona horaria IANA, canales por giro y modo de inventario compatible. El ledger habilitado cubre ingredientes/recetas; mercancía y modo mixto se rechazan hasta implementar esos ledgers.

La primera versión de este registro se implementa en `packages/nodaltra-business-models`. El API ofrece el perfil y el catálogo disponible; la pantalla Organización permite que un propietario lo configure. El servidor normaliza y valida la entrada antes de persistirla.

### 20.2 Perfiles publicados en el registro

| Perfil | Uso principal | Capacidades no disponibles todavía |
|---|---|---|
| `cafe` | Cafetería y tostador | Compras, pagos/caja avanzada, analítica y workforce |
| `restaurant` | Restaurante | Compras, pagos/caja avanzada, analítica y workforce |
| `bakery` | Panadería y obrador | BOM/producción, compras, pagos/caja y analítica |
| `supplier_distributor` | Proveedor y distribuidor | Compras, B2B, finanzas y analítica |
| `producer_manufacturer` | Productor y fabricante | Producción, compras, B2B, finanzas y analítica |
| `hybrid_food_network` | Operación alimentaria híbrida | Producción, compras, B2B, finanzas, analítica y workforce |

El registro refleja la disponibilidad real del runtime en la fecha indicada; no debe utilizarse como lista comercial de funciones terminadas.

Cada plantilla expone valores iniciales específicos: cafetería (mostrador/recoger), restaurante (mostrador/mesa/recoger/entrega), panadería (mostrador/recoger), proveedor y productor (mayoreo), e híbrido (mostrador/mayoreo). El modo `none` de inventario está permitido para el perfil de proveedor mientras su ledger de mercancía siga planeado.

### 20.3 Persistencia y gobierno

La migración `015_business_model_profiles.sql` añade:

- `nodaltra_business_model_profiles`: una configuración vigente por tenant, con schema version, giro, estructura, revisión, JSONB validado, actor y timestamp.
- `nodaltra_business_model_profile_revisions`: snapshots históricos append-only por tenant y revisión.
- RLS y FORCE RLS en ambas tablas.
- Política de solo lectura/escritura dentro del tenant activo; el historial no se puede actualizar ni borrar desde el rol runtime.

La escritura pasa por `POST /api/platform/business-model-profile`, exige sesión, Origin permitido, scope válido y `platform.organization.manage`. `expectedRevision` aplica control optimista y devuelve conflicto HTTP 409 ante una edición concurrente. No se acepta SQL, nombres de tabla, scripts ni DDL suministrados por el cliente o por un agente de IA.

El runtime ya aplica `assertBusinessModelModule` después de RBAC y dentro de la transacción: cocina y comandos KDS requieren `kitchen_kds`; pedidos, `orders_basic`; catálogo y sincronización firmada, `catalog_basic`; inventario, `inventory_ingredient_ledger`. `order.accept` requiere además ledger de ingredientes. Un módulo planeado devuelve 403, un módulo no incluido devuelve 403 y un tenant sin perfil devuelve 409. El menú de la SPA se deriva de los módulos habilitados, pero la autoridad final permanece en el servidor.

**Límite actual:** el perfil se almacena a nivel de tenant. No existe todavía herencia o sobreescritura por entidad legal, unidad de negocio o sucursal. Las reglas futuras serán: defaults de plataforma → plantilla de giro → tenant → entidad/unidad → sucursal, con precedencia explícita, permiso, historial y pruebas. No implementar esa jerarquía como una mezcla de JSON sin esquema.

Los pedidos históricos, precios aplicados, recetas consumidas y movimientos de ledger conservan sus snapshots originales: cambiar el giro no reescribe operaciones pasadas.

### 20.4 Regla de activación

- `implemented`: puede aparecer y utilizarse solo si el endpoint, persistencia, permisos y pruebas existen.
- `partial`: se informa la limitación y no se vende como operación completa.
- `planned`: se muestra como roadmap y el validador rechaza su activación.

La compatibilidad de un perfil no se determina por el nombre del giro, sino por contratos reales. Agregar un módulo exige migración reversible, API, permisos, RLS, pruebas negativas entre tenants, integración y experiencia de usuario.

## 21. Infraestructura empresarial — controles y estado verificable

### 21.1 Entornos y despliegues

El estado actual dispone de un Worker de producción y un proyecto PostgreSQL/Auth conectado. Todavía no hay aislamiento completo entre desarrollo, staging y producción.

Arquitectura requerida antes de ampliar clientes:
- **Development:** datos sintéticos, credenciales independientes y migraciones efímeras.
- **Staging:** proyecto/base de datos propia, Worker y Hyperdrive propios; datos anonimizados o sintéticos. Validación E2E y restauración antes de producción.
- **Production:** proyecto y credenciales dedicados, cambios por migración versionada, aprobación humana y despliegue controlado.

El workflow ahora ejecuta verificaciones para pushes y PRs, pero solo publica el Worker al invocarse manualmente (`workflow_dispatch`) desde la rama de infraestructura. Los cambios de código no deben desplegar producción automáticamente. La protección de entorno en GitHub —revisores requeridos, permisos mínimos y reglas de rama— todavía debe comprobarse y configurarse.

No crear un segundo entorno reutilizando el mismo proyecto de datos de producción. Crear staging requiere un proyecto Supabase/DB distinto y bindings Cloudflare separados; no debe simularse con un prefijo de tenant dentro de producción.

### 21.2 Aislamiento y seguridad

- El tenant procede de una membership y de la autorización en servidor; los encabezados del navegador solo seleccionan scope.
- Cada operación de negocio debe establecer contexto transaccional RLS.
- La identidad runtime PostgreSQL debe seguir siendo `NOSUPERUSER NOBYPASSRLS`, sin propiedad de tablas protegidas.
- Las funciones `SECURITY DEFINER` deben ser estrechas, con `search_path` fijo, permisos revocados a PUBLIC y pruebas de abuso.
- Los secretos de bootstrap son temporales: ya se retiró el binding del Worker y se eliminó su referencia del workflow. Los despliegues rutinarios no deben volver a crearlo.
- Rotación de credenciales, MFA/SSO, gestión de soporte y exportación/borrado contractual de datos requieren diseño adicional.

### 21.3 Procesamiento asíncrono y coordinación

La autoridad de eventos sigue siendo la transacción PostgreSQL y su outbox/inbox:
- **Outbox actual:** dispatcher limitado desde el Worker programado; entrega at-least-once, con fencing y consumer inbox para evitar duplicados internos.
- **Cloudflare Queues (siguiente etapa):** separar notificaciones, integraciones, importaciones y trabajos en ráfaga cuando se necesite desacoplar consumidores. Todo consumidor debe ser idempotente; la entrega at-least-once no equivale a exactly-once.
- **Cloudflare Workflows (siguiente etapa):** procesos durables con varias fases, espera, reintento y aprobación — por ejemplo, importaciones y conciliaciones. No usarlo para cada lectura o escritura HTTP.
- **Durable Objects (condicional):** coordinación realtime por ubicación o estación KDS cuando se requiera estado coordinado o WebSockets. No convertirlos en fuente de verdad de inventario, pagos o libro mayor.

Ninguna de estas tres capas adicionales debe provisionarse por moda: se activa al identificar el workload, límites, retry policy, DLQ, coste y criterio de recuperación. A fecha de este documento no se declara Queue, Workflow ni Durable Object de NODALTRA como desplegado.

### 21.4 Observabilidad y rendimiento

La configuración de Worker en la rama activa habilita logs estructurados y añade explícitamente `traces.enabled`, con muestreo configurado. El middleware de esta rama genera `X-Request-ID` y logs JSON por petición (`requestId`, método, ruta normalizada, estado, duración y código de error). Todo requiere el siguiente despliegue manual para reflejarse en la versión activa; no debe describirse como ya desplegado.

Siguiente contrato de telemetría:
- Propagar el mismo `request_id` desde entrada hasta comando, outbox y consumidor; hoy la correlación está implementada en HTTP, no completa en todas las tareas asíncronas.
- Incorporar tenant pseudonimizado y métricas agregadas sin PII; no añadir cuerpos, IPs, cookies, JWT ni secretos a logs.
- Nunca registrar contraseñas, cookies, JWT, publishable/secret keys, tokens de invitación, cuerpos de pedidos ni datos personales innecesarios.
- Métricas: tasa de 4xx/5xx, p50/p95/p99, conexiones/errores DB, edad del outbox, reintentos, dead letters, cola de KDS y éxito de backup.
- Alertas y runbooks para disponibilidad, saturación, migraciones, backup, restauración y seguridad.

Hyperdrive aporta pooling y acceso al origen, pero no garantiza que el Worker se ejecute cerca de PostgreSQL. La región del proyecto Supabase aún debe confirmarse en el dashboard; no se debe inferir a partir del hostname. Después de identificarla, medir consultas representativas desde tráfico real y probar Workers Placement. No activar Smart Placement sin tráfico y medición que justifiquen la decisión.

### 21.5 Backups, recuperación y disponibilidad

El flujo actual crea backups PostgreSQL cifrados con age como artefactos de GitHub Actions con retención de 14 días. La prueba de restauración del CI utiliza PostgreSQL efímero. No se ha demostrado todavía una restauración desde un dump real de Supabase a una base desechable, ni se ha medido RPO/RTO real.

El nivel gratuito de Supabase no incluye backups diarios automáticos; el proyecto debe exportarse regularmente de forma independiente. Los planes Pro/Team/Enterprise incluyen backups automáticos diarios; PITR es una capacidad adicional sujeta al plan. Por tanto, el stack actual de coste mínimo no ofrece todavía continuidad empresarial ni SLA. Consultar la documentación de [Supabase Backups](https://supabase.com/docs/guides/platform/backups) y el [modelo de madurez para entornos](https://supabase.com/docs/guides/deployment/managing-environments).

Objetivos de recuperación iniciales propuestos, no medidos ni garantizados:
- RPO objetivo: 24 horas con exportación diaria automatizada y copia fuera del repositorio.
- RTO objetivo: 8 horas tras un fallo de base de datos.
- Para reducir RPO, habilitar PITR y retención apropiada, con el coste asociado aprobado.
- Ensayar restauración y reconciliar secuencias, roles, extensiones, políticas RLS y checksums; medir tiempo real y actualizar el runbook.

## 22. Aceptación de esta etapa de infraestructura

No declarar cerrada la base empresarial hasta que:
1. La migración 015 esté aplicada en staging y luego en producción mediante el flujo manual.
2. Pasen pruebas PostgreSQL de RLS entre tenants, revisión optimista y apéndice inmutable.
3. Pasen pruebas API de sesión, Origin, permiso propietario, módulo planeado y conflicto 409.
4. La pantalla Organización permita configurar y volver a leer el perfil guardado.
5. Las trazas estén visibles en el Worker activo y la política de redacción esté probada.
6. Existan proyectos y bindings aislados de development/staging/production.
7. Se complete y documente un restore real de Supabase y un ejercicio de recuperación.
8. Se mida latencia desde ubicación de usuario y desde región de base de datos conocida antes de ajustar placement.

Hasta completar esos puntos, NODALTRA tiene un primer fundamento empresarial versionado, no una certificación de producción empresarial.
