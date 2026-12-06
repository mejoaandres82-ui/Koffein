# Photo2Geometry v2.0 — biblioteca procedural reproducible

Este módulo mantiene conocimiento geométrico, físico, óptico y visual separado de la aplicación Koffein. La biblioteca inicial no requiere fotografías del cliente; las fotos posteriores sirven para personalizar una instancia real, no para inventar lo que no sea observable.

## Flujo de producción

`fuentes → evidencia → arquitectura → parámetros → recetas → builder.py → Blender → render → inspección → QA`

## Estado por arquetipo

- `tall_glass`: 72 registros heredados migrados al contrato v2; 72 IDs únicos; 212 relaciones históricas preservadas y normalizadas; 0 relaciones sin resolver; 71 inputs de contexto declarados; 14 registros de evidencia; recetas completas y builder escrito. El perfil dimensional sigue siendo un blockout genérico de dirección artística, no una medición de un vaso físico.
- `low_tumbler`: 75 parámetros locales, 14 referencias globales, recetas y builder escritos; 9 pruebas estáticas aprobadas. Arquetipo de referencia Libbey Heavy Base Rocks 916CD; no se ha ejecutado Blender.
- `mug_with_handle`: 66 parámetros locales, 16 referencias globales, 12 registros de evidencia, recetas independientes y builder escrito; 12 pruebas estáticas aprobadas. Es una taza genérica anclada dimensionalmente a notNeutral LINO 10oz sin copiar su diseño distintivo. Los espesores, la abertura del asa y sus uniones siguen siendo controles de dirección artística.
- `ceramic_coffee_cup`: siguiente arquetipo.

## Procedencia

Los valores `measured`, `observed_visual`, `inferred`, `derived`, `literature_range`, `material_preset`, `art_direction`, `unknown` y `not_applicable` se mantienen diferenciados. Una variable `art_direction` solo controla la construcción/render y no describe necesariamente un producto comercial específico.

Las referencias visuales conservan enlaces y metadatos; no se guardan imágenes web en el repositorio. Ninguna de las referencias comerciales visuales tiene autorización de redistribución verificada.

## Pruebas estáticas

```bash
python -m unittest discover -s library/vessels/low_tumbler/tests -v
python -m unittest discover -s library/vessels/tall_glass/tests -v
python -m unittest discover -s library/vessels/mug_with_handle/tests -v
python -m py_compile library/vessels/low_tumbler/builder.py
python -m py_compile library/vessels/tall_glass/builder.py
python -m py_compile library/vessels/mug_with_handle/builder.py
```

## Ejecutar Blender

```bash
blender -b --python library/vessels/tall_glass/builder.py -- --preset preview_fast
blender -b --python library/vessels/low_tumbler/builder.py -- --preset preview_fast
blender -b --python library/vessels/mug_with_handle/builder.py -- --preset preview_fast
```

No se deben marcar `blender_executed`, `blend_saved`, `render_created`, `render_inspected` o `qa_passed` hasta comprobar el reporte y los archivos realmente generados.

## Blender actual

El entorno de preparación no tiene ejecutable `blender`. La sintaxis Python, las pruebas estáticas y el esquema JSON sí se validaron; no se ha construido ningún `.blend` ni se ha generado un render en este entorno.

## Realism research and material fidelity

- [Realism research hub](research/realism/README.md) — material realism rules, evaluated resources, internal skill contracts and integration decisions.
- [Realism rulebook](research/realism/REALISM_RULEBOOK.md) — physically based ceramic shading, texture scale, microdetail, lighting, camera and validation.
- [Matter Library ceramic candidate](profiles/ceramic_glazed_material_profile.v0.1.0.json) — experimental profile; it does not replace the existing mug material baseline.
- [Neutral product studio profile](profiles/product_studio_render_profile.v0.1.0.json) — reproducible comparison rig.
- [Material specification schema](schemas/material_spec.schema.json) — initial material JSON contract.

The current mug material recipe remains the control. The Matter Library porcelain recipe is marked draft upstream and must pass a controlled Blender render comparison before promotion. MCP is treated as a Blender automation interface, not as a photorealism engine.

## Controlled ceramic material lab

- [Blender PBR Material Lab](materials/README.md) — editable Principled BSDF materials and controlled comparison of existing control, glossy, satin and matte finishes.
- [Ceramic finish variants](materials/ceramic_finish_variants.v0.1.0.json) — shared colour, physical material values and microtexture.
- [Blender material author](materials/blender_pbr.py) — optional PBR image maps plus procedural micro-bump and subtle roughness variation.
- [Material comparison builder](materials/material_lab.py) — builds one mug geometry and swaps materials under a fixed camera/light/render rig.
- [Material Lab CI](../.github/workflows/photo2geometry-material-lab.yml) — headless Blender 5.2.4 render workflow; stores the .blend, PNGs and JSON report as a GitHub Actions artifact.

The existing mug PBR recipe remains the control. Glossy/satin/matte are look-development variants, not calibrated measurements. A successful render is not visual QA; render_inspected and visual_qa_passed remain false until the images have been reviewed.

## External tool integrations

- [External integration hub](integrations/README.md) — pinned repositories, adapters, install instructions and pipeline handoff.
- [Tool registry](integrations/tool_registry.v0.1.0.json) — release tags, commits, licences, exchange formats and integration status.
- [Integration contract tests](../.github/workflows/photo2geometry-integrations.yml) — pure-Python tests and JSON validation.
- [Open Painter starter materials](integrations/examples/open_painter/) — glossy, satin and matte ceramic material documents.

Connected adapters: MaterialCreator procedural PBR CLI, Open Painter portable smart materials, UV Toolkit with Blender-native fallback, Auto Bake synchronous PBR baking, and COLMAP multi-view reconstruction. External applications and Blender extensions remain optional installations; PHOTO2GEOMETRY does not vendor or silently install them.
