# Recomendaciones técnicas — Editorial 3D Koffein

**Estado:** arquitectura y pruebas planificadas; parámetros finales pendientes del corpus y validación de renders.

## Hallazgo central

No hay evidencia suficiente para declarar focal, ángulo, roughness, potencia, profundidad de campo o presupuesto de polígonos como óptimos. El corpus licenciado e inspeccionado tiene cero imágenes; seis exploraciones visuales no forman una muestra. Mantener `selected_value: null` hasta completar evidencia y render tests.

## Auditoría del constructor

| Función | Valor fijo observado | Recomendación |
|---|---|---|
| `create_camera()` | focal por defecto 70 mm | Leer preset por arquetipo |
| `setup_lighting()` | 420/95/260 W y posiciones/colores fijos | Leer rig normalizado a D y calibrar watts por escena |
| `setup_cameras()` | distancia 3.5×extent; hero 70 mm; macro 100 mm; ortho 1.55×extent | Calcular distancia desde bounds, FOV, aspecto y ocupación |
| `configure_render()` | preview 16 samples; final 96 por defecto | Exponer samples/adaptive threshold/denoising en JSON |
| `render_all_views()` | hero 2048×2560; lookbook 2400×1600 | Leer resolución desde preset |

## Cámara

Separar focal de distancia; derivar distancia usando bounding box, FOV, aspect ratio y ocupación objetivo. Target = centro del volumen o punto de superficie justificado. Mantener hero perspectiva, QA ortográfica y visor interactivo como configuraciones distintas. No afirmar focal real de una foto sin EXIF.

## Geometría

- Espresso corto/largo: perfil real del recipiente y líquido contenido; crema condicional.
- Bebidas lácteas: espresso, leche, espuma y latte art como piezas separadas solo si se observan.
- Frías/carbonatadas: recipiente, líquido, hielo, burbujas, condensación y garnish independientes/condicionales.
- Té/cacao: recipiente y líquido; botánicos/superficie requieren evidencia.
- Platos/bowls: mallas orgánicas y no simétricas, ingredientes separados.
- Empaque: cuerpo, fuelles, sellos, pliegues y etiqueta separados.
- `other_unclassified`: clasificación manual, no malla universal.

Dimensiones desconocidas permanecen `null`; usar medición directa o ancla métrica coplanar y perspectiva corregida.

## Materiales e iluminación

Usar glTF metallic-roughness. Cerámica, papel, leche, café y la mayoría de alimentos son dieléctricos; metallic=0 salvo metal real. No inferir roughness/IOR/transmission exactos de fotos sin calibración. Vaso y bebida deben tener materiales separados. Para vidrio real modelar espesor y evaluar extensiones glTF compatibles.

Normalizar tamaño/posición de luces respecto de D; watts dependen de escala, área y exposición. Vidrio requiere controlar reflejos; alimentos, textura rasante; cerámica, gradiente; empaque, legibilidad de etiqueta. Conservar dark roastery y warm paper como dirección editorial Koffein, no como color físico universal.

## Render, GLB y visor

Comparar Cycles por detalle, ruido y tiempo con adaptive sampling/denoising. Comparar Meshopt/Draco para geometría y WebP/KTX2 para texturas según compatibilidad. Registrar bytes, triángulos, draw calls, memoria aproximada, carga fría y frames. No fijar límites absolutos sin medir dispositivos. Ejecutar Khronos Validator después de cada optimización.

Para Model Viewer, usar camera target/FOV automáticos y framing por bounding box; validar 360, 390, 768 y 1440 px.

## Integración propuesta

| Archivo/función | Cambio | Validación |
|---|---|---|
| `presets/cameras.v1.json` | focal, elevación, target, ocupación y auto-fit por familia | esquema y renders comparativos |
| `setup_cameras()` | leer preset y derivar distancia | regresión espresso + otra familia |
| `setup_lighting()` | leer posiciones normalizadas, tamaño, ratios y temperatura | renders vidrio/cerámica/alimento |
| `configure_render()` | resolución, samples, adaptive sampling, denoising y color management | A/B tiempo/calidad |
| `render_all_views()` | dimensiones desde preset | 4:5, 1:1 y 3:2 |
| `validate_spec()` | bloquear familia sin adapter y evidencia insuficiente | tests negativos |
| `export_glb()` y `tools/glb/*` | perfil de compresión y reporte | Khronos Validator |
| Viewer compartido | auto target/FOV y orbitas por modelo | viewports móviles/escritorio |

No se modificó el constructor Blender porque Blender no está instalado para ejecutar pruebas de regresión. Cambiar cámara/luces sin poder renderizar introduciría riesgo de regresiones silenciosas.