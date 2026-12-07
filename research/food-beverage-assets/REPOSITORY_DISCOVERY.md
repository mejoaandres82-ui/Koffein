# Koffein Food & Beverage Asset Intelligence — discovery report

**Snapshot:** 6 December 2026  
**Repository:** mejoaandres82-ui/Koffein  
**Implementation base:** feat/neuro-motion-commerce-v13  
**Working branch:** feat/koffein-food-beverage-asset-library-2026-12-06

## Executive result

The repository already contains two useful but distinct systems:

1. V13 product factory / PHOTO2GEOMETRY: catalog records, research packets, archetype schemas, Blender scene builder, GLB validator and a gated viewer handoff.
2. V13 3D Product Foundry: 62 catalog-driven procedural GLBs and 62 JPEG renders. Its own manifest labels every model procedural-concept and pending-koffein-review. Its README says these are not verified replicas of the recipes, vessels, portions or plating. They are not promoted to approved production assets by this change.

The current production Blender adapter in V13 supports only espresso_beverage. Other archetypes are scene specifications, not completed production adapters. The final build gate requires approved product references, measured vessel geometry/fill data, confirmed serving material, independent validation and human acceptance. This implementation preserves those gates.

## Menu evidence policy

The source of truth used for requirements is docs/MENU_TRANSCRIPTION.md, not the enriched 27-item V13 model as though it were a live menu. That transcription records, among other things:

- Espresso: Doble, Americano, Cappuccino, Flat White, Latte, Mocha and Affogato.
- Methods: Chemex, AeroPress, V60, French press and Cold Brew.
- Tea, tisanas, hot drinks, frappés, smoothies, matcha and cacao.
- Bagels, bowls, desserts, coffee by weight and extras.

The transcription also explicitly records conflicts and unknowns: multiple bagel and dessert prices, unassigned tea pricing, an unreadable smoothie name, unknown bulk coffee prices, the unresolved name P. Spice and partially obscured bowl information. No conflict is resolved by this asset library. No new ingredients, portions, prices or currently orderable products are inferred.

## External source evaluated

### ACCEPTED AS AN ACQUISITION SOURCE — MINT CC0 GLB CATALOG

- Repository: https://github.com/mintdotgg/free-3d-models
- Pinned catalog snapshot: commit 30616e2cdbb52e363b8ed278ad15a488a6dfccf0
- Catalog snapshot: 3,903 entries; repository food category lists 80 food/drink models.
- Formats: GLB; catalog includes direct model URL, byte size, triangle estimate, mesh/material/texture counts, dimensions, preview and model description.
- License: repository LICENSE identifies CC0 1.0 Universal and expressly covers the catalog and the linked GLB files / preview images.
- License and catalog are pinned by immutable Git commit in the machine-readable registry.

CC0 gives broad reuse rights, including commercial reuse, subject to the license text and its limitations. It does not certify that a model is accurate, that depicted third-party rights are cleared, or that the asset represents Koffein's product. The workflow therefore retains provenance even though CC0 does not require attribution, and still requires product-specific human review.

### Selected initial intake candidates

| Model | Intended role | Menu relation | Acceptance boundary |
| --- | --- | --- | --- |
| Avocado Half | Ingredient component | Avocado appears in the transcribed Pavo and Roast Beef bagel ingredients | Ingredient component only; never a complete bagel |
| Cheesecake Slice | Product-form candidate | Cheesecake is present in the transcription | Candidate only; serving/plating and visual identity need review |
| Chocolate Brownie | Product-form candidate | Brownie is present in the second dessert transcription | Candidate only; serving/plating and visual identity need review |
| Chocolate Chip Cookie | Reference only | The menu lists Galletas but does not identify the flavour | Do not map as the final cookie |
| Ice Cube | Beverage component | Potential reusable component for cold preparations | Do not assign to a drink until its actual preparation and presentation are confirmed |
| Yellow Lemon | Ingredient reference | Pie de limón is transcribed | Semantic reference only; recipe/ingredient list is not confirmed |

Not selected as menu assets: croissants, muffins, eclairs, fruit tarts and generic orange-juice glasses, because the supplied menu does not confirm those products. Similarity is not product identity.

Initial candidate quality data in the source catalog is approximately 18.6k–19.9k triangles per model and 3 textures per model. Those source metrics are catalog metadata, not independent visual acceptance. The workflow records the downloaded byte count, SHA-256, GLB structure and Khronos Validator report. Models are not registered in the storefront viewer.

## Other repositories and systems

| Source | Decision | Reason |
| --- | --- | --- |
| Existing Koffein V13 Product Factory | REUSE | It is already the canonical catalog/research/Blender/approval system |
| Existing 62-model V13 Foundry | REFERENCE ONLY pending visual review | Procedural concepts are already in the repo; do not duplicate them or silently promote them |
| Blender | REUSE | Canonical editable geometry/material environment |
| Khronos glTF Validator | REUSE | Existing project validator is available at tools/glb/validate-glb.mjs |
| glTF Transform | Existing dependency / optional optimization stage | Run only after viewer compatibility and output validation |
| Image-to-3D repositories | NOT ENABLED | This task explicitly excludes AI image generation and requires direct geometry / licensed asset acquisition |

GitHub repository-name searches for food/coffee GLB projects returned weak matches without verified production assets or licensing. No unlicensed or unverifiable repository is included in the automatic intake allowlist.

## Deliberate exclusions

- No write to main.
- No changes to approved OBSIDIAN cup geometry or its Pass 4 branch / PR.
- No automatic asset approval.
- No automatic insertion of candidate GLBs into the V13 storefront viewer.
- No generated image substitution.
- No bulk clone or execution of unknown repositories.
- No claims of exact Koffein recipes, vessel measurements, portion sizes or physical material measurements.

## Next gates

1. Independently inspect the acquired GLB previews and renders.
2. Confirm which candidate components match the actual Koffein serving.
3. Supply measured vessel interior profiles and product-specific fill/recipe data.
4. Extend Blender adapters archetype by archetype, using the reusable component module.
5. Human-approve exact product scenes before viewer registration.
