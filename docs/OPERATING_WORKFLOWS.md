# Koffein — flujos operativos y modelo de trabajo

**Estado:** diseño futuro, pendiente de validación con el equipo de Koffein.  
**Objetivo:** traducir los módulos de Koffein Café OS a tareas reales de apertura, servicio, producción, caja, abastecimiento y cierre.

Este documento no afirma que estos flujos estén actualmente digitalizados. Los pasos representan la operación objetivo y deben ajustarse a cómo trabaja el café en la práctica.

## 1. Roles operativos

| Rol | Puede hacer | No debe poder hacer sin autorización |
|---|---|---|
| Barista | Ver cola asignada, iniciar/preparar/marcar listo, reportar faltante | Cambiar precio, reembolsar, cerrar caja |
| Cocina | Ver tickets de su estación, actualizar preparación y faltantes | Editar catálogo, registrar pagos |
| Caja | Crear ventas, seleccionar productos, registrar cobro permitido, imprimir/compartir recibo | Ajustar inventario histórico, editar recetas |
| Servicio | Abrir mesa/cuenta, asociar pedidos, solicitar cuenta y entregar | Alterar pagos o precio base |
| Encargado de turno | Abrir/cerrar turno, asignar estaciones, aprobar excepciones y conteos | Cambiar reglas de alto impacto sin auditoría |
| Gerencia | Revisar operación, compras, cierres, usuarios, precios y reportes | Borrar transacciones históricas |
| Administrador técnico | Configurar integraciones, usuarios técnicos y despliegues | Aprobar ingredientes, alérgenos o claims comerciales por sí solo |

Los permisos se aplican por acción y sucursal, no solo por nombre de rol. El usuario puede tener más de un rol, pero cada acción sensible debe registrar actor y motivo.

## 2. Inicio de día / apertura

1. Encargado inicia sesión y selecciona sucursal y turno.
2. Registra fondo inicial por denominación y medio de pago.
3. Confirma que las estaciones están abiertas y asigna responsables.
4. Revisa productos disponibles, pausas y agotados.
5. Revisa alertas de faltantes críticos, entregas esperadas y tareas de apertura.
6. Confirma apertura; el sistema registra hora, actor, sucursal, caja y excepciones.

**Validaciones:** no permitir dos turnos/cajas abiertos accidentalmente en el mismo dispositivo; no asumir que el inventario físico coincide con el sistema; permitir registrar una excepción con motivo.

## 3. Cliente en mostrador

1. Caja busca o selecciona producto del catálogo vigente.
2. Selecciona tamaño/variante/modificador válido.
3. El servidor calcula precio, impuestos y disponibilidad.
4. Caja confirma el pedido y selecciona método de pago.
5. El pago se confirma por terminal/proveedor o queda con estado explícito pendiente.
6. El pedido confirmado genera los tickets de producción necesarios.
7. Barista/cocina prepara y marca listo.
8. Caja o estación entrega al cliente; se conserva el vínculo pedido → pago → ticket.

No se debe marcar una venta como pagada porque el usuario presionó un botón o porque la terminal mostró una pantalla que no se ha confirmado por el proveedor.

## 4. Cliente mediante QR / menú digital

1. Cliente escanea el QR de la mesa o acceso general.
2. El menú resuelve la sucursal y el contexto de servicio. Un QR de mesa no debe permitir cambiar arbitrariamente el identificador de mesa.
3. Consulta catálogo, precios y disponibilidad vigentes.
4. Selecciona productos y configura únicamente opciones permitidas.
5. Envía el pedido con una clave de idempotencia.
6. El sistema devuelve referencia y estado verificable.
7. El equipo recibe la orden en la estación correspondiente.
8. El cliente recibe confirmaciones solo cuando el sistema registra el cambio real.
9. Pago, entrega y cierre siguen la política aprobada para consumo en mesa, pickup o mostrador.

**Fallback:** si el canal digital falla, caja puede capturar el pedido manualmente. El sistema debe vincular el origen y evitar duplicar una orden que el cliente ya envió.

## 5. Barra y cocina: KDS

Cada ticket contiene referencia de pedido, hora de creación, estación, líneas, cantidades, modificadores, notas autorizadas, prioridad y SLA interno configurable.

### Vista de estación

- Cola nueva ordenada por prioridad operativa y antigüedad.
- Tickets en preparación.
- Tickets bloqueados y razón.
- Tickets listos que esperan entrega.
- Filtros por turno/estación; no esconder pedidos antiguos.

### Acciones

- Aceptar ticket.
- Iniciar preparación.
- Marcar línea o ticket listo.
- Reportar ingrediente agotado o equipo fuera de servicio.
- Pedir aclaración a caja/servicio.
- Cancelar solo mediante permiso y razón.

### Reglas

- Un cambio de estado debe producir un evento auditable.
- Reintentos de la interfaz no duplican tickets.
- Un ticket listo no se borra; pasa al historial del turno.
- Un pedido con varias estaciones solo se completa cuando las líneas requeridas están listas/entregadas según política.
- Cambios tras iniciar preparación deben quedar reflejados como modificación o cancelación de línea y, cuando aplique, merma.

## 6. Mesas y cuentas

1. Servicio selecciona una mesa disponible.
2. Abre una sesión con hora y responsable.
3. Agrega pedidos a la cuenta existente.
4. Cada ticket mantiene su propia referencia de pedido, aunque comparta cuenta.
5. Se solicita la cuenta, se registran pagos completos o parciales si el negocio lo autoriza.
6. La mesa se cierra únicamente cuando no hay órdenes activas ni saldo pendiente.
7. Si existe una excepción, queda visible y auditada.

