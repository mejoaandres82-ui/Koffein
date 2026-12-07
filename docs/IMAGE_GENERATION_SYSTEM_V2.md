# Koffein — Image Generation System V2

**Status:** working production standard  
**Owner project:** Koffein Casa Tostadora  
**Output workflow:** ChatGPT Image Generation → Canva → product asset library → future Blender / Three.js  
**Generation budget:** two image generations per product

## 1. Source-of-truth hierarchy

Use sources in this order. Lower levels must never override higher ones.

1. `archive/design-system/koffein_visual_ruleset_v1_2.json` — current Koffein visual identity and digital-menu rules. It is the primary brand-design authority.
2. `catalog/koffein_content_model_v7.json` — product names and approved catalogue facts. Treat fields marked pending/verify as unconfirmed.
3. Original Koffein product photographs uploaded to `assets/product-intake/incoming/` and later approved into the relevant asset folders — visual authority for the actual serving, vessel, fill level, texture, surface, visible garnish and packaging.
4. This document — production method for generated image assets.
5. External reference repositories listed below — reusable methods only; never override Koffein-specific source material.

Do not silently reconcile older menu transcriptions with V7. Do not infer ingredients, recipes, vessel types, dimensions, serving sizes, origins, tasting notes or preparation ratios from a product name.

## 2. Koffein visual identity

Koffein is a specialty coffee roastery and café. Its brand idea is **“El arte de hacer café”** and its positioning combines specialty coffee, roastery craft, origin, artisanal kitchen and contemporary hospitality.

Use the existing visual ruleset, not a generic coffee-shop aesthetic:

- Paper cream: `#F3E9DF`
- Warm white: `#FAF8F4`
- Espresso: `#2B211D`
- Roastery terracotta: `#A9572B`
- Olive leaf: `#78865D`
- Petrol blue: `#19363C`
- Muted clay: `#C9A990`
- Soft sand: `#E7D7C9`

The brand can alternate between warm light editorial compositions and darker, dramatic product photography. Dark espresso/amber/copper lighting is a campaign treatment, not a mandatory background for every image. Keep materials tactile and natural; prefer controlled daylight or studio light, close framing, clear product hierarchy and restrained props. Avoid generic stock photography, excessive saturation, plastic-looking highlights, futuristic/neon environments and props that do not belong to the real product.

Never synthesize or redraw the official Koffein logo. Add the real logo separately in Canva, using the official source asset.

## 3. External repository methods adopted

These repositories are references for methods, not dependencies that are directly connected to ChatGPT Image Generation.

### A. RefCamera — reference-role separation
Repository: https://github.com/MJorgin/refcamera  
License reported by repository: MIT.

Adopt its central method: give each reference image one narrow responsibility rather than mixing multiple moodboard references.

For Koffein:
- **Product anchor:** real Koffein product photo; controls product identity, vessel, liquid, proportions and visible details.
- **Composition reference (optional):** controls framing, camera angle, crop and visual hierarchy only.
- **Lighting/material reference (optional):** controls light quality, surface, color treatment and atmosphere only.

Never let a lighting reference replace the product, or a composition reference introduce an unrelated vessel or garnish. RefCamera describes these as separate geometry/composition, surface, and identity/material anchors.

### B. Codex QIYU Image Workflow — production gates and QA
Repository: https://github.com/QIYU-JACKMAN/codexQIYU-image-workflow  
License reported by repository: MIT.

Adopt the production sequence:
1. Assign the responsibility of each output.
2. Lock known product facts and unknowns.
3. Prepare the generation plan and prompts.
4. Review the prompts before generation.
5. Generate only the approved assets.
6. Inspect each result against the source photograph and brief.
7. Retry or edit only the failed asset; do not regenerate accepted assets.
8. Record final prompt, reference sources, approval and asset path.

### C. Editorial UI Design Tokens — layout discipline
Repository: https://github.com/eliodengdeng/editorial-ui-design-tokens  
License reported by repository: MIT.

Use its editorial-interface approach as inspiration for the Canva/menu composition system: magazine-like hierarchy, generous spacing, disciplined grids and restrained surfaces. This is primarily a layout/UI reference, not a product-photo generator. Preserve Koffein's own ruleset as the source of truth.

### D. AutoProductImagery — future automation reference only
Repository: https://github.com/Codethier/autoproductimagery  
Repository describes product-specific jobs, reusable references and multi-step image pipelines. It is powered by Vercel AI Gateway. Study its per-product job separation and pipeline design, but do not add it to the current two-generation ChatGPT workflow or configure API billing for this project.

## 4. The two-generation contract per product

Every product receives exactly two planned generations:

### Generation 1 — Editorial Product
- One standalone, premium product photograph.
- One product only; no collage, panels or secondary scenes.
- Preferred portrait 4:5 for menu product detail.
- Real product photograph is the identity anchor.
- Product must dominate the composition.
- Composition and lighting may vary by product, but brand identity remains consistent.

### Generation 2 — Three-Zone Lookbook
- One single landscape image, not three separate output files.
- Exactly three photographic zones in one intentional editorial layout.
- Default grid: left zone occupies 50% width and full height; right side has two stacked zones, each occupying 50% width and half height.
- Very narrow, clean gutters separate the three zones.
- Each zone must contain one distinct photographic moment, not duplicated crops.
- The actual product must remain faithful to the uploaded reference wherever it appears.
- The lookbook must have no captions, generated typography, numbering, fake logos or watermarks.
- Preferred landscape 3:2.

