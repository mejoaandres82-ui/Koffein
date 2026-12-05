# KOFFEIN — Editorial 3D Research & Optimization

**Versión:** 1.0.0 · **Corte:** 5 de diciembre de 2026  
**Rama:** `feat/3d-product-lab-2026-12-05` · **HEAD auditado:** `2d0bb7587d4afbecf7cb9cf188907a5d8542cdbb`

## Auditoría

La rama solicitada existe, está 219 commits delante de `main` y 0 detrás en la comparación observada. No se modifica `main`. El registro contiene 27 productos y todos esperan fotografías individuales. Hay 11 arquetipos; solo `espresso_beverage` tiene adapter Blender implementado. El expediente `espresso_doble` está en draft, con `reference_images: []`, manifiesto Openverse/Wikimedia de cero resultados, dimensiones `null`, QA sin ejecutar y aprobación pendiente.

El buscador actual consulta Openverse y Wikimedia Commons, pero guarda metadatos solamente. El analizador local usa Ollama y procesa una imagen por ejecución. El constructor Blender contiene valores fijos de cámara, luces y resoluciones que no están completamente conectados a los JSON. GitHub Actions reportó éxito en validación de activos/escenas y research gate, lo cual no demuestra renders ni inspección visual del corpus.

## Corpus planificado

Objetivo: **375 referencias** (10 familias × 30 = 300; composición 25; iluminación 25; materiales 25). Rango aceptable 350–550; mínimo 300 imágenes realmente inspeccionadas; 25–40 referencias por familia activa.

| Estado real al corte | N |
|---|---:|
| Referencias con licencia comprobada admitidas al corpus | 0 |
| Imágenes del corpus visualmente analizadas | 0 |
| Exploraciones visuales de resultados/imagenes abiertas | 6 |
| Referencias del manifiesto previo de Espresso doble | 0 |

Las seis exploraciones se separan en `01-image-corpus.json` y `02-visual-analysis.json`; no tienen licencia verificada, no cuentan para la meta y no aportan a las estadísticas. No se afirma haber analizado cientos de imágenes.

## Método y evidencias

Buscar en endpoints oficiales Openverse y Wikimedia Commons, con consultas bilingües por arquetipo, forma, material y vista. Conservar título, URL de origen, URL de imagen, autor, fuente, licencia, versión/URL de licencia, atribución, resolución, familia, rol y fecha. Respetar límites oficiales; no hacer scraping ni redistribuir imágenes sin revisar licencia y atribución.

Las imágenes descargadas para visión se quedan en `.cache/koffein-editorial-3d/images/`, excluida de Git. Resultado encontrado ≠ imagen abierta; miniatura ≠ imagen inspeccionada; metadatos ≠ análisis visual.

## Lotes de 25

1. `npm run editorial3d:discover` busca metadatos.
2. Revisar duplicados, URL, licencia y página de origen.
3. `npm run editorial3d:analyze -- --batch-size 25` usa imágenes locales y Ollama.
4. Revisar cada resultado; solo un archivo descargado y procesado cuenta como `analyzed_pending_review`.
5. Revisar manualmente y reservar al menos 20% holdout por familia.
6. `npm run editorial3d:stats` calcula mediana, percentiles e IQR por arquetipo.
7. Probar renders; registrar hash, Blender, resolución, tiempo, samples y tamaño GLB.

## Selección estadística

No mezclar familias/subtipologías incompatibles. Eliminar duplicados exactos y marcar equivalentes visuales. Calcular mediana, p10/p25/p75/p90, min, max e IQR solo con campos comparables. No elegir valores con menos de 25 observaciones por familia. La selección final requiere revisión humana, conjunto holdout y validación de Blender. No fabricar scores numéricos de confianza.

## Variables visuales

Composición: bounding box normalizado, ocupación, espacio negativo, centroide y márgenes. Cámara: proyección, elevación/azimut aparentes, profundidad de campo; focal física solo con EXIF fiable. Geometría: silueta, partes y proporciones relativas. Materiales: clase y señales visibles, sin PBR exacto sin calibración. Luz: dirección/tamaño relativo, dureza, contraste, reflejos y sombras. Escala: relativa hasta medición física o ancla métrica coplanar con perspectiva corregida.

## Experimentos y gates

`04-parameter-experiments.json` contiene brackets de prueba, no resultados. Comparar look conservador, editorial natural, alto contraste y macro cuando aplique. Pesos iniciales: fidelidad geométrica 25%, silueta 20%, materiales 15%, composición 15%, interacción 10%, rendimiento 10%, trazabilidad 5%.

No liberar un perfil hasta tener muestra mínima, aprobación humana, dimensiones medidas o explícitamente relativas, adapter específico, renders comparados contra holdout, GLB validado por Khronos, visor probado en móvil y escritorio, y aprobación de identidad Koffein. Hasta entonces: `provisional_not_render_validated`.

## Fuentes técnicas

- Openverse API: https://api.openverse.org/v1/
- Blender Camera Manual: https://docs.blender.org/manual/en/latest/render/cameras.html
- Blender Cycles Sampling: https://docs.blender.org/manual/en/5.3/render/cycles/render_settings/sampling.html
- Khronos glTF 2.0: https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
- KHR_materials_transmission: https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_transmission
- KHR_materials_ior: https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_ior
- Google model-viewer: https://modelviewer.dev/docs/
- glTF Transform CLI: https://gltf-transform.dev/cli
- Khronos glTF Validator: https://github.com/KhronosGroup/glTF-Validator

## Limitaciones de esta ejecución

El runtime local no pudo clonar GitHub por restricciones de red/DNS; el repositorio se inspeccionó mediante GitHub. Blender no está instalado aquí: no se ejecutaron renders, pruebas GPU, validación visual GLB ni benchmark móvil. El corpus 350–550 no está completado. Los scripts incorporados permiten continuar sin falsear el estado.
