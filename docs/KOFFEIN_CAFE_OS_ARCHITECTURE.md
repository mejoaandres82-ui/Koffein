# Koffein Café OS — arquitectura objetivo

**Fecha:** 2026-12-07  
**Versión del documento:** 1.0  
**Estado:** diseño de referencia; no representa módulos ya implementados ni una instalación en producción.  
**Caso inicial:** Koffein — Casa Tostadora, Centro, Santiago de Querétaro, México.  
**Relación con NODALTRA:** vertical de referencia. No se declara conectado a NODALTRA Core.

## 1. Propósito

Diseñar un sistema operativo digital para coordinar la operación comercial y diaria de Koffein: desde que un cliente descubre un producto hasta que el pedido se prepara, entrega, cobra, se concilia y alimenta decisiones de inventario, compras y rentabilidad.

El producto objetivo se denomina **Koffein Café OS**. La experiencia premium del menú existente continúa siendo su canal público de descubrimiento y compra; no se debe convertir el plugin WordPress en un POS, un backend de inventarios o un monolito de operación.

La arquitectura se diseña para resolver problemas concretos de una cafetería sin forzar una transformación completa el primer día. Se construirá por módulos, con una única fuente de verdad por dominio y con una ruta de adopción gradual.

### Resultado de negocio que se busca habilitar

- Un catálogo, lista de precios y disponibilidad coherentes entre menú, caja y pedidos.
- Menos pedidos perdidos, duplicados o comunicados de forma ambigua.
- Una cola clara de trabajo para baristas y cocina.
- Visibilidad de apertura, cierre, caja, ventas y excepciones.
- Registro trazable de existencias, mermas, recepción y compras.
- Datos suficientemente confiables para entender margen, desperdicio, rotación y desempeño.
- Una relación con clientes basada en consentimiento y beneficios reales, no en perfiles inventados.

La arquitectura no garantiza por sí sola mayores ventas ni menor merma. Esas mejoras se medirán contra una línea base de operación.

## 2. Estado actual frente a objetivo

| Capacidad | Release 0.3.4 | Arquitectura objetivo |
|---|---|---|
| Menú público premium | Implementado como candidato técnico | Canal público conectado al catálogo/oferta vigentes |
| Descubrimiento, Match y Coffee Lab | Implementado con límites documentados | Motores opcionales con políticas aprobadas |
| Carrito/checkout | Adaptador WooCommerce experimental | Servicio de pedidos/comercio con conectores sustituibles |
| Caja/POS | No implementado | Venta en mostrador, pagos y cortes |
| Mesas/cuentas | No implementado | Sesiones de mesa, cuentas y servicio |
| Barra/cocina (KDS) | No implementado | Cola de producción por estación |
| Inventario/recetas/mermas | No implementado | Ledger de movimientos y consumo versionado |
| Proveedores/compras | No implementado | Órdenes de compra y recepción |
| Finanzas/conciliación | No implementado | Ventas, pagos, caja, reembolsos y gastos registrados |
| CRM/lealtad sincronizada | No implementado | Contactos consentidos y ledger de recompensas, si se justifica |
| Reportes | Eventos locales/dataLayer con consentimiento | Indicadores con fuentes, periodos y fórmulas trazables |

**Regla:** un diseño, un documento o un mockup no equivalen a una función operativa. Cada módulo pasará de diseñado → construido → probado en staging → aceptado → publicado.

## 3. Principios de arquitectura

1. **Modular monolith primero.** Un backend desplegable y una base relacional; módulos separados por dominio y contratos. No introducir microservicios, Kubernetes, Redis o colas distribuidas sin necesidad y evidencia.
2. **JavaScript/TypeScript de extremo a extremo cuando sea razonable.** Reutilizar conocimiento y contratos del ecosistema actual. Mantener PHP únicamente en el adaptador WordPress que ya existe.
3. **PostgreSQL como fuente transaccional futura.** Claves foráneas, restricciones, transacciones y migraciones. No usar archivos JSON ni el navegador como base de datos operacional.
4. **Ports & adapters.** WooCommerce, terminales, pagos, mensajería y contabilidad son adaptadores; no son el modelo de dominio.
5. **Una autoridad por dato.** Precio/oferta, pedido, pago, inventario, caja y cliente tienen responsables explícitos. Evitar sincronización bidireccional ambigua.
6. **Eventos auditables.** Movimientos de dinero e inventario se registran como hechos trazables; no se sobrescriben silenciosamente.
7. **Idempotencia.** Reintentar un webhook o doble clic no puede crear un segundo pedido, cargo o consumo.
8. **Seguridad por defecto.** Roles mínimos, HTTPS, secretos fuera del cliente, registro de auditoría y datos personales mínimos.
9. **Human approval para contenido sensible.** Alérgenos, ingredientes, precios, recetas, promociones y assets requieren autorización del negocio.
10. **Operación degradable.** Si cae una integración externa, el equipo debe saber qué acción se puede continuar, cuál se bloquea y cómo reconciliarla después.

