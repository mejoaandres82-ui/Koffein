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

## Current implementation status

This repository was empty when connected on 2026-12-05. The first commit establishes its documentation and prototype archive.

**Important:** the V12 implementation plan is a plan, not evidence that Figma, WooCommerce, production hosting or checkout have already been integrated. The latest prototype source currently available in the project archive is V10. The later V11 segmented-menu specification and V12 plan are documented, but the V11 HTML/catalog artifact was not present in the available file library when this repository was initialized.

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
5. [Consumer Coffee Laboratory](docs/CONSUMER_COFFEE_LAB.md)
6. [Technical architecture](docs/TECHNICAL_ARCHITECTURE.md)
7. [WooCommerce integration](docs/WOOCOMMERCE_INTEGRATION.md)
8. [V12 implementation roadmap](docs/IMPLEMENTATION_ROADMAP_V12.md)
9. [GitHub references and licensing](docs/REPOSITORIES_AND_LICENSES.md)

## Manual product-photo intake and 3D production

- Upload real product photographs to [`assets/product-intake/incoming/`](assets/product-intake/incoming/).
- Follow the filename convention in [Product Image Intake](assets/product-intake/README.md): `matcha__01-front.jpg`, `latte__02-three-quarter.jpg`, etc.
- Run `node tools/asset-intake/index-assets.mjs` to map files to product IDs and generate `catalog/product-image-index.json`.
- Open [`tools/asset-intake/review.html`](tools/asset-intake/review.html) from a local HTTP server to inspect photos grouped by product and angle.
- Each of the 27 current beverage/catalogue entries has a separate record in [`catalog/product_3d_asset_registry.json`](catalog/product_3d_asset_registry.json); models remain pending until references arrive.
- Read the [Product Image Intake & 3D Pipeline](docs/PRODUCT_IMAGE_INTAKE_AND_3D_PIPELINE.md) and [curated 3D repository research](docs/3D_REPOSITORY_RESEARCH.md).
- Every product gets its own Blender source/model, GLB export, material and motion brief. The browser uses one shared Three.js viewer; it does not reuse a generic drink mesh.
- Photos and generated models remain pending review until confirmed against the actual Koffein serving.

Current working branch: `feat/3d-product-lab-2026-12-05`. The intake folders and tools are being prepared there for review before merge into `main`.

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

## Current visual generation system — ChatGPT Images + Canva

- [Koffein Image Generation System V2](docs/IMAGE_GENERATION_SYSTEM_V2.md)
- Current production budget: **two image generations per product** — one standalone editorial hero and one single three-zone editorial lookbook.
- The existing Koffein visual ruleset and real approved product photographs remain the source of truth.
- Reference repositories inform reference separation, product-fact locking, editorial layout and quality checks. They are methodological references, not code directly connected to ChatGPT Image Generation.
- Use Canva for composition, typography, official logo placement, cropping and final exports.

## Optional local image-generation pipeline

- [ComfyUI local/offline generation research and setup](docs/FREE_LOCAL_IMAGE_GENERATION_COMFYUI.md)
- This is a separate future/local option. It does not replace the current ChatGPT Images + Canva workflow.
- Generated concepts stay separate from real Koffein product photographs.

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

## Historical prototypes

The `archive/prototypes/` folder preserves V5, V7, V8, V9 and V10 HTML files in chronological order. They are historical references and should not be treated as production releases. The V12 roadmap describes the intended next implementation.
