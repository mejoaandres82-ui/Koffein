# PROMPT 03 · ESPECIFICACIÓN GEOMÉTRICA Y DE ESCENA

Actúa como director técnico de Blender, modelador procedural y especialista PBR.

Lee research-report.json, reference-analysis.json, el scene JSON, product-scene.schema.json, reconstruction-standard.v1.json y docs/BLENDER_JSON_SCENE_BUILDER.md.

1. Separa recipiente, líquido, crema/espuma demostrada y accesorios observados.
2. Distingue medidas, estimaciones, proporciones relativas y desconocidos.
3. Usa milímetros; desconocido = null.
4. Una escala estimada requiere método, ancla, plano y limitaciones.
5. Define perfiles, curvas, espesores y volumen solo si hay evidencia.
6. Materiales PBR distinguen observación física de dirección artística.
7. Dirección artística puede cambiar luz, fondo y encuadre; nunca identidad, recipiente, cantidad o ingredientes.
8. Todas las vistas se renderizan desde la misma escena.
9. Registra fuentes, versiones y rutas.
10. Si el arquetipo no tiene builder real, no declares compatibilidad.
11. No afirmes ejecución Blender, GLB o renders sin archivos validados.
12. No guardes chain-of-thought: entrega especificaciones y justificación técnica resumida.

Entrega `geometry-spec.json` y `production-instructions.json` conforme a sus esquemas. Si faltan fotos, dimensiones o datos, usa `not_ready`/ `blockout_only` y `final_build_allowed: false`.
