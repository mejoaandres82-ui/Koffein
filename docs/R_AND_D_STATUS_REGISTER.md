# Registro de I+D y ramas complementarias

## Integrado en el candidato consolidado
- V15: menú de 62 registros, sincronización de conceptos y serviceware.
- V14 commerce adapter: Store API, carrito y checkout experimental.
- Premium Experience Engine: Match, Pairing, Coffee Lab, favoritos y analytics consent-aware.
- Blender Agentic Workflow: 28 skills documentadas y reglas de routing en AGENTS.md.
- Micro-refinamientos 0.3.4: copy, CTA, disponibilidad, contraste y test de regresión.
- Flavor Intelligence: se conserva como research seed interna, separada del runtime comercial.
- Factory PHOTO2GEOMETRY de 29 SKUs: código, catálogo, geometría y workflow automático integrados en la línea V15.
- Se preservan además las fuentes de los prototipos OBSIDIAN y la taza de mármol oscuro como I+D auxiliar, sin convertirlos en vajilla aprobada del café.

## Prototipos OBSIDIAN y taza de mármol — I+D con build validado
- **PR #5 — dark marble mug / ARC:** GitHub Actions 47738140835, PASS; artefacto `obsidian-arc-3d-build`, 41,811,800 bytes, ID 16025018414.
- **PR #6 — OBSIDIAN reference cup:** GitHub Actions 47737692922, PASS; geometría del recipiente, mapas PBR, escena Blender editable y render Cycles generados; artefacto `obsidian-reference-cup-7`, 42,718,159 bytes, ID 16024608666.
- Las fuentes de estos dos tracks se preservan en `photo2geometry/models/dark_marble_mug/` y `photo2geometry/library/vessels/obsidian_reference_cup/`.
- Estos modelos son prototipos de vajilla/forma, no evidencia de que Koffein utilice esas piezas ni autorización para asociarlas a productos sin fotos, medidas y aprobación del negocio.

### OBSIDIAN Pass 4 — validación incompleta
- **PR #7:** generación de geometría y mapas PBR 4K completada.
- Workflow 47741326391 falló al descargar/verificar Blender 5.2.4; el upload step de los outputs sí terminó, pero no se completó el gate posterior de Blender/Cycles.
- Artefacto `obsidian-reference-cup-pass4-13`, 51,136,068 bytes, ID 16024994610.
- **Decisión:** conservarlo como salida preliminar; no describir Pass 4 como validación final completa ni promover sus outputs como aprobados.

## Fábrica automática de utensilios — integrada
- **PR #8:** workflow 47741703514, PASS; catálogo automático, tests, GLB y escenas/renders de Blender creados; artefacto `photo2geometry-utensil-catalog-10`, 17,880,564 bytes, ID 16027276540.
- El source factory y catálogo de 29 SKUs están en la rama de release como parte de la línea V15.
- Los SKUs y asignaciones siguen siendo propuestas de diseño; no prueban que Koffein posea o utilice exactamente esa vajilla.

## Flavor Intelligence — investigación, no runtime
La rama PR #17 aporta:
- baseline científico con límites de transferencia entre muestras y lotes;
- 13 registros iniciales de ingredientes;
- 8 relaciones tipadas;
- tres hipótesis iniciales de desarrollo y protocolo de validación sensorial.

**No incluye** las 300 entradas previstas, datos de GC-MS propios de Koffein, catas físicas, prueba de preferencia, coste de receta ni motor conectado al menú. Koffein Match sigue basado solo en la taxonomía explícita del catálogo.

## Food & Beverage Asset Intelligence — rama excluida del release
La rama PR #14 (`feat/koffein-food-beverage-asset-library-2026-12-06`) contiene una biblioteca curada de 24 candidatos publicados, registro de licencia/huella y pipeline replica-first para Blender.

El workflow push 47753868784 falló en `build-mikktspace-derivatives.mjs`:
- La validación Khronos de los modelos adquiridos pasó antes del paso de tangentes.
- Fallo reproducible: el derivado de `avocado-half` quedó sin tangentes en una primitiva con normal map.
- Los siguientes pasos de manifiesto, Blender y persistencia no se ejecutaron.

**Decisión:** mantener la rama independiente, no incluir sus candidatos en el catálogo público ni relajar la puerta MikkTSpace. La causa debe resolverse o el activo debe clasificarse como bloqueado sin tangentes antes de reintegrarla.

## Activos conceptuales V15 y serviceware
La ruta V15 está integrada y su build integral 47783512658 completó la generación y persistencia. Eso prueba la automatización, no fidelidad a los productos o vajilla reales. Mantener aprobación humana y etiquetas de concepto hasta recibir referencias de Koffein.

## Conexión de Blender
El repositorio documenta 28 skills y el MCP de Blender como toolchain previsto. Esto no demuestra que el Blender local de la estación de trabajo esté conectado o que el bridge MCP esté ejecutándose en este momento. La conexión y la inspección visual local necesitan verificación en esa máquina.
