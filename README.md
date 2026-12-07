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

## Strategic direction — preserve now, integrate into NODALTRA later

Koffein is a reference experience and product-engineering asset for a future NODALTRA Restaurant OS vertical. It is **not being developed for sale as a WordPress plugin**. The WordPress/WooCommerce code is an experimental adapter used by one prototype iteration; it is not the target architecture. With the current zero-budget constraint, the priority is to preserve the source, tests, catalogues, manifests and generated assets in GitHub—not to build a second SaaS, backend or paid infrastructure. See [NODALTRA reuse strategy](docs/NODALTRA_REUSE_STRATEGY.md).

## Current implementation status

This repository was empty when connected on 2026-12-05. The first commit establishes its documentation and prototype archive.

**Important:** the V12 implementation plan is a plan, not evidence that Figma, WooCommerce, production hosting or checkout have already been integrated. The latest prototype source currently available in the project archive is V10. The later V11 segmented-menu specification and V12 plan are documented, but the V11 HTML/catalog artifact was not present in the available file library when this repository was initialized.

## Blender AI-assisted production toolchain

- [Blender Agentic Workflow](docs/BLENDER_AGENTIC_WORKFLOW.md) — 28 specialist skills, live MCP inspection, visual QA and asset approval gates.
- Root [AGENTS.md](AGENTS.md) — mandatory routing and safety rules for AI coding agents.

Install the skills once on the Windows workstation with `npx --yes @el4cteo/blender-skills@1.4.2 --agent all`. The live Blender bridge is a separate tool: `uvx --python 3.11 --from "mcp-for-blender==2.5.0" mcp-for-blender setup`. See the workflow before installation. These commands are not executed by GitHub and do not mean the workstation is already connected.

## Repository map

- `docs/` — project brief, visual system, menu architecture, menu transcription, coffee-lab content rules, technical workflows, asset QA and repository/license notes.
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

## Koffein Premium Experience Engine — integration branch

The V15 feature branch has a follow-on prototype snapshot in `feat/koffein-premium-experience-engine-2026-12-07`. It preserves Koffein Match, approval-gated Smart Pairing, optional Coffee Lab, device-local Favorites and an experimental WordPress/WooCommerce adapter 0.3.3. The adapter is not the product to sell or the future NODALTRA architecture.

- [Coffee Lab architecture and evidence policy](docs/COFFEE_LAB.md)
- [Customer retention and local Favorites boundary](docs/CUSTOMER_RETENTION.md)
- [Master architecture](docs/MASTER_ARCHITECTURE.md)
- [Repository audit](docs/REPOSITORY_AUDIT.md)
- [Technology research](docs/TECHNOLOGY_RESEARCH.md)
- [Integration status](docs/INTEGRATION_STATUS.md)
- [Acceptance report](docs/ACCEPTANCE_REPORT.md)

Coffee Lab carries 27 learning cards, three origin coffees and three technical explainers. It is educational only; it does not create orders or claim unverified Koffein CVA, Agtron or water measurements. The Smart Pairing registry is intentionally empty until Koffein approves real pairings. This branch has not been installed on the live WordPress site.

## Historical prototypes

The `archive/prototypes/` folder preserves V5, V7, V8, V9 and V10 HTML files in chronological order. They are historical references and should not be treated as production releases. The V12 roadmap describes the intended next implementation.


## Historical WordPress adapter experiments (V13–V15)

The `wordpress-plugin/koffein-coffee-experience/` folder preserves an experimental adapter used to exercise discovery and commerce patterns with WordPress/WooCommerce. It is kept as a reproducible technical reference only. It is not a commercial deliverable, not a required deployment, and not the architecture NODALTRA should adopt.

- [V13 architecture and rollout](docs/KOFFEIN_COMMERCE_SYSTEM_V13.md)
- [Plugin installation and requirements](wordpress-plugin/koffein-coffee-experience/README.md)
- Shortcode: `[koffein_experience]`
- GitHub Actions can reproduce and inspect the adapter ZIP; packaging does not make it a commercial release or a required deployment.

This adapter was not deployed to `koffein.mx`. The historical installation notes are retained for reproducibility; no WordPress launch is planned.

## Historical adapter iteration V14 — reference only

The integration branch connects the existing WooCommerce commerce path with the V13 editorial/motion experience and a gated 3D product asset provider.

- [V14 integration architecture, QA gates and rollout](docs/KOFFEIN_COMMERCE_INTEGRATION_V14.md)
- WordPress plugin release candidate: `0.2.0`, shortcode `[koffein_experience]`.
- WooCommerce stays authoritative for live product, price, stock, variation, cart and checkout data.
- Motion is progressive and respects reduced-motion preferences.
- Remote analytics delivery requires explicit consent.
- 3D models stay out of the public experience until a product-specific GLB is reviewed and registered with its checksum and approval record.
- Product Foundry and PHOTO2GEOMETRY remain reusable upstream asset producers; generated drafts are not automatically exposed to customers.

**Boundary:** this adapter was never deployed to Koffein production. It is not scheduled for commercial launch. Preserve the assets and learnings for possible future NODALTRA integration.


## Historical prototype V15 — 3D catalogue and serviceware

V15 extends the V14 commerce candidate with the original 62-product transcription, one procedural-concept 3D entry for each product, and a 29-SKU PHOTO2GEOMETRY serviceware factory.

- [V15 architecture, production pipeline and release gates](docs/KOFFEIN_MENU_DIGITAL_V15.md)
- Historical adapter versions: V15 base `0.3.0`, later prototype snapshot `0.3.3`. The shortcode belongs only to this WordPress adapter, not to NODALTRA.
- 62 menu entries: Bebidas (37), Alimentos (14), Café en grano (6), Extras (5).
- 62 generated product concept GLBs/posters, all pending Koffein visual review.
- 29 proposed serviceware and manual-brew equipment prototypes mapped across 62 menu products.
- Dynamic subcategory filters and WooCommerce-authoritative live prices and purchase eligibility.
- One canonical GitHub Actions workflow generates, renders, synchronizes and packages the complete V15 experience.

**Quality boundary:** menu 3D assets are concepts, and serviceware models are prototypes, not verified photographs or measured replicas of Koffein's actual products and tableware. They remain unapproved. V15 is preserved as a reference prototype, not a commercial WordPress release.
