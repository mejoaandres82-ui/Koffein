# Spike de evaluación: FloCafe como base de Koffein Control

**Fecha de lectura:** 9 de diciembre de 2026.  
**Repositorio:** https://github.com/FreeOpenSourcePOS/FloCafe  
**Estado:** revisión estática del código más build y pruebas automatizadas en Windows CI. FloCafe se instaló como dependencia de evaluación, se compiló y pasó los tests indicados abajo. No se ha instalado en el equipo físico de Koffein ni se ha probado con datos o periféricos del negocio.

## Resumen

FloCafe es el candidato mejor alineado de los repositorios investigados para el núcleo de operación de una cafetería: MIT, offline-first, POS, KDS, mesas, app de mesero, recetas, supplies, stock movements, merma, impresión y backups.

No debe copiarse ni convertirse en fork de producción hasta completar el piloto presencial y revisar procesos, migraciones, licencia, tax packs y operación real. El producto es una app Electron/SQLite con tres servidores locales, no una aplicación SaaS web multi-tenant lista para publicar en Cloudflare.

## Lo verificado en el repositorio

### Stack y ejecución
- Electron como aplicación de escritorio.
- Express y SQLite en el proceso local.
- API/POS en puerto base 3001, KDS standalone en 3002 y Server App de mesero en 3003.
- KDS utiliza WebSockets para actualizaciones.
- Renderer Next.js 16 / React 19; TypeScript.
- Node.js >=22.12 para desarrollo.
- Interfaz multilingüe; README anuncia 32 idiomas.
- La operación principal es local-first; varias funciones de red se habilitan de forma opcional.

### Capacidades que encajan con Koffein
- POS para consumo en sitio, para llevar, delivery y pedidos online.
- Variantes y modificadores para bebidas, como cambio de leche y extra shots.
- Mesas y plano de piso.
- KDS con estados, estaciones, temporizadores y alertas.
- App de mesero dentro de la red local.
- Supplies/ingredientes, unidades, stock mínimo y movimientos.
- Recetas vinculadas a producto/variante y agotamiento automático al vender.
- Waste/merma y ajustes manuales con actor y motivo.
- Costo de suministro por unidad base y valoración Weighted Average Cost según los invariants documentados.
- Snapshot de receta y costo de ingredientes en la línea de pedido.
- Impresión térmica y backups/restauración.

## Brechas que requieren validación

### Proveedores y abastecimiento
La inspección del árbol del repositorio, rutas, servicios y pruebas no encontró un dominio de proveedores/órdenes de compra que cubra el proceso de Koffein. El módulo Supplies registra ingredientes, stock, costo, ajustes, merma y movimientos de inventario; eso no equivale a compras a proveedores. Tratar abastecimiento como módulo propio que deberá desarrollar Koffein:
- Proveedor y contacto.
- Catálogo de insumos por proveedor.
- Lista de precios con vigencia, moneda, presentación y unidad de compra.
- Orden de compra y autorizaciones.
- Recepción total/parcial, diferencias, rechazo y devolución.
- Costo de recepción y actualización de costo promedio.
- Historial de precio de proveedor y sugerencia de compra.

### México
El repositorio incluye `community-mexico.json` v0.0.1, publicado por FloCafe Community, marcado como `sourceType: community`, con una sola regla IVA 16% aplicada a todas las categorías definidas. No es un paquete oficial ni acredita CFDI/SAT, retenciones, tasa 0/exenciones ni las particularidades fiscales de cada operación. La documentación de FloCafe indica que el campo `taxPoint` se declara pero no se consume. No usarlo como configuración fiscal productiva sin validación legal/contable.

### Canales externos
El núcleo es local. Hay funciones opcionales de orden QR online y un gateway, pero hay que auditar su autenticación, seguridad, reintentos, rate limits y modelo de sesión antes de conectarlo con el menú Cloudflare. No publicar puertos 3001/3002/3003 de forma abierta.

### Escala y arquitectura
FloCafe es un sistema POS de sucursal local. No sustituye por sí solo la autoridad comercial de WooCommerce ni un backend de catálogo multicanal. Para crecer a varias sucursales o conectar proveedores externos se necesita una estrategia explícita de IDs, tenancy, sincronización y resolución de conflictos.

## Evidencia automatizada ya obtenida

