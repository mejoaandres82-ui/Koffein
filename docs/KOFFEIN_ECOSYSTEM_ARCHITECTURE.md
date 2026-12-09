# Arquitectura del ecosistema Koffein

**Estado:** arquitectura v1 con MVP local de Control implementado. El MVP no equivale a backend ni a piloto de sucursal.  
**Fecha:** 9 de diciembre de 2026.

## Objetivo

Construir tres aplicaciones con identidades de interacción diferentes, pero una sola lógica de negocio y contratos de datos consistentes. No convertir el sitio público, el menú y la caja en una sola SPA de navegación interminable.

## Mapa de productos

| Aplicación | Usuario | Objetivo principal | Autoridad de datos |
|---|---|---|---|
| Koffein Store | Comprador de café para casa/oficina | Descubrir, comparar presentaciones y comprar café en grano | WooCommerce |
| Koffein Menu | Persona en el local o consultando la carta | Descubrir bebidas/alimentos y enviar pedidos QR en la fase habilitada | Catálogo operativo aprobado por Control |
| Koffein Control | Propietario, gerente, barista, cocina y caja | Operar, abastecer, costear, controlar y auditar el restaurante | Base local/servidor de Control |

## Diagrama de contexto

~~~mermaid
flowchart TB
  STORE["Koffein Store"] --> WC["WooCommerce: productos, variaciones, precios, carrito, checkout"]
  MENU["Koffein Menu: carta y QR"] --> API["API de pedidos: mesa, items, modificadores, idempotencia"]
  API --> CONTROL["Koffein Control: POS, servicio, caja y cocina"]
  CONTROL --> DB["Base operativa: recetas, existencias, compras, auditoría"]
  CONTROL --> MENU_DATA["Catálogo aprobado y disponibilidad"]
  MENU_DATA --> MENU
  CONTROL -. "sincronización autorizada" .-> WC
  STAFF["Equipo Koffein"] --> CONTROL
~~~

La flecha punteada Store ↔ Control no significa que ambos deban escribir la misma existencia. La tienda online y el inventario de barra pueden tener canales y reservas comerciales distintas. La sincronización solo se habilita después de decidir qué sistema es dueño de cada stock.

## 1. Store — venta de café

### Experiencia
- Inicio de marca: casa tostadora, historia, energía solar, oficio, fotografía real y acceso directo a la colección.
- Colección: cafés de origen y presentaciones realmente publicadas por Koffein.
- Ficha individual: origen/proceso cuando esté documentado, opciones de molienda/presentación que existan en WooCommerce, disponibilidad y precio real.
- Carrito persistente, promociones soportadas, envío, checkout, confirmación y acceso a pedido.
- Contenido educativo que ayuda a elegir molienda y método, sin inventar atributos sensoriales.
- Móvil primero y SEO de producto.

### Integración
WooCommerce sigue siendo fuente de verdad. Su Store API ofrece rutas públicas de producto, carrito y checkout. Para carritos headless se evalúa Cart-Token; los permisos CORS/orígenes deben configurarse en la tienda. La aplicación nueva no almacena claves administrativas ni simula pagos.

Rutas objetivo:
- / — identidad y propuesta de valor
- /cafes — colección
- /cafe/:slug — ficha y variaciones
- /guia — preparación, molienda y conservación
- /carrito — estado del carrito WooCommerce
- /checkout — checkout real WooCommerce
- /pedido/:reference — confirmación basada en estado real del backend

## 2. Menu — experiencia gastronómica y QR

### Experiencia
- Entrada desde QR de mesa o enlace público.
- Carta por familias: espresso, métodos, té/tisanas, bebidas, matcha, cacao, frappés/smoothies, alimentos, postres, café en grano y complementos.
- Tarjetas de producto: hook contextual, valor claro, descripción, ingredientes documentados, precio, estado, foto aprobada o referencia temporal identificada, ficha alimentaria.
- Buscador, filtros, favoritos, recomendaciones explicables y lectura rápida.
- Pedido QR futuro: revisar selección, modificar cantidades, enviar a barra/cocina y ver estados sin crear un pedido duplicado.

### Restricciones de datos
- Mantener los 62 registros del manifiesto V15 hasta una conciliación comercial.
- Precios conflictivos, rangos, nombres ilegibles y especificaciones alimentarias permanecen marcados por validar.
- No deducir ausencia de azúcar, lactosa, gluten, alérgenos o contacto cruzado.
- No presentar fotografías temporales como fotografías oficiales.
- El menú público no descuenta inventario ni confirma cobros. Control valida y ejecuta esas operaciones.

