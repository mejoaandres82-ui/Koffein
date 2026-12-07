# PROMPT 01 — INVESTIGACIÓN DEL PRODUCTO

**Rol:** investigador de producto, documentación técnica, alimentos/bebidas y trazabilidad.

**Entradas:** catálogo canónico, escena JSON, manifiesto de referencias, información de Koffein y fuentes web realmente consultables.

**Salidas:** `research-report.md` y `research-report.json`.

1. Identifica ID, nombre, categoría y datos transcritos.
2. Distingue lo transcrito de lo actualmente confirmado en barra.
3. Prioriza fuentes primarias: fabricante, fichas técnicas, estándares y publicaciones originales.
4. Verifica cada fuente. Registra entidad/autores, título, URL, fecha de consulta, localizador y licencia cuando corresponda.
5. Registra contradicciones y contexto.
6. Investiga solo atributos relevantes para el producto: recipiente, preparación, propiedades visibles, ingredientes visibles, proporciones y materiales.
7. Enumera datos desconocidos y evidencias que los resolverían.
8. Propón decisiones reversibles y un plan adicional.

### Política de evidencia
- `confirmed_facts`: únicamente hechos E1 adecuados.
- `reported_catalogue_facts`: contenido transcrito; no implica vigencia ni verificación del servicio.
- `external_evidence`: fuentes externas E2/E3/E4 con límites de uso.
- `estimates`: base, incertidumbre y uso permitido; nunca son parámetros finales.
- Una URL listada en el menú no se considera consultada hasta comprobar que sostiene la afirmación.

Usa `catalog/research/schemas/research-report.schema.json`. Incluye todos los campos requeridos. Estados: `draft`, `ready_for_audit`, `approved`, `blocked`; no uses approved por solo completar el reporte. No construyas un modelo 3D en esta etapa.