- Commit de FloCafe: `d56d1494fda7275ce42138ee3f2d4db631055c0d`.
- Runner: Windows Server 2022; Node `22.22.1`.
- `npm ci`, `npm run build:frontend` y `npm run build`: pasaron.
- Pasaron ocho grupos: `test:supplies-service`, `test:inventory-ledger`, `test:recipe-order-lifecycle`, `test:ingredient-cost`, `test:backup`, `test:offline-mode`, `test:orders-authz` y `test:tax-pack-management`.
- `npm run build:win`: pasó y produjo `flocafe-3.17.0-win-x64.exe`, instalador no firmado, como artefacto de evaluación.
- SHA-256 del instalador: `1514f088b62b25bf66dfb3d1f8d68a5344eba85bb67d585a0ceec8a29513965a`.

## Pruebas presenciales pendientes antes del fork

1. Instalar en una PC Windows limpia y verificar permisos, antivirus, actualización y desinstalación.
2. Crear una sucursal de prueba con caja, mesas, empleados y roles.
3. Conectar impresora térmica, pantalla KDS y red LAN; verificar reconexión.
4. Crear 10 ingredientes con unidades y costos reales aprobados; comprobar conversiones y costo promedio.
5. Configurar tres recetas/variantes; simular venta, cancelación y edición y conciliar cada movimiento.
6. Registrar recepción, conteo, ajuste y merma; verificar que no se dupliquen movimientos.
7. Desconectar Internet durante servicio y validar continuidad y reconciliación al volver.
8. Restaurar un backup en otro equipo y conciliar datos.
9. Probar permisos de caja, mesero, barista, cocina y gerente.
10. Validar proveedores/órdenes de compra con el módulo propio de Koffein.
11. Validar IVA, CFDI/SAT, cierres y reportes con el responsable contable.
12. Revisar autenticación, rate limits, reintentos y seguridad antes de enlazar pedidos QR.

## Conclusión

Recomendación: FloCafe es una **base candidata seria para el núcleo local de Control**, con build y pruebas automatizadas verificadas. No es una solución completa de abastecimiento ni un sistema fiscal mexicano validado. Reutilizar POS/KDS/recetas/supplies puede ahorrar trabajo; desarrollar procurement como módulo propio y mantener el checkout WooCommerce separado. No hacer fork de producción ni cargar datos reales hasta cerrar las pruebas presenciales y la revisión contable.


## Automatización de evaluación Windows (Koffein)

Se añadió `.github/workflows/control-flocafe-windows-spike.yml` en el repositorio Koffein. El workflow:
- clona el commit fijo `d56d1494fda7275ce42138ee3f2d4db631055c0d` de FloCafe (no modifica upstream);
- instala dependencias en Windows Server 2022 con Node 22.22.1;
- construye frontend y runtime Electron;
- ejecuta pruebas enfocadas de supplies, ledger, receta/orden, costo de ingrediente, backup, offline, autorización y tax packs;
- construye un instalador Windows no firmado y lo conserva como artefacto de evaluación por 7 días.

La ejecución se dispara manualmente (`workflow_dispatch`) o al abrir un PR que cambie Control/spike. El artefacto es una build upstream de evaluación, no un instalador personalizado ni aprobado para operación real.

## Matriz de aceptación para Koffein

| Área | Evidencia automatizable | Prueba que sigue siendo presencial |
|---|---|---|
| Windows build | Build Electron e instalador unsigned generados en Windows CI | Instalación en el equipo final, antivirus, permisos y actualización |
| POS/caja | Build y tests upstream seleccionados | Abrir turno, cobro, devolución, arqueo y corte con caja de prueba |
| Inventario | Tests ledger/supplies y recipes | Conteo físico y conciliación de insumos reales |
| Recetas | Tests de lifecycle/cost | Validar gramajes, rendimientos y costo contra recetas aprobadas |
| Offline | Tests offline | Desconectar red durante un servicio simulado y recuperar sincronización |
| KDS | Tests de integración upstream | Pantalla real, impresoras y red local de barra/cocina |
| Backups | Tests de backup | Restaurar en equipo separado y conciliar datos |
| Proveedores/OC | Contratos JSON Schema nuevos en Koffein; no runtime aún | Implementar y validar flujo real; FloCafe no demuestra cobertura integral |
| México | Tests de tax pack genéricos | Confirmación de IVA/CFDI y configuración por responsable contable |

**Criterio de decisión:** no hacer fork ni importar datos reales hasta que todas las pruebas automatizadas pasen y las pruebas presenciales tengan evidencia, responsable y aprobación.