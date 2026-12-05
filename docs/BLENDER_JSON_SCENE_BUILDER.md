# Blender JSON Scene Builder — Koffein

## Purpose

`tools/blender/build_product_scene.py` reads one product scene JSON and builds a dedicated Blender scene. It creates named vessel/liquid meshes, PBR materials, a Koffein camera/light rig, an editorial hero render and a single composed three-zone lookbook image. Final mode can export a GLB.

The script supports ordinary CPython validation without Blender installed. Preview/final scene creation requires Blender.

## Current Espresso status

The current Espresso JSON deliberately has no approved product photographs, no vessel profile and no measured dimensions. Therefore:

- `validate` checks the JSON contract only.
- `preview` builds a visibly marked neutral proxy for camera, lighting and lookbook layout tests. It is NOT the real Koffein serving and must never be published as such.
- `final` is blocked until approved reference photos, vessel dimensions/profile and liquid fill information are supplied.

## 1. Validate the scene JSON (no Blender required)

From the repository root:

```powershell
python tools/blender/build_product_scene.py --spec catalog/3d-scenes/espresso_doble.scene.json --mode validate
```

Expected result: `Koffein scene spec valid: espresso_doble`.

## 2. Build a composition blockout

After Blender is installed and the `blender` command is available in PowerShell:

```powershell
blender -b --python tools/blender/build_product_scene.py -- --spec catalog/3d-scenes/espresso_doble.scene.json --mode preview --output-root . --render-lookbook
```

Preview outputs:

- `assets/products/espresso_doble/model/espresso_doble__BLOCKOUT.blend`
- `assets/products/espresso_doble/renders/espresso_doble__editorial-hero.png`
- `assets/products/espresso_doble/renders/espresso_doble__three-zone-lookbook.png`
- Intermediate camera panels under the same renders folder.
- `assets/products/espresso_doble/qa/espresso_doble__build-report.json`

The proxy vessel is neutral and explicitly marked `BLOCKOUT_ONLY`. It is used to validate camera framing, light placement and the three-zone composition. It is not a photorealistic product model.

For a no-render blockout, omit `--render-lookbook`.

## 3. Supply real product geometry before final build

Do not estimate the vessel from the menu name. First upload the actual drink photographs to `assets/product-intake/incoming/`, review them, then move/copy approved source references into the approved workflow.

When measured or reconstructed from approved photographs, update the scene JSON:

- `geometry.parts.vessel.profile_curve`: closed vessel wall cross-section in millimetres. Each point is `[radius_mm, z_mm]`. Walk around the wall section in order: outer bottom/foot, outer wall, rim, inner wall, inner floor, then close.
- `geometry.parts.vessel.dimensions_mm`: measured dimensions as a JSON object (for example height and maximum diameter; do not invent these values).
- `geometry.parts.espresso_liquid.fill_height_ratio` or `height_mm`: confirmed liquid fill. Use one measured/approved value; do not convert the transcribed 2 oz into an assumed fill height.
- `reference_contract.reference_images`: include at least one object with the relative file path and `"approval_status": "approved"`, e.g. `{"path":"assets/product-intake/approved/espresso_doble__01-front.jpg","approval_status":"approved"}`.
- `materials.vessel`: set the correct vessel material parameters only after the material is identified from photographs. Ceramic and glass must not share the same transmission settings.
- `geometry.parts.crema.visibility`: set to `confirmed_visible_in_approved_photos` only if crema is actually visible in the approved serving references.

The profile polygon is revolved around Z. The liquid boundary is generated from the inner profile and the explicitly supplied fill level. The mesh remains a product-specific scene, not a recolored generic cup.

## 4. Final build and GLB

Only after the final-mode checks pass:

```powershell
blender -b --python tools/blender/build_product_scene.py -- --spec catalog/3d-scenes/espresso_doble.scene.json --mode final --output-root . --render-lookbook
```

This writes the editable `.blend`, both image deliverables, the QA report and `assets/products/espresso_doble/exports/espresso_doble.glb`.

The GLB exporter is Blender's glTF 2.0 exporter. If it is not available, enable Blender's bundled glTF 2.0 I/O extension and rerun.

## Lookbook composition

The output is exactly one landscape image (2400×1600) with three zones:

- Left, full height: three-quarter hero view.
- Top-right: overhead view.
- Bottom-right: macro surface/detail view.

The standalone editorial hero is rendered separately at 4:5. The lookbook's left zone has its own render dimensions, so the standalone image is not stretched to fit the grid. The image is composed from the same Blender scene; no image-generation API or Pillow dependency is required.

## Safety and approval

A successful script exit means the scene was built, not that the model is approved. Review vessel shape, wall thickness, fill level, liquid surface, material behavior and mobile GLB performance against the real photographs. The QA report always sets `final_approval: false`; a human must approve the asset before publishing.

## Implementation limits

- The builder currently supports rotationally symmetric vessel cross-sections described by a radial profile. Irregular handles, asymmetric ceramics, complex saucers or custom equipment may require additional meshes/geometry nodes.
- The current Espresso scene contains a generic preview proxy only; no real Koffein cup/glass has been modeled yet.
- Blender itself is not installed or executed by this documentation commit. CI validates Python syntax and JSON contract without pretending to validate a Blender render.
