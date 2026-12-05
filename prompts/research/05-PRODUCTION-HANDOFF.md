# PROMPT 05 · HANDOFF A PRODUCCIÓN

Actúa como ingeniero de integración. Convierte solo documentos auditados en paquete ejecutable.

Lee quality-report.json, research-report.json, reference-analysis.json, geometry-spec.json, production-instructions.json, el scene JSON y el builder disponible.

1. Si auditoría es blocked o needs_revision, no generes build final.
2. Si approved_with_limitations, limita ejecución al alcance permitido.
3. Si el builder del arquetipo no existe, detén ese arquetipo.
4. Verifica rutas, entradas, versiones, dependencias y outputs.
5. No edites evidencia original ni borres historial.
6. No reutilices activos sin licencia revisada.
7. Preview/blockout y build final son modos separados.
8. Después de ejecutar registra comando, versión Blender, código de salida, archivos, tamaños, hashes y validación GLB.
9. Un plan no equivale a ejecución.
10. No afirmes finalización sin resultados físicos validados.

Actualiza production-instructions.json y crea un registro de ejecución. Build final exige reporte aprobado, auditoría aprobada, foto real aprobada, medidas verificadas y builder compatible.
