# tall_glass — migración Photo2Geometry v2.0

El diccionario heredado conserva sus **72 IDs únicos**. La migración no añade valores físicos medidos: convierte los controles de partida en registros v2 con procedencia explícita, conserva los valores antiguos en `provenance.legacy_starter_value`, y deja en `null` las propiedades que no pueden conocerse sin muestra o calibración.

## Estado de conocimiento

- Geometría nominal: arquetipo editable; altura 160 mm, diámetro máximo 76 mm, diámetro inferior 67 mm, pared 2.2 mm y fondo 5 mm son presets de dirección artística, no medidas de un vaso comercial.
- El perfil conserva 25 puntos de control; el ángulo de conicidad se recalcula desde ese perfil (~1.61°) porque el starter antiguo de 1.0° no coincidía con los radios especificados.
- IOR: 1.515 se conserva como preset de un grado sodocálcico especificado por Matsunami; otra base de constantes ópticas informa 1.5249 a 589.3 nm. Se registra rango 1.515–1.525 y no se afirma una composición universal.
- Absorción, dispersión cromática y recubrimiento quedan desconocidos/no aplicables hasta tener material específico.
- El arquetipo base es un vaso vacío, limpio y seco; líquido, hielo y condensación son overrides opcionales.

## Dependencias

Las 212 aristas heredadas se normalizaron. `dependencies` contiene únicamente relaciones dirigidas de cálculo; acoplamientos de diseño y requisitos de escena quedan como `relationships` y `context_inputs`. Se declaran cero referencias sin resolver y cero ciclos computacionales. `dependency_normalization.json` conserva cada arista y su destino.

## Archivos

`parameter_registry.json`, `dependency_normalization.json`, `formula_registry.json`, `evidence_register.json` y las recetas independientes describen el modelo. El generador `builder.py` construye una carcasa cerrada por revolución y una escena de estudio con perfiles de render, pero la ejecución Blender debe comprobarse aparte.

## Derechos

Las fuentes de imagen se almacenan como enlaces y metadatos, no como archivos. Su uso comercial no está verificado. Las dimensiones de fuentes visuales de otros vasos no se transfieren al arquetipo.