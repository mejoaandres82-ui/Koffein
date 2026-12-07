# KOFFEIN — Casa Tostadora

**Cinematic Interactive Menu · Project documentation and prototypes**

Koffein is a specialty coffee roastery and café in Centro, Santiago de Querétaro, Mexico. This repository consolidates the product direction, customer experience, menu transcription, design system, prototypes, research, technical architecture and implementation plan developed for its digital menu.

## Project direction

Create a premium, editorial, cinematic and interactive experience inspired by the reference menu supplied by the project owner:

- Espresso-black surfaces, warm ivory type, copper and coffee-gold accents.
- Large, photographic product presentation rather than dense menu tables.
- Simple category navigation, fast product discovery, clear prices and accessible ordering.
- Cultural and technical education as an optional layer — customers can learn, but never need to complete an educational flow to order.
- Photography-led 2.5D interactions for the full catalogue, with real Three.js objects for a small number of hero products.

## Current implementation status — V13

The active implementation is developed on `feat/neuro-motion-commerce-v13`. Pull request [#9](https://github.com/mejoaandres82-ui/Koffein/pull/9) targets `main` and remains open as a draft; it has not been merged or deployed.

- The V13 experience is a native HTML/CSS/JavaScript prototype with GSAP/ScrollTrigger, optional Lenis scrolling, progressive enhancement and a lazy Three.js GLB viewer.
- The catalog connector performs **read-only** WooCommerce Store API queries for the three mapped retail coffee SKUs and public variations. The official store product pages remain the purchase destination.
- A **separate local DEMO commerce flow** now covers sample variants, a local sample cart, simulated fulfilment and a fake order reference; it never calls WooCommerce cart/checkout endpoints or processes payments. A separate Cart-Token headless cart client implements server-side cart reads/add/update/remove with mocked tests, but remains **not wired into the V13 UI** and awaits real browser-origin/CORS testing.
- Checkout and payment submission remain **not implemented or enabled**; no live cart mutation or order/payment request has been executed.
- A GitHub-first product research/factory pipeline, JSON scene specifications, Blender builder, Khronos GLB validator, approval gate and concept-asset workflow exist. Final Blender geometry currently supports the `espresso_beverage` adapter only.
- The synthetic V13 catalogue contains 30 DEMO records and 30 individual Blender-generated GLBs across seven product archetypes. Each item now has its own premium art direction (surface finish, drink top, garnish, ice/carbonation or retail label) and an individual Blender-rendered 4:5 hero image workflow. Sample prices, variants, recipe parameters, serving sizes, dimensions and materials are visibly marked synthetic. The DEMO viewer is isolated from the approved public model manifest; Khronos structural validation does not imply visual or product-identity approval.
- Photo intake is deliberately paused. Do not upload, scan, index or reactivate incoming product photos. Historical files remain untouched.
- The Japanese small handleless cup and espresso GLB are design concepts with provisional dimensions/material/look-development; neither establishes Koffein's real serving vessel or recipe and neither is public-approved.

The synthetic sample environment and its limits are documented in [DEMO Environment V13](docs/DEMO_ENVIRONMENT_V13.md). The latest implementation and verification state is recorded in [Project Status](docs/PROJECT_STATUS.md) and [PR #9](https://github.com/mejoaandres82-ui/Koffein/pull/9).

## Repository map

- `docs/` — project brief, visual system, menu architecture, menu transcription, coffee-lab content rules, WooCommerce integration plan, roadmap and repository/license notes.
- `catalog/` — source menu transcription and structured educational product model.
- `archive/prototypes/` — chronological HTML prototypes V7–V10.
- `archive/research/` — research-source register and prior motion/design manifests.
- `archive/design-system/` — prior visual rulesets and foundational content models.
- `assets/reference/` — supplied visual references and generated photographic studies, when approved for inclusion.

## Recommended reading order

1. [Project overview](docs/PROJECT_OVERVIEW.md)
2. [Visual design system](docs/BRAND_AND_DESIGN_SYSTEM.md)
3. [Menu information architecture](docs/MENU_INFORMATION_ARCHITECTURE.md)
4. [Transcribed menu and data caveats](docs/MENU_TRANSCRIPTION.md)
5. [Consumer Coffee Laboratory](docs/CONSUMER_COFFEE_LAB_V7.md)
6. [Technical architecture](docs/TECHNICAL_ARCHITECTURE.md)
7. [WooCommerce integration](docs/WOOCOMMERCE_INTEGRATION.md)
8. [V12 implementation roadmap](docs/IMPLEMENTATION_ROADMAP_V12.md)
9. [GitHub references and licensing](docs/REPOSITORIES_AND_LICENSES.md)
10. [V13 repository research and decisions](docs/REPOSITORY_RESEARCH_REGISTER_V13.md)

## Product-photo intake — paused by policy

Photo intake is intentionally disabled in this project. The current policy is [`assets/product-intake/intake-policy.v1.json`](assets/product-intake/intake-policy.v1.json): uploads are not accepted, incoming files are not scanned, the image indexer must not process new files, and historical assets must remain untouched.

Do not follow the historical manual-upload instructions or run an intake workflow to process photographs while this policy remains disabled. Re-enabling photo intake requires an explicit repository policy change and review.

Development continues through procedural geometry, documented parametric profiles, materials, lighting and Blender rendering. The shared Three.js viewer only receives models that pass the evidence, QA and approval gates. The current working branch is `feat/neuro-motion-commerce-v13`; PR #9 is the integration review.

## JSON-driven 3D scene system

- [Global 3D scene generation system](catalog/3d-scenes/koffein_3d_scene_system_v1.json)
- [Product archetypes](catalog/3d-scenes/product-archetypes.v1.json)
- [Shared JSON schema](catalog/3d-scenes/product-scene.schema.json)
- [JSON draft template](catalog/3d-scenes/product-scene.template.json)
- [Espresso doble scene specification](catalog/3d-scenes/espresso_doble.scene.json)
- [Blender JSON scene builder guide](docs/BLENDER_JSON_SCENE_BUILDER.md)

The process researches and records visual/technical patterns per product and per view, then renders a hero and one three-zone lookbook from a single approved Blender asset. The first Blender adapter supports espresso beverages; other archetypes are registered but await their dedicated adapters.

## External reference to 3D reconstruction

- [Reconstruction standard v1](catalog/3d-scenes/reconstruction-standard.v1.json) — evidence classes, scale policy and QA gates.
- [Visual analysis JSON schema](catalog/3d-scenes/reference-analysis.schema.json)
- [Reference-to-3D implementation guide](docs/REFERENCE_TO_3D_RECONSTRUCTION.md)
- [Reference searcher](tools/reference-research/search-references.mjs) — Openverse and Wikimedia Commons metadata, no automatic image downloads.
- [Local visual analyzer](tools/reference-research/analyze-reference.py) — Ollama vision model with schema-constrained output.
- [Scale estimator](tools/reference-research/estimate-scale.py) — known metric anchor and same-plane pixel transfer.

The external-reference pipeline is research assistance, not autonomous product approval. Absolute dimensions remain unknown without a verified metric anchor or direct measurement. The current vision stage deliberately cannot certify physical scale.

## Individual 3D prompt library

- [JSON scene specification — Espresso doble](catalog/3d-scenes/espresso_doble.scene.json) — complete product-specific scene configuration, PBR materials, camera presets, lighting, three-zone lookbook, motion, GLB export and QA gates.

- [72 copy-ready product-specific Blender prompts](docs/3D_PROMPTS_PER_PRODUCT_V1.md)
- [Structured prompt data with full_prompt per product](catalog/product_3d_prompts_v1.json)
- [Prompt-to-Blender workflow](docs/3D_PROMPT_WORKFLOW.md)

The library keeps the current V7 catalogue separate from earlier menu transcriptions. Unknown products are excluded; uncertain ingredients, serving sizes and packaging remain unasserted. Every identifiable product gets its own Blender scene and GLB.

## Standard image and 3D asset production

- [Image and 3D production standard](docs/IMAGE_ASSET_PRODUCTION_STANDARD.md)
- [External repository integrations](docs/EXTERNAL_REPOSITORY_INTEGRATIONS.md)
- [GLB optimization and validation tools](tools/glb/README.md)
- [Machine-readable production rules](catalog/3d-scenes/image-production-standard.v1.json)
- [Upstream integration registry](catalog/3d-scenes/external-tool-integrations.v1.json)
- Default output: one Blender-rendered editorial hero and one three-zone lookbook from the same approved 3D model; no image-generation model is required.
- The official logo and typography are layered separately in the frontend/design composition.
- ComfyUI and generative image tools remain optional concept-art experiments, not part of the default product-image pipeline.

## Safety and data integrity

- Menu prices and names transcribed from images are not automatically current store prices.
- WooCommerce must be the source of truth for live price, product variants, stock and checkout.
- Unclear products, ingredient lists, recipe parameters and conflicting prices remain marked for confirmation.
- Generated product photographs are concept imagery until Koffein approves that they faithfully represent the served product.
- Never generate or alter the official Koffein logo inside an AI-generated photograph; layer the official logo as a separate brand asset.
- Never expose WooCommerce REST API secrets in browser JavaScript.
- Do not claim an order succeeded until WooCommerce confirms it.

## Development principle

Keep the current lightweight HTML/CSS/JavaScript foundation unless a specific feature justifies a framework migration. Use GSAP/ScrollTrigger and Lenis for motion/scroll, Three.js for selected real 3D scenes, and progressive enhancement so the menu works if WebGL or a CDN is unavailable.

See the implementation roadmap before changing application structure.

## Additional project documentation

- [Growth and conversion strategy](docs/GROWTH_AND_CONVERSION_STRATEGY.md)
- [Editorial and research policy](docs/EDITORIAL_AND_RESEARCH_POLICY.md)
- [Data validation register](docs/DATA_VALIDATION_REGISTER.md)
- [Figma design file specification](docs/FIGMA_DESIGN_FILE_SPEC.md)
- [Development setup](docs/DEVELOPMENT_SETUP.md)
- [Current repository status](docs/PROJECT_STATUS.md)
- [Archive index](docs/ARCHIVE_INDEX.md)

## Neuro Motion Commerce V13 (implementation branch)

The active V13 implementation is being developed in `feat/neuro-motion-commerce-v13` as a separate prototype and does not overwrite the V10 archive.

- [V13 prototype](prototypes/koffein_neuro_motion_commerce_v13.html)
- [Neuro-motion commerce system](docs/NEURO_MOTION_COMMERCE_SYSTEM_V13.md)
- [Motion storyboard](docs/MOTION_STORYBOARD_V13.md)
- [Neurocommerce evidence register](docs/NEURO_COMMERCE_EVIDENCE_V13.md)
- [Measurement and experiment plan](docs/EXPERIMENTS_AND_METRICS_V13.md)
- [3D model manifest](assets/models/koffein-product-models.v13.json)
- [Online store mapping](catalog/koffein-online-store-mapping.v13.json)
- [Online store connection status](docs/ONLINE_STORE_CONNECTION_STATUS_V13.md)

V13 remains a feature-branch prototype, not a production release. The shortlist is a local selection only; the Store API integration is read-only, and headless cart mutation, checkout and payment are not connected. The GLB viewer is available as a progressive-enhancement module but only approved model-manifest entries may load; the current espresso Japanese-cup GLB is a non-public concept.

## Historical prototypes

The `archive/prototypes/` folder preserves V5, V7, V8, V9 and V10 HTML files in chronological order. They are historical references and should not be treated as production releases. The V12 roadmap describes the intended next implementation.

## Automated product factory (GitHub-first)

- Product reference discovery and JSON scene drafts: [docs/KOFFEIN_PRODUCT_FACTORY.md](docs/KOFFEIN_PRODUCT_FACTORY.md).
- No local installation is required for the initial Openverse/Wikimedia discovery and draft-generation stage.
- The workflow records source provenance and keeps external images as visual inspiration only; image downloads, automated vision inference and final product approval are separate gates.


## ChatGPT-assisted research and production gate

- [Research-to-Production guide](research/README.md) — prompts, evidence levels, report contract, human approval and production handoff.
- Prompt files: `research/prompts/`; JSON schemas: `catalog/research/schemas/`.
- Product research packets live under `assets/product-intake/research/<product_id>/`.
- Run `npm run research:check` for packet validation and tests. Final handoff remains blocked until independent QA and explicit human approval.
- Run `npm run research:scene -- --product-id espresso_doble` to apply an approved, hash-verified handoff to a Blender scene; add `--build` only after the evidence and human gates pass.


## Editorial 3D Research & Optimization Engine

- Research plan and verified progress: [research/editorial-3d/00-research-plan.md](research/editorial-3d/00-research-plan.md).
- Corpus target: [query-plan.v1.json](research/editorial-3d/query-plan.v1.json) — 375 candidate references across 10 physical archetypes and 3 editorial sets.
- Metadata inventory and visual analysis remain separate: `01-image-corpus.json` and `02-visual-analysis.json`.
- Per-family profiles: [catalog/3d-scenes/profiles/](catalog/3d-scenes/profiles/).
- Reusable presets: [catalog/3d-scenes/presets/](catalog/3d-scenes/presets/), governed by [editorial-3d-standard.v1.json](catalog/3d-scenes/editorial-3d-standard.v1.json).
- Discover metadata: `npm run editorial3d:discover`.
- Analyze a local batch with Ollama: `npm run editorial3d:analyze -- --batch-size 25`.
- Aggregate per-archetype statistics: `npm run editorial3d:stats`.
- Run helper tests: `npm run editorial3d:test`.

Current baseline: six exploratory visual probes, zero license-verified corpus references and zero statistical observations. Third-party images remain in the local `.cache/koffein-editorial-3d/` directory and are excluded from Git. Candidate ranges are not final parameter selections until evidence, holdout and Blender render gates pass.


## V13 approved 3D model handoff

The product factory/research/Blender pipeline is part of this feature branch. It stays evidence-gated: external image references are not product identity, and no unapproved mesh is published.

- [Product image intake](assets/product-intake/README.md)
- [Visual reference review gallery](tools/reference-research/review-references.html)
- [Reference review instructions](docs/REFERENCE_REVIEW_V13.md)
- [Research-to-production gate](docs/KOFFEIN_RESEARCH_TO_PRODUCTION.md)
- [Product factory](docs/KOFFEIN_PRODUCT_FACTORY.md)
- [Approved GLB → V13 viewer synchronizer](tools/glb/sync-approved-to-v13-viewer.mjs)

The approved-production GitHub Actions workflow registers a model in the V13 viewer only after the research packet, human approval, independent QA, hash-bound handoff, Blender build and Khronos GLB validation all pass. The current `espresso_doble` dossier remains pending/blocked and is not enabled in the viewer.
