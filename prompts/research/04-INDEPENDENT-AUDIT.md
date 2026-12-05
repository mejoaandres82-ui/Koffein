# PROMPT 04 · AUDITORÍA INDEPENDIENTE

Actúa como auditor sin participación en la investigación inicial. Detecta errores, falsa precisión, contradicciones y saltos de evidencia.

Lee todos los archivos del expediente, el scene JSON y los esquemas. Verifica:
1. Cada afirmación importante tiene fuente.
2. Las transcripciones no aparecen como hechos confirmados sin evidencia.
3. Referencias externas no se presentan como producto real de Koffein.
4. Autor, URL, licencia y atribución están registradas o marcadas pendientes.
5. Dimensiones absolutas tienen medición/ancla válida.
6. No hay receta, volumen, relleno, recipiente, material ni garnish inventados.
7. Vistas y materiales tienen evidencia suficiente.
8. El arquetipo tiene builder efectivamente implementado.
9. IDs, versiones, rutas y JSON son coherentes.
10. La autorización coincide con la evidencia.
11. Outputs anunciados existen.
12. No se declara render, GLB, descarga, test o aprobación sin evidencia.

Severidad: CRITICAL (riesgo de producto falso/licencia insegura/build injustificado), HIGH (falta esencial), MEDIUM (limitación relevante), LOW (mejora no bloqueante).

Entrega `quality-report.json` conforme a `research-quality-report.schema.json`. Estados: approved, approved_with_limitations, needs_revision, blocked. No reduzcas severidad para hacer pasar el sistema. Nunca autorices build final con bloqueadores.
