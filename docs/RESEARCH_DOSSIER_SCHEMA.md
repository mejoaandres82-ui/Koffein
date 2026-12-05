# Contrato del expediente de investigación

| Archivo | Responsabilidad |
|---|---|
| research-report.md | Síntesis legible |
| research-report.json | Fuentes, transcripciones, hechos, incógnitas y estado |
| reference-manifest.json | Procedencia/licencia de búsquedas |
| reference-analysis.json | Observaciones de imágenes realmente inspeccionadas |
| geometry-spec.json | Geometría, escala y materiales documentados |
| production-instructions.json | Comandos permitidos, entradas y condiciones de parada |
| quality-report.json | Auditoría independiente y autorización |

Los esquemas están en `catalog/3d-scenes/*schema.json`. El validador comprueba identidad entre archivos, estado y coherencia del bloqueo de build final. Una búsqueda vacía se registra como advertencia, no como error estructural.
