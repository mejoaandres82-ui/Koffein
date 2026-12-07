# Koffein — auditoría del repositorio

**Auditoría:** 2026-12-07  
**Repositorio:** mejoaandres82-ui/Koffein  
**Rama auditada para integración:** feat/koffein-premium-experience-engine-2026-12-07

## Hallazgo central

main (snapshot SHA 1ca53f75b0605a3ae1cb6392a08d657a159c64f1) contiene documentación, catálogo, archivos históricos y prototipos; no es la base ejecutable más completa. La rama V15 ya integra 73 commits posteriores a V14 y contiene el plugin WordPress, herramientas de sincronización, contratos del menú y la fábrica PHOTO2GEOMETRY.

Se creó una rama nueva desde V15 para evitar sobrescribir las investigaciones paralelas.

## Inventario relevante

| Área | Evidencia | Diagnóstico |
|---|---|---|
| Catálogo | catalog/koffein-digital-menu.v15.json | 62 productos; 37 bebidas, 14 alimentos, 6 cafés en grano, 5 extras |
| Integridad del menú | tests/kcx-menu-v15.test.mjs | Conflictos y campos ilegibles preservados |
| WooCommerce | wordpress-plugin/koffein-coffee-experience | Plugin 0.3.0 base; evolucionado a 0.3.1 en esta rama |
| Menú | assets/koffein-experience.js | Filtros, búsqueda, detalles, cart drawer y handoff |
| Recomendaciones | kcx-recommendation-engine.js | Nueva lógica basada en taxonomía explícita |
| Analytics | kcx-neuro-analytics.js | Eventos locales; dataLayer sujeto a consentimiento |
| Modelos menú | catalog/kcx-menu-concept-source.v1.json | 62 conceptos con revisión pendiente |
| Activos aprobados | catalog/kcx-product-asset-approvals.v1.json | Registro de aprobaciones inicialmente vacío |
| Serviceware | photo2geometry/factory/catalog/utensils.v1.json | 29 SKUs y mapa para 62 productos |
| Blender | photo2geometry/factory/render_batch_blender.py | Pipeline de escenas y Cycles |
| QA | GitHub Actions y tests | Validación de contratos/sintaxis; no prueba visual ni transacción real |

## Ramas divergentes

- feat/koffein-menu-digital-v15-3d-serviceware: base de este trabajo.
- feat/automatic-utensil-factory-2026-12-07: expansión profunda de la fábrica, geometría y materiales; rama divergente de V15. Reutilizar piezas concretas, no fusionar todo automáticamente.
- feat/koffein-food-beverage-asset-library-2026-12-06: adquisición de candidatos y requisitos; divergente. Gate estructural exitoso, pero hubo un fallo al generar derivadas MikkTSpace.
- feat/neuro-motion-commerce-v13: demo commerce separado del plugin WooCommerce.
- main: documentación/prototipos, dos commits por delante del punto de divergencia de V15 según la comparación consultada; no usarlo como sustituto del código de integración.

## Estado de los activos V15

La corrida de build 47751745023 generó 62 GLB conceptuales y 29 modelos de utensilios, pero falló antes de persistirlos porque el catálogo fuente no se copiaba a wordpress-plugin/koffein-coffee-experience/assets/koffein-digital-menu.v15.json. La causa fue confirmada en el log de GitHub Actions. Se corrigió tools/sync-kcx-menu-concepts.mjs para escribir también esa copia y se añadió un test de regresión. Una nueva corrida completa se inició desde esta rama; su resultado debe verificarse antes de dar los activos por persistidos.

## Riesgos y deuda

1. No hay evidencia de instalación en WordPress staging.
2. No se ha completado un pedido con pago real o sandbox del proveedor.
3. Ningún modelo se considera comercialmente aprobado solo por tener un GLB válido.
4. El catálogo contiene precios/ingredientes transcritos; WooCommerce define compra y precio vigente.
5. No se ha probado en dispositivos móviles reales ni con medición de Core Web Vitals.
6. No hay persistencia de analítica ni panel comercial.
7. Pairing, Loyalty, Membership, CRM, Inventory y multi-tenant permanecen pendientes.

## Evidencia CI

- Premium Engine Validation 47780045343: 18 tests aprobados, sintaxis JS/PHP correcta y ZIP 0.3.1 empaquetado.
- V15 Build 47780276364: nueva corrida completa iniciada después de corregir la sincronización del catálogo; resultado pendiente en este snapshot.
