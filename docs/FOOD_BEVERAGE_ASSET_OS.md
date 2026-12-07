# Koffein Food & Beverage Asset Intelligence OS

## Purpose

A single replica-first pipeline for the food, ingredient, vessel, packaging and beverage 3D asset work. It connects the existing V13 product catalogue, 3D registry and approval handoff to a curated external source library, non-destructive Blender refinement, machine-readable status manifests and review outputs.

The system is designed to automate repeatable work without converting an unverified source model into a false Koffein product.

## End-to-end flow

```text
Koffein menu + product 3D registry
                |
                v
Build product requirements matrix (27 structured products)
                |
                v
Replica source map + pinned source registry + realism profiles
                |
                v
Acquire published CC0 source packages
   | Mint GLB models | Poly Haven BLEND + dependencies |
                |
                v
SHA-256 + source metadata + GLB/Khronos validation
                |
                v
Build unified pipeline manifest
                |
                v
Blender: import original -> lock source -> duplicate mesh/materials
                |
                v
Apply profile-specific, reversible realism layers to copies
                |
                v
Save Blender review scene + studio render for each acquired candidate
                |
                v
Human visual/product review + measurements + recipe confirmation
                |
                v
Existing evidence/quality approval + hash-bound handoff
                |
                v
V13 approved viewer manifest (only after all gates pass)
```

## One execution path

The GitHub Actions workflow `.github/workflows/koffein-food-beverage-assets.yml` is the canonical CI runner. It installs the GLB validator and Blender, runs the acquisition/unit tests, downloads the allowlisted sources, validates source files, creates the unified pipeline manifest, builds Blender review previews and commits the reproducible outputs to this feature branch.

Local command sequence after dependencies are available:

```bash
node tools/asset-intelligence/build-requirements-matrix.mjs
node tools/asset-intelligence/validate-replica-source-map.mjs
node --test tools/asset-intelligence/test-acquire-mint-cc0.mjs tools/asset-intelligence/test-build-requirements-matrix.mjs tools/asset-intelligence/test-replica-source-map.mjs tools/asset-intelligence/test-run-food-beverage-pipeline.mjs

node tools/asset-intelligence/acquire-mint-cc0.mjs
python tools/asset-intelligence/acquire_polyhaven.py
node tools/asset-intelligence/build-mikktspace-derivatives.mjs
node tools/asset-intelligence/run-food-beverage-pipeline.mjs --mode prepare

blender --background --factory-startup --python tools/blender/test_replica_realism_stack.py
blender --background --factory-startup --python tools/blender/test_food_beverage_components.py
blender --background --factory-startup --python tools/blender/build_replica_review_previews.py -- --manifest catalog/food-beverage-pipeline-manifest.v1.json --output-root assets/3d-library/review-previews
node tools/asset-intelligence/run-food-beverage-pipeline.mjs --mode finalize
```

The full runner must be executed from the repository root. The CI workflow is the authoritative environment for the actual acquisition and Blender build.

## Core integration files

| Layer | System of record |
| --- | --- |
| Existing Koffein menu | `catalog/koffein_content_model_v7.json` and `docs/MENU_TRANSCRIPTION.md` |
| Product 3D identity and evidence | `catalog/product_3d_asset_registry.json` |
| Published source candidates | `catalog/food-beverage-asset-library.v1.json` |
| Source/license pins | `catalog/food-beverage-source-registry.v1.json` |
| Product-to-source relationships | `catalog/replica-source-map.v1.json` |
| Realism order and safeguards | `catalog/realism-layer-stack.v1.json` |
| Generated requirements | `catalog/food-beverage-requirements.v1.json` |
| Unified runtime status | `catalog/food-beverage-pipeline-manifest.v1.json` |
| Source acquisition | `tools/asset-intelligence/acquire-mint-cc0.mjs`, `acquire_polyhaven.py` |
| Pipeline orchestration | `tools/asset-intelligence/run-food-beverage-pipeline.mjs` |
| Blender realism stack | `tools/blender/replica_realism_stack.py` |
| Blender review scene generation | `tools/blender/build_replica_review_previews.py` |
| Review outputs | `assets/3d-library/review-previews/` |
| Existing approved V13 handoff | `tools/glb/sync-approved-to-v13-viewer.mjs` |
| Storefront model manifest | `assets/models/koffein-product-models.v13.json` |

## Published sources

The curated Mint intake contains 24 pinned candidates from `mintdotgg/free-3d-models`. The source commit and CC0 license file are pinned; the acquisition validates candidate category/style, URL host, byte count, GLB structure and SHA-256.

The Poly Haven source registry selects three CC0 model scans: croissant, carrot cake and lemon. The acquisition tool downloads the original Blender project and its included dependencies, verifies available size/MD5 metadata, records SHA-256 and includes the required visible “Powered by Poly Haven” attribution.

A source package is only a source candidate. License, source hashes and a successful parse do not prove that the model is an exact Koffein menu item.

## Product mapping rules

Every structured product receives its own source mapping. The map distinguishes:

- exact published product form, when verified;
- structural analog, which may inform topology but is not the Koffein product;
- ingredient component, which may be reused only when the ingredient is confirmed;
- vessel/container reference, which cannot replace the actual serving vessel;
- construction/surface reference, which may inform only the named material or geometry feature;
- no exact published base, where a product-specific scene remains blocked pending reference evidence.

The current map covers 27 structured menu product rows, three retail coffee package rows and the unstructured menu-intake groups. Unstructured menu mentions do not become fabricated SKUs.

Prepared espresso, latte, tea, matcha and cacao drinks do not gain invented serving vessels or recipes from generic reference models. The internal OBSIDIAN vessel library remains eligible only after an individual Koffein product photo establishes the correct match and the interior profile is measured.

## Non-destructive realism stack

For every acquired candidate selected for review:

1. Preserve the published source file, hash, UVs, geometry and original material datablocks.
2. Create a separate copy of the mesh and materials.
3. Retain source PBR image links and material inputs.
4. Add restrained macro/micro procedural surface detail to the copy using a product/material profile.
5. Add secondary geometry only when the product reference supports it.
6. Keep liquid, foam, crema, ice, filling, crust, garnish and packaging details as independent components.
7. Apply bevel and weighted-normal modifiers non-destructively to the copy.
8. Save a Blender review scene and controlled studio PNG.
9. Keep review assets separate from approved product exports.

The Blender review preview includes the original source in a hidden comparison collection and the refined copy in the review collection. Its output is for visual inspection, not a final product scene and not a storefront GLB.

## Generated statuses and gates

Source statuses:

- `awaiting_acquisition`
- `acquired_hash_verified_pending_visual_review`
- `integrity_mismatch` (hard failure)

Product mapping statuses:

- `blocked_no_exact_product_base`
- `candidate_reference_only_no_exact_product_base`
- `candidate_review_required`
- `awaiting_published_base`

Review previews:

- `review_preview_built_pending_human_visual_review`

No source candidate or review preview is storefront-approved. Product exports remain blocked until the owner-approved reference, product identity, actual serving vessel and measurements, confirmed preparation details, independent quality report and hash-bound approval package are in place.

The final registration continues to use the existing V13 handoff tool. The handoff is deliberately not invoked by the acquisition or review pipeline.

## Rollback and storage

Original source packages live under `assets/3d-library/external/`. Blender review scenes and renders live under `assets/3d-library/review-previews/`. Product-approved exports remain under the existing `assets/products/<product_id>/exports/` path.

Remove a candidate from the allowlist/source registry and commit the change to stop future acquisition. Never overwrite an original source with a refinement or use a review preview as an approved storefront model.
