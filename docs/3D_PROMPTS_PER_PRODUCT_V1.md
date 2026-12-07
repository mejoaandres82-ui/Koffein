# KOFFEIN — Individual 3D Production Prompts
## Biblioteca V1 · Blender / Photorealistic GLB

**Total: 72 prompts individuales.**

Cada prompt del JSON es autónomo e incluye el estándar técnico completo más las instrucciones particulares del producto. En este documento se presenta el estándar común una sola vez y después la instrucción individual de cada producto. Para trabajar, copia el estándar común + el brief individual + el negative prompt.

## Fuentes y criterio de datos

1. Catálogo estructurado V7 del repositorio: 27 registros actuales, algunos con campos pendientes de validación.
2. Transcripción de menú aportada por el propietario: métodos, tés, tisanas, frappés, smoothies, alimentos y postres históricos.
3. Registro de validación de datos y política editorial del proyecto.

Las dos transcripciones se conservan separadas. Los precios no se usan para modelar. Los productos históricos requieren conciliación con la carta actual antes de publicación. No se inventan ingredientes, recipientes ni decoraciones.

## Cómo utilizar los prompts

1. Sube 4–8 fotografías del mismo producto en diferentes ángulos a assets/product-intake/incoming/.
2. Ejecuta el indexador y comprueba que las fotos quedaron asociadas al product_id correcto.
3. Copia el prompt autónomo de catalog/product_3d_prompts_v1.json, o combina el estándar común de abajo con el brief individual.
4. Entrégalo al agente que controle Blender junto con las fotografías reales.
5. Exige un .blend editable, un .glb y renders de revisión separados.
6. No apruebes el modelo hasta compararlo con las fotografías reales.

**Sin fotografías suficientes:** el agente debe entregar solo un blockout gris y una lista de referencias faltantes, no una representación final hiperrealista.

## Estándar técnico común

```text
You are a senior photorealistic food-and-beverage visualization artist, Blender technical director and physically based shading specialist. Create one unique 3D asset for the named Koffein product. Never reuse another product's mesh and simply recolor it.

REFERENCE AND FACT RULES
- Uploaded multi-angle product photographs are the visual authority for vessel, silhouette, proportions, plate, packaging, fill level, surface, garnish and lighting-visible details.
- The written contents below are the only menu facts allowed. Do not add ingredients, toppings, recipes, sizes, origins, serving vessels or measurements not stated or shown in approved photos.
- If an important detail is unknown, leave it absent or create a neutral blockout. Never guess.
- If photo and text disagree, preserve the real photo geometry but flag the discrepancy for review.
- Never synthesize the Koffein logo, product text, labels, prices or watermark. Use official brand assets as separate textures only when supplied.

BLENDER AND GEOMETRY
- Create one dedicated Blender scene and editable .blend for this product only.
- Use metres and exact dimensions from supplied measurements; if there is no scale reference, preserve photo proportions and mark absolute dimensions provisional.
- Keep physically distinct parts as separately named meshes: vessel, liquid, foam/crema, ice, food components, garnish, plate, brewing device or package.
- Use clean geometry, correct normals, watertight solids, realistic vessel wall thickness, controlled bevels and appropriate subdivision. Avoid intersecting meshes, impossible menisci, floating ingredients, melted rims and noisy displacement.
- Organize collections as PRODUCT, VESSEL, LIQUID_AND_FOAM, FOOD_COMPONENTS, ACCESSORIES, MATERIALS, LIGHTS_CAMERAS and MOTION.

PBR MATERIALS
- Use physically based Principled BSDF materials and realistic roughness, transmission, IOR and subsurface only where appropriate.
- Glass must have real thickness and edge refraction; do not make the beverage transparent because the glass is transparent.
- Separate materials for liquid, crema, foam, ice, ceramic, glass, metal, fruit, vegetables, meat, bread crumb, baked crust and packaging.
- Preserve natural micro-imperfections; avoid plastic-looking surfaces.

KOFFEIN ART DIRECTION
- Premium editorial food photography with deep espresso-black and dark roasted-stone environment, warm amber/copper key light, restrained golden rim light, rich blacks with visible detail and tactile surfaces.
- Product is the hero. No clutter or props that are not supported by reference photographs.
- Build a three-quarter hero camera plus front, side and overhead inspection cameras. Keep the entire product in frame and readable.
- Do not use excessive depth-of-field blur or crop the serving.

RENDER AND DELIVERY
- Use a physically based path tracer (Cycles preferred), render at 2048 px or higher, denoise carefully and preserve microtexture.
- Save editable scene to assets/products/PRODUCT_ID/model/PRODUCT_ID.blend.
- Export optimized glTF 2.0 binary to assets/products/PRODUCT_ID/exports/PRODUCT_ID.glb, preserving useful mesh and material names.
- Provide a transparent-background hero render, a Koffein dark-background hero render, and front/side/top inspection renders.
- Prepare browser rotation and optional product-specific animation; motion must not invent ingredients.
- Include a QA note listing reference photos, source facts, details intentionally omitted, known uncertainties, dimensions, materials and export validation.
- Prioritize fidelity to the real Koffein serving over visual spectacle.
```

## Negative prompt común

```text
NEGATIVE PROMPT: generic recolored cup; generic stock drink; wrong vessel; invented ingredients; invented garnish; extra fruit; cinnamon sticks unless confirmed; citrus slices unless confirmed; whipped cream unless confirmed; chocolate drizzle unless confirmed; floating food; floating ice; unrealistic steam; huge bubbles; fake latte art; fake Koffein logo; misspelled packaging; generated text; price labels; watermarks; plastic glass; opaque glass; transparent drink body; impossible reflections; warped plates; distorted food; cropped product; low-poly geometry; mesh artifacts; intersecting meshes; non-manifold geometry; noisy displacement; excessive bloom; oversaturated color; fantasy styling; unsupported props; hands/people unless source requires them.
```

## Índice de productos

