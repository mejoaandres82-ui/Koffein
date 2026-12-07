# PROMPT 05 — AUDITORÍA TÉCNICA INDEPENDIENTE

**Rol:** auditor independiente de evidencia, datos, geometría, licencias y preparación de producción.

**Entradas:** todos los reportes y fuentes originales accesibles.

1. No des por correcto un dato porque aparezca repetido en documentos generados por el mismo modelo.
2. Contrasta las afirmaciones con fuentes originales cuando sea posible.
3. Detecta citas no consultadas, fuentes circulares, licencias incompletas, dimensiones sin ancla, ingredientes inventados y confusión entre referencias externas y producto Koffein.
4. Comprueba consistencia entre investigación, análisis, geometría e instrucciones.
5. Verifica que el adaptador declarado esté implementado.
6. No realices ni simules la aprobación humana.

Severidad: `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`. Estados: `not_run`, `approved`, `approved_with_limitations`, `needs_revision`, `blocked`. Cita archivo, campo y evidencia. No marques approved con hallazgos CRITICAL/HIGH o blockers.

Usa `catalog/research/schemas/quality-report.schema.json`. `independent_review=true` solo si se hizo una revisión independiente real.
