# Koffein — estado consolidado de integraciones y activos

**Snapshot:** 2026-12-08  
**Release candidate integrado:** 0.3.5  
**Koffein code integration commit:** `0c9ab6ea7284f1b2e82f715c15b3ed848474b83f`  
**FloCafe code integration commit:** `f83600d3244093be98ec535ae7446c4582687e92`  
**Estado:** paquete técnico integrable y listo para instalación supervisada; no desplegado en el WordPress del cliente.

| Área | Estado | Límite vigente |
|---|---|---|
| GitHub / CI | PR #25 y PR #2 fusionadas | CI de ambas PR aprobado; CI integral de main #48137637043 aún en ejecución al corte |
| WordPress adapter | 0.3.5 en `main` | Paquete ZIP íntegro y verificado; falta instalación en el WordPress real |
| WooCommerce Store API | Implementada en el adaptador | Sin pedido/pago sandbox en la tienda del cliente |
| Menú | 62 registros / cuatro segmentos | Carta transcrita; falta conciliación final con Koffein |
| 3D de menú | 62 GLB + 62 posters | Conceptos sin aprobación comercial/visual |
| Serviceware | 29 GLB + 29 renders | Prototipos, no utensilios físicos aprobados |
| Mapa menú-serviceware | 62 asignaciones | Propuesta de dirección de arte, no vajilla real confirmada |
| Koffein Match | Integrado | Motor determinista por taxonomía; no química ni preferencia inferida |
| Smart Pairing | Integrado | Registro vacío; no hay relaciones comerciales publicadas |
| Coffee Lab | 27 fichas + 3 cafés de origen + 3 conceptos técnicos | Educación opcional; recetas/mediciones no confirmadas siguen marcadas |
| Favorites | Locales por dispositivo | Sin cuenta, loyalty ni sincronización |
| Analytics | Eventos locales / dataLayer con consentimiento | Sin colector persistente ni dashboard |
| Flavor Intelligence | Seed I+D incluida | 13 ingredientes y 8 hipótesis; no es runtime ni cata validada |
| Food/Beverage Replica Asset OS | Rama PR #14 separada | Fuera del release comercial actual |
| FloCafe Supply Bridge | Plugin 0.3.5 + endpoint v141 fusionados | Manual, staff-only, deshabilitado por defecto; instalador Windows NSIS construido; falta staging HTTPS y conciliación física |
| Inventario OS / recetas / compras / AP / cocina / delivery | No implementados por este bridge | El bridge no equivale a un módulo completo de inventario o procurement |
| NODALTRA Core | No conectado | Se extraerán módulos solo cuando existan contratos Core estables |

## Evidencia de validación

- FloCafe PR CI [47986272806](https://github.com/mejoaandres82-ui/FloCafe/actions/runs/47986272806): required-checks gate, lint/build, auditoría npm, core tests, Playwright, Electron y tooling Windows aprobados.
- Koffein Commerce [47986020026](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47986020026): contrato del bridge, sintaxis, seguridad de credenciales y paquete instalable aprobados.
- Koffein Premium [47986020146](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47986020146): validación y paquete aprobados.
- Koffein V15 [47986020057](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47986020057): contratos de menú, Coffee Lab, geometría y paquete de preview/fuentes aprobados.
- ZIP Koffein 0.3.5 extraído y verificado: 40,360,460 bytes; SHA-256 `90f2a862ff21eccc091281c03de236a456420c10201fad8678fc76dbb3b399d3`; 91 GLB incluidos.
- Instalador FloCafe Windows x64 [run 48137129251](https://github.com/mejoaandres82-ui/FloCafe/actions/runs/48137129251): PASS; EXE de 146,651,641 bytes; SHA-256 `1304ed7dd18b1d46b8016f2dc9d973c20ce3a12056317e87360a8ffab5bea412`; build sin firma digital.

## Requisitos reales para activar el bridge

1. Instalar FloCafe Windows v3.16.0 con la build que incluye API v141; respaldar la base antes del primer arranque/migración.
2. Instalar Koffein 0.3.5 en WordPress/WooCommerce HTTPS.
3. Ejecutar FloCafe con esquema v141 en la estación del restaurante y habilitar la Integration API.
4. Crear una API key dedicada con scope `supplies:write`.
5. Proveer una URL HTTPS estable y restringida que alcance FloCafe desde el servidor WordPress.
6. Registrar un insumo de prueba y conciliar recepción, replay, conflicto 409, devolución y retry.
7. Habilitar escrituras solo tras respaldo, conciliación y autorización del negocio.

## Qué no debe prometerse

- Sincronización automática de stock WooCommerce con materias primas.
- Proveedores, órdenes de compra, recetas, cuentas por pagar o procurement.
- Que un 2xx sustituye la conciliación física.
- Que los 62 productos, precios, alérgenos, modelos o vajilla estén aprobados por el negocio.
- Producción o SaaS multi-tenant por el mero hecho de que GitHub Actions esté verde.

Consulte `docs/FINAL_RELEASE_VALIDATION.md`, `docs/FLOCAFE_SUPPLY_BRIDGE.md` y `docs/CLIENT_ACCEPTANCE_CHECKLIST.md`.