- [Espresso doble](#espresso_doble) — Catálogo actual V7
- [Americano](#americano) — Catálogo actual V7
- [Cappuccino](#cappuccino) — Catálogo actual V7
- [Flat White](#flat_white) — Catálogo actual V7
- [Latte](#latte) — Catálogo actual V7
- [Mocha](#mocha) — Catálogo actual V7
- [Affogato](#affogato) — Catálogo actual V7
- [Espresso Tonic](#espresso_tonic) — Catálogo actual V7
- [Espresso Mineral](#espresso_mineral) — Catálogo actual V7
- [Shakerato](#shakerato) — Catálogo actual V7
- [Good Feeling](#good_feeling) — Catálogo actual V7
- [Jazmín](#jazmin) — Catálogo actual V7
- [Abril en México](#abril_mexico) — Catálogo actual V7
- [Earl Grey](#earl_grey) — Catálogo actual V7
- [Mint](#mint) — Catálogo actual V7
- [Chai de la casa](#chai_casa) — Catálogo actual V7
- [Matcha puro](#matcha_puro) — Catálogo actual V7
- [Semiamargo 50% cacao](#cacao_50) — Catálogo actual V7
- [Fermentado con cardamomo](#cacao_cardamomo) — Catálogo actual V7
- [Cold Brew](#cold_brew) — Catálogo actual V7
- [Cold Brew Tonic](#cold_brew_tonic) — Catálogo actual V7
- [Cold Brew Mineral](#cold_brew_mineral) — Catálogo actual V7
- [Agua mineral nacional](#agua_mineral_nacional) — Catálogo actual V7
- [Agua mineral importada](#agua_mineral_importada) — Catálogo actual V7
- [Agua tónica](#agua_tonica) — Catálogo actual V7
- [Coca regular / light](#coca) — Catálogo actual V7
- [Carga de espresso · 1 oz](#extra_espresso) — Catálogo actual V7
- [Chemex](#chemex) — Carta histórica transcrita
- [AeroPress](#aeropress) — Carta histórica transcrita
- [V60](#v60) — Carta histórica transcrita
- [Prensa francesa](#prensa_francesa) — Carta histórica transcrita
- [Golden Lavanda](#golden_lavanda) — Carta histórica transcrita
- [Chai Herbal](#chai_herbal) — Carta histórica transcrita
- [Maracuyá](#maracuya_tisana) — Carta histórica transcrita
- [Moras de la Selva](#moras_selva) — Carta histórica transcrita
- [Taro caliente](#taro_caliente) — Carta histórica transcrita
- [P. Spice caliente](#p_spice_caliente) — Carta histórica transcrita
- [Chai caliente](#chai_caliente) — Carta histórica transcrita
- [Soda](#soda) — Carta histórica transcrita
- [Frappé Chai](#frappe_chai) — Carta histórica transcrita
- [Frappé Taro](#frappe_taro) — Carta histórica transcrita
- [Frappé Pumpkin Spice](#frappe_pumpkin) — Carta histórica transcrita
- [Smoothie Mango](#smoothie_mango) — Carta histórica transcrita
- [Smoothie Fresa](#smoothie_fresa) — Carta histórica transcrita
- [Matcha Usucha](#matcha_usucha) — Carta histórica transcrita
- [Matcha Koicha](#matcha_koicha) — Carta histórica transcrita
- [Matcha Frappé](#matcha_frappe) — Carta histórica transcrita
- [Matcha caliente](#matcha_caliente) — Carta histórica transcrita
- [Cacao clásico](#cacao_clasico) — Carta histórica transcrita
- [Cacao fermentado](#cacao_fermentado) — Carta histórica transcrita
- [Cacao cardamomo](#cacao_cardamomo_legacy) — Carta histórica transcrita
- [Bagel Serrano](#bagel_serrano) — Alimentos · segunda carta transcrita
- [Bagel Vegetariano](#bagel_vegetariano) — Alimentos · segunda carta transcrita
- [Bagel Pavo](#bagel_pavo) — Alimentos · segunda carta transcrita
- [Bagel Roast Beef](#bagel_roast_beef) — Alimentos · segunda carta transcrita
- [Bagel Salmón](#bagel_salmon) — Alimentos · segunda carta transcrita
- [Bowl Mediterráneo](#bowl_mediterraneo) — Alimentos · carta transcrita
- [Bowl de pollo César (nombre provisional)](#bowl_pollo_cesar_provisional) — Alimentos · carta transcrita
- [Cheesecake](#cheesecake) — Postres · carta transcrita
- [Strudel de manzana](#strudel_manzana) — Postres · carta transcrita
- [Panqué](#panque) — Postres · carta transcrita
- [Brownie](#brownie) — Postres · carta transcrita
- [Galleta (1 pieza)](#galleta_unidad) — Postres · carta transcrita
- [Galletas (3 piezas)](#galletas_tres) — Postres · carta transcrita
- [Pie de limón](#pie_limon) — Postres · carta transcrita
- [Café Bourbune Ámbar](#cafe_bourbune_ambar) — Café empacado · ficha proporcionada
- [Café Dinastía Altamirano](#cafe_dinastia_altamirano) — Café empacado · ficha proporcionada
- [Café El Mirador](#cafe_el_mirador) — Café empacado · ficha proporcionada
- [Extra: helado](#extra_helado) — Extra · carta transcrita
- [Extra: leche vegetal](#extra_leche_vegetal) — Extra · carta transcrita
- [Extra: chiles en soya](#extra_chiles_soya) — Aderezo · carta transcrita
- [Extra: Honey Mustard](#extra_honey_mustard) — Aderezo · carta transcrita

## Briefs individuales

---

<a id="espresso_doble"></a>
### Espresso doble — `espresso_doble`

**Fuente:** Catálogo actual V7

**Datos de origen:** Espresso; la transcripción reporta 2 oz, pero no aporta dosis seca ni rendimiento.

**Detalle geométrico/material:** Model the compact espresso volume and crema only as seen in the real photos. Cup, saucer, rim and fill height must match reference; do not assume a demitasse.

**Movimiento:** Subtle heat shimmer only if shown as hot; no exaggerated steam.

**No inventar / pendientes:** Dosis seca, rendimiento, recipiente y volumen real por validar.

Para obtener el prompt completo autónomo, usa el objeto `espresso_doble` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="americano"></a>
### Americano — `americano`

**Fuente:** Catálogo actual V7

**Datos de origen:** Espresso y agua. La línea transcrita '9 oz espresso + 4 oz agua' es inconsistente.

**Detalle geométrico/material:** Match the real cup/glass and the actual coffee dilution color in the photo. Do not turn the inconsistent quantities into a volume or ratio.

**Movimiento:** Gentle steam only if photographed hot.

**No inventar / pendientes:** Proporción, tamaño y recipiente por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `americano` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="cappuccino"></a>
### Cappuccino — `cappuccino`

**Fuente:** Catálogo actual V7

**Datos de origen:** Espresso y leche; la carta reporta 1 oz + 4 oz, pendiente de validar.

**Detalle geométrico/material:** Separate espresso body and milk foam only where visible. Recreate the real cup, foam depth and latte art exactly; no invented heart or rosetta.

**Movimiento:** Very subtle hot steam; keep foam stable.

**No inventar / pendientes:** Proporciones y tamaño de servicio por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `cappuccino` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="flat_white"></a>
### Flat White — `flat_white`

**Fuente:** Catálogo actual V7

**Datos de origen:** Espresso y leche; cantidades transcritas 3 oz + 2 oz pendientes de validar.

**Detalle geométrico/material:** Distinct from latte and cappuccino: use the true vessel and the observed fine milk surface from photos. No assumed latte-art pattern.

**Movimiento:** Fine steam if hot; slow product rotation.

**No inventar / pendientes:** Receta exacta, vaso/taza y arte latte por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `flat_white` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="latte"></a>
### Latte — `latte`

**Fuente:** Catálogo actual V7

**Datos de origen:** Espresso y leche; cantidades transcritas 2 oz + 8 oz pendientes de validar.

**Detalle geométrico/material:** Match the real cup or glass from references. Model milk volume, espresso integration, surface and any observed latte art; no syrup or toppings unless visible.

**Movimiento:** Gentle steam, restrained surface movement.

**No inventar / pendientes:** Recipiente, volumen y latte art por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `latte` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="mocha"></a>
### Mocha — `mocha`

**Fuente:** Catálogo actual V7

**Datos de origen:** Espresso, leche y cocoa.

**Detalle geométrico/material:** Make a unique mocha scene, not a recolored latte. Match true beverage color, vessel and surface. Cocoa dust only if visible; no whipped cream or chocolate drizzle without evidence.

**Movimiento:** Soft steam if hot.

**No inventar / pendientes:** Tipo/cantidad de cocoa, tamaño y superficie final por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `mocha` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="affogato"></a>
### Affogato — `affogato`

**Fuente:** Catálogo actual V7

**Datos de origen:** Espresso y helado; la carta transcribe 2 oz espresso + helado.

**Detalle geométrico/material:** Separate espresso and ice-cream geometry. Match the actual scoop count, vessel, color and contact/melting zone from photos. Do not infer ice-cream flavor or add wafers.

**Movimiento:** Optional gentle melting transition; no invented toppings.

**No inventar / pendientes:** Sabor y tamaño de helado, recipiente y porción por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `affogato` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="espresso_tonic"></a>
### Espresso Tonic — `espresso_tonic`

**Fuente:** Catálogo actual V7

**Datos de origen:** Espresso y agua tónica; cantidades 3 oz + 13 oz pendientes de validar.

**Detalle geométrico/material:** Match exact glass and visible layering. Model fine tonic bubbles and espresso gradient; no citrus wheel, herbs or garnish unless present.

**Movimiento:** Fine slow carbonation only.

**No inventar / pendientes:** Proporción, garnish y presentación por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `espresso_tonic` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="espresso_mineral"></a>
### Espresso Mineral — `espresso_mineral`

**Fuente:** Catálogo actual V7

**Datos de origen:** Espresso y agua mineral; cantidades 2 oz + 13 oz pendientes de validar.

**Detalle geométrico/material:** Use the actual vessel and observed layering. Physically plausible carbonation, liquid meniscus and glass refraction; no fruit garnish.

**Movimiento:** Small bubbles rising slowly.

**No inventar / pendientes:** Volumen, proporción y vaso por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `espresso_mineral` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="shakerato"></a>
### Shakerato — `shakerato`

**Fuente:** Catálogo actual V7

**Datos de origen:** Espresso y azúcar mascabado; preparado agitado. Carta transcribe 3 oz espresso + azúcar + shake.

**Detalle geométrico/material:** Match the real serving glass and foam cap only if visible. Create a distinct shaken-espresso texture; do not add milk or cream.

**Movimiento:** Optional foam settling after shake, not perpetual shaking.

**No inventar / pendientes:** Cantidad de azúcar, hielo, vaso y espuma final por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `shakerato` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="good_feeling"></a>
### Good Feeling — `good_feeling`

**Fuente:** Catálogo actual V7

**Datos de origen:** Té verde, rosa, fresa, frambuesa, vainilla, piña y papaya cristalizada.

**Detalle geométrico/material:** Use only the named blend. The brewed color and vessel come from photos. Do not place every ingredient as floating garnish unless the real service does so.

**Movimiento:** Minimal infusion movement only for preparation shot.

**No inventar / pendientes:** Base, garnish y presencia de sólidos en la bebida por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `good_feeling` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="jazmin"></a>
### Jazmín — `jazmin`

**Fuente:** Catálogo actual V7

**Datos de origen:** Té verde y concentrado de jazmín.

**Detalle geométrico/material:** Match actual color, clarity and vessel. Do not add jasmine blossoms by default; concentrate does not prove visible flowers.

**Movimiento:** Soft steam only if hot and visible.

**No inventar / pendientes:** Recipiente, temperatura y decoración no especificados.

Para obtener el prompt completo autónomo, usa el objeto `jazmin` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="abril_mexico"></a>
### Abril en México — `abril_mexico`

**Fuente:** Catálogo actual V7

**Datos de origen:** Té negro, hoja de zarza, pétalos de rosa, caléndula y aciano.

**Detalle geométrico/material:** Match the real tea color and vessel. Do not automatically float petals or flowers in the finished drink; show blend components only where photos support them.

**Movimiento:** Soft steam if hot.

**No inventar / pendientes:** No se confirma garnish flotante ni origen regional de la mezcla.

Para obtener el prompt completo autónomo, usa el objeto `abril_mexico` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="earl_grey"></a>
### Earl Grey — `earl_grey`

**Fuente:** Catálogo actual V7

**Datos de origen:** Té negro y esencia de bergamota.

**Detalle geométrico/material:** Create a clear/amber tea as shown. No lemon slice, peel, milk or floral garnish unless photographed.

**Movimiento:** Subtle steam when appropriate.

**No inventar / pendientes:** No garnish cítrico confirmado.

Para obtener el prompt completo autónomo, usa el objeto `earl_grey` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="mint"></a>
### Mint — `mint`

**Fuente:** Catálogo actual V7

**Datos de origen:** Té verde y menta.

**Detalle geométrico/material:** Match actual hue and vessel. Leaves are modeled in the cup only if visible in real product photographs; no decorative bouquet by default.

**Movimiento:** Subtle steam if hot.

**No inventar / pendientes:** Recipiente, garnish y tamaño por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `mint` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="chai_casa"></a>
### Chai de la casa — `chai_casa`

**Fuente:** Catálogo actual V7

**Datos de origen:** Blend de especias seleccionadas; mezcla exacta y base líquida no detalladas.

**Detalle geométrico/material:** Follow the actual product photo for cup, liquid color, opacity and surface. Do not invent cinnamon, clove, ginger, star anise, milk or spice props.

**Movimiento:** Steam only if photographed hot.

**No inventar / pendientes:** Mezcla, base y garnish por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `chai_casa` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="matcha_puro"></a>
### Matcha puro — `matcha_puro`

**Fuente:** Catálogo actual V7

**Datos de origen:** Matcha con base de leche o agua; ambas opciones aparecen en la carta.

**Detalle geométrico/material:** Match true Koffein vessel, matcha hue, viscosity, foam and surface. If both water and milk variants are real, model separate variant configurations; don't assume latte art or ceremonial bowl.

**Movimiento:** Slow surface swirl only if supported by preparation reference.

**No inventar / pendientes:** Base seleccionada, tamaños y recipiente por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `matcha_puro` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="cacao_50"></a>
### Semiamargo 50% cacao — `cacao_50`

**Fuente:** Catálogo actual V7

**Datos de origen:** Cacao natural tostado y molido con piloncillo; el nombre indica 50% semiamargo.

**Detalle geométrico/material:** Build a distinctive cacao drink with actual vessel, body opacity and surface from images. Do not add marshmallows, cinnamon, cream or chocolate shards.

**Movimiento:** Gentle steam if hot.

**No inventar / pendientes:** Fórmula, temperatura y toppings no especificados.

Para obtener el prompt completo autónomo, usa el objeto `cacao_50` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="cacao_cardamomo"></a>
### Fermentado con cardamomo — `cacao_cardamomo`

**Fuente:** Catálogo actual V7

**Datos de origen:** Cacao natural tostado y molido con piloncillo y cardamomo. No está claro qué describe 'fermentado'.

**Detalle geométrico/material:** Model cacao and cardamom only as shown in the real serving. Never depict a fermentation process or imply cardamom itself is fermented.

**Movimiento:** No fermentation animation; steam only if hot.

**No inventar / pendientes:** Significado de 'fermentado', receta y garnish por validar.

Para obtener el prompt completo autónomo, usa el objeto `cacao_cardamomo` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="cold_brew"></a>
### Cold Brew — `cold_brew`

**Fuente:** Catálogo actual V7

**Datos de origen:** Café, agua y hielo; hay discrepancia 288 ml / 18 oz.

**Detalle geométrico/material:** Use exact real vessel, coffee color, ice shape, fill height, meniscus and condensation from references. Do not infer serving volume from inconsistent menu units.

**Movimiento:** Subtle condensation and ice refraction; pouring only if reference supplied.

**No inventar / pendientes:** Volumen real por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `cold_brew` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="cold_brew_tonic"></a>
### Cold Brew Tonic — `cold_brew_tonic`

**Fuente:** Catálogo actual V7

**Datos de origen:** Cold Brew y agua tónica; la carta transcribe 200 ml + 15 oz con unidad dudosa.

**Detalle geométrico/material:** Match actual glass, layering and tonal gradient. Fine carbonation and separate liquid meshes only as seen; no citrus or herbs unless photographed.

**Movimiento:** Slow fine bubbles and restrained condensation.

**No inventar / pendientes:** Unidad, proporción y garnish por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `cold_brew_tonic` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="cold_brew_mineral"></a>
### Cold Brew Mineral — `cold_brew_mineral`

**Fuente:** Catálogo actual V7

**Datos de origen:** Cold Brew y agua mineral; cantidades con unidad dudosa.

**Detalle geométrico/material:** Recreate actual serving with photo-matched glass, transparent sparkling region and coffee body. Keep bubbles realistic and do not add garnish.

**Movimiento:** Slow carbonation bubbles.

**No inventar / pendientes:** Proporción, volumen y vaso por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `cold_brew_mineral` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="agua_mineral_nacional"></a>
### Agua mineral nacional — `agua_mineral_nacional`

**Fuente:** Catálogo actual V7

**Datos de origen:** Agua mineral; marca, envase y volumen no especificados.

**Detalle geométrico/material:** Use only real bottle/glass images. If none exist, leave unbranded neutral placeholder; do not invent packaging, label or brand.

**Movimiento:** Bubbles only if visible in actual pour.

**No inventar / pendientes:** Marca, envase y servicio por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `agua_mineral_nacional` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="agua_mineral_importada"></a>
### Agua mineral importada — `agua_mineral_importada`

**Fuente:** Catálogo actual V7

**Datos de origen:** Agua mineral; marca, país, recipiente y tamaño no indicados.

**Detalle geométrico/material:** Do not invent imported brand or country. Model exact packaging or glass from uploaded photos; otherwise hold as a neutral blockout.

**Movimiento:** No movement unless verified carbonated pour.

**No inventar / pendientes:** Marca, origen, envase y volumen desconocidos.

Para obtener el prompt completo autónomo, usa el objeto `agua_mineral_importada` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="agua_tonica"></a>
### Agua tónica — `agua_tonica`

**Fuente:** Catálogo actual V7

**Datos de origen:** Agua tónica; marca y presentación no especificadas.

**Detalle geométrico/material:** Reconstruct actual bottle or glass from photo. Transparent carbonated liquid, realistic vessel thickness; no cocktail garnish or brand artwork unless supplied.

**Movimiento:** Small carbonation only if served poured.

**No inventar / pendientes:** Marca y tamaño por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `agua_tonica` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="coca"></a>
### Coca regular / light — `coca`

**Fuente:** Catálogo actual V7

**Datos de origen:** Refresco regular o light; variante y presentación deben validarse.

**Detalle geométrico/material:** Model the photographed bottle, can or glass. Treat regular and light as separate variants only if Koffein confirms both. Use actual package art as texture; never generate labels.

**Movimiento:** Condensation and mild bubbles only if applicable.

**No inventar / pendientes:** Presentación y disponibilidad de las variantes por validar.

Para obtener el prompt completo autónomo, usa el objeto `coca` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="extra_espresso"></a>
### Carga de espresso · 1 oz — `extra_espresso`

**Fuente:** Catálogo actual V7

**Datos de origen:** Carga adicional de espresso; la carta reporta 1 oz, validar vigencia.

**Detalle geométrico/material:** Create a separate modular espresso add-on component, not a hero drink. Vessel/container must come from actual photo; keep it attachable to other drink compositions.

**Movimiento:** No standalone animation; optional short add-to-drink transition.

**No inventar / pendientes:** Recipiente y cantidad por validar.

Para obtener el prompt completo autónomo, usa el objeto `extra_espresso` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="chemex"></a>
### Chemex — `chemex`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Café preparado con método Chemex; receta y servicio no especificados.

**Detalle geométrico/material:** If equipment is visible, reconstruct the exact glass brewer, collar and tie from photos, all as separate meshes; otherwise model only the served coffee and confirmed cup.

**Movimiento:** Slow pour and drip only with real preparation images.

**No inventar / pendientes:** Modelo de brewer, receta y recipiente de servicio por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `chemex` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="aeropress"></a>
### AeroPress — `aeropress`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Café preparado con AeroPress; receta y servicio no especificados.

**Detalle geométrico/material:** Rebuild the actual AeroPress only if Koffein photographs show it: chamber, plunger, cap and components separated. Otherwise focus on final served coffee; no assumed model or brand revision.

**Movimiento:** Short press-down action only if actual workflow is provided.

**No inventar / pendientes:** Modelo y receta por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `aeropress` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="v60"></a>
### V60 — `v60`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Café preparado con V60; versión/material del dripper y receta no especificados.

**Detalle geométrico/material:** Model dripper ribs, filter, server and cup only from real references. Preserve material and shape; do not invent brand, size or pour-over recipe.

**Movimiento:** Thin controlled pour and drip only if photographed.

**No inventar / pendientes:** Dripper, material, receta y servicio por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `v60` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="prensa_francesa"></a>
### Prensa francesa — `prensa_francesa`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Café preparado con prensa francesa; tamaño y presentación no especificados.

**Detalle geométrico/material:** Reconstruct beaker, frame, lid, rod and mesh only if brewer is shown. Match material and proportions from photos; separate the final coffee vessel if it is distinct.

**Movimiento:** Plunger movement only if real preparation is documented.

**No inventar / pendientes:** Tamaño, material y presentación por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `prensa_francesa` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="golden_lavanda"></a>
### Golden Lavanda — `golden_lavanda`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Nombre y precio aparecen, pero ingredientes no están documentados.

**Detalle geométrico/material:** Use only the photographed brewed drink. Do not infer lavender, turmeric, citrus or flowers from the product name.

**Movimiento:** Steam only if actual service is hot.

**No inventar / pendientes:** Ingredientes y receta desconocidos.

Para obtener el prompt completo autónomo, usa el objeto `golden_lavanda` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="chai_herbal"></a>
### Chai Herbal — `chai_herbal`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Nombre de tisana; ingredientes específicos no transcritos.

**Detalle geométrico/material:** Match actual beverage photo. Do not add cinnamon, clove, ginger, star anise, milk or botanical garnish from generic chai assumptions.

**Movimiento:** Steam if hot and visible.

**No inventar / pendientes:** Ingredientes y base no documentados.

Para obtener el prompt completo autónomo, usa el objeto `chai_herbal` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="maracuya_tisana"></a>
### Maracuyá — `maracuya_tisana`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Tisana denominada Maracuyá; preparación no especificada.

**Detalle geométrico/material:** Match real infusion color, clarity, pulp and serving vessel only from photos. Do not add seeds, pulp, fruit slices, flowers or sweetener assumptions.

**Movimiento:** Only gentle infusion motion if shown.

**No inventar / pendientes:** Ingredientes, base y garnish por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `maracuya_tisana` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="moras_selva"></a>
### Moras de la Selva — `moras_selva`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Nombre de tisana; composición no especificada.

**Detalle geométrico/material:** Use real reference to determine hue, opacity and any visible solids. Do not infer berry varieties or garnish from the name.

**Movimiento:** Steam if hot or condensation if cold only as reference shows.

**No inventar / pendientes:** Mezcla, temperatura y presentación desconocidas.

Para obtener el prompt completo autónomo, usa el objeto `moras_selva` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="taro_caliente"></a>
### Taro caliente — `taro_caliente`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Bebida caliente denominada Taro; base y receta desconocidas.

**Detalle geométrico/material:** Match real color, texture, vessel and foam; do not assume dairy, purple intensity, sweetener or topping.

**Movimiento:** Subtle steam if visible.

**No inventar / pendientes:** Base, tamaños y toppings por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `taro_caliente` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="p_spice_caliente"></a>
### P. Spice caliente — `p_spice_caliente`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Abreviatura P. Spice; nombre completo e ingredientes desconocidos.

**Detalle geométrico/material:** Do not expand the abbreviation or assume Pumpkin Spice. Use image references only; with no photo create a neutral blockout, no spice props.

**Movimiento:** No ingredient animation; steam only if hot serving confirmed.

**No inventar / pendientes:** Nombre completo y receta pendientes.

Para obtener el prompt completo autónomo, usa el objeto `p_spice_caliente` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="chai_caliente"></a>
### Chai caliente — `chai_caliente`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Chai caliente; mezcla y base líquida no especificadas.

**Detalle geométrico/material:** Reconstruct exact cup, beverage hue and opacity from Koffein photo. Do not assume milk or spice garnish.

**Movimiento:** Gentle steam if photographed hot.

**No inventar / pendientes:** Mezcla, base y tamaño por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `chai_caliente` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="soda"></a>
### Soda — `soda`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Producto llamado Soda; tipo, marca, envase y gasificación no especificados.

**Detalle geométrico/material:** Do not assume cola, soda water, fountain soda or a can. Use only actual product image; otherwise keep unbranded placeholder.

**Movimiento:** No motion except verified bubbles.

**No inventar / pendientes:** Identidad del producto desconocida.

Para obtener el prompt completo autónomo, usa el objeto `soda` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="frappe_chai"></a>
### Frappé Chai — `frappe_chai`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Frappé de chai; base y toppings no indicados.

**Detalle geométrico/material:** Match blended texture, exact glass and color from photos. Do not add whipped cream, cinnamon, drizzle or straw style unless visible.

**Movimiento:** Subtle condensation.

**No inventar / pendientes:** Base y toppings pendientes.

Para obtener el prompt completo autónomo, usa el objeto `frappe_chai` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="frappe_taro"></a>
### Frappé Taro — `frappe_taro`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Frappé de taro; receta y toppings no indicados.

**Detalle geométrico/material:** Use actual photo for color and viscosity; do not assume purple hue, dairy, pearls, whipped cream or drizzle.

**Movimiento:** Subtle condensation.

**No inventar / pendientes:** Base, color y toppings por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `frappe_taro` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="frappe_pumpkin"></a>
### Frappé Pumpkin Spice — `frappe_pumpkin`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Frappé Pumpkin Spice; composición no detallada.

**Detalle geométrico/material:** Match actual Koffein photo. Do not add pumpkin puree, cinnamon, whipped cream or caramel unless visible/confirmed.

**Movimiento:** Condensation only if shown.

**No inventar / pendientes:** Receta y toppings por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `frappe_pumpkin` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="smoothie_mango"></a>
### Smoothie Mango — `smoothie_mango`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Smoothie de mango; solo el nombre está identificado.

**Detalle geométrico/material:** Use actual product photo to match hue, viscosity, glass and visible pulp. Do not assume yogurt, milk, ice, seeds, fruit chunks or garnish.

**Movimiento:** Optional condensation; no decorative fruit.

**No inventar / pendientes:** Base y receta no indicadas.

Para obtener el prompt completo autónomo, usa el objeto `smoothie_mango` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="smoothie_fresa"></a>
### Smoothie Fresa — `smoothie_fresa`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Smoothie de fresa; solo el nombre está identificado.

**Detalle geométrico/material:** Match actual red/pink hue, texture and vessel. Do not assume dairy, yogurt, seeds, cream, strawberry slices or garnish.

**Movimiento:** Subtle condensation only.

**No inventar / pendientes:** Base y receta no indicadas.

Para obtener el prompt completo autónomo, usa el objeto `smoothie_fresa` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="matcha_usucha"></a>
### Matcha Usucha — `matcha_usucha`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Variante denominada Usucha; receta propia de Koffein y origen/grade no especificados.

**Detalle geométrico/material:** Reconstruct exact Koffein presentation. Only model bowl, whisk, serving water or foam if present in real image; do not assume ceremonial Japanese setup.

**Movimiento:** Surface swirl only if observed.

**No inventar / pendientes:** Receta, utensilios y procedencia por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `matcha_usucha` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="matcha_koicha"></a>
### Matcha Koicha — `matcha_koicha`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Variante denominada Koicha; consistencia y receta de Koffein no confirmadas.

**Detalle geométrico/material:** Use actual photo for serving vessel, viscosity, color and volume. Do not infer traditional ratios or a ceremonial bowl solely from the name.

**Movimiento:** No default foam; subtle surface motion only if photographed.

**No inventar / pendientes:** Definición de variante y preparación por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `matcha_koicha` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="matcha_frappe"></a>
### Matcha Frappé — `matcha_frappe`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Frappé de matcha; base y toppings no descritos.

**Detalle geométrico/material:** Match green color, frozen texture, glass and garnish only from actual photo. Do not add whipped cream, pearls, vanilla or matcha dust unless visible.

**Movimiento:** Subtle condensation.

**No inventar / pendientes:** Base y toppings por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `matcha_frappe` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="matcha_caliente"></a>
### Matcha caliente — `matcha_caliente`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Matcha caliente; base no especificada.

**Detalle geométrico/material:** Reconstruct exact vessel, drink opacity, green tone and surface. Do not assume milk versus water; link to separate variant only when confirmed.

**Movimiento:** Soft steam if hot.

**No inventar / pendientes:** Base y relación con Matcha puro por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `matcha_caliente` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="cacao_clasico"></a>
### Cacao clásico — `cacao_clasico`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Cacao clásico; receta no documentada en esta fuente.

**Detalle geométrico/material:** Use actual image to define vessel, color, opacity and finish. Do not assume milk, piloncillo, cacao percentage or toppings. Keep separate from V7 Semiamargo 50% until reconciled.

**Movimiento:** Steam if hot and visible.

**No inventar / pendientes:** Relación con Semiamargo 50% y receta por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `cacao_clasico` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="cacao_fermentado"></a>
### Cacao fermentado — `cacao_fermentado`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Nombre de carta; proceso y composición no detallados.

**Detalle geométrico/material:** Model the actual beverage from reference. Do not add fermentation vessel, fermentation bubbles or process symbolism without evidence.

**Movimiento:** No fermentation animation.

**No inventar / pendientes:** Relación con V7 Fermentado con cardamomo por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `cacao_fermentado` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="cacao_cardamomo_legacy"></a>
### Cacao cardamomo — `cacao_cardamomo_legacy`

**Fuente:** Carta histórica transcrita

**Datos de origen:** Nombre listado; detalles de receta no transcritos.

**Detalle geométrico/material:** Use actual photo for surface and garnish. Do not assume cardamom is ground, infused, fermented or sprinkled until confirmed.

**Movimiento:** No spice particle loop.

**No inventar / pendientes:** Relación con V7 Fermentado con cardamomo por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `cacao_cardamomo_legacy` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="bagel_serrano"></a>
### Bagel Serrano — `bagel_serrano`

**Fuente:** Alimentos · segunda carta transcrita

**Datos de origen:** Base de queso crema; jamón serrano, tomate, cebolla morada y pesto de albahaca.

**Detalle geométrico/material:** Model a realistic bagel sandwich with exact bread crust, crumb, cut orientation and filling stack from photos. Include only cream-cheese base, jamón serrano, tomato, red onion and basil pesto. Make fillings naturally compressed with true moisture; no lettuce or extras.

**Movimiento:** Slow 360 turntable; no floating ingredients.

**No inventar / pendientes:** Tipo de bagel, cantidades y precio tienen versiones históricas distintas.

Para obtener el prompt completo autónomo, usa el objeto `bagel_serrano` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="bagel_vegetariano"></a>
### Bagel Vegetariano — `bagel_vegetariano`

**Fuente:** Alimentos · segunda carta transcrita

**Datos de origen:** Base de queso crema; calabaza asada, champiñón asado, cebolla morada, aderezo casero y sauerkraut.

**Detalle geométrico/material:** Create the exact vegetarian bagel from real references. Include cream cheese, roasted squash, roasted mushrooms, red onion, house dressing and sauerkraut only. Preserve roast marks and real vegetable geometry; no avocado or greens unless photographed.

**Movimiento:** Slow turntable, static food geometry.

**No inventar / pendientes:** Tipo de calabaza, receta del aderezo y cantidades por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `bagel_vegetariano` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="bagel_pavo"></a>
### Bagel Pavo — `bagel_pavo`

**Fuente:** Alimentos · segunda carta transcrita

**Datos de origen:** Base de queso crema; pechuga de pavo, cebolla morada, aguacate, lechuga y sauerkraut.

**Detalle geométrico/material:** Use reference for bagel shape, cut, height and plate. Include cream cheese, turkey breast, red onion, avocado, lettuce and sauerkraut only. Natural folded turkey and fresh avocado cross-sections; no tomato.

**Movimiento:** Slow turntable.

**No inventar / pendientes:** Cantidades, pan y montaje exacto por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `bagel_pavo` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="bagel_roast_beef"></a>
### Bagel Roast Beef — `bagel_roast_beef`

**Fuente:** Alimentos · segunda carta transcrita

**Datos de origen:** Base de queso crema; roast beef, espinaca, cebolla morada, tomate y aguacate.

**Detalle geométrico/material:** Match bread, cut and filling arrangement precisely. Model roast beef fine grain, spinach, red onion, tomato and avocado with realistic moisture and separate layers. Do not add mustard or pickles.

**Movimiento:** Slow turntable.

**No inventar / pendientes:** Corte de carne, cantidades y montaje por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `bagel_roast_beef` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="bagel_salmon"></a>
### Bagel Salmón — `bagel_salmon`

**Fuente:** Alimentos · segunda carta transcrita

**Datos de origen:** Base de queso crema; salmón ahumado, alcaparras, cebolla morada, tomate, pimienta negra y pepino.

**Detalle geométrico/material:** Build the exact salmon bagel from real image. Include cream cheese, smoked salmon folds, capers, red onion, tomato, black pepper and cucumber only. No dill, lemon or extra greens unless shown.

**Movimiento:** Slow product rotation with restrained specular detail.

**No inventar / pendientes:** Cantidades y corte de salmón por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `bagel_salmon` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="bowl_mediterraneo"></a>
### Bowl Mediterráneo — `bowl_mediterraneo`

**Fuente:** Alimentos · carta transcrita

**Datos de origen:** Espinaca, manzana, arándano deshidratado, frambuesa, queso de cabra, ajonjolí, almendra y aderezo casero; parte de texto está oculta.

**Detalle geométrico/material:** Model a composed bowl with only spinach, apple, dried cranberry, raspberry, goat cheese, sesame, almond and house dressing. Use natural leaf shapes, fruit slices and cheese texture; leave obscured ingredients out rather than guessing.

**Movimiento:** Gentle turntable; no floating food.

**No inventar / pendientes:** Transcripción parcialmente oculta; no completar ingredientes.

Para obtener el prompt completo autónomo, usa el objeto `bowl_mediterraneo` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="bowl_pollo_cesar_provisional"></a>
### Bowl de pollo César (nombre provisional) — `bowl_pollo_cesar_provisional`

**Fuente:** Alimentos · carta transcrita

**Datos de origen:** Mix de lechugas, pollo asado, tomate cherry, aderezo César casero, parmesano y crutones con especias; nombre comercial ilegible.

**Detalle geométrico/material:** Create a bowl using only mixed lettuce, roasted chicken, cherry tomato, house Caesar dressing, parmesan and seasoned croutons. Use photos for portion size, bowl, ingredient layout and dressing thickness. Do not print a name in the image.

**Movimiento:** Slow turntable.

**No inventar / pendientes:** Nombre comercial, cantidades, aderezo y mezcla de especias por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `bowl_pollo_cesar_provisional` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="cheesecake"></a>
### Cheesecake — `cheesecake`

**Fuente:** Postres · carta transcrita

**Datos de origen:** Cheesecake; tipo, receta y toppings no especificados.

**Detalle geométrico/material:** Match exact slice/whole-cake proportions, crust, filling height, cut face, surface, plate and portion from photos. Do not assume New York style, berry topping, sauce or garnish.

**Movimiento:** Slow 360 turntable.

**No inventar / pendientes:** Variedad y decoración no documentadas; precio histórico en conflicto.

Para obtener el prompt completo autónomo, usa el objeto `cheesecake` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="strudel_manzana"></a>
### Strudel de manzana — `strudel_manzana`

**Fuente:** Postres · carta transcrita

**Datos de origen:** Strudel de manzana; helado de vainilla opcional en una transcripción.

**Detalle geométrico/material:** Recreate the exact pastry layers and cut from reference. Model apple filling only where visible. Create vanilla ice cream as a separate optional mesh/variant, not merged into the pastry. No caramel, sugar dust or cinnamon unless photographed.

**Movimiento:** Optional subtle ice-cream melt in add-on variant.

**No inventar / pendientes:** Confirmar si helado adicional corresponde al extra y cantidad.

Para obtener el prompt completo autónomo, usa el objeto `strudel_manzana` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="panque"></a>
### Panqué — `panque`

**Fuente:** Postres · carta transcrita

**Datos de origen:** Panqué; sabor no identificado.

**Detalle geométrico/material:** Match exact loaf/slice silhouette, crumb, crust and plate. Do not infer carrot, banana, chocolate, nuts or icing, even if a visitor review mentions carrot cake.

**Movimiento:** Slow rotation.

**No inventar / pendientes:** Sabor y receta por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `panque` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="brownie"></a>
### Brownie — `brownie`

**Fuente:** Postres · carta transcrita

**Datos de origen:** Brownie; receta y toppings no especificados.

**Detalle geométrico/material:** Create exact portion from photo: dense interior, baked top and edges only as visible. No walnuts, chips, sauce, powdered sugar or ice cream unless reference confirms.

**Movimiento:** Slow turntable.

**No inventar / pendientes:** Toppings y receta desconocidos.

Para obtener el prompt completo autónomo, usa el objeto `brownie` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="galleta_unidad"></a>
### Galleta (1 pieza) — `galleta_unidad`

**Fuente:** Postres · carta transcrita

**Datos de origen:** Una galleta; variedad y sabor no identificados.

**Detalle geométrico/material:** Match diameter, thickness, spread, texture and bake color from product photo. Do not infer chocolate chips, oats, nuts or filling.

**Movimiento:** Single-cookie slow turntable.

**No inventar / pendientes:** Tipo/sabor e ingredientes no identificados.

Para obtener el prompt completo autónomo, usa el objeto `galleta_unidad` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="galletas_tres"></a>
### Galletas (3 piezas) — `galletas_tres`

**Fuente:** Postres · carta transcrita

**Datos de origen:** Tres galletas; variedad y sabor no identificados.

**Detalle geométrico/material:** Model exactly three cookies with small natural batch variation, matching real shape and surface. Do not add inclusions not visible or confirmed.

**Movimiento:** Turntable; keep three cookie meshes separate.

**No inventar / pendientes:** Confirmar si las tres piezas son la misma variedad que la unidad.

Para obtener el prompt completo autónomo, usa el objeto `galletas_tres` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="pie_limon"></a>
### Pie de limón — `pie_limon`

**Fuente:** Postres · carta transcrita

**Datos de origen:** Pie de limón; receta, base y cobertura no especificadas.

**Detalle geométrico/material:** Match the actual slice geometry, filling hue, crust depth, cut edges and plate. Do not assume meringue, zest, whipped cream or brûlée finish unless visible.

**Movimiento:** Slow product rotation.

**No inventar / pendientes:** Base y cobertura por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `pie_limon` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="cafe_bourbune_ambar"></a>
### Café Bourbune Ámbar — `cafe_bourbune_ambar`

**Fuente:** Café empacado · ficha proporcionada

**Datos de origen:** Proceso natural; cultivado en Puebla; precio/rango de presentaciones aportado, pero el empaque oficial debe usarse como referencia.

**Detalle geométrico/material:** Rebuild exact Koffein coffee bag from official packaging photographs. Use label art as supplied texture, preserve exact spelling and typography, model flexible film/paper, seals, folds and gusset. Never generate a logo or readable label text.

**Movimiento:** Slow 360 bag rotation.

**No inventar / pendientes:** Foto del empaque y datos del lote/gramaje deben validarse.

Para obtener el prompt completo autónomo, usa el objeto `cafe_bourbune_ambar` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="cafe_dinastia_altamirano"></a>
### Café Dinastía Altamirano — `cafe_dinastia_altamirano`

**Fuente:** Café empacado · ficha proporcionada

**Datos de origen:** Proceso lavado; cultivado en Veracruz; usar empaque oficial y datos confirmados.

**Detalle geométrico/material:** Create an accurate physical model of the actual coffee bag from official photos. Keep seams, folds, bottom gusset, label dimensions and finish true to source. Do not invent producer, variety, altitude, notes or label text.

**Movimiento:** Slow 360 rotation.

**No inventar / pendientes:** Validar ficha del productor y fotografía oficial.

Para obtener el prompt completo autónomo, usa el objeto `cafe_dinastia_altamirano` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="cafe_el_mirador"></a>
### Café El Mirador — `cafe_el_mirador`

**Fuente:** Café empacado · ficha proporcionada

**Datos de origen:** Proceso lavado; Zapotitlán de Méndez, Puebla; stock/presentación por verificar.

**Detalle geométrico/material:** Use official bag photo as exact source for packaging silhouette and printed graphics. Model flexible material and label as a separate texture; do not create invented tasting notes, dates or typography.

**Movimiento:** Slow 360 rotation.

**No inventar / pendientes:** Confirmar existencia, gramaje y empaque.

Para obtener el prompt completo autónomo, usa el objeto `cafe_el_mirador` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="extra_helado"></a>
### Extra: helado — `extra_helado`

**Fuente:** Extra · carta transcrita

**Datos de origen:** Helado como extra; también se menciona vainilla opcional para strudel.

**Detalle geométrico/material:** Create a modular scoop only from actual reference. Match scoop count, shape, color, melt and dish. Keep separate from dessert model; do not assume vanilla unless confirmed for this product.

**Movimiento:** Optional melt in dessert composition only.

**No inventar / pendientes:** Sabor, tamaño y diferencia de porción por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `extra_helado` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="extra_leche_vegetal"></a>
### Extra: leche vegetal — `extra_leche_vegetal`

**Fuente:** Extra · carta transcrita

**Datos de origen:** Leche vegetal; tipo y marca no especificados.

**Detalle geométrico/material:** Create a neutral pourable milk component for the drink configurator. Do not label as oat, soy, almond or coconut without evidence. Match color and foam only from real photos.

**Movimiento:** Optional short pour stream.

**No inventar / pendientes:** Tipo, marca y posibilidad de texturizado por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `extra_leche_vegetal` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="extra_chiles_soya"></a>
### Extra: chiles en soya — `extra_chiles_soya`

**Fuente:** Aderezo · carta transcrita

**Datos de origen:** Nombre de aderezo; receta y recipiente no especificados.

**Detalle geométrico/material:** Model a small condiment component only from real reference. Match sauce color, chili pieces, thickness and container; do not infer chili variety, seeds or bottle branding.

**Movimiento:** No loop unless actual pour photo exists.

**No inventar / pendientes:** Receta, recipiente y alérgenos por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `extra_chiles_soya` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

---

<a id="extra_honey_mustard"></a>
### Extra: Honey Mustard — `extra_honey_mustard`

**Fuente:** Aderezo · carta transcrita

**Datos de origen:** Aderezo Honey Mustard; receta y recipiente no indicados.

**Detalle geométrico/material:** Create a small sauce/ramekin mesh from photo reference, matching color, viscosity and serving amount. Do not add mustard grains, herbs or honey drizzle unless visible.

**Movimiento:** No motion; optional pour only when photographed.

**No inventar / pendientes:** Receta, alérgenos y tamaño por confirmar.

Para obtener el prompt completo autónomo, usa el objeto `extra_honey_mustard` en el JSON: su campo `full_prompt` ya contiene el estándar técnico, este brief y las exclusiones.

## Productos deliberadamente excluidos

- Tercer smoothie de la transcripción antigua: nombre ilegible.
- Nombre comercial del segundo bowl: ilegible; se registra provisionalmente por sus ingredientes, sin inventar un nombre oficial.
- Registros “A / Aa / Aaa” u otros productos cuyo nombre no se puede identificar.

## Posibles duplicados que no se fusionan sin confirmación

- Matcha puro vs. Usucha / Koicha / Matcha Frappé / Matcha caliente.
- Semiamargo 50% cacao vs. Cacao clásico.
- Fermentado con cardamomo vs. Cacao fermentado / Cacao cardamomo.
- Chai de la casa vs. Chai Herbal / Chai caliente / Frappé Chai.

## Entrega por producto

Cada producto tendrá su propio archivo Blender, su exportación GLB, materiales, texturas, cámaras, animación y QA bajo assets/products/<product_id>/. El visor web puede ser compartido, pero la geometría y presentación no.
