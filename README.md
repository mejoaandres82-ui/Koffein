# KOFFEIN — Casa Tostadora

**Premium Digital Menu & Coffee Discovery · Release candidate 0.3.4**

Koffein is a specialty coffee roastery and café in Centro, Santiago de Querétaro, Mexico. This repository preserves the brand's cinematic menu experience, product discovery, WooCommerce adapter, 3D concept library, serviceware prototypes, research and automation.

## Current release candidate

The consolidated candidate is built from the V13 commerce foundation, V14 experience integration, V15 digital menu and 3D serviceware, the Premium Experience Engine and the 0.3.4 brand/conversion refinements.

### Customer-facing experience
- Four segments: Bebidas, Alimentos, Café en grano and Extras.
- 62 structured menu records with source provenance and unresolved conflicts preserved.
- Search, subcategory filters, product details, availability states and cart/checkout handoff.
- WooCommerce Store API as the live price, stock, variant, cart and checkout authority in this adapter.
- 62 conceptual product GLBs/posters; concept disclaimers remain visible.
- 29 serviceware/equipment prototype models and their review renders.
- Koffein Match, approved-rule Smart Pairing, optional Coffee Lab and local Favorites.
- Progressive motion, responsive layout, keyboard states and reduced-motion support.
- Local analytics events; remote dataLayer delivery requires explicit site consent.

### Release posture

**Technical candidate for a supervised paid implementation pilot.** It is not a self-installing commercial plugin, a SaaS, a multi-tenant product or a production deployment.

The adapter has passed automated CI and package-integrity checks. The actual Koffein WordPress/WooCommerce staging environment, live product mapping, sandbox purchase, owner content approvals, privacy/CMP and production rollback have not yet been validated. Production publication is blocked until the client acceptance checklist is complete.

## Paquete 0.3.4 generado por CI

- [Descargar plugin 0.3.4 desde GitHub Actions](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47886100297/artifacts/16089561708)
- Tamaño: 38,272,452 bytes (artefacto de GitHub Actions).
- SHA-256: `16b184b231d245795bd16034f4eef1d6a8853d1ce21d9266037176c248bc80f7`
- ZIP instalable extraído del artefacto: `Koffein-Coffee-Experience-0.3.4.zip`, 40,350,513 bytes; SHA-256: `dd9c4c109c950680d68341b0f08db2fae9b05084a2f84c1dac7028f29ba6095c`.

Este archivo es un artefacto del piloto. Instalar únicamente en staging HTTPS hasta completar la aceptación del cliente.

## Architecture: from premium menu to café operations

The 0.3.4 release is the customer-facing menu/commerce candidate. It does **not** contain POS, cash management, table service, KDS, inventory, procurement, finance or a production backend.

A separate target architecture now defines Koffein Café OS as a modular operational platform around the premium menu. It is a design specification, not implemented software. Build is phased and requires operational discovery, real data, staging validation and commercial scope approval.

1. [Koffein Café OS — target architecture](docs/KOFFEIN_CAFE_OS_ARCHITECTURE.md)
2. [Operating workflows and role model](docs/OPERATING_WORKFLOWS.md)
3. [Domain model and API contracts](docs/DOMAIN_MODEL_AND_API_CONTRACTS.md)
4. [Delivery roadmap and acceptance gates](docs/DELIVERY_ROADMAP_AND_ACCEPTANCE.md)

## Commercial, acceptance and technical documents

1. [Commercial pilot offer](docs/COMMERCIAL_PILOT_OFFER.md)
2. [Client acceptance checklist](docs/CLIENT_ACCEPTANCE_CHECKLIST.md)
3. [Final release validation evidence](docs/FINAL_RELEASE_VALIDATION.md)
4. [R&D status register and deferred branches](docs/R_AND_D_STATUS_REGISTER.md)
5. [Integration status](docs/INTEGRATION_STATUS.md)
6. [Security audit and release gates](docs/SECURITY_AUDIT.md)
7. [Premium Experience master architecture](docs/MASTER_ARCHITECTURE.md)
8. [Visual brand and design system](docs/BRAND_AND_DESIGN_SYSTEM.md)
9. [Menu transcription and data conflicts](docs/MENU_TRANSCRIPTION.md)
10. [WooCommerce integration boundaries](docs/WOOCOMMERCE_INTEGRATION.md)

## Repository map

