# Koffein Control — manual operativo v0.1 (borrador)

**Estado: BORRADOR PARA VALIDACIÓN DE KOFFEIN.** No constituye una instrucción vigente para el personal hasta que el responsable del establecimiento revise, complete y apruebe cada procedimiento.

**Regla de integridad:** no se inventan recetas, gramajes, temperaturas, tiempos, químicos, diluciones, horarios, tolerancias de caja, límites de stock ni criterios sanitarios. Los campos marcados **[POR VALIDAR]** requieren confirmación del responsable de Koffein. Se deben seguir siempre la normativa y las fichas técnicas aplicables.

## 1. Control documental

| Campo | Valor |
|---|---|
| Documento | Manual Operativo Koffein Control |
| Versión | 0.1 — borrador |
| Sucursal | Koffein Centro Histórico, Querétaro |
| Responsable de aprobación | [POR VALIDAR] |
| Fecha de entrada en vigor | [POR VALIDAR] |
| Próxima revisión | [POR VALIDAR] |

Cada procedimiento (SOP) se conserva versionado. Un cambio de receta, dosis, calibración, temperatura, frecuencia, proveedor, precio o permiso debe tener responsable, motivo y fecha de vigencia. La versión anterior permanece consultable.

## 2. Roles operativos propuestos

Los nombres de rol son una propuesta de permisos; el negocio debe asignar a las personas reales.

| Rol | Función | Acciones críticas |
|---|---|---|
| Propietario / Administrador | Autoriza reglas y revisa resultados | Usuarios, precios, compras, cierres, auditoría y restauraciones |
| Gerente / Encargado | Coordina sucursal y turnos | Apertura, recepción, ajustes autorizados, corte y revisión |
| Caja | Registra ventas y cobros | POS, caja y recibos; sin alterar recetas o movimientos |
| Barista | Prepara bebidas y registra faltantes | Tickets de barra, recetas vigentes e incidencias |
| Cocina | Prepara alimentos y registra incidencias | Tickets de cocina, recetas vigentes e incidencias |
| Recepción / Inventario | Recibe y cuenta insumos | Recepciones, conteos y solicitudes; no aprueba sus propios ajustes críticos |

**Segregación propuesta:** quien registra un ajuste relevante no debe aprobarlo cuando sea posible. Las devoluciones, anulaciones, cambios de precio y movimientos manuales dejan auditoría.

## 3. Principios que debe respetar el sistema

1. El producto, precio, variante y modificadores cobrados se leen de la versión aprobada en el sistema.
2. El pedido web de café en grano pertenece a WooCommerce Store; el pedido de bebida o alimento pertenece al servicio del restaurante.
3. Una orden QR solo se muestra como aceptada cuando Control confirma su creación.
4. Una mesa no se cierra si conserva tickets pendientes o un saldo sin conciliar.
5. El consumo de receta se liga a la línea de pedido con clave idempotente; un reintento no debe duplicar el descuento.
6. Una receta con ingredientes críticos faltantes produce una excepción visible. No hay consumo parcial silencioso.
7. Un movimiento de inventario no se sobrescribe: se registra una entrada, salida, ajuste o reversión auditable.
8. El pago se considera recibido cuando lo confirma el proveedor/medio de pago o la caja según el método autorizado.
9. Las recetas históricas y su snapshot de costo no se recalculan silenciosamente al modificar una receta nueva.
10. Todo cambio crítico conserva actor, fecha/hora, motivo y valores anterior/nuevo.

## 4. Procedimientos (SOP)

### SOP-001 — Apertura de sucursal y turno

**Estado:** plantilla pendiente de completar.

**Responsable:** [POR VALIDAR]

**Antes de comenzar**
- Confirmar que el acceso al establecimiento y las condiciones de seguridad permiten iniciar la operación.
- Confirmar funcionamiento del sistema POS local, impresoras, pantalla de cocina/barra y dispositivos autorizados.
- Revisar el estado de caja inicial conforme a la política aprobada.
- Revisar avisos de faltantes, compras por recibir, equipos fuera de servicio y tareas pendientes.

**Secuencia**
1. Iniciar sesión con usuario individual; no compartir cuentas.
2. Abrir el turno/caja en el sistema y registrar el fondo inicial autorizado.
3. Revisar terminales, impresoras y canales de servicio.
4. Confirmar el menú y disponibilidad del día conforme a la persona responsable.
5. Registrar incidencias previas al servicio.
6. Confirmar en el sistema que la sucursal queda abierta.

**Verificación de salida**
- Turno abierto por persona identificada.
- Caja inicial registrada.
- POS y flujo de tickets operativos.
- Faltantes y excepciones visibles para el equipo.

