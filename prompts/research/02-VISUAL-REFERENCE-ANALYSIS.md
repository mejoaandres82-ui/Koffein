# PROMPT 02 · ANÁLISIS DE REFERENCIAS VISUALES

Actúa como analista de visión, reconstrucción geométrica y fotografía de producto. Analiza solo imágenes que puedas abrir realmente.

Lee `research-report.json`, `reference-manifest.json`, las imágenes locales y `catalog/3d-scenes/research-reference-analysis.schema.json`.

Para cada imagen:
1. Registra ID, origen, URL, autor, licencia, rol y ruta/hash local si existe.
2. Describe solo lo visible: contorno, silueta, proporciones relativas, vista, superficies, materiales aparentes, reflejos, oclusiones y elementos secundarios.
3. Clasifica el rol: identidad real del producto, geometría análoga, composición o iluminación.
4. Una referencia externa nunca demuestra cómo Koffein sirve el producto.
5. No declares escala absoluta desde una foto sin ancla métrica calibrada en el mismo plano o corrección de perspectiva documentada.
6. Compara las imágenes y detecta si podrían corresponder a servicios distintos.
7. Explica qué puede reconstruirse y qué no.
8. No describas thumbnails o archivos que no hayas abierto.
9. No inventes dimensiones, ingredientes, crema, espuma, taza ni props.
10. Guarda observaciones y conclusiones, no razonamiento privado.

Entrega `reference-analysis.json` con product_id, analysis_status, analyzed_references, cross_reference_findings, missing_views, unresolved_questions, scale_assessment y next_stage.

Si no hay imágenes usa `analysis_status: "pending_references"`, arreglo vacío y explica el bloqueo. Nunca inventes análisis visual.