## 4. Contexto del sistema

```mermaid
flowchart LR
  C[Cliente: QR / web / mostrador]
  S[Staff: caja / barra / cocina]
  M[Gerencia]
  CH[Canales: menú premium / POS / consola]
  API[API de aplicación]
  CORE[Koffein Café OS: modular monolith]
  DB[(PostgreSQL)]
  JOB[Worker / webhooks / outbox]
  W[WooCommerce: adaptador del piloto]
  PAY[Proveedor de pago / terminal]
  MSG[WhatsApp / email: conector aprobado]
  BI[Reportes y exportaciones]
  C --> CH
  S --> CH
  M --> CH
  CH --> API --> CORE
  CORE <--> DB
  CORE --> JOB
  JOB <--> W
  JOB <--> PAY
  JOB <--> MSG
  CORE --> BI
```

El diagrama representa la arquitectura objetivo. Los módulos API, base de datos, worker y conectores propios todavía no existen como backend operativo en este repositorio.

## 5. Capas de la solución

### 5.1 Canales

- **Menú público:** experiencia 0.3.4 evolucionada; QR, catálogo, detalles, opciones, disponibilidad, carrito y checkout.
- **POS/caja:** interfaz rápida para venta de mostrador, selección de productos, métodos de cobro, devoluciones autorizadas y corte.
- **Consola de servicio:** mesas, cuentas, pedidos, estados y comunicación con barra/cocina.
- **KDS:** vista de producción por estación con prioridades, antigüedad, tiempos, faltantes y excepciones.
- **Backoffice:** catálogo, precios, inventario, recetas, proveedores, compras, personal, reportes y configuración.
- **Administración móvil:** vistas de supervisión y acciones puntuales; no asumir que toda tarea administrativa debe resolverse desde el móvil.

### 5.2 Aplicación

Módulos de dominio en un mismo despliegue inicialmente:

| Módulo | Responsabilidad | Autoridad del dato |
|---|---|---|
| Identity & Access | Usuarios, roles, sesiones y permisos | Koffein Café OS |
| Organization | Negocio, sucursal, zonas, estaciones y horarios | Koffein Café OS |
| Catalog | Productos, categorías, variantes, modificadores y estado editorial | Catálogo interno aprobado |
| Pricing & Offers | Listas de precios, impuestos configurados, promociones y vigencia | Servicio de precios |
| Availability | Horarios, pausas, agotados y elegibilidad por canal | Servicio de disponibilidad |
| Orders | Pedido, líneas, modificadores, canal y estado | Servicio de pedidos |
| Payments | Intentos, transacciones, reembolsos y referencias del proveedor | Proveedor de pago + registro local |
| Cash Management | Fondo inicial, movimientos, retiros, corte y diferencias | Ledger de caja |
| Service | Mesas, sesiones, cuentas y asignación de staff | Servicio |
| Production | Tickets, estaciones, cola y tiempos | Servicio de producción |
| Inventory | Ingredientes/artículos, ubicaciones, movimientos y conteos | Ledger de inventario |
| Recipes | Versiones de receta, rendimiento y unidades | Recetas aprobadas |
| Procurement | Proveedores, cotizaciones, órdenes y recepción | Compras/recepción |
| Customers | Identidad mínima, consentimientos y preferencias declaradas | Servicio de clientes |
| Marketing & Loyalty | Campañas, opt-ins y recompensas si se aprueban | Módulos separados |
| Reporting | Agregaciones reproducibles, indicadores y exportación | Proyecciones desde dominios fuente |
| Audit | Quién hizo qué, cuándo, dónde y por qué | Registro append-only |

### 5.3 Infraestructura futura

- API HTTP versionada (por ejemplo `/api/v1`) con OpenAPI publicado.
- PostgreSQL, migraciones y copias de seguridad verificadas.
- Worker para webhooks, notificaciones, tareas y proyecciones.
- Outbox transaccional para publicar eventos sin perder consistencia.
- Almacenamiento de archivos separado de datos transaccionales.
- Observabilidad: logs estructurados, métricas, errores y alertas.
- Staging y producción aislados; secretos y credenciales independientes.

No desplegar componentes adicionales antes de necesitar sus garantías. Redis, event broker dedicado, warehouse analítico y microservicios quedan como optimizaciones futuras.

## 6. Dominios y flujos principales