**Datos por aprobar:** fondo fijo, horario, lista de equipos, pruebas de impresora, canales habilitados y responsable sustituto.

### SOP-002 — Preparación y calibración de bebidas

**Estado:** plantilla pendiente de recetas y parámetros.

1. Utilizar la versión vigente de receta por producto y variante.
2. Confirmar que los insumos corresponden con los productos y lotes disponibles.
3. Aplicar únicamente el procedimiento de molienda, dosificación, extracción, leche, preparación y presentación que Koffein haya aprobado.
4. Registrar faltantes o desviaciones de calidad; no improvisar sustituciones sin autorización.
5. Si se requiere cambiar una receta, solicitar una nueva versión aprobada; no editar una receta vigente durante un turno.

**Datos por aprobar por cada bebida:** gramaje, molienda, dosis, ratio, tiempo, temperatura, volumen, leche/base, toppings, vaso/servicio, tolerancia y método de limpieza del equipo. No se completan por inferencia.

### SOP-003 — Recepción de proveedor

**Responsable:** [POR VALIDAR]. La autorización de compra y la recepción deben ser trazables.

1. Abrir la orden de compra o referencia autorizada.
2. Identificar proveedor, fecha/hora y persona que entrega.
3. Comparar artículo, presentación, unidad, cantidad y costo con la orden.
4. Revisar estado, integridad, lote/caducidad y documentación que corresponda al insumo.
5. Registrar diferencias, daño, faltante, sustitución o rechazo antes de aceptar la recepción.
6. Registrar únicamente la cantidad recibida y aceptada; una recepción parcial no debe cerrar automáticamente el pendiente.
7. Adjuntar evidencia disponible y confirmar el movimiento de inventario generado por el sistema.
8. Escalar diferencias de precio, unidad o calidad al responsable autorizado.

**Verificación de salida:** recepción guardada, diferencias registradas, evidencia asociada y stock conciliado. No ingresar una cantidad no recibida.

**Datos por aprobar:** lista de proveedores, documentos exigibles, inspección por categoría, política de rechazo, autorizadores y tolerancias.

### SOP-004 — Conteo de inventario

1. Seleccionar sucursal, área, artículo, unidad base y alcance del conteo.
2. Realizar conteo físico evitando asumir que el valor teórico es el valor real.
3. Registrar cantidad, unidad, persona, fecha/hora y observaciones.
4. Comparar físico contra sistema.
5. Investigar diferencias relevantes antes de ajustar.
6. El ajuste requiere motivo y aprobación según permisos.
7. El sistema genera un movimiento de ajuste; no se edita el saldo histórico directamente.

**Datos por aprobar:** calendario, conteos cíclicos, tolerancias, artículos críticos, doble conteo y autorizaciones.

### SOP-005 — Merma, desperdicio o producto no utilizable

1. Identificar el ingrediente o producto y su unidad.
2. Registrar cantidad exacta y causa seleccionada.
3. Describir la circunstancia; adjuntar evidencia cuando proceda.
4. Registrar la persona que genera el evento y el responsable que lo valida.
5. El sistema registra el movimiento de merma y su costo según el método de valoración configurado.
6. Revisar patrones recurrentes para prevenir nuevas pérdidas; no eliminar el registro para corregirlo.

**Causas candidatas a validar:** caducidad, preparación fallida, derrame, daño de proveedor, error de almacenamiento, devolución no reutilizable y conteo. La lista final la define Koffein.

### SOP-006 — Atención de pedido QR, mesa o mostrador

1. Validar mesa/sesión o tipo de pedido y comprobar que la orden no esté duplicada.
2. Registrar los productos, variantes y modificadores seleccionados.
3. Recalcular precio, descuentos e impuestos en Control; el navegador no puede enviar un total confiable.
4. Mostrar al cliente que el pedido fue enviado solo después de recibir confirmación de Control.
5. Generar tickets por estación con identificador único.
6. Barista/cocina actualiza estados de preparación y registra faltantes/incidencias.
7. Marcar listo cuando la estación confirma; marcar entregado cuando la persona responsable lo verifica.
8. La sesión de mesa permanece abierta mientras haya tickets pendientes o saldo por conciliar.

**Datos por aprobar:** QR por mesa, reglas de modificación/cancelación, tipos de pedido, tiempos objetivo, prioridades y política de propina.

### SOP-007 — Cobro, devolución y cierre de cuenta

1. Revisar pedido y total calculado por el sistema.
2. Seleccionar un método de pago habilitado.
3. Confirmar autorización/recepción del método antes de marcarlo pagado.
4. Emitir comprobante desde el sistema autorizado.
5. Si hay devolución, registrar referencia del cobro, importe, motivo y persona autorizadora.
6. No borrar ni sustituir movimientos de caja o pagos; registrar reversión/devolución vinculada.
7. Cerrar la cuenta solo cuando tickets y saldos cumplan la regla de cierre.

