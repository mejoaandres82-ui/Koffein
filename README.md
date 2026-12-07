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

The V15 feature branch has a follow-on integration candidate in `feat/koffein-premium-experience-engine-2026-12-07`. It contains the WordPress plugin candidate 0.3.3, Koffein Match, approval-gated Smart Pairing, optional Coffee Lab and device-local Favorites.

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


## Koffein Coffee Experience V13

A WordPress plugin integration candidate is available in `wordpress-plugin/koffein-coffee-experience/` on branch `feat/koffein-commerce-experience-v13`. It adds a shortcode-driven coffee discovery and WooCommerce commerce layer without replacing the existing shop or checkout.

- [V13 architecture and rollout](docs/KOFFEIN_COMMERCE_SYSTEM_V13.md)
- [Plugin installation and requirements](wordpress-plugin/koffein-coffee-experience/README.md)
- Shortcode: `[koffein_experience]`
- A GitHub Actions workflow validates PHP/JavaScript syntax and packages an installable ZIP artifact.

This is not deployed to `koffein.mx`; install and test on HTTPS staging first.

## Koffein Commerce Experience V14 — integrated candidate

The integration branch connects the existing WooCommerce commerce path with the V13 editorial/motion experience and a gated 3D product asset provider.

- [V14 integration architecture, QA gates and rollout](docs/KOFFEIN_COMMERCE_INTEGRATION_V14.md)
- WordPress plugin release candidate: `0.2.0`, shortcode `[koffein_experience]`.
- WooCommerce stays authoritative for live product, price, stock, variation, cart and checkout data.
- Motion is progressive and respects reduced-motion preferences.
- Remote analytics delivery requires explicit consent.
- 3D models stay out of the public experience until a product-specific GLB is reviewed and registered with its checksum and approval record.
- Product Foundry and PHOTO2GEOMETRY remain reusable upstream asset producers; generated drafts are not automatically exposed to customers.

**Release boundary:** the integration is in a GitHub feature branch. It has not been installed on Koffein production or tested against its live WordPress staging/payment configuration. A real staging order and owner review are required before launch.


## Koffein Digital Menu V15 — 3D catalogue and serviceware

V15 extends the V14 commerce candidate with the original 62-product transcription, one procedural-concept 3D entry for each product, and a 29-SKU PHOTO2GEOMETRY serviceware factory.

- [V15 architecture, production pipeline and release gates](docs/KOFFEIN_MENU_DIGITAL_V15.md)
- V15 base plugin: `0.3.0`; follow-on integration candidate `0.3.2` is documented in the Premium Experience Engine section above. Shortcode remains `[koffein_experience]`.
- 62 menu entries: Bebidas (37), Alimentos (14), Café en grano (6), Extras (5).
- 62 generated product concept GLBs/posters, all pending Koffein visual review.
- 29 proposed serviceware and manual-brew equipment prototypes mapped across 62 menu products.
- Dynamic subcategory filters and WooCommerce-authoritative live prices and purchase eligibility.
- One canonical GitHub Actions workflow generates, renders, synchronizes and packages the complete V15 experience.

**Quality boundary:** menu 3D assets are concepts, and serviceware models are prototypes, not verified photographs or measured replicas of Koffein's actual products and tableware. Koffein's visual, recipe, ergonomic and material review plus HTTPS staging QA are required. V15 is not deployed to production.