Use the three zones for product-specific visual information. For a beverage, a safe default is: (1) complete product hero/perspective, (2) surface or texture detail confirmed by the photo, (3) a real preparation/process scene that does not claim Koffein's unverified recipe. Do not force a milk-pour, crema or garnish into a beverage that does not have it.

## 5. Reference-image contract

When the image-generation interface accepts multiple references, label their duties explicitly in the prompt:

- **REFERENCE 1 — PRODUCT IDENTITY:** preserve exact product appearance, vessel, proportions, fill level, ingredients visible, texture and presentation.
- **REFERENCE 2 — COMPOSITION ONLY:** borrow only camera placement, crop, zone layout and hierarchy. Do not copy its product, vessel, label or ingredients.
- **REFERENCE 3 — LIGHT / MATERIAL ONLY:** borrow only light direction, contrast, color atmosphere and surface treatment. Do not copy its subject or brand.

Use only references that materially help. One strong real product photo is better than a large, contradictory moodboard. If no real product photo exists, mark the generated image as a concept/placeholder and do not present it as the actual serving.

## 6. Prompt template — Generation 1

Replace bracketed fields only with verified information.

```text
Create ONE premium editorial product photograph of Koffein's [PRODUCT NAME].

REFERENCE 1 — PRODUCT IDENTITY:
Use the uploaded real Koffein product photograph as the absolute source of truth. Preserve the exact visible vessel, shape, proportions, fill level, liquid/food appearance, texture, surface, visible ingredients and presentation. Do not add, remove, beautify or invent physical details.

KOFFEIN ART DIRECTION:
Contemporary specialty-coffee editorial photography; tactile natural materials; refined composition; authentic color; restrained styling; premium but approachable hospitality. Use the established Koffein visual identity. Select a light editorial or dark dramatic environment only when it supports this product and remains within the Koffein ruleset.

COMPOSITION:
One product only, clearly dominant, carefully framed, realistic camera perspective, natural reflections and credible food/beverage photography. [ASPECT RATIO].

OUTPUT:
One standalone photograph only. No collage, panels, text, labels, fake logo, watermark, invented garnish, additional product or unsupported brand claims.
```

## 7. Prompt template — Generation 2

```text
Create ONE single landscape editorial lookbook image for Koffein's [PRODUCT NAME], using the uploaded real product photograph as the absolute product reference.

IMPORTANT:
The output is ONE image with EXACTLY THREE clearly separated photographic zones. Do not create three files, a random collage, a contact sheet or floating images.

LAYOUT:
- LEFT ZONE: 50% of the canvas width, full height. The complete real product in its original vessel/presentation; the main visual anchor.
- TOP-RIGHT ZONE: 50% of canvas width and half height. A distinct close-up, surface, texture or top view that is actually supported by the product reference.
- BOTTOM-RIGHT ZONE: 50% of canvas width and half height. A distinct product-specific process, preparation or context scene. Do not invent Koffein's exact recipe, tools, ratios or venue details.

Separate zones with very narrow, precise gutters. Each zone must be a separate, complete photographic composition with a different camera moment. No repeated image or duplicate crop.

Preserve the actual product's visible identity wherever it appears. Apply Koffein's approved editorial identity and color rules. Keep light, materials and contrast coherent across all zones.

OUTPUT:
One horizontal 3:2 image, exactly three photographic zones. No text, caption, number, fake logo, watermark or decorative border outside the composition.
```

## 8. Quality gate — approve or reject

Approve only if all required checks pass:

- Product identity matches the real reference.
- Vessel, silhouette, proportions and serving presentation have not changed.
- No unconfirmed ingredient, garnish, foam, latte art, topping or recipe detail was added.
- Product remains legible and visually dominant.
- Light, color and material treatment fits the Koffein ruleset.
- The hero is one standalone photo.
- The lookbook is one image with exactly three clearly defined zones.
- The three lookbook zones show distinct, relevant moments.
- No generated text, fake brand or distorted packaging appears.
- Output can be cropped for mobile use without cutting off the product.

If one check fails, revise only the affected image with a targeted edit or regenerate that one output. Keep already approved outputs unchanged.

## 9. Asset naming and delivery

Use:
- `<product-id>__editorial-hero.png`
- `<product-id>__three-zone-lookbook.png`

Store source references separately from generated outputs. Keep generated concepts in a pending-review state until approved. Never overwrite original product photographs. Add the real brand logo and accurate product text separately in Canva.

## 10. Scope and integration limits

- ChatGPT Image Generation remains the image-generation interface selected for this phase.
- Canva is used for organization, layout, typography, logo placement, cropping and final exports.
- GitHub stores the brand rules, product facts, prompts, reference manifest and approved assets.
- The external repositories above inform the workflow; their code is not automatically executed inside ChatGPT Image Generation.
- This phase does not require paid generation APIs, ComfyUI nodes or a new cloud image-generation account.
- Blender/Three.js remain a separate future 3D production pipeline; generated 2D assets do not constitute finished 3D models.
