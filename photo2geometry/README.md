# Photo2Geometry v2.0 — biblioteca procedural reproducible

Este módulo mantiene conocimiento geométrico, físico, óptico y visual separado de la aplicación Koffein. La biblioteca inicial no requiere fotografías del cliente; las fotos posteriores sirven para personalizar una instancia real, no para inventar lo que no sea observable.

## Flujo de producción

`fuentes → evidencia → arquitectura → parámetros → recetas → builder.py → Blender → render → inspección → QA`

## Estado por arquetipo

- `tall_glass`: 72 registros heredados migrados al contrato v2; 72 IDs únicos; 212 relaciones históricas preservadas y normalizadas; 0 relaciones sin resolver; 71 inputs de contexto declarados; 14 registros de evidencia; recetas completas y builder escrito. El perfil dimensional sigue siendo un blockout genérico de dirección artística, no una medición de un vaso físico.
- `low_tumbler`: 75 parámetros locales, 14 referencias globales, recetas y builder escritos; 9 pruebas estáticas aprobadas. Arquetipo de referencia Libbey Heavy Base Rocks 916CD; no se ha ejecutado Blender.
- `mug_with_handle`: siguiente arquetipo de investigación.

## Procedencia

Los valores `measured`, `observed_visual`, `inferred`, `derived`, `literature_range`, `material_preset`, `art_direction`, `unknown` y `not_applicable` se mantienen diferenciados. Una variable `art_direction` solo controla la construcción/render y no describe necesariamente un producto comercial específico.

Las referencias visuales conservan enlaces y metadatos; no se guardan imágenes web en el repositorio. Ninguna de las referencias comerciales visuales tiene autorización de redistribución verificada.

## Pruebas estáticas

```bash
python -m unittest discover -s library/vessels/low_tumbler/tests -v
python -m unittest discover -s library/vessels/tall_glass/tests -v
python -m py_compile library/vessels/low_tumbler/builder.py
python -m py_compile library/vessels/tall_glass/builder.py
python -m py_compile tools/migrate_tall_glass_v1_to_v2.py
```

## Ejecutar Blender

```bash
blender -b --python library/vessels/tall_glass/builder.py -- --preset preview_fast
blender -b --python library/vessels/tall_glass/builder.py -- --preset product_final --render
blender -b --python library/vessels/low_tumbler/builder.py -- --preset preview_fast
```

No se deben marcar `blender_executed`, `blend_saved`, `render_created`, `render_inspected` o `qa_passed` hasta comprobar el reporte y los archivos realmente generados.

## Blender actual

El entorno de preparación no tiene ejecutable `blender`. La sintaxis Python y las pruebas estáticas sí se validaron; no se ha construido ningún `.blend` ni se ha generado un render en este entorno.