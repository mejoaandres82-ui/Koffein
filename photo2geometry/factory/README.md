# PHOTO2GEOMETRY — Koffein Serviceware Factory 0.2.0

**The production source lives in this GitHub repository.** JSON product specifications, geometry families, tests, generated GLBs, editable Blender scenes, Cycles renders and checksums are persisted here. No manual local asset download is required for the V15 pipeline.

## Integrated V15 production pathway

The canonical end-to-end workflow for Koffein's menu is:

`.github/workflows/koffein-menu-v15-build.yml`

It runs on a push to the V15 feature branch or manual GitHub Actions dispatch. Pull requests run the lighter code, catalogue and geometry-contract checks plus a plugin preview; they do not duplicate the full Blender render batch.

For a production build GitHub:

1. Installs the pinned Python dependencies.
2. Runs Python compilation, unit tests and catalogue contract checks.
3. Builds every serviceware/equipment SKU from `catalog/utensils.v1.json`.
4. Downloads and verifies the pinned Blender 5.2.4 runtime.
5. Imports each GLB into Blender and saves an editable `.blend` scene.
6. Produces a Cycles PNG preview for each SKU.
7. Synchronizes the 29 serviceware models to the WordPress plugin.
8. Persists generated source models, Blender files, renders, manifests and checksums in this branch.
9. Packages the V15 WordPress plugin ZIP.

Permanent generated outputs:

`photo2geometry/factory/library/generated/<product_id>/`

Each product folder should contain its GLB, editable Blender scene and Cycles preview. GitHub Actions artifacts are temporary secondary copies; the committed generated library is the persistent source of truth.

## Architecture

**One shared production pathway, reusable shape families and product-specific JSON specifications.**

- Product specification catalog and JSON schema.
- Geometry-family dispatch.
- Parametric rotational vessels.
- Dedicated manual-brew equipment assemblies.
- Flatware and matcha tool geometry.
- PBR material presets for ceramic, steel, glass, bamboo and polymer.
- GLB export in metres and re-import checks.
- Blender batch scenes and Cycles renders.
- SHA-256 manifests and synchronized WordPress assets.

No per-SKU end-to-end script is needed. A product fitting an existing geometry family is added through JSON; a genuinely new family requires one reusable builder.

## V15 catalogue — 29 SKUs

### Vessels and serving objects
- OBISIDIAN low cup, espresso cup, latte cup and tea cup.
- OBISIDIAN tumbler, cereal bowl, serving bowl, dessert plate, dinner plate, saucer, ramekin, matcha bowl and service tray.
- Clear borosilicate water glass and tumbler.

### Flatware and matcha tools
- Dinner spoon, fork and knife.
- Espresso, tasting, dessert and long spoons; dessert fork.
- Bamboo matcha scoop and matcha whisk.

### Dedicated manual-brew equipment
- **Chemex:** hourglass glass body, bamboo neck collar and retaining band.
- **AeroPress:** polymer barrel, filter cap, internal plunger disk, rod and grip.
- **V60:** open conical dripper shell, support rim and individual internal ribs.
- **French press:** glass body, metal lid, plunger rod, filter disk, knob, handle and handle links.

Each product is an independently named SKU with its own dimensions, material and GLB. Equipment assemblies use shared builder functions and parts, not copied per-product scripts.

## Add or refine products

Add a record to `catalog/utensils.v1.json` conforming to `schemas/product_spec.schema.json`. If it belongs to an existing family, the shared builder generates it on the next build.

The V15 menu-to-serviceware relation is stored in:

`catalog/kcx-menu-serviceware-map.v1.json`

It contains 62 assignments. The four manual-brew entries point to dedicated brewer/equipment models rather than a generic drinking vessel.

## Quality boundary

Generated assets are prototypes, not commercial-ready industrial designs.

- Dimensions are proposals unless independently measured from the actual Koffein object.
- Vessels are parametric geometry candidates.
- Flatware and matcha tools still need fine surface, ergonomic and connected-shell refinement.
- The four brew-equipment assemblies have recognizable product-specific structure but still require scale and detail review against actual equipment references.
- Transparent glass and reflective/metallic surfaces require independent GLB and render inspection.
- Blender Cycles images are previews of the generated meshes; they do not establish that Koffein owns or uses that exact serviceware.

Required quality gates: proportion review, ergonomics, topology, PBR material QA, independent GLB inspection and human visual approval. Assets remain `prototype_generated`, `approved: false` and `commercial_ready: false` until approved.

The OBSIDIAN ceramic microtexture/shader work is a realism reference. The complete OBSIDIAN material stack still needs to be generalized into family-level shader builders before every generated utensil reaches that benchmark.