Rutas objetivo:
- / — entrada del menú
- /carta — catálogo completo
- /producto/:id — ficha accesible desde tarjetas y QR
- /pedido — borrador de pedido, cuando la integración esté habilitada
- /pedido/:id — estado de pedido confirmado por Control

## 3. Control — operación y manual vivo

### Navegación propuesta
1. **Resumen:** ventas, caja abierta, pedidos pendientes, faltantes críticos, compras por recibir y alertas. Cada KPI tiene fuente, rango y hora de actualización.
2. **Servicio:** plano de mesas, sesiones, cuentas, pedidos, para llevar y delivery.
3. **POS / Caja:** cobros, métodos, retiros, entradas, devoluciones, arqueo, corte y conciliación.
4. **Cocina / Bar:** tickets por estación, prioridades, preparación, faltantes, incidencias, estados y alertas.
5. **Catálogo:** productos, variantes, modificadores, precios por canal, disponibilidad y estado de validación.
6. **Recetas y costos:** receta versionada, cantidad, unidad, rendimiento, costo unitario, costo por porción y costo de empaque.
7. **Inventario:** insumos, inventario físico, movimientos, lotes, caducidad, mínimos y conteos.
8. **Compras:** proveedores, listas de precios, solicitud, orden de compra, recepción, diferencias, devoluciones y documentos de respaldo.
9. **Mermas:** producto/ingrediente, cantidad, causa, costo, responsable y evidencia.
10. **Finanzas:** venta, impuestos, costo de ventas, margen bruto, descuentos, flujo, cuentas por pagar y reportes.
11. **Equipo:** usuarios, permisos por acción, turnos, tareas y bitácora.
12. **Manual operativo:** procedimientos, checklist, responsable, excepción, evidencia y fecha de revisión.
13. **Auditoría / Configuración:** cambios, permisos, reglas, integraciones, backups y estado de sincronización.

### Manual vivo

Cada procedimiento tendrá estructura uniforme:
- Objetivo y cuándo aplica.
- Rol responsable y permisos requeridos.
- Requisitos previos.
- Pasos numerados.
- Validación de salida.
- Excepciones y a quién escalar.
- Evidencia o registro que queda en el sistema.
- Versión, responsable y fecha de última revisión.

Primeros procedimientos: apertura de turno, calibración/preparación, recepción de proveedor, conteo de inventario, registro de merma, cambio aprobado de precio, atención de pedido QR, cobro y devolución, limpieza, cierre de caja y cierre de sucursal.

## 4. Datos y límites de autoridad

### Entidades compartidas
- Business / Branch
- CatalogProduct / ProductVariant
- ChannelAvailability / ChannelPrice
- ModifierGroup / ModifierOption
- Ingredient / Unit / UnitConversion
- Recipe / RecipeVersion / RecipeLine
- Supplier / SupplierItem / SupplierPrice
- PurchaseOrder / GoodsReceipt / ReceiptLine
- StockMovement / StockCount / WasteRecord
- Table / TableSession / Order / OrderLine
- KitchenTicket / KitchenTicketLine / Station
- Payment / CashMovement / Shift
- User / Role / Permission / AuditEvent

Los identificadores son estables. El ID de WooCommerce, el ID de menú y el ID del Control se vinculan explícitamente; no se hacen joins por nombre visible.

### Invariantes de negocio
1. El precio final que se cobra sale del sistema autorizado y queda guardado como snapshot en la línea de pedido.
2. El cliente no puede cambiar precio, impuestos, descuento, inventario o estado de pago.
3. Un pedido de mesa permanece abierto si tiene tickets pendientes o saldos sin conciliar.
4. Una recepción, merma o consumo produce movimientos de inventario auditables; no mutar la existencia sin historial.
5. Cada consumo de receta tiene clave idempotente ligada a la línea/estado de pedido; reintentar un evento no vuelve a descontar ingredientes.
6. No hay consumo parcial silencioso de receta si faltan ingredientes críticos; la operación queda marcada para resolución según política aprobada.
7. Un pedido QR no se considera aceptado hasta que Control confirme su creación.
8. Un pago no se considera recibido hasta que el proveedor/medio de pago confirme la transacción.
9. La entrega no se marca antes de que el ticket esté listo y la persona responsable confirme el estado.
10. Toda modificación de receta, precio, compra, movimiento y permiso guarda actor, hora, motivo y valor anterior/nuevo.

### Eventos sugeridos
- product.published / product.updated
- channel_price.approved
- order.created / order.accepted / order.cancelled
- kitchen_ticket.created / kitchen_ticket.started / kitchen_ticket.ready
- payment.authorized / payment.captured / payment.refunded
- recipe.version_published
- stock.received / stock.consumed / stock.adjusted / stock.wasted
- cash.shift_opened / cash.movement_created / cash.shift_closed

