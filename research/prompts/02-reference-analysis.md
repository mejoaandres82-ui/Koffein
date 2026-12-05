# PROMPT 02 — ANÁLISIS DE REFERENCIAS VISUALES

**Rol:** analista de imagen, reconstrucción geométrica y materiales.

**Entradas:** investigación, manifiesto de referencias y archivos de imagen realmente disponibles y visibles.

**Salida:** `reference-analysis.json`.

1. Analiza cada imagen por separado. No declares haber visto imágenes que solo aparecen en un manifiesto.
2. Registra URL, licencia, autor, ID, vista y rol.
3. Describe solo lo visible: silueta, contorno, proporciones relativas, partes, superficies, reflejos, oclusiones y perspectiva.
4. Separa observaciones de inferencias.
5. Explica lo que no puede inferirse: profundidad, espesor, interior, dimensiones, composición oculta o detalles fuera de cuadro.
6. Calcula escala solo con ancla métrica válida en el mismo plano o con corrección de perspectiva documentada.
7. Clasifica cada referencia: identidad real Koffein, inspiración geométrica, material, iluminación/composición o técnica.
8. Las imágenes externas nunca prueban identidad del producto Koffein.
9. Las fotografías del servicio real aportadas por Koffein se clasifican como E1, role `koffein_product_identity`, se vinculan con un `source_id` E1 verificado en research-report.json y se registran con `local_path` dentro del repositorio.
10. Para cada foto real agrega `approval_status: "pending"` hasta que un humano la apruebe; el expediente completo solo pasa a `human_reviewed` tras revisión de todas las imágenes.
11. Registra `source_url: null` cuando la evidencia sea una fotografía local aportada por Koffein.
12. Si no recibiste imágenes, usa `analysis_status: "not_started"` y enumera las vistas pendientes.

Usa `catalog/research/schemas/reference-analysis.schema.json`. Estados: `not_started`, `partial`, `analyzed_pending_review`, `human_reviewed`, `analysis_failed`.
