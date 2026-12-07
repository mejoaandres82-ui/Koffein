# Koffein V13 — Synthetic demo environment

**Mode:** `DEMO_ONLY`  
**Scope:** menu, sample commerce, product details and procedural 3D  
**Production status:** not approved; not deployed; no live checkout

## Why this mode exists

This environment is intended to demonstrate the complete customer journey while some operational data is still unknown or awaiting confirmation. Missing dimensions, recipes, serving sizes, variants and prices may be generated for demonstration, but every generated value must remain visibly and structurally synthetic.

The demo catalogue is not a source of truth for Koffein's real service. It must never be used to make purchasing, consumption, allergen, nutrition, stock or product-identity claims.

## Sample data inventory

The current catalogue contains **30 records**:

- 27 menu samples across espresso, milk beverages, tea, matcha, cacao, cold drinks, sodas and extras.
- 3 retail coffee samples: Bourbune Ámbar, Dinastía Altamirano and El Mirador.
- 7 archetypes: `espresso_beverage`, `espresso_milk_beverage`, `tea_infusion`, `matcha_beverage`, `cacao_beverage`, `cold_beverage` and `coffee_bag`.
- 6 reusable parametric vessel/packaging base profiles, combined with **27 individual menu-vessel silhouette variants** and a unique retail-pouch direction for each of the three coffee samples.
- 30 product-specific styling maps with distinct surface finishes, drink-top treatments, botanical/citrus/spice details, ice/carbonation and three retail-package label systems.
- Automated coverage currently expects **19 distinct top treatments**, **19 garnish treatments** and **27 unique vessel silhouette variants**.

Sample prices, presentation variants, portion sizes, ingredient quantities, recipe ratios, liquid fill levels, vessel dimensions, material values and packaging dimensions are synthetic. Retail product-page links are retained as official references, but synthetic variant IDs and prices are never WooCommerce IDs or offers.

## Files and generation pathway

| Purpose | Path |
|---|---|
| Demo catalogue | `catalog/demo-commerce-catalog.v1.json` |
| Parametric profile library | `catalog/3d-scenes/demo-product-profiles.v1.json` |
| Product scene registry | `catalog/3d-scenes/generated-demo/demo-scene-registry.v1.json` |
| Per-product JSON scene specs | `catalog/3d-scenes/generated-demo/*.scene.json` |
| Scene spec factory | `tools/scene-spec/create-demo-product-scenes.mjs` |
| Blender builder | `tools/blender/build_product_scene.py` |
| Batch Blender runner | `tools/blender/build_demo_product_batch.py` |
| Contract validator (no Blender required) | `tools/blender/validate_demo_scenes.py` |
| Batch QA summary | `assets/products/_demo-factory/demo-build-summary.v1.json` |
| Individual GLB | `assets/products/demo_<product-id>/exports/demo_<product-id>__DEMO.glb` |
| Individual editorial hero | `assets/products/demo_<product-id>/renders/demo_<product-id>__DEMO__editorial-hero.png` |
| Individual QA report | `assets/products/demo_<product-id>/qa/demo_<product-id>__DEMO__build-report.json` |

The factory derives one independent scene specification per catalogue record, resolves an archetype-specific procedural profile, builds a product-specific mesh, exports a GLB and writes QA provenance. A demo cup is not a recolored copy of a glass or bag: each archetype uses its own synthetic profile and geometry path.

The premium-lookdev batch is designed to build **30 individual GLBs and 30 individual 4:5 editorial hero renders (1200 × 1500 px)** from the same Blender scene for every record. The vessel profiles receive controlled per-product silhouette transformations (height, base width, rim width and body curvature) rather than relying on recoloring alone. Product direction separates espresso crema, cappuccino rosetta, flat-white heart, latte leaf, mocha/cacao dust, affogato gelato, matcha whisk patterns, botanical infusions, citrus wheels, carbonation and ice, plus three separately labelled synthetic retail pouches. Vessel finishes include satin charcoal, ivory glaze, rose, sage and wabi-sabi sand. Blender material nodes include controlled roughness, coat, transmission, subsurface and procedural microtexture for rendered look-development; portable GLB output preserves glTF PBR material factors, while Blender-only procedural bump detail is not claimed to be baked into the GLB.

