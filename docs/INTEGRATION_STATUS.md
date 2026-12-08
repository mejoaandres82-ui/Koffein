# Koffein — estado consolidado de integraciones y activos

**Snapshot:** 2026-12-07  
**Release candidate:** 0.3.5  
**Rama de consolidación:** release/koffein-commercial-pilot-2026-12-07  
**Estado:** candidato técnico para piloto supervisado; no producción.

| Área | Estado | Límite vigente |
|---|---|---|
| GitHub / CI | Integrado | El CI prueba contratos; no sustituye QA en el sitio real |
| WordPress adapter | 0.3.5 | Menú WooCommerce + FloCafe Supply Bridge manual; staging real aún no validado |
| WooCommerce Store API | Implementada en el adaptador | Sin prueba de pedido/pago en la tienda de Koffein |
| Menú | 62 registros / cuatro segmentos | Carta transcrita, no conciliada en su totalidad |
| 3D de menú | 62 GLB + 62 posters | Conceptos sin aprobación comercial/visual |
| Serviceware | 29 GLB + 29 renders | Prototipos, no utensilios físicos aprobados |
| Mapa menú-serviceware | 62 asignaciones | Propuesta de dirección de arte, no vajilla real confirmada |
| Koffein Match | Integrado | Motor determinista por taxonomía; no química ni preferencia inferida |
| Smart Pairing | Integrado | Registro vacío; no hay relaciones comerciales publicadas |
| Coffee Lab | 27 fichas + 3 cafés de origen + 3 conceptos técnicos | Educación opcional; recetas/mediciones no confirmadas siguen marcadas |
| Favorites | Locales por dispositivo | Sin cuenta, loyalty ni sincronización |
| Analytics | Eventos locales / dataLayer con consentimiento | Sin colector persistente ni dashboard |
| Flavor Intelligence | Seed I+D incluida | 13 ingredientes y 8 hipótesis; no es runtime ni cata validada |
| Food/Beverage Replica Asset OS | Rama PR #14 separada | CI falla en derivado MikkTSpace de avocado-half; excluida del release |
| FloCafe Supply Bridge | Implementado en el plugin, deshabilitado por defecto | Outbox local, idempotencia estable y POST server-to-server; falta staging HTTPS y conciliación física |
| Inventario OS / recetas / compras / AP / cocina / delivery | No implementados como sistema operativo | El bridge no equivale a un módulo completo de inventario o procurement |
| NODALTRA Core | No conectado | Se extraerán módulos solo cuando existan contratos Core estables |

## Evidencia de validación automatizada

- Premium Experience Engine 47886100297: 56/56 PASS; sintaxis JS/PHP; ZIP 0.3.4 íntegro.
- V15 Menu + 3D Serviceware 47886100224: 40/40 PASS; validación de menú, Coffee Lab, serviceware y paquete de vista previa.
- Commerce V14 47886100273: 10/10 PASS; revisión de asset approvals y búsqueda de claves privadas.
- Build integral V15 47783512658: generación Blender/Cycles, sincronización de 62 conceptos, 29 utensilios y 29 renders, manifiestos y persistencia completados.

El ZIP 0.3.4 reportado por CI fue de 38,272,452 bytes (GitHub artifact wrapper). SHA-256:
16b184b231d245795bd16034f4eef1d6a8853d1ce21d9266037176c248bc80f7.

## Qué falta antes de producción

1. WordPress/WooCommerce staging HTTPS.
2. Conciliación de producto/SKU/variaciones/precios/stock para los 62 registros.
3. Revisión de ingredientes, alérgenos, fotos, modelos, vajilla y copy por Koffein.
4. Pruebas de carrito, checkout, pago sandbox y confirmación de pedido.
5. CMP, aviso de privacidad, CSP, CDN/caché y política de cookies verificados.
6. Pruebas móviles reales, accesibilidad, rendimiento y rollback.
7. Aceptación escrita y autorización de publicación.

Consulte docs/FINAL_RELEASE_VALIDATION.md y docs/CLIENT_ACCEPTANCE_CHECKLIST.md.

ZIP instalable extraído: `Koffein-Coffee-Experience-0.3.4.zip`, 40,350,513 bytes, SHA-256 `dd9c4c109c950680d68341b0f08db2fae9b05084a2f84c1dac7028f29ba6095c`.
