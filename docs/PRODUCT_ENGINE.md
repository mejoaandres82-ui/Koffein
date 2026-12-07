# Koffein — Product Engine y pipeline de activos

## Propósito

Convertir definiciones de producto estructuradas en activos visuales reproducibles, sin convertir la geometría en fuente comercial. La salida gráfica nunca define precio, ingredientes, disponibilidad ni variantes.

## Pipeline de activos

Entrada de menú → clasificación/arquetipo → búsqueda de referencia licenciada → análisis → especificación geométrica → construcción Blender/PHOTO2GEOMETRY → PBR/look development → render → GLB → validación estructural → revisión humana → sincronización al plugin.

## Estado de V15

- 62 productos de menú en catálogo.
- 62 candidatos procedurales de la rama Foundry, etiquetados como concepto y pendientes de revisión Koffein.
- 29 SKUs paramétricos para vajilla y equipo de preparación.
- Mapa de 62 productos a utensilios.
- Generación Blender y Cycles definida en GitHub Actions.
- Aprobaciones públicas de GLB separadas del manifiesto de conceptos.
- catalog/kcx-product-asset-approvals.v1.json inicia con assets vacíos: no se debe inferir que hay GLBs aprobados para producción.

## Límites de realismo

El GLB portable usa las propiedades PBR soportadas por glTF. Un render Cycles puede incluir detalles procedurales que no se exportan al GLB. La validación estructural no demuestra semejanza visual, dimensiones físicas reales, ergonomía ni fidelidad de receta.

Las dimensiones y materiales de la fábrica se consideran propuestas hasta tener medida/referencia real. Los assets CC0 pueden ser estructura base o analogía; un análogo no se transforma en identidad exacta de producto Koffein.

## Política de publicación

Solo se incorpora un modelo al manifest público si:
1. Coincide con el SKU/producto correspondiente.
2. La procedencia/licencia está documentada.
3. Existe checksum.
4. Un responsable de Koffein lo aprobó.
5. Se registra revisor, fecha y referencia de aprobación.
6. El archivo supera QA de estructura e inspección visual.

Los conceptos y prototipos cargan bajo demanda y muestran su estado. No se registran automáticamente como modelos públicos aprobados.

## Estado de sincronización

El pipeline ahora copia el catálogo canónico V15 al directorio del plugin como parte de sync-kcx-menu-concepts. La primera corrida completa había fallado después de generar los activos porque esa copia no se realizaba; se añadió un test de regresión. La ejecución 47783512658 completó correctamente el build integral V15 y persistió los 62 GLB/posters de menú, los 29 GLB/renders Cycles de serviceware, sus manifiestos y la copia del catálogo V15. El commit de salida es 015e9ba930f1c83902488eeeb8eee09dd47994d. Todos los modelos siguen etiquetados como concepto/prototipo sin aprobación comercial.

## Smart Pairing (contrato comercial aparte de los assets)

Las relaciones de pairing viven en `assets/kcx-pairing-rules.v1.json`, no en los manifiestos 3D. La lista está inicialmente vacía y requiere una aprobación de Koffein por regla. No se infieren recetas ni complementos por proximidad textual. El motor solo usa relaciones explícitas y estado vivo de WooCommerce para compra/precio; nunca actualiza precio ni crea bundles/descuentos.

## Coffee Lab como capa editorial

El contenido educativo se sincroniza desde `catalog/koffein_content_model_v7.json` hacia `assets/kcx-coffee-lab.v7.json`. La transformación publica 27 fichas de preparación, 3 cafés de origen y 3 conceptos técnicos con fuentes HTTPS. Se excluyen precios, ingredientes y datos no necesarios para el aprendizaje. Las contradicciones y caveats de los lotes permanecen visibles; Dinastía Altamirano no promueve su perfil sensorial mientras exista discrepancia de identidad.

CVA, Agtron y química del agua se presentan como conceptos documentados, no como prácticas o mediciones de Koffein. La biblioteca no enlaza a checkout ni ordena productos por afinidad educativa.

## Próximas mejoras

- Unificar la aprobación para modelos de comida, bebida y utensilios.
- Extender QA más allá del validador GLB: escala, malla, normales, UV, texturas y revisión visual.
- Medir bytes por modelo y textura; establecer un presupuesto por familia.
- Hacer pruebas de carga y liberar memoria WebGL al cerrar.
- No producir geometría exacta sin evidencia dimensional/visual suficiente.
