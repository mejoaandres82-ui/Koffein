# Blender JSON Scene Builder — Koffein

## Purpose

This is the first executable bridge from a product-specific JSON scene specification to a Blender scene. The generalized workflow is:

**Product research + per-view pattern analysis → shared Koffein scene system → product-specific JSON → Blender scene → same-model camera renders → one 3-zone lookbook → QA → GLB → Three.js.**

No generative image service is called. The editorial hero and lookbook are rendered from the same scene and geometry.

## Source files

- Global standard: `catalog/3d-scenes/koffein_3d_scene_system_v1.json`
- Shared scene schema: `catalog/3d-scenes/product-scene.schema.json`
- Physical product archetypes: `catalog/3d-scenes/product-archetypes.v1.json`
- Reusable JSON draft template: `catalog/3d-scenes/product-scene.template.json`
- Catalogue-driven draft generator: `tools/scene-spec/create-product-scene-draft.mjs`
- Espresso pilot: `catalog/3d-scenes/espresso_doble.scene.json`
- Blender builder: `tools/blender/build_product_scene.py`

## Current capability boundary

The first builder adapter implements **`espresso_beverage` only**. It creates a rotational vessel from a measured radial profile, a static liquid volume constrained to the vessel interior, optional crema only when the approved references confirm it, a camera/light rig, an editorial hero render, technical inspection renders and a single three-zone composite.

Other product archetypes are already registered in `product-archetypes.v1.json`, but their Blender adapters are not yet implemented. The final-mode validator refuses unsupported archetypes instead of silently reusing an Espresso cup mesh.

## 1. Generate a draft JSON for another catalogue item

From the repository root:

```powershell
node tools/scene-spec/create-product-scene-draft.mjs --product-id americano
```

Optional explicit archetype:

```powershell
node tools/scene-spec/create-product-scene-draft.mjs --product-id flat_white --archetype espresso_milk_beverage
```

The generator copies verified catalogue facts and creates six empty per-view research slots. It does **not** invent geometry or claim the research is finished. ChatGPT must investigate and fill each view's pattern analysis, camera, lighting, source references and product-fidelity constraints before the spec is ready for final production.

Use `--dry-run` to preview the proposed file path and archetype. Existing specs are never overwritten unless `--force` is supplied.

## 2. Validate JSON and tests without Blender

```powershell
python tools/blender/build_product_scene.py --spec catalog/3d-scenes/espresso_doble.scene.json --mode validate
python -m unittest discover -s tools/blender/tests -v
```

This step does not require Blender. GitHub Actions runs these checks automatically on relevant commits and pull requests.

## 3. Create a clearly marked blockout

After Blender is installed and its command is available in PowerShell:

```powershell
blender -b --python tools/blender/build_product_scene.py -- --spec catalog/3d-scenes/espresso_doble.scene.json --mode preview --output-root . --render-lookbook
```

Preview output:

- `assets/products/espresso_doble/model/espresso_doble__BLOCKOUT.blend`
- `assets/products/espresso_doble/renders/espresso_doble__editorial-hero.png`
- `assets/products/espresso_doble/renders/espresso_doble__three-zone-lookbook.png`
- Front, side, top and macro QA views.
- `assets/products/espresso_doble/qa/espresso_doble__build-report.json`

When real geometry is unavailable, the preview uses an orange wireframe envelope with arbitrary scale. It is labelled `BLOCKOUT_ONLY`, is not a cup, and must never be used as Koffein product artwork. It only checks camera, lighting and composition.

## 4. Complete Espresso geometry from approved references

The current catalogue reports Espresso and transcribes 2 oz, but the serving vessel, dimensions, dry dose, beverage yield, fill height and crema appearance are not all confirmed. Do not convert the reported 2 oz into model dimensions.

To enable final mode, first provide approved photographs and measured or scale-calibrated geometry in `espresso_doble.scene.json`:

- `geometry.parts.vessel.profile_curve`: ordered wall cross-section points `[radius_mm, z_mm]`, including outer and inner wall and actual thickness.
- `geometry.parts.vessel.dimensions_mm`: measured `height_mm` and `max_diameter_mm`.
- `geometry.parts.espresso_liquid.interior_floor_z_mm`: confirmed interior floor height in millimetres.
- `geometry.parts.espresso_liquid.fill_height_ratio`: confirmed fill height relative to the interior vessel height; do not infer from the menu's transcribed ounces.
- `reference_contract.reference_images`: at least one existing image with `approval_status: "approved"` and a repository-relative file path.
- `materials.vessel`: confirmed `material_type` (`ceramic` or `glass`), color and roughness; for glass, also confirm transmission and IOR.

Crema is a separate optional surface object. It is created only after approved photos confirm that the real serving visibly has crema and its surface representation has been reviewed.

## 5. Final build and GLB

Only after final-mode validation passes:

```powershell
blender -b --python tools/blender/build_product_scene.py -- --spec catalog/3d-scenes/espresso_doble.scene.json --mode final --output-root . --render-lookbook
```

Final outputs:

- Editable Blender source: `assets/products/espresso_doble/model/espresso_doble.blend`
- Hero render: one standalone 4:5 image.
- Lookbook: one landscape 3:2 image with exactly three zones.
- Inspection renders and QA report.
- GLB: `assets/products/espresso_doble/exports/espresso_doble.glb`

The lookbook is assembled from three camera renders of the same model: three-quarter hero, overhead and surface/macro detail. It is not a collage of separately generated AI images.

## 6. Physical and rendering standard

- Use metric units and measured scale wherever possible.
- Build vessel geometry from a real radial profile when the shape is rotationally symmetric.
- Keep vessel, contents, crema/foam and accessories as separate named objects.
- Use physically based materials; do not apply glass transmission to ceramic or make the drink transparent because the vessel is transparent.
- Static drink surfaces use a contained mesh; use fluid simulation only for a separate process animation that genuinely requires it.
- Preview mode uses EEVEE Next where available (or a 16-sample Cycles fallback) for fast blockout/layout review on modest GPUs.
- Final mode uses Cycles path tracing with the configured sample count for higher-quality physical rendering. Blender's render uses geometry, materials, lighting and cameras to create 2D outputs.
- Preserve one exposure/color-management setup across the product's views.

## 7. QA and publication

A successful builder run means the scene was generated, not that it is approved. The QA report keeps `final_approval: false`. A reviewer must compare the model and every view to the approved product references, review the GLB in the browser, and approve before publication.

The lookbook must contain exactly three distinct views of the same approved asset. If a view is unsupported or unknown, leave it out or keep it explicitly pending; never substitute an invented ingredient or process.

## Technical references used

- Blender: https://github.com/blender/blender
- Blender render/camera and glTF export docs: https://docs.blender.org/manual/en/latest/
- Three.js product viewer patterns: https://github.com/ahmettasdemirusa/threejs-product-skills
- Three.js GLTFLoader: https://threejs.org/docs/pages/GLTFLoader.html
- glTF Transform: https://github.com/donmccurdy/glTF-Transform
- Khronos glTF 2.0 PBR: https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html

The sources establish tool and material behavior; approved Koffein photographs and facts remain the authority for each actual product.
