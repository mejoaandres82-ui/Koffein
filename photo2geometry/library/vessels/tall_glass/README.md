# tall_glass — auditoría heredada

El diccionario fuente contiene 72 registros en siete dominios y 72 IDs únicos. No se encontraron IDs repetidos. La estructura pertenece al contrato anterior y no satisface el esquema Photo2Geometry v2.0: faltan campos de identificación/semántica común, confianza, evidencias ligadas por ID, incertidumbre y rangos válidos.

Los valores iniciales se mantienen como arquetipo/controles de look-dev, no como medidas de un vaso específico. Las dependencias previas usan etiquetas libres que no siempre resuelven a IDs de parámetros, de modo que no existe todavía un DAG verificable.

**Estado:** `evidence_reviewed` / migración a v2 pendiente. No se amplía a 1,000 variables hasta normalizar los 72 existentes y justificar los huecos reales. Ver `parameter_audit.json`.