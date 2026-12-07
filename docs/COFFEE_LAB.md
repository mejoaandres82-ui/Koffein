# Koffein Coffee Lab — experiencia educativa y de origen

**Versión del manifiesto:** 1.0.0  
**Fuente canónica:** \`catalog/koffein_content_model_v7.json\`  
**Payload web:** \`wordpress-plugin/koffein-coffee-experience/assets/kcx-coffee-lab.v7.json\`  
**Sync:** \`tools/sync-kcx-coffee-lab.mjs\`  
**Interfaz:** \`assets/kcx-coffee-lab.js\` + \`assets/kcx-coffee-lab.css\`

## Alcance de la experiencia

Coffee Lab es una capa de aprendizaje opcional. No es un checkout, no genera pedidos, no confirma inventario y no necesita que el visitante conozca la ciencia del café para comprar.

El payload integra:
- **27 fichas** de bebidas/preparaciones y extras con explicación de qué es, fundamento, contexto cultural, experimento voluntario, pregunta, nota técnica y fuentes.
- **3 fichas** de café de origen: Bourbune Ámbar, Dinastía Altamirano y El Mirador.
- **3 cápsulas técnicas**: Coffee Value Assessment, Agtron/color de tueste y agua/mineralización.

La UI ofrece filtros por categoría, cafés de origen y ciencia/control; búsqueda, tarjetas editoriales, detalle en diálogo, fuentes HTTPS y caveats. No agrega una autoridad de precio ni un botón de pedido al detalle educativo.

## Separación de datos

El sincronizador reduce el modelo de contenido y excluye:
- Precios transcritos y rangos de tienda.
- Ingredientes de platos/bebidas y otros campos que podrían confundirse con declaraciones de alérgenos.
- Parámetros de preparación sin validación, campos técnicos crudos y datos internos no necesarios para enseñar.
- Rótulos no identificados, conflictos y elementos aún sin identidad comercial.

Los textos que mencionan receta, dosis, proporciones, tiempo, temperatura, máquina o tamaño mantienen el estado editorial SIMULACIÓN / POR CONFIRMAR. La tienda WooCommerce continúa siendo la autoridad comercial independiente.

## Cafés de origen

Cada ficha distingue el contexto regional de la información específica del lote. El payload conserva advertencias y elimina productor, altitud y precio como claims comerciales estructurados. Solo se publica un perfil sensorial cuando la ficha fuente lo registra y no existe un conflicto de identidad en el estado del café.

- **Bourbune Ámbar:** conserva la grafía comercial de la fuente, pero la variedad y finca no se completan por inferencia.
- **Dinastía Altamirano:** la discrepancia entre fuentes no se fusiona; se oculta el perfil sensorial del payload y se mantienen los caveats.
- **El Mirador:** no se eleva una reseña individual a nota sensorial oficial; se conservan métodos publicados y límites de trazabilidad.

Los enlaces a fichas de venta solo apuntan a URLs HTTPS bajo koffein.mx. La existencia de un enlace no confirma disponibilidad ni precio vigente.

## Cápsulas técnicas

### Coffee Value Assessment

La SCA presenta CVA como un marco con evaluaciones física, descriptiva, afectiva y extrínseca. No se presenta como una puntuación única ni como un registro de calidad de Koffein. No se han incorporado formularios ni resultados CVA de ningún lote de Koffein.

Fuente: https://sca.coffee/value-assessment

### Agtron y color del tueste

La ficha explica el principio de medición instrumental de color/reflectancia y cómo se puede usar como dato de consistencia junto con otras evaluaciones. No existe una lectura Agtron, instrumento, calibración o perfil de tueste de Koffein verificado en el repositorio. Los perfiles House Espresso, Filtro Frutal y Base Cold Brew permanecen sin validar.

Fuentes:
- https://www.agtroninc.com/product-applications/coffee/
- https://www.agtroninc.com/s/M-BASIC-II-OM.pdf
- https://sca.coffee/sca-news/25/issue-21/what-color-is-your-coffee-37lk7

### Agua y mineralización

La ficha explica minerales disueltos y alcalinidad como elementos que pueden afectar extracción/percepción. No contiene resultados de laboratorio de Koffein: no se han suministrado dureza, alcalinidad, pH, TDS ni reportes de agua. El documento SCAA enlazado es histórico (2009); no debe utilizarse como setpoint operativo vigente sin confirmar el estándar aplicable.

Fuentes:
- https://sca.coffee/sca-news/news-from-our-partners/water-and-the-taste-of-coffee-ay9gh
- https://static1.squarespace.com/static/587af1d4db29d69a1a226b95/t/62d5e2682f806f1ecf0501d4/1658184296410/SCAE%2Bwater-standards.pdf

## Contrato y validación

El payload declara:
- \`learning_is_optional: true\`
- \`no_checkout_or_order_actions: true\`
- \`no_transcribed_prices: true\`
- \`no_recipe_claims_without_owner_validation: true\`
- \`retain_simulation_status: true\`
- \`external_sources_https_only: true\`

El sync puede crear o verificar el manifiesto:

\`\`\`bash
node tools/sync-kcx-coffee-lab.mjs
node tools/sync-kcx-coffee-lab.mjs --check
node --test tests/kcx-coffee-lab.test.mjs
\`\`\`

Los tests validan conteos, procedencia HTTPS, exclusión de precios/ingredientes/unresolved entries, tratamiento del conflicto de Dinastía Altamirano y ausencia de mediciones Koffein en las fichas CVA/Agtron/agua.

## Integración en la experiencia

La sección Coffee Lab está habilitada por defecto en `[koffein_experience]` y puede ocultarse con el atributo `show_coffee_lab="no"`. El script y el manifiesto se cargan como módulos opcionales del plugin. El buscador no envía texto a analítica; se registran solamente el tipo/ID de la ficha abierta y el conteo de elementos, bajo la misma compuerta de consentimiento que el resto del sitio.

## Límite de aceptación

La biblioteca está integrada en el plugin candidato 0.3.2. Aún requiere revisión editorial de Koffein, instalación en WordPress HTTPS staging, prueba de navegación móvil/teclado y confirmación del contenido comercial antes del lanzamiento. No se afirma que Koffein use CVA, mida Agtron ni analice o mineralice su agua.