No implementar división de cuenta, propinas compartidas o traspaso de mesa hasta confirmar las reglas reales de Koffein.

## 7. Gestión de caja y cierre de turno

### Durante el turno

Registrar por separado:
- venta por método de pago;
- retiros/pagos autorizados;
- reembolsos;
- propinas si se implementan y se define su tratamiento;
- correcciones y anulaciones con motivo.

### Cierre

1. El encargado inicia el cierre y bloquea nuevas operaciones de esa caja.
2. El sistema calcula efectivo esperado y totales por método.
3. El operador cuenta efectivo real por denominación y confirma vouchers/terminal cuando aplique.
4. Se calcula diferencia por método y total.
5. Toda diferencia exige nota y, si supera umbral configurado, aprobación gerencial.
6. El corte se cierra, firma actor/hora y no se edita; una corrección crea un movimiento compensatorio.

El sistema no asumirá que un pago con tarjeta se liquidó en banco por aparecer capturado en la terminal.

## 8. Inventario, recetas y merma

### Configuración inicial

Por ingrediente/artículo: nombre, unidad base, conversión, ubicación, proveedor preferido, costo de referencia, mínimo, máximo, lote/caducidad cuando sea necesario y estado de aprobación.

Por receta: versión, rendimiento, unidad, cantidades, mermas esperadas, ingredientes, modificadores y fecha de vigencia. Las recetas deben ser aprobadas por Koffein.

### Consumo

- El pedido reservado no debe reducir existencias por sí mismo.
- El punto de consumo operativo se define por política de producción; preferencia inicial: al iniciar producción de la línea.
- Un movimiento de consumo único referencia order_id, order_line_id, recipe_version y event_id.
- El consumo se aplica en una transacción; la restricción de unicidad bloquea duplicados.
- Una cancelación posterior no repone automáticamente los ingredientes. El encargado documenta merma, recuperación o devolución física.

### Conteo

1. Se congela la ubicación o se registra hora de corte.
2. Se cuenta físicamente.
3. Se compara contra saldo del ledger.
4. Se investiga variación.
5. Ajuste requiere motivo, actor y permiso.
6. Se conserva el conteo original y el movimiento de ajuste.

## 9. Compras y recepción

1. Sistema genera una sugerencia basada en mínimo/consumo histórico cuando esos datos existan.
2. Encargado revisa y ajusta cantidades.
3. Gerencia autoriza la orden de compra.
4. Se envía por el canal acordado al proveedor.
5. Al recibir, se registra lo pedido, recibido, rechazado, costo, lote y comprobante.
6. Diferencias quedan como excepción.
7. Solo la cantidad aceptada crea entradas en inventario.
8. El costo actualizado se registra con vigencia; no reescribe el histórico.

No automatizar el envío ni la autorización de compras inicialmente.

## 10. Rutinas, tareas y equipo

El backoffice puede gestionar checklists:
- apertura y cierre;
- limpieza por zona;
- calibración/preparación de equipos cuando la política lo indique;
- revisión de refrigeración y caducidades si procede;
- sanitización;
- incidencias y mantenimiento.

Cada tarea incluye responsable, frecuencia, hora límite, evidencia opcional y estado. Evitar crear un sistema de RR. HH. o certificaciones sanitarias sin conocer la documentación y normas aplicables.

## 11. Gerencia: revisión diaria y semanal

### Diario

- ventas por canal y método;
- pedidos fallidos, cancelados o devueltos;
- tiempos de preparación y tickets bloqueados;
- diferencias de caja;
- agotados y ajustes de inventario;
- órdenes de compra pendientes;
- incidentes de equipo y tareas sin completar.

### Semanal

- ventas netas por categoría/producto;
- ticket promedio y número de pedidos;
- margen estimado únicamente para recetas/costos aprobados;
- merma y variación de inventario;
- frecuencia de compra a proveedores y variación de costo;
- recompra solo cuando existe identidad/consentimiento y pedidos asociados válidamente.

Cada KPI debe indicar periodo, fórmula, moneda, zona horaria y fuente. No presentar estimaciones como datos reales.

## 12. Excepciones críticas

| Excepción | Acción segura |
|---|---|
| API/tienda no disponible | Registrar incidente; no inventar precio ni disponibilidad |
| Pago en estado incierto | No marcar pagado; consultar proveedor antes de reintentar |
| Pedido duplicado | Idempotencia y revisión por referencia; no preparar dos veces |
| Producto agotado | Pausar disponibilidad y ofrecer alternativa aprobada |
| Ingrediente faltante en preparación | Bloquear ticket/línea; escalar a encargado; no sustituir receta automáticamente |
| Caja con diferencia | Registrar diferencia y nota; escalar según umbral |
| Caída de KDS | Protocolo manual con folio único y posterior reconciliación |
| Inventario negativo | Bloquear movimiento salvo excepción privilegiada y auditada |
| Webhook repetido/desordenado | Validar firma, deduplicar y aplicar transición permitida |

## 13. Datos y entrenamiento

Antes de activar estos flujos, Koffein debe confirmar:
- layout real, mesas, zonas y estaciones;
- roles y usuarios por turno;
- catálogo vendible, tamaños y modificadores;
- métodos de pago y política de reembolso;
- recetas, unidades, rendimientos y costos;
- inventario inicial y ubicaciones;
- proveedores, órdenes, frecuencia y reglas de aprobación;
- calendario de tareas y responsables.

Sin estos insumos se puede construir la estructura, pero no configurar ni validar el comportamiento real.
