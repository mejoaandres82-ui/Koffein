# Koffein Control

**Estado:** especificación de producto y evaluación de base; app aún no implementada.

## Propósito

Sistema privado de operación diaria para Koffein. Store y Menu son canales de cliente; Control es la autoridad de operación, inventario, caja, recetas, pedidos y auditoría.

## Candidato de base

La evaluación técnica detallada está en [FLOCAFE_CONTROL_SPIKE.md](../../docs/FLOCAFE_CONTROL_SPIKE.md). Esa revisión confirma una buena base de POS/KDS/recetas/stock, pero no demuestra que exista el proceso completo de proveedores y órdenes de compra.

Primera evaluación: [FreeOpenSourcePOS/FloCafe](https://github.com/FreeOpenSourcePOS/FloCafe), MIT, offline-first. Su arquitectura actual separa servicios locales/SQLite, POS, KDS, app de mesero y renderer Next.js/React. Aporta un punto de partida verificable para una cafetería sin obligar a depender de Internet durante cada venta.

No se hará un fork hasta terminar el spike de:
- instalación/ejecución en Windows;
- POS, turnos, caja y devoluciones;
- pedidos para mesa y para llevar;
- KDS, estaciones y notificaciones;
- recetas, consumo y merma;
- compras, proveedores, recepción y diferencias;
- IVA/fiscalidad y cierres aplicables a México;
- backups y restauración;
- usuarios, permisos y auditoría;
- API/cola para pedidos QR remotos.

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

## Manual operativo dentro de la app

Cada SOP debe registrar objetivo, rol, requisitos previos, pasos, validación de salida, excepción/escalamiento, evidencia, versión, responsable y última revisión.

Primeros SOP: apertura, calibración/preparación, recepción, conteo, merma, cambio de precio, pedido QR, cobro/devolución, limpieza, cierre de caja y cierre de local.

## Diseño visual

Control no debe parecer una landing de marketing. Debe ser sobrio, rápido y legible: navegación compacta, tablas, filtros persistentes, números tabulares, estados con texto e indicadores, formularios con validación y acciones destructivas confirmadas. La identidad Koffein vive en tokens y detalles, no en animaciones decorativas durante el servicio.
