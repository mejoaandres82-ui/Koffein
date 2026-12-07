# Koffein — informe de aceptación técnica del release candidate 0.3.4

**Fecha de corte:** 2026-12-07  
**Rama:** release/koffein-commercial-pilot-2026-12-07  
**Estado:** CI automatizado aprobado; staging, pago y aceptación del negocio pendientes.  
**Decisión:** apto para presentar un piloto supervisado, no para producción.

## 1. Evidencia de integración

La línea consolidada hereda:
- V13: adaptador WordPress/WooCommerce.
- V14: motion, assets y validación del comercio.
- V15: menú de 62 registros, 3D Foundry y 29 modelos de serviceware.
- Premium Experience Engine: Match, Pairing, Coffee Lab, Favorites y analytics consent-aware.
- 0.3.4: refinamientos de marca/conversión, claridad de disponibilidad y contraste.

## 2. GitHub Actions

### Premium Experience Engine — run 47886100297
- JavaScript syntax: PASS.
- PHP lint: PASS.
- Contratos de menú, Match, Pairing, Coffee Lab, Favorites y release: 56/56 PASS.
- Validación de límites del catálogo y políticas de aprobación: PASS.
- ZIP 0.3.4: 38,272,452 bytes (GitHub artifact wrapper); integridad ZIP comprobada; SHA-256 16b184b231d245795bd16034f4eef1d6a8853d1ce21d9266037176c248bc80f7.

### V15 Menu + 3D Serviceware — run 47886100224
- Sintaxis JavaScript/PHP: PASS.
- Tests de menú/fábrica: 40/40 PASS.
- Validación del contrato de 62 productos, mapa serviceware y manifiesto Coffee Lab: PASS.
- ZIP de vista previa y paquete fuente 3D cargados.

Nota: por condición del evento pull_request, la regeneración pesada de Blender/3D se omitió en esta corrida de validación. La corrida integral de push 47783512658 ejecutó generación de modelos, render Cycles, sincronización de manifiestos y persistencia.

### Commerce Experience V14 — run 47886100273
- Sintaxis JS/PHP: PASS.
- Tests de comercio y assets: 10/10 PASS.
- Registro de aprobaciones y escaneo de claves privadas: PASS.
- Build ZIP de plugin: PASS.
- Publicación de GLBs aprobados: SKIPPED; el registro de activos aprobados está vacío por política.

## 3. Build integral de activos — run 47783512658

- 62 conceptos de producto de menú sincronizados.
- 29 modelos de serviceware/equipo generados y 29 renders Cycles producidos.
- 62 asignaciones de menú a 29 SKUs.
- Archivos fuente, GLB, escenas/renders y manifiestos persistidos en GitHub.
- El workflow finalizó correctamente.

La generación exitosa no prueba la fidelidad a cada receta, porción, empaque o utensilio real.

## 4. Límites de aceptación

No se ha completado:
- instalación en WordPress/WooCommerce staging real;
- conciliación de los 62 SKUs contra la tienda vigente;
- prueba sandbox o pedido real con pago;
- aprobación de textos, ingredientes, alérgenos, fotos y assets por Koffein;
- validación real de CMP, privacidad, CSP, CDN, caché y rendimiento;
- pruebas en dispositivos físicos y firma de aceptación.

## 5. Decisión

**PASS — integración y contratos automatizados del candidato 0.3.4.**  
**PENDIENTE — aceptación de negocio, staging, compra y producción.**

El siguiente límite de avance es el checklist de cliente, no agregar más módulos de software.


## ZIP instalable final

El paquete instalable extraído de GitHub Actions es `Koffein-Coffee-Experience-0.3.4.zip` (40,350,513 bytes), SHA-256 `dd9c4c109c950680d68341b0f08db2fae9b05084a2f84c1dac7028f29ba6095c`; integridad `unzip -t`: PASS.