- wordpress-plugin/koffein-coffee-experience/ — WordPress/WooCommerce adapter and installable package source.
- catalog/ — canonical V15 menu, 3D concept provenance, serviceware map and approval policies.
- photo2geometry/factory/ — 29-SKU serviceware/equipment geometry and render pipeline.
- research/flavor-intelligence/ — evidence-linked research seed; not a runtime recommender.
- archive/prototypes/ and archive/design-system/ — historical experiments and design foundations.
- docs/ — architecture, product, commercial, QA and R&D boundaries.
- tests/ and .github/workflows/ — contract tests and reproducible validation/build flows.

## Product/data integrity

- WooCommerce takes precedence over historical transcription for live price, stock and variants.
- The 62-row owner transcription is not a verified current menu; conflicts and pending values remain visible until Koffein resolves them.
- The 62 generated product models are conceptual previews, not verified product photographs or exact replicas.
- The 29 serviceware models are parametric prototypes, not proof of the café's actual serving ware or physical dimensions.
- Smart Pairing ships with an empty approved registry. Do not show pairings until Koffein approves specific products and rules.
- Coffee Lab is optional; recipes, parameters and technical measurements remain pending if unverified.
- Flavor Intelligence is research-only until controlled sensory validation, recipe approval and costing are complete.
- Never claim an order was placed or paid until WooCommerce confirms it.
- Never expose administrative WooCommerce keys in browser code.

## Development and validation

Run the premium experience contract suite with Node.js:

```bash
node --test tests/kcx-menu-v15.test.mjs tests/kcx-recommendation-engine.test.mjs tests/kcx-pairing-engine.test.mjs tests/kcx-coffee-lab.test.mjs tests/kcx-favorites.test.mjs tests/kcx-brand-commerce-polish.test.mjs tests/kcx-commercial-release.test.mjs
```

Run PHP syntax validation with:

```bash
php -l wordpress-plugin/koffein-coffee-experience/koffein-coffee-experience.php
```

The canonical V15 build is `.github/workflows/koffein-menu-v15-build.yml`; the Premium Experience validation workflow builds the 0.3.4 plugin ZIP. Do not install it on the real Koffein site before HTTPS staging, a controlled purchase test, content approvals and written publication acceptance.

## Architecture direction and NODALTRA boundary

Koffein is a reference experience and paid implementation pilot for learning what a premium restaurant commerce experience requires. The WordPress/WooCommerce layer remains an adapter for the current case, not the architecture of NODALTRA Core.

Koffein Café OS is documented as a future modular application, but it is not connected to NODALTRA or implemented in this repository yet. Reusable engines should be extracted into NODALTRA only after tenant, branch, catalog, pricing/availability, order and permission contracts are stable and tested. Keep Koffein's data and brand isolated.


## Koffein OS — Operations integration (development branch)

The existing 0.3.4 premium experience remains preserved. Development of the operations engine and first-party extensions is tracked in [PR #21](https://github.com/mejoaandres82-ui/Koffein/pull/21).

- [Koffein OS engineering specification](docs/KOFFEIN_OS_ENGINEERING_SPEC.md)
- [Windows local DEMO runbook](docs/KOFFEIN_OS_LOCAL_DEMO_GUIDE.md)
- [Sprint 0 audit and implementation evidence](docs/KOFFEIN_OS_SPRINT_0_AUDIT.md)
- [FloCafe engine integration and demo import](integrations/flocafe/README.md)
- [Procurement demo console](integrations/flocafe/procurement/README.md)
- [Demo menu import artifact (V15, SIMULATION only)](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47899208321/artifacts/16095272279)

The pinned FloCafe engine is under `upstream/flocafe`. The procurement console is a local-only DEMO; it does not write to FloCafe or Koffein. No production deployment, live payments or real inventory integration is enabled.


## Channel-order bridge (staging contract only)

The Koffein→FloCafe channel-order payload builder and its 62-product unmapped registry are documented in [Koffein OS Channel Order Bridge](docs/KOFFEIN_OS_CHANNEL_ORDER_BRIDGE.md). It is dry-run only, excludes price/payment/stock, and rejects paid WooCommerce orders. No live channel submission is enabled.


## Channel read adapter (read-only)
The latest bridge work adds a GET-only staging reader for FloCafe mappings, products/variants, add-on groups and tables, plus exact WooCommerce/POS price parity comparison. See [Channel Read Adapter specification](docs/KOFFEIN_OS_CHANNEL_READ_ADAPTER.md). It exposes no network writes and does not read arbitrary WooCommerce customer orders.
