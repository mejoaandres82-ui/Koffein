# Photo2Geometry — Knowledge Base & Blender Rendering Research

Esta rama incorpora el protocolo maestro Photo2Geometry v2.0 para investigar objetos y construir modelos procedurales fotorrealistas en Blender.

## Documento principal
- `PROMPT_Photo2Geometry_1000_Parameter_Master_v2.md`: prompt de investigación desde arquitectura global hasta microdetalle, con hasta 1,000 parámetros activos por arquetipo compuesto.
- `WEB_NATIVE_IMAGE_RESEARCH_PROTOCOL.md`: cómo usar búsqueda e imágenes nativas de ChatGPT sin integrar APIs externas.
- `schemas/parameter-record.schema.json`: contrato JSON para cada parámetro.
- `schemas/parameter-registry.template.json`: plantilla de registro por arquetipo.

## Principios
- La fotografía del cliente no es necesaria para la biblioteca inicial.
- Ruta principal: JSON → Python/Geometry Nodes/Shader Nodes → Blender → render.
- Las imágenes web se usan como evidencia visual y se registran con origen/licencia; no se copian a Git sin derechos.
- Se separan mediciones, observaciones, inferencias, valores típicos y dirección artística.
- Hasta 1,000 parámetros activos por arquetipo es un máximo, no una cuota.
- No se declara ejecución de Blender ni render si no se ejecutaron y verificaron realmente.

## Punto de continuación
Auditar el vaso alto ya documentado y continuar con `low_tumbler` en el catálogo de 64 arquetipos.
