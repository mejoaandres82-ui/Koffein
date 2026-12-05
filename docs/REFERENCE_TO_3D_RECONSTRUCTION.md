# Koffein — External Reference to 3D Reconstruction

Version 1.0.0 · 5 December 2026

## Objective
Crear especificaciones 3D por producto sin exigir fotografías Koffein al inicio. Las imágenes públicas sirven para estudiar geometría genérica, materiales y tratamiento fotográfico; nunca prueban cómo se sirve el producto real.

## Research findings and selected approach
1. **Búsqueda:** Openverse API y Wikimedia Commons API. Devuelven metadatos y procedencia; Openverse admite acceso anónimo sujeto a límites y términos. No hacer scraping ni recolección masiva.
2. **Análisis visual:** Ollama local con un modelo pequeño de visión. Candidato inicial: Moondream, aproximadamente 1.7 GB en la biblioteca Ollama. Se debe probar en RTX 3050 6 GB; no se garantiza calidad antes de probar. Ollama admite imágenes y salidas restringidas por JSON Schema.
3. **Escala:** medición directa primero. Si no existe, usar objeto de tamaño conocido en el mismo plano tras corregir perspectiva. Si tampoco existe, conservar proporciones relativas y prior de arquetipo provisional. Profundidad monocular no equivale a escala métrica.
4. **Geometría:** adaptadores paramétricos de Blender consumen JSON. El análisis puede proponer rasgos, pero no aprobar identidad Koffein.
5. **Entrega:** validar GLB con Khronos glTF-Validator antes de aceptarlo en el visor web.

## Evidencia
- E1: hechos confirmados Koffein y mediciones directas.
- E2: observaciones visibles de referencias externas.
- E3: priors de arquetipos documentados.
- E4: dirección artística (cámara, luz, fondo y composición).
E2/E3/E4 nunca se convierten silenciosamente en E1.

## Instalación Windows / PowerShell
1. Instala Ollama: https://ollama.com/download/windows
2. En PowerShell ejecuta: `ollama pull moondream`
3. Confirma con: `ollama list`
4. Mantén Ollama abierto. La API local suele escuchar en http://127.0.0.1:11434.

No se necesita API key ni inferencia en la nube. La descarga del modelo consume red y disco una vez; el análisis corre localmente.

## Buscar referencias
Desde la carpeta raíz del repositorio:

```powershell
node tools/reference-research/search-references.mjs --query "ceramic espresso cup side view" --provider both --limit 8 --role geometry_inspiration --out assets/product-intake/research/espresso-cup-references.json
```

El buscador guarda título, autor, URL de origen, URL de imagen, miniatura, licencia, atribución y fecha. No descarga archivos de imagen. Todos los resultados quedan pending_review. Abre source_url para inspeccionar la imagen y sus términos. Una imagen indexada no concede automáticamente derechos de uso comercial.

## Analizar una imagen seleccionada
Después de descargar manualmente una referencia cuyo uso esté permitido:

```powershell
python tools/reference-research/analyze-reference.py --image "assets/product-intake/research/reference.jpg" --reference-id "openverse:ID" --model moondream --out "assets/product-intake/research/reference.analysis.json"
```

El script consulta Ollama local, solicita JSON conforme al esquema y mantiene la revisión humana pendiente.

## Estimar escala solo con ancla métrica
Ejemplo: objeto de 60 mm que ocupa 300 píxeles; objetivo de 180 píxeles:

```powershell
python tools/reference-research/estimate-scale.py --known-mm 60 --known-px 300 --target-px 180 --tolerance-mm 1 --perspective-corrected
```

Resultado: 36 mm y un intervalo que propaga la tolerancia declarada del ancla. Solo es válido si objetivo y ancla comparten plano/profundidad tras corregir perspectiva. No incluye error de selección de bordes ni errores de cámara no modelados.

Sin ancla métrica, no ejecutar el cálculo: mantener dimensiones absolutas null y registrar únicamente proporciones.

## Protocolo por producto
1. Bloquear hechos desde catalog/koffein_content_model_v7.json.
2. Proponer arquetipo y mantenerlo pendiente si hay ambigüedad.
3. Buscar 3–8 referencias por vista relevante, no cientos.
4. Separar referencias de geometría, materiales y dirección artística.
5. Verificar licencias y guardar manifiesto.
6. Analizar localmente solo las referencias seleccionadas.
7. Registrar observaciones con ID, vista, limitaciones y clase de evidencia.
8. Actualizar JSON del producto sin sustituir desconocidos por conjeturas.
9. Usar priors de arquetipo solo para blockout etiquetado.
10. Exigir revisión humana antes de identidad final, render final o GLB.

## Estados de escala
- measured: medición directa o especificación verificable.
- calibrated_estimate: derivada de ancla métrica con condiciones declaradas.
- relative_only: proporciones sin escala absoluta.
- provisional: prior de arquetipo solo para blockout.
- unresolved: evidencia insuficiente.

No usar porcentajes de confianza inventados.

## Límites actuales
- El buscador recupera metadatos; no es un agente que navega, elige y aprueba imágenes solo.
- Una persona debe seleccionar referencias y verificar licencia.
- Moondream puede equivocarse; revisar su salida.
- El estimador cubre transferencia simple de escala en un mismo plano, no fotogrametría ni calibración de cámara completa.
- El adaptador Blender actual sigue siendo solo para bebidas espresso.
- Estos scripts no generan renders ni GLB.

## Fuentes técnicas
- Openverse API: https://api.openverse.org/v1/
- Openverse developer docs: https://wordpress.github.io/openverse-api/
- Moondream en Ollama: https://ollama.com/library/moondream
- Ollama visión: https://github.com/ollama/ollama/blob/main/docs/capabilities/vision.mdx
- Ollama structured outputs: https://github.com/ollama/ollama/blob/main/docs/api.md
- Escala monocular: https://visionbook.icsgen-ai.org/part-3-deep-learning/module-27-depth-3d-neural-scenes/section-27.1.html
- Khronos glTF-Validator: https://github.com/KhronosGroup/glTF-Validator
