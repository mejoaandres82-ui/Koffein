# Koffein Food & Beverage Asset OS

## What is implemented in this branch

This feature branch extends V13 rather than replacing its factory:

- A pinned external CC0 source register and curated six-model allowlist.
- GitHub Actions acquisition of the actual binary GLB files, checking the pinned license text, model URL host/path, expected byte size, GLB 2.0 header/chunks, mesh primitives, material references and SHA-256.
- Khronos glTF Validator reports for every acquired GLB.
- A separate PBR look-development preset library for coffee, crema, milk, foam, water, ice, cacao, chocolate, fruit pulp and pastry crust.
- A Blender geometry module for measured-vessel liquid volumes, separate surface layers (crema/foam) and ice components, plus a Blender-background smoke test.

The initial acquisition is deliberately curated to six candidates. It does not bulk-download an entire 3,903-model catalog.

## Workflow

1. Push changes to the feature branch or use workflow_dispatch.
2. The runner verifies the pinned CC0 license and retrieves the pinned catalog JSON.
3. It downloads only the six allowlisted model slugs from the approved CDN.
4. It records source metadata, downloaded byte count, GLB inspection, SHA-256 and pending visual-review status.
5. Khronos Validator inspects each acquired GLB and writes a JSON validation report.
6. Blender runs the geometry component smoke tests using a synthetic test fixture that is clearly not a Koffein cup measurement.
7. The runner commits acquired GLBs, acquisition metadata and validation reports back to this feature branch.

Generated files live in assets/3d-library/external/mint-cc0/. They are third-party source assets, not product exports or approved menu models.

## Product mapping boundaries

| Menu evidence | Candidate asset | Permitted relationship |
| --- | --- | --- |
| Pavo / Roast Beef bagel ingredients include avocado | Avocado Half | Ingredient component candidate |
| Cheesecake | Cheesecake Slice | Product-form candidate; review actual presentation |
| Brownie | Chocolate Brownie | Product-form candidate; review actual presentation |
| Galletas (flavour not legible) | Chocolate Chip Cookie | Reference only; do not map as exact product |
| Cold preparations | Ice Cube | Component candidate only after recipe/visual confirmation |
| Pie de limón | Yellow Lemon | Ingredient reference only; recipe confirmation needed |

No candidate is assigned to the live viewer manifest. A valid GLB is not automatically a faithful Koffein product.

## Beverage geometry API

Module: tools/blender/food_beverage_components.py

- validate_interior_profile(profile_mm): accepts a measured inner radius / height profile in millimetres.
- create_liquid_volume(...): produces a closed mesh that follows that measured profile, includes wall clearance and a shallow meniscus.
- create_surface_layer(...): creates an independent crema / foam layer with its own material.
- create_ice_cluster(...): creates rounded ice meshes only if their radial footprint and height fit the supplied measured vessel profile.
- create_pbr_material(...): creates a Principled BSDF from a labelled render look-development preset.

All millimetre dimensions and fill levels must be supplied by the calling product scene. No OBSIDIAN profile, cup dimensions, recipe, volume or fill height is invented here. The synthetic dimensions used by the smoke test are test fixtures only.

## Existing system reuse

- Product catalog and transcription: catalog/koffein_content_model_v7.json and docs/MENU_TRANSCRIPTION.md.
- Product/archetype registry: catalog/product_3d_asset_registry.json and catalog/3d-scenes/profiles/.
- Product scene and production builder: catalog/3d-scenes/ and tools/blender/build_product_scene.py.
- Existing Khronos validation: tools/glb/validate-glb.mjs.
- Viewer approval gate: assets/models/koffein-product-models.v13.json and tools/glb/sync-approved-to-v13-viewer.mjs.

The existing production builder still has a final adapter for espresso_beverage only. This branch does not claim to have finished scene adapters for every food/drink archetype.

## QA states

- acquired_structurally_valid_pending_visual_review: source file downloaded and parsed; human visual review still pending.
- candidate_only: can be inspected or used as a component reference, not shown as the actual Koffein item.
- product_approved: reserved for a later explicit human approval and validated product-specific build.
- storefront_registered: reserved for the existing V13 approved handoff only.

## Rollback and storage

Each external asset has its own file, pinned source repository/commit, license, source URL, SHA-256 and independent validation report. Remove a candidate from the allowlist and create a new commit to stop future acquisition. Keep approved product exports separate from assets/3d-library/external. Do not edit files under the generated acquisition folder manually.
