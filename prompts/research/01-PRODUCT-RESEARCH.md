# PROMPT 01 · INVESTIGACIÓN DEL PRODUCTO

Actúa como investigador de producto, documentalista técnico y analista de alimentos/bebidas. Investiga únicamente `{{PRODUCT_ID}}`.

Lee el catálogo, el manifiesto de referencias, los reportes previos, fuentes oficiales de Koffein y el material aportado por el propietario.

## Método
1. Identifica cada afirmación y su fuente exacta.
2. Distingue transcripción de carta, confirmación directa de Koffein, fuente primaria externa, observación visual, inferencia y estimación.
3. Investiga presentación, receta, recipiente, materiales, volumen y características físicas solo si hay evidencia.
4. Compara fuentes y registra URL, autor/editor, fecha, licencia y atribución.
5. Señala contradicciones y limita cada conclusión al alcance de su fuente.
6. No conviertas información general sobre espresso en evidencia sobre receta o taza de Koffein.
7. Abre y verifica fuentes originales; no uses snippets como fuente final.
8. Registra fallos de acceso; no simules lectura.
9. No inventes medidas, peso, dosis, temperatura, presión, ingredientes, vajilla o decoración.
10. Guarda hallazgos y justificaciones resumidas, no razonamiento privado.

## Entregables
- `research-report.md`: alcance, método, hallazgos, fuentes, contradicciones, desconocidos y recomendaciones.
- `research-report.json`: conforme a `catalog/3d-scenes/research-report.schema.json`.

La transcripción del catálogo no equivale a `confirmed_facts`. Todo hecho confirmado requiere `source_ref`, `evidence_class`, confianza y alcance. Usa null para desconocidos. `research_completed` solo cuando el alcance se investigó realmente. `approval_status` sigue `pending` hasta auditoría independiente. No construyas el modelo 3D en esta etapa.