The earlier structural batch built **30 of 30 GLBs** (approximately 12.2 MB total). Each of those GLBs passed the Khronos structural validator with zero errors and zero warnings. That proves the file/container and glTF structure passed the validator; it does **not** prove visual realism, physical accuracy, collision-free geometry, correct service dimensions or resemblance to a real Koffein product. Human product approval remains false.


### Look-development references

- [Blender Principled BSDF](https://docs.blender.org/manual/en/latest/render/shader_nodes/shader/principled.html) — roughness, coat, transmission and subsurface controls used in the studio-render materials.
- [Khronos glTF 2.0 specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) — portable metallic-roughness PBR material model used by GLB assets.
- [Khronos glTF Sample Viewer](https://github.khronos.org/glTF-Sample-Viewer-Release/) — reference viewer for checking portable glTF presentation.

The Blender render may show procedural bump/noise that is not baked into the exported GLB; the viewer model retains portable glTF PBR factors and geometric details. This distinction is intentional and prevents promising identical shader features between the render and realtime viewer.

## Customer-facing demo commerce

`assets/js/koffein-commerce-ui.v13.mjs` reads the local synthetic catalogue and provides:

- Synthetic presentation selection on the menu cards and coffee-origin cards.
- A local sample cart with quantity changes, removal and sample subtotal.
- A sample fulfilment choice and a locally generated demo order reference.
- Explicit DEMO labels on prices, recipes and the order outcome.

This sample cart uses local browser storage only. It does not call WooCommerce Cart or Checkout endpoints, does not create a real order, does not reserve stock, does not request customer details and does not process payments. Delivery fees are simulated. The separate Cart-Token client remains isolated and is not wired to this demo flow.

The existing WooCommerce catalogue connector remains read-only. Official shop variants and product pages are separate from the generated sample variants. Do not relabel sample values as live values or connect sample variant IDs to the store.

## Separate 3D viewer and publication boundary

`assets/js/koffein-demo-product-viewer.v13.js` loads only `__DEMO.glb` files from `assets/products/demo_<id>/exports/`. It does not read or modify `assets/models/koffein-product-models.v13.json`.

Demo GLBs must never be added to the approved public viewer manifest. The production viewer remains restricted to approved GLBs and existing evidence/QA gates. A successful Khronos validation is a structural pass, not approval.

## Non-negotiable boundaries

- Keep `mode: "DEMO_ONLY"`, `simulation_only: true` and `public_viewer_registration: false`.
- Do not send demo cart mutations to WooCommerce, kitchen operations, suppliers, inventory or payment providers.
- Do not use synthetic ingredients, recipes or allergen flags for food safety or consumption guidance.
- Do not claim synthetic geometry, dimensions, cup materials or packaging describe real Koffein equipment.
- Product-photo intake remains paused: no uploads, scanning or indexing of new photographs. Historical files remain untouched.
- Use `__DEMO` filenames and preserve QA provenance for every generated asset.
- Do not merge PR #9 or deploy the prototype as a live store before the real catalog, service data, legal disclosures, CORS, checkout, payment, privacy and visual QA gates are complete.

## Commands

Generate the individual JSON scene specs:

```bash
npm run demo:scenes:generate
```

Validate the demo catalogue and scene factory:

```bash
npm run demo:catalog:test
python tools/blender/validate_demo_scenes.py
```

Generate the GLBs via the GitHub Actions workflow:

`KOFFEIN | DEMO PRODUCT 3D FACTORY V13`

Validate the generated assets after the build:

```bash
npm run demo:3d:validate
```

The batch workflow runs on the feature branch and commits generated demo scenes, GLBs, editorial hero renders and QA reports to that branch. It does not deploy or register the assets for public production.
