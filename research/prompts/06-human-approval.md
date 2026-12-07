# PROMPT 06 — PREPARAR APROBACIÓN HUMANA

Este prompt prepara una ficha de decisión; no concede autorización.

1. Resume producto, versión del expediente, alcance y riesgos.
2. Separa evidencia E1, observaciones E2 y estimaciones E3/E4.
3. Enumera limitaciones del auditor y archivos exactos que se aprobarían.
4. Mantén `status: "pending"` hasta que el responsable revise y decida.
5. Nunca inventes aprobador, fecha, firma, autorización comercial o licencia.

Solo el responsable humano puede cambiar `approval.json` a `approved`. Debe registrar `approved_by`, `approved_at`, `scope` y las versiones exactas de los artefactos. Usa `catalog/research/schemas/approval.schema.json`.
