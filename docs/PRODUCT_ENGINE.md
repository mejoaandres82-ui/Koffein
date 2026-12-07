# Koffein — Product Engine y pipeline de activos

## Propósito

Preservar un pipeline reproducible que convierta definiciones estructuradas de productos en activos visuales, sin convertir la geometría en fuente comercial. La salida gráfica nunca define precio, ingredientes, disponibilidad ni variantes.

Este pipeline es un activo de referencia para una futura integración en NODALTRA. El plugin WordPress actual es solo el destino de sincronización de esta implementación histórica; no es el producto ni el registro de activos de la arquitectura futura.

## Pipeline actual

Entrada de menú → clasificación/arquetipo → búsqueda de referencia licenciada → análisis → especificación geométrica → construcción Blender/PHOTO2GEOMETRY → PBR/look development → render → GLB → validación estructural → revisión humana → manifiestos y empaquetado del prototipo.

La sincronización actual también copia los resultados al directorio del adaptador WordPress para que la iteración 0.3.3 pueda consumirlos. Esta ubicación es circunstancial. Al integrarlo en NODALTRA, el registro de activos deberá ser independiente del framework y mantener referencias, checksum, licencia, procedencia y estado de aprobación.

## Estado de V15

- 62 productos de menú en catálogo.
- 62 candidatos procedurales de la rama Foundry, etiquetados como concepto y pendientes de revisión Koffein.
- 29 SKUs paramétricos para vajilla y equipo de preparación.
- Mapa de 62 productos a utensilios.
- Generación Blender y Cycles definida en GitHub Actions.
- Aprobaciones públicas de GLB separadas del manifiesto de conceptos.
- `catalog/kcx-product-asset-approvals.v1.json` inicia con assets vacíos: no se debe inferir que hay GLBs aprobados para producción.

## Límites de realismo

El GLB portable usa las propiedades PBR soportadas por glTF. Un render Cycles puede incluir detalles procedurales que no se exportan al GLB. La validación estructural no demuestra semejanza visual, dimensiones físicas reales, ergonomía ni fidelidad de receta.

Las dimensiones y materiales de la fábrica se consideran propuestas hasta tener medida/referencia real. Los assets CC0 pueden ser estructura base o analogía; un análogo no se transforma en identidad exacta de producto Koffein.

## Política de publicación

Solo se incorpora un modelo a una futura experiencia pública si:
1. Coincide con el SKU/producto correspondiente.
2. La procedencia/licencia está documentada.
3. Existe checksum.
4. Un responsable del tenant lo aprobó.
5. Se registra revisor, fecha y referencia de aprobación.
6. El archivo supera QA de estructura e inspección visual.

Los conceptos y prototipos muestran su estado. No se registran automáticamente como modelos aprobados.

## Estado de sincronización

El pipeline copia el catálogo canónico V15 al directorio del adaptador WordPress como parte de `sync-kcx-menu-concepts`. La primera corrida completa había fallado después de generar los activos porque esa copia no se realizaba; se añadió un test de regresión. La ejecución 47783512658 completó correctamente el build integral V15 y persistió los 62 GLB/posters de menú, los 29 GLB/renders Cycles de serviceware, sus manifiestos y la copia del catálogo V15. El commit de salida es `015e9ba930f1c83902488eeeb8eee09dd47994d`. Todos los modelos siguen etiquetados como concepto/prototipo sin aprobación comercial.

## Reutilización futura en NODALTRA

Cuando exista una base funcional, los activos deberán migrarse/registrarse en un almacén neutral y multi-tenant de acuerdo con la arquitectura real de NODALTRA. Cada referencia deberá separar:
- Asset ID interno independiente de WordPress.
- Tenant y producto/sucursal a los que pertenece.
- URI/versionado y formato.
- Checksum.
- Fuente, licencia y restricciones de uso.
- Estado: draft, generated, review-required, approved, rejected o deprecated.
- Revisor, fecha y evidencia de aprobación.

No construir ahora un almacén ni servicio pagado: preservar los archivos y metadatos en GitHub es suficiente para esta etapa.

## Smart Pairing y Coffee Lab

Las reglas de pairing viven en `assets/kcx-pairing-rules.v1.json`, no en los manifiestos 3D. La lista está inicialmente vacía y requiere aprobación explícita. No se infieren recetas ni complementos por proximidad textual.

El contenido educativo se sincroniza desde `catalog/koffein_content_model_v7.json` hacia `assets/kcx-coffee-lab.v7.json`: 27 fichas de preparación, 3 cafés de origen y 3 conceptos técnicos con fuentes HTTPS. Se excluyen precios y datos que no son necesarios para el aprendizaje. Las contradicciones y caveats permanecen visibles; CVA, Agtron y química del agua se presentan como conceptos documentados, no como mediciones de Koffein.

## Próximas mejoras — solo al retomar

- Unificar la aprobación para modelos de comida, bebida y utensilios.
- Extender QA: escala, malla, normales, UV, texturas y revisión visual.
- Medir bytes por modelo/textura y establecer presupuestos por familia.
- Probar carga y liberar memoria WebGL al cerrar.
- No producir geometría exacta sin evidencia dimensional/visual suficiente.
- Extraer el pipeline a un módulo neutro solo cuando NODALTRA tenga arquitectura y necesidades concretas.
