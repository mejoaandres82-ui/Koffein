# Koffein Coffee Experience

WordPress plugin for Koffein's digital menu, product discovery and WooCommerce storefront.

## V15 integration candidate

**Version:** 0.3.5  
**Shortcode:** `[koffein_experience]`  
**Branch:** `feat/winter-rituals-2026-brand-extension` (incremental refinement of the premium experience engine)

V15 joins the 62-item owner-transcribed menu, 62 generated 3D concept assets, the 29-SKU PHOTO2GEOMETRY serviceware factory and the WooCommerce purchase path.

### Features

- Four menu segments: Bebidas, Alimentos, Café en grano and Extras.
- Dynamic subcategory filters, search and detailed product view.
- Visible source notes and conflict/pending states for unclear menu details.
- 62 procedural-concept GLBs and posters from the pinned Foundry source.
- 29 proposed serviceware/equipment models, linked to the 62 menu records.
- On-demand interactive viewers for product concepts and serviceware prototypes.
- WooCommerce Store API lookup for live prices, stock, purchasability, images and variations.
- Koffein Match deterministic recommendations from explicit menu categories, with auditable reasons and no invented sensory properties.
- Smart Pairing with a human-approved rule registry; empty by default, live WooCommerce status required, no automatic discounts.
- Optional Coffee Lab with 27 preparation cards, three origin coffees and three sourced technical concepts (CVA, Agtron and water chemistry); recipe/lab measurements remain marked for validation.
- Favorites saved locally on this device (validated product slugs only; maximum 100; no account, cross-device sync or loyalty balance).
- Consent-aware measurement for Match, Pairing, Coffee Lab and favorite interactions.
- Simple-product cart insertion, variable-product handoff, cart drawer and native checkout.
- Progressive motion, keyboard focus and `prefers-reduced-motion` support.
- Local-first analytics; remote `dataLayer` delivery requires explicit consent.
- Refined hero proposition and action labels around Mexican origin, Querétaro roasting and coffee discovery.
- Optional Winter Rituals 2026 campaign layer: seasonal badge, warm ambient hero treatment and a WordPress admin on/off setting; it does not alter products or commerce behavior.
- Added concise proof points for the electric roaster and solar-panel energy contribution.
- Improved the copper primary-button contrast and aligned visible availability labels with WooCommerce stock and purchasability.

### Optional seasonal layer — Winter Rituals 2026

The campaign is opt-in and disabled by default. A site administrator can enable or disable it under **Settings → Koffein Experience**. When enabled, the plugin loads a small, locally hosted seasonal CSS/JS layer and a Tabler sparkles SVG mark.

The layer is intentionally limited to the existing hero: a compact “WINTER RITUALS · 2026” label and a restrained copper/gold ambient treatment. The existing menu, product records, product imagery, 3D concepts, prices, stock, recommendations, cart and checkout remain unchanged. No seasonal product, ingredient, discount or availability claim is created.

The effect is scoped to the Koffein experience root, does not intercept input, and respects `prefers-reduced-motion`. The base experience remains visually unchanged when the setting is off.

Implementation notes and the first-client seasonal offer are documented in [Winter Rituals 2026](../../../docs/WINTER_RITUALS_2026.md).

### Menu data and purchasing

The menu follows the owner-provided transcription. It is not a verified current price list. Conflicting bagel/dessert prices and unreadable product details remain marked as conflict or pending.

WooCommerce is authoritative for price, inventory, variant, purchasability, cart and checkout. A menu product can be added to the online cart only when the exact WooCommerce product is matched and the Store API says it is in stock and purchasable. Variable products hand off to their WooCommerce page. Transcribed prices are not sent to checkout.

### 3D concepts and serviceware prototypes

The 62 product GLBs/posters are procedural concepts. They are not verified photographs or exact reproductions of Koffein's real recipe, portion, glassware or plating. Public label:

`MODELO 3D CONCEPTUAL · PRESENTACIÓN POR VALIDAR`

The 29 serviceware/equipment models are parametric prototypes with proposed dimensions/materials. The menu-to-serviceware map is an art-direction proposal, not proof of the café's actual tableware. All prototypes require visual, proportion, ergonomic and material review.

Both viewers load only after customer interaction. Prototype labels stay visible.

### Incremental brand and conversion refinements — 0.3.5

This patch preserves the V15 experience and adds the opt-in Winter Rituals 2026 visual layer. No menu records, product assets, 3D viewers, recommendation rules, pairing rules, Coffee Lab content, favorites behavior or checkout logic are replaced.

### Installation and staging

1. Use an HTTPS WordPress staging site with WooCommerce active.
2. Install the V15 ZIP produced by `.github/workflows/koffein-menu-v15-build.yml`.
3. Add `[koffein_experience]` to a staging page.
4. Confirm the configured shop, cart, checkout and contact URLs.
5. Test the 62-item menu, WooCommerce matching, category filters, 3D viewers, mobile layout, accessibility, cart and checkout.
6. Complete a controlled staging order before production approval.

Do not install on production before staging and payment QA.

### Analytics consent

The site's consent manager must set `window.KOFFEIN_ANALYTICS_CONSENT = true` only after the visitor grants analytics consent. New Match, Pairing and Coffee Lab events use the same consent gate; the pairing registry ships empty and creates no customer-facing suggestion until Koffein approves a specific relation. Coffee Lab is optional learning and never creates a checkout or order. Favorites use `localStorage` only and fall back to session memory when browser storage is unavailable; they are not customer accounts, purchase history, or membership points. Without it, analytics remain local as `koffein:analytics` CustomEvents and are not pushed to `window.dataLayer`.

Search text is not transmitted; only query length may be measured.

### Canonical GitHub build

The single intended end-to-end workflow is `.github/workflows/koffein-menu-v15-build.yml`. It validates code, menu/mapping contracts and factory geometry; generates all 29 GLBs; renders editable Blender/Cycles outputs; syncs the pinned 62-product Foundry library; publishes the serviceware manifest and mapping; persists assets in GitHub; and packages the plugin ZIP.

Run the menu contract tests:

```bash
node --test tests/kcx-menu-v15.test.mjs
```

Run the Python factory tests:

```bash
PYTHONPATH=photo2geometry/factory/src python -m unittest discover -s photo2geometry/factory/tests -v
```

### Release boundary

V15 is a feature-branch candidate. It has not been installed on the live Koffein WordPress site or tested against its real payment, tax, shipping or checkout configuration. A green CI result means automated checks and package creation succeeded; it does not mean a live transaction or production deployment occurred.