### A. Descubrimiento → pedido

Menú → producto vigente → variante/modificador permitido → precio calculado en servidor → disponibilidad → carrito → confirmación → pedido persistido → recibo/confirmación.

El navegador nunca es autoridad de precio, impuesto, descuento, existencia ni pago. El adaptador WooCommerce actual conserva esa autoridad mientras sea el sistema de comercio del piloto. Al migrar a comercio propio, el cambio se realiza mediante un adaptador explícito, no duplicando reglas en el frontend.

### B. Pedido → producción → entrega

Pedido confirmado → validación de canal/pago → creación idempotente de tickets por estación → preparación → listo → entregado/recogido → cierre del pedido.

Los estados del pago y del pedido son máquinas separadas. Un pedido pagado no implica que esté preparado; un ticket listo no prueba que el cliente haya pagado.

### C. Venta → caja → conciliación

Cada cobro referencia el pedido y su método. Caja registra apertura, entradas, salidas, reembolsos y conteo final. La diferencia entre esperado y contado queda visible y requiere explicación; nunca se ajusta para ocultar discrepancias.

### D. Venta → inventario

El inventario se modifica mediante movimientos identificables. Solo se consume receta cuando existe una versión aprobada y un evento de producción definido. Una clave única por evento/orden/línea evita doble consumo. Cancelar después de iniciar preparación genera un registro de merma/recuperación; no se repone stock automáticamente sin evidencia.

### E. Existencias → compras → recepción

Punto de reposición sugerido → revisión humana → orden de compra → recepción parcial/completa → comparación cantidad/costo → ledger de inventario → actualización del costo de compra.

La sugerencia de compra no debe enviar órdenes a proveedores sin autorización humana.

## 7. Máquinas de estado canónicas

### Pedido

`draft → placed → accepted → in_preparation → ready → fulfilled`

Terminales alternativos: `cancelled`, `rejected`. Reembolsos se registran en Payments y no borran el pedido. El flujo puede omitir estados únicamente por transición permitida y auditada.

### Pago (independiente)

`pending → authorized → captured`; fallos: `failed`; reembolso: `partially_refunded → refunded`. Los estados exactos dependen del proveedor, que debe mapearse al contrato interno.

### Ticket de producción

`queued → acknowledged → preparing → ready → handed_off`; excepciones: `blocked`, `cancelled`. Un ticket bloqueado requiere motivo y responsable.

### Orden de compra

`draft → submitted → partially_received → received`; terminales: `cancelled`, `closed_with_variance`.

## 8. Decisiones que protegen la operación

- No cerrar una cuenta de mesa con líneas activas o pagos pendientes.
- No convertir una orden en ticket de producción hasta superar validaciones de pedido.
- No descontar dos veces la misma receta por reintentos o cambios de estado.
- No permitir stock negativo sin permiso elevado, motivo y auditoría.
- No modificar un pedido ya capturado; usar ajuste, cancelación o reembolso rastreable.
- No usar ventas brutas como utilidad neta. Separar ventas, descuentos, impuestos, pagos, costos, merma y gastos.
- No publicar pairings, alérgenos, claims o recetas no aprobadas.
- No guardar datos de tarjeta ni credenciales de proveedor en el navegador.
- No confundir “mensaje enviado” con “pedido recibido” ni “pago confirmado”.

## 9. Límites del producto

### Incluido en la arquitectura objetivo

Experiencia pública, comercio, punto de venta, atención, producción, inventario, compras, administración de caja, reportes, permisos y medición operacional.

### Fuera del primer alcance salvo contrato separado

Contabilidad fiscal completa, nómina, facturación electrónica CFDI, marketplace de proveedores, multi-sucursal avanzada, delivery fleet, predicción automática de demanda, IA que modifique precios o recetas, pagos almacenados, franquicias y conciliación bancaria automática.

Cualquier integración fiscal, bancaria o de pago debe seleccionarse y validarse con el negocio y el proveedor correspondiente.

## 10. Relación con la versión 0.3.4

La versión 0.3.4 se conserva como canal/adapter de experiencia y comercio para el piloto. No se deben insertar módulos de caja, inventario, KDS o finanzas dentro del plugin. Su evolución requiere contratos de catálogo, oferta, pedido y estado bien definidos. La arquitectura completa vive en un backend y consola operativa separados cuando se apruebe la fase de construcción.

**Documento complementario:** [modelo de dominio y contratos](DOMAIN_MODEL_AND_API_CONTRACTS.md).  
**Flujos operativos:** [manual de workflows](OPERATING_WORKFLOWS.md).  
**Entrega:** [roadmap y aceptación](DELIVERY_ROADMAP_AND_ACCEPTANCE.md).
