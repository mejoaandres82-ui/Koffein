# Spike de evaluación: FloCafe como base de Koffein Control

**Fecha de lectura:** 9 de diciembre de 2026.  
**Repositorio:** https://github.com/FreeOpenSourcePOS/FloCafe  
**Estado:** evaluación estática de README, package.json, arquitectura, servicios de supply, rutas y product invariants. No se ha instalado, ejecutado ni probado con datos de Koffein.

## Resumen

FloCafe es el candidato mejor alineado de los repositorios investigados para el núcleo de operación de una cafetería: MIT, offline-first, POS, KDS, mesas, app de mesero, recetas, supplies, stock movements, merma, impresión y backups.

No debe copiarse ni convertirse en fork de producción hasta hacer una prueba en Windows y comprobar procesos, migraciones, licencia, tax packs y operación real. El producto es una app Electron/SQLite con tres servidores locales, no una aplicación SaaS web multi-tenant lista para publicar en Cloudflare.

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
La búsqueda inicial en el código no encontró una entidad o dominio de proveedores y órdenes de compra suficientemente claro para afirmar que FloCafe cubre el proceso completo de Koffein. El módulo Supplies registra ingredientes, stock, costo, recepción/ajuste/merma y movimientos. Antes de adoptar el proyecto hay que verificar si existe una pantalla/proceso de vendor purchasing fuera de esos servicios. Si no existe, desarrollar:
- Proveedor y contacto.
- Catálogo de insumos por proveedor.
- Lista de precios con vigencia, moneda, presentación y unidad de compra.
- Orden de compra y autorizaciones.
- Recepción total/parcial, diferencias, rechazo y devolución.
- Costo de recepción y actualización de costo promedio.
- Historial de precio de proveedor y sugerencia de compra.

### México
El README declara tax packs por país y advierte que la cobertura cambia. No asumir que el pack mexicano está terminado ni que produce CFDI. Verificar IVA, redondeo, recibos/factura, cortes, reportes y las obligaciones fiscales aplicables antes de utilizar datos reales. La revisión final debe hacerla el responsable contable de Koffein.

### Canales externos
El núcleo es local. Hay funciones opcionales de orden QR online y un gateway, pero hay que auditar su autenticación, seguridad, reintentos, rate limits y modelo de sesión antes de conectarlo con el menú Cloudflare. No publicar puertos 3001/3002/3003 de forma abierta.

### Escala y arquitectura
FloCafe es un sistema POS de sucursal local. No sustituye por sí solo la autoridad comercial de WooCommerce ni un backend de catálogo multicanal. Para crecer a varias sucursales o conectar proveedores externos se necesita una estrategia explícita de IDs, tenancy, sincronización y resolución de conflictos.

## Prueba técnica requerida antes del fork

1. Clonar y fijar un tag/commit de FloCafe; registrar hash y licencia MIT.
2. Instalar en una máquina Windows limpia y verificar Node/Electron, impresoras y backup inicial.
3. Crear una sucursal/demo con caja, mesas, empleados y permisos.
4. Crear 10 ingredientes reales de prueba y unidades base; validar conversión y costo por unidad.
5. Crear recetas de 3 productos y variantes; vender, cancelar y editar cantidades; comparar exactamente los movimientos generados.
6. Registrar recepción, conteo, ajuste y merma; revisar auditoría y costo promedio.
7. Simular pérdida de Internet durante venta y durante envío de eventos.
8. Verificar restauración completa desde backup.
9. Probar permisos de caja, mesero, barista, cocina y gerente.
10. Documentar los gaps de proveedores, compras, México, QR remoto, seguridad y personalización de marca.
11. Hacer revisión legal/técnica y solo entonces decidir fork, adaptación o implementación de módulos propios.

## Conclusión

Recomendación: FloCafe es una **base candidata seria para Control**, no una decisión de fork ya autorizada. Reutilizar sus modelos y patrones de POS/KDS/supplies puede ahorrar mucho trabajo. El proceso de proveedores/órdenes de compra, la integración QR segura y la fiscalidad mexicana deben tratarse como brechas explícitas hasta completar el spike.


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
| Windows build | Build Electron en Windows CI | Instalación en el equipo final, antivirus, permisos y actualización |
| POS/caja | Tests upstream seleccionados | Abrir turno, cobro, devolución, arqueo y corte con caja de prueba |
| Inventario | Tests ledger/supplies | Conteo físico y conciliación de insumos reales |
| Recetas | Tests de lifecycle/cost | Validar gramajes, rendimientos y costo contra recetas aprobadas |
| Offline | Tests offline | Desconectar red durante un servicio simulado y recuperar sincronización |
| KDS | Tests de integración upstream | Pantalla real, impresoras y red local de barra/cocina |
| Backups | Tests de backup | Restaurar en equipo separado y conciliar datos |
| Proveedores/OC | Contratos nuevos en Koffein | Validar flujo real; FloCafe sigue sin demostrar cobertura integral |
| México | Tests de tax pack genéricos | Confirmación de IVA/CFDI y configuración por responsable contable |

**Criterio de decisión:** no hacer fork ni importar datos reales hasta que todas las pruebas automatizadas pasen y las pruebas presenciales tengan evidencia, responsable y aprobación.