**Datos por aprobar:** métodos, propinas, descuentos, autorización de cancelaciones, recibos/facturación y límites por rol.

### SOP-008 — Corte y cierre de caja

1. Terminar o transferir operaciones pendientes según política.
2. Contar efectivo físicamente por denominación.
3. Conciliar contra efectivo esperado, entradas/retiros y ventas por método.
4. Registrar diferencias sin alterar los importes esperados.
5. Adjuntar observaciones y solicitar revisión cuando la diferencia exceda la tolerancia aprobada.
6. Cerrar turno con usuario y hora; conservar reporte.
7. No compartir credenciales ni reutilizar el turno de otra persona.

**Datos por aprobar:** fondo inicial, retiros, caja chica, denominaciones, tolerancia, doble firma y tratamiento de diferencias.

### SOP-009 — Limpieza, higiene y cierre de equipos

**Estado:** plantilla pendiente de programa sanitario y fichas de producto.

- Utilizar el procedimiento de limpieza aprobado por el responsable sanitario/operativo y las instrucciones del fabricante del equipo.
- Identificar químico, concentración, tiempo de contacto, enjuague y equipo de protección solamente a partir de su ficha técnica e instrucciones aprobadas.
- Separar superficies de contacto con alimentos y superficies generales.
- Registrar responsable, hora, equipo/superficie, resultado y excepción.
- No mezclar productos químicos ni improvisar diluciones.

**Datos por aprobar:** frecuencia por área/equipo, químicos autorizados, diluciones, responsables, verificación y registro sanitario aplicable.

### SOP-010 — Caída de Internet o sistema

1. Mantener caja/cocina en el modo local autorizado; no abrir puertos al público.
2. Informar al responsable y registrar hora de inicio de la contingencia.
3. No crear ventas duplicadas en dos sistemas.
4. Utilizar el procedimiento offline del POS probado previamente.
5. Marcar transacciones pendientes de sincronización y conservar su referencia original.
6. Al recuperar conectividad, sincronizar con idempotencia y revisar conflictos.
7. Conciliar pedidos, pagos, tickets y movimientos antes de cerrar la contingencia.

**Datos por aprobar:** plan alterno, dispositivos de respaldo, responsable, tiempo máximo y método de conciliación.

### SOP-011 — Respaldo y restauración

1. Confirmar que el respaldo fue completado y contiene fecha, versión y alcance.
2. Conservar copia local y copia protegida externa según política.
3. No considerar válido un respaldo que nunca se ha restaurado en una prueba.
4. Probar restauración en un entorno separado, nunca sobre la base productiva activa.
5. Comparar integridad de pedidos, caja, inventario, usuarios y auditoría.
6. Registrar quién ejecutó la prueba, resultado y hallazgos.
7. Restringir y auditar el acceso a respaldos.

**Datos por aprobar:** frecuencia, retención, cifrado, ubicación, responsables y objetivo de recuperación.

## 5. Registro de validaciones pendientes

| Tema | Responsable de aprobación | Estado |
|---|---|---|
| Recetas y gramajes por producto/variante | Barista responsable / propietario | Por validar |
| Espresso, molienda, extracción y calibración | Barista responsable | Por validar |
| Bebidas vegetales, azúcar, alérgenos y contacto cruzado | Responsable de recetas / sanitario | Por validar |
| Temperaturas y cadena de frío por ingrediente | Responsable sanitario/operativo | Por validar |
| Proveedores, presentaciones, unidades y precios de compra | Gerencia / compras | Por validar |
| IVA, recibos y facturación | Responsable contable | Por validar |
| Fondo de caja, tolerancias y devoluciones | Propietario / administración | Por validar |
| Químicos, diluciones y frecuencias de limpieza | Responsable sanitario/operativo | Por validar |
| Horarios, turnos y responsables reales | Propietario / gerencia | Por validar |
| Política de backups y restauración | Responsable técnico | Por validar |

## 6. Uso dentro de Koffein Control

Cada SOP debe convertirse en un registro estructurado con:
- identificador y versión;
- estado: borrador, revisión, aprobado, retirado;
- sucursal/área;
- rol responsable;
- pasos y criterios de salida;
- excepciones y escalamiento;
- evidencia/registro vinculado;
- aprobador, fecha de vigencia y próxima revisión.

La app no debe permitir marcar un procedimiento como aprobado sin responsable y fecha. Las checklist de turno guardan quién hizo cada tarea, resultado, hora y excepción; no se debe permitir completar toda una lista con un único clic sin evidencia cuando la actividad sea crítica.
