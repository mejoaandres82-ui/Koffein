# Koffein Control

**Estado:** especificación de producto; evaluación automatizada de FloCafe completada en Windows CI. La app Koffein Control aún no está implementada ni instalada en el equipo del negocio.

## Perfil de negocio y catálogo inicial

La información comercial recibida del sitio oficial está normalizada en [KOFFEIN_BUSINESS_PROFILE.md](../../docs/KOFFEIN_BUSINESS_PROFILE.md). Incluye identidad, claim de tostado con energía solar, canales oficiales y tres productos de café empacado con sus presentaciones, molienda, perfiles y rangos de precio publicados.

Importante: los rangos de precio no son precios de variación. Antes de importar, recuperar los importes exactos, IDs y combinaciones desde WooCommerce. El claim de atención «365 días» se conserva como texto comercial, no como horario ni SLA. Los cafés empacados de la tienda deben separarse del café en grano que se consume como insumo de barra.

## Propósito

Sistema privado de operación diaria para Koffein. Store y Menu son canales de cliente; Control es la autoridad de operación, inventario, caja, recetas, pedidos y auditoría.

## Candidato de base

La evaluación técnica detallada está en [FLOCAFE_CONTROL_SPIKE.md](../../docs/FLOCAFE_CONTROL_SPIKE.md). Esa revisión confirma una buena base de POS/KDS/recetas/stock, pero no demuestra que exista el proceso completo de proveedores y órdenes de compra.

Primera evaluación: [FreeOpenSourcePOS/FloCafe](https://github.com/FreeOpenSourcePOS/FloCafe), MIT, offline-first. Su arquitectura actual separa servicios locales/SQLite, POS, KDS, app de mesero y renderer Next.js/React. Aporta un punto de partida verificable para una cafetería sin obligar a depender de Internet durante cada venta.

El spike automatizado de Windows ya compiló FloCafe y pasó pruebas upstream de POS/supplies, ledger de inventario, recetas/órdenes, costo de ingredientes, backups, offline, autorización y tax packs. También generó un instalador unsigned de evaluación. No se hará un fork de producción hasta completar estas pruebas restantes:
- instalación física en una PC limpia de Koffein, actualización y antivirus;
- POS, turnos, caja, devoluciones y cortes con datos de prueba;
- pedidos de mesa/para llevar y KDS con impresoras y red local;
- recetas, gramajes, consumo y merma con insumos reales validados;
- proveedores, órdenes de compra, recepción parcial y diferencias (brecha no cubierta por FloCafe);
- IVA, CFDI/SAT y cierres mexicanos con responsable contable;
- restauración de backups en un segundo equipo;
- permisos por rol y auditoría en una jornada simulada;
- seguridad y reintentos de la API/cola para pedidos QR remotos.

## Brecha de abastecimiento convertida en contratos

Se añadieron contratos JSON Schema para Supplier, SupplierItem, PurchaseOrder y GoodsReceipt, además de RecipeVersion y AuditEvent. La recepción distingue cantidades aceptadas/rechazadas, permite recepciones parciales y exige clave de idempotencia. Estos contratos están en `packages/koffein-contracts/schemas/` y pasan por el validador de arquitectura; aún no existe una API ni una interfaz runtime conectada a ellos.

Se añadió un workflow Windows de evaluación que clona FloCafe en el commit fijo `d56d1494fda7275ce42138ee3f2d4db631055c0d`, compila el frontend y runtime, ejecuta pruebas enfocadas y genera un instalador de evaluación como artefacto. Esto valida una build en Windows CI, no la instalación física, impresoras, red LAN ni el flujo de Koffein en la sucursal.

## Módulos de producto

1. Inicio y alertas operativas.
2. Servicio, mesas, sesiones y cuentas.
3. POS/caja, pagos, devoluciones, cortes y arqueo.
4. KDS/Bar por estación, prioridad, faltantes, tiempos e incidencias.
5. Catálogo por canal, variantes, modificadores y precios aprobados.
6. Recetas versionadas, rendimiento, costo por porción y alérgenos.
7. Inventario por unidad, lotes, caducidad, mínimos y conteos.
8. Proveedores, catálogos/precios, compras, recepción y devoluciones.
9. Merma y ajustes con motivo, actor y evidencia.
10. Finanzas, ventas, descuentos, margen, costo de ventas y flujo.
11. Equipo, turnos, permisos por acción y tareas.
12. Manual vivo de procedimientos.
13. Auditoría, integraciones, backups, restore y sincronización.

## Principios no negociables

- Offline-first para caja y cocina.
- Precio, impuestos, descuentos y pagos se validan en servidor.
- Inventario solo cambia con un movimiento ledger auditable.
- Consumo de receta idempotente; reintentos no duplican movimientos.
- La falta de un ingrediente crítico no genera consumo parcial silencioso.
- Una mesa con tickets pendientes/saldos no se cierra.
- Los permisos se verifican en backend, no solo ocultando controles.
- Los eventos remotos se aceptan solo tras autenticar y validar la mesa/QR.
- Los cambios críticos guardan actor, fecha, motivo y valores anterior/nuevo.

## Manual operativo dentro de la app

El primer borrador de procedimientos está en [KOFFEIN_CONTROL_OPERATING_MANUAL_DRAFT.md](../../docs/KOFFEIN_CONTROL_OPERATING_MANUAL_DRAFT.md). Está marcado como pendiente de aprobación y conserva en «Por validar» todos los valores operativos que Koffein no ha confirmado.

## Estructura de procedimientos

Cada SOP debe registrar objetivo, rol, requisitos previos, pasos, validación de salida, excepción/escalamiento, evidencia, versión, responsable y última revisión.

Primeros SOP: apertura, calibración/preparación, recepción, conteo, merma, cambio de precio, pedido QR, cobro/devolución, limpieza, cierre de caja y cierre de local.

## Diseño visual

Control no debe parecer una landing de marketing. Debe ser sobrio, rápido y legible: navegación compacta, tablas, filtros persistentes, números tabulares, estados con texto e indicadores, formularios con validación y acciones destructivas confirmadas. La identidad Koffein vive en tokens y detalles, no en animaciones decorativas durante el servicio.
