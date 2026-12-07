# Registro de I+D y ramas complementarias

## Integrado en el candidato consolidado
- V15: menú de 62 registros, sincronización de conceptos y serviceware.
- V14 commerce adapter: Store API, carrito y checkout experimental.
- Premium Experience Engine: Match, Pairing, Coffee Lab, favoritos y analytics consent-aware.
- Blender Agentic Workflow: 28 skills documentadas y reglas de routing en AGENTS.md.
- Micro-refinamientos 0.3.4: copy, CTA, disponibilidad, contraste y test de regresión.
- Flavor Intelligence: se conserva como research seed interna, separada del runtime comercial.

## Flavor Intelligence — investigación, no runtime
La rama PR #17 aporta:
- baseline científico con límites de transferencia entre muestras y lotes;
- 13 registros iniciales de ingredientes;
- 8 relaciones tipadas;
- tres hipótesis iniciales de desarrollo y protocolo de validación sensorial.

**No incluye** las 300 entradas previstas, datos de GC-MS propios de Koffein, catas físicas, prueba de preferencia, coste de receta ni motor conectado al menú. Koffein Match sigue basado solo en la taxonomía explícita del catálogo.

## Food & Beverage Asset Intelligence — rama excluida del release
La rama PR #14 (feat/koffein-food-beverage-asset-library-2026-12-06) contiene una biblioteca curada de 24 candidatos publicados, registro de licencia/huella y pipeline replica-first para Blender.

El workflow push 47753868784 falló en build-mikktspace-derivatives.mjs:
- La validación Khronos de los modelos adquiridos pasó antes del paso de tangentes.
- Fallo reproducible: el derivado de avocado-half quedó sin tangentes en una primitiva con normal map.
- Los siguientes pasos de manifiesto, Blender y persistencia no se ejecutaron.

**Decisión:** mantener la rama independiente, no incluir sus candidatos en el catálogo público ni relajar la puerta MikkTSpace. La causa debe resolverse o el activo debe clasificarse como bloqueado sin tangentes antes de reintegrarla.

## Activos conceptuales V15 y serviceware
La ruta V15 está integrada y su build integral 47783512658 completó la generación y persistencia. Eso prueba la automatización, no fidelidad a los productos o vajilla reales. Mantener aprobación humana y etiquetas de concepto hasta recibir referencias de Koffein.

## Conexión de Blender
El repositorio documenta 28 skills y el MCP de Blender como toolchain previsto. Esto no demuestra que el Blender local de la estación de trabajo esté conectado o que el bridge MCP esté ejecutándose en este momento. La conexión y la inspección visual local necesitan verificación en esa máquina.
