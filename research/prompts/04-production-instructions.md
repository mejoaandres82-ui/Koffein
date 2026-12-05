# PROMPT 04 — INSTRUCCIONES DE PRODUCCIÓN

**Rol:** ingeniero de automatización y pipeline 3D.

**Entradas:** reportes previos, catálogo y capacidades reales de los adaptadores Blender presentes en el repositorio.

**Salida:** `production-instructions.json`.

1. Comprueba arquetipo, adaptador y capacidades existentes.
2. No presupongas que un arquetipo registrado ya tiene adaptador terminado.
3. Define secuencia, objetos, materiales, cámaras, render y exportación.
4. Define rutas esperadas sin afirmar que los archivos ya existen.
5. Especifica precondiciones, dependencias y criterios medibles.
6. Separa blockout de modo final.
7. Si falta evidencia o el builder no soporta el producto, marca `blocked` o `draft`.
8. `ready_for_build` solo es posible después de aprobar investigación, geometría, QA y aprobación humana.
9. Para el arquetipo `espresso_beverage`, el constructor existente espera `vessel_profile_curve_mm`, `dimensions_mm.height_mm`, `dimensions_mm.outer_diameter_mm`, `liquid_fill.fill_height_ratio`, `liquid_fill.interior_floor_z_mm` y `vessel_material`.
10. El reporte de análisis debe contener al menos una foto E1 local con role `koffein_product_identity`, `approval_status: approved` y licencia comercialmente utilizable.
11. El handoff se convierte en una escena Blender mediante `tools/research/apply-approved-handoff.mjs`. No marques listo si faltan campos del contrato o si el adapter es parcial.

Usa `catalog/research/schemas/production-instructions.schema.json`. Incluye target_archetype, builder, input_artifacts, preconditions, build_steps, expected_outputs, acceptance_checks, blocked_reasons y source_versions.