Los eventos se procesan con outbox, claves de idempotencia y reintentos visibles. No confiar en un evento de red como único registro de una transacción.

## 5. Infraestructura y seguridad

- **Store y Menu:** Cloudflare Workers/Static Assets para recursos públicos; llamadas a WooCommerce y al backend autenticado según el flujo.
- **Control:** comenzar en equipo/servidor local, con operación offline-first. Cuando haya conectividad, sincronizar una cola de eventos y respaldos.
- **Conexión remota:** no exponer puertos de POS/KDS directamente a Internet. Utilizar Cloudflare Tunnel + Access con identidad y políticas antes de permitir acceso remoto.
- **Datos:** backups automáticos, rotación, prueba de restauración, migraciones versionadas y exportación.
- **Autorización:** permisos por acción y sucursal; no basta ocultar botones en el navegador.
- **Auditoría:** no permitir borrar el historial de stock, pagos, caja o cambios críticos desde la interfaz normal.
- **Privacidad:** no guardar datos de tarjetas; tokenización/pago permanece en el proveedor.

## 6. Identidad visual por aplicación

- **Store:** editorial premium, fotografía protagonista, tipografía display elegante, mucho aire, historias de origen, detalle de producto y checkout sin fricción.
- **Menu:** navegación móvil rápida, fotografía grande, tarjetas legibles, categorías claras, contenido persuasivo sin saturación y especificaciones integradas.
- **Control:** densidad funcional, jerarquía estable, tablas legibles, números tabulares, filtros claros y alertas con contexto. Evitar adornos, hero animado y efectos que distraigan durante un turno.
- Los tokens de marca son compartidos; la estructura de pantalla y el nivel de densidad no lo son.

## 7. Orden de construcción

| Fase | Resultado | Condición de salida |
|---|---|---|
| 0. Arquitectura | Repositorios seleccionados, contratos, límites y licencias documentados | Revisión técnica/operativa |
| 1. Store | Frontend premium conectado a WooCommerce real | Variaciones, carrito, checkout, pago y móvil probados de punta a punta |
| 2. Menu | Menú QR estable con catálogo validable | 62 registros preservados, filtros, accesibilidad y contenido verificado |
| 3. Control UX MVP | Consola local PWA con POS/KDS, stock, compras, recetas, caja y auditoría de demostración | Flujos UI y persistencia local probados; datos demo claramente aislados |
| 4. Runtime local y piloto | Decidir FloCafe/Electron o runtime propio con SQLite, permisos, migraciones, periféricos y datos reales validados | Instalación limpia, impresoras/LAN, backups/restauración, caja y recetas conciliadas |
| 5. Integración | Menu QR → API local autenticada → Control → KDS → pago confirmado → stock | Idempotencia, cancelación, modo offline, reintentos y recuperación probados de punta a punta |
| 6. Producción | Tres aplicaciones operando con manuales | Aprobación de responsables, seguridad y backup restore |

## Decisiones no tomadas todavía

- No se ha elegido si Control será un fork directo de FloCafe o una adaptación gradual de sus módulos.
- No se ha probado la compatibilidad fiscal/contable mexicana de FloCafe.
- No se han proporcionado permisos administrativos para configurar el checkout.
- No se habilitan pedidos QR ni sincronización de inventario hasta probar el flujo end-to-end.
- Los dominios Store/Menu/Control dependen de DNS y del acceso autorizado a la zona de Koffein. El Worker actual sigue siendo el host de Menu hasta configurar el dominio.


## Estado de implementación de Control — MVP local

El prototipo ejecutable está en `apps/koffein-control` y se sirve localmente con Node.js, sin dependencias externas. Es una PWA orientada a validar el flujo de trabajo y la interacción, con persistencia IndexedDB/localStorage. La orden demo se puede crear en POS, avanzar por KDS y consumir recetas una sola vez al iniciar preparación; la validación de ingredientes ocurre antes de cualquier descuento. El inventario se modifica mediante movimientos, y las recepciones parciales solo suman la cantidad aceptada. Caja simula turnos, entradas/retiros y arqueos; los cortes quedan en historial local.

Este MVP es una capa de experiencia/flujo, no el runtime final. El navegador no proporciona la garantía de SQLite local, autenticación multiusuario ni auditoría protegida requerida para un sistema comercial. Todo dato semilla está marcado como demostración y no debe migrarse como dato oficial. Próximo paso: piloto de runtime Windows y validación en equipo físico antes de permitir uso real.
