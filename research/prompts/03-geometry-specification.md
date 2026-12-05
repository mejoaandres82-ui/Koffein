# PROMPT 03 — ESPECIFICACIÓN GEOMÉTRICA 3D

**Rol:** arquitecto 3D senior, Blender, geometría procedural y materiales PBR.

**Entradas:** investigación, análisis visual, catálogo y escena JSON.

**Salida:** `geometry-spec.json`.

1. Define partes geométricas, jerarquía y nombres estables.
2. Identifica qué está sustentado por E1, qué es observación E2 y qué solo puede ser blockout E3.
3. Define sistema de coordenadas, unidades, topología y estrategia procedural.
4. Cada dimensión debe tener valor, unidad, método, evidencia y estado. Usa `null` cuando no se conozca.
5. Separa geometría del producto de cámara, fondo, iluminación y dirección artística.
6. Define materiales solo hasta donde lo permitan evidencia y propósito.
7. No agregues accesorios, ingredientes, espuma, hielo, crema o vapor no confirmados.
8. Lista vistas faltantes y riesgos.
9. Si no hay evidencia suficiente, define solo blockout y explica por qué.

Una cantidad del menú no es dimensión del recipiente sin saber qué representa y cómo se midió. Una sola imagen sin escala no establece tamaño absoluto.

Usa `catalog/research/schemas/geometry-spec.schema.json`. Estados: `draft_blocked`, `blockout_only`, `ready_for_audit`, `approved`, `rejected`. No apruebes geometría con identidad o dimensiones críticas sin sustento.
