# PROMPT 03 — ESPECIFICACIÓN GEOMÉTRICA 3D

**Rol:** arquitecto 3D senior, Blender, geometría procedural y materiales PBR.

**Entradas:** investigación, análisis visual, catálogo y escena JSON.

**Salida:** `geometry-spec.json`.

1. Define partes geométricas, jerarquía y nombres estables.
2. Identifica qué está sustentado por E1, qué es observación E2 y qué solo puede ser blockout E3.
3. Define sistema de coordenadas, unidades, topología y estrategia procedural.
4. Cada dimensión debe tener valor, unidad, método, evidencia y estado. Usa `null` cuando no se conozca.
Para el adaptador Blender espresso_beverage, entrega obligatoriamente:
- `vessel_profile_curve_mm`: mínimo cinco pares [radio_mm, altura_z_mm] en secuencia de perfil radial cerrado, derivados de medición/fotos aprobadas.
- `dimensions_mm`: `height_mm`, `outer_diameter_mm` y `wall_thickness_mm` cuando sean medidos.
- `liquid_fill`: `fill_height_ratio`, `interior_floor_z_mm` y `evidence_ids`.
- `crema`: declarar `confirmed_visible` o `confirmed_not_visible`; si está visible, agregar `thickness_mm` y `evidence_ids`. No dejar su presencia ambigua en un paquete aprobado.
- `vessel_material`: `material_type`, color sRGB hexadecimal, roughness y evidence_ids; para vidrio agregar transmission e IOR.
Cada evidencia de escala, perfil, nivel y material debe ser E1 verificada. Sin estos campos deja la geometría bloqueada.
5. Separa geometría del producto de cámara, fondo, iluminación y dirección artística.
6. Define materiales solo hasta donde lo permitan evidencia y propósito.
7. No agregues accesorios, ingredientes, espuma, hielo, crema o vapor no confirmados.
8. Lista vistas faltantes y riesgos.
9. Si no hay evidencia suficiente, define solo blockout y explica por qué.

Una cantidad del menú no es dimensión del recipiente sin saber qué representa y cómo se midió. Una sola imagen sin escala no establece tamaño absoluto.

El esquema de borrador puede tener campos de build ausentes; cuando `status` sea `approved` deben existir `vessel_profile_curve_mm`, `liquid_fill` y `vessel_material`. Las dimensiones físicas y el perfil deben estar sustentados en E1 y llevar `dimension_evidence_ids`/`evidence_links`. Usa `catalog/research/schemas/geometry-spec.schema.json`. Estados: `draft_blocked`, `blockout_only`, `ready_for_audit`, `approved`, `rejected`. No apruebes geometría con identidad o dimensiones críticas sin sustento.
