# Koffein Coffee Experience

WordPress plugin for Koffein's digital menu, product discovery and WooCommerce storefront.

## Release 0.3.5

**Version:** 0.3.5  
**Shortcode:** \`[koffein_experience]\`  
**Source:** \`mejoaandres82-ui/Koffein\`, branch \`main\`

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
- Progressive motion, keyboard focus and \`prefers-reduced-motion\` support.
- Local-first analytics; remote \`dataLayer\` delivery requires explicit consent.
- Refined hero proposition and action labels around Mexican origin, Querétaro roasting and coffee discovery.
- Added concise proof points for the electric roaster and solar-panel energy contribution.
- Improved the copper primary-button contrast and aligned visible availability labels with WooCommerce stock and purchasability.
- Staff-only FloCafe Supply Bridge: HTTPS server-to-server receipt/return posting, encrypted API-key storage, durable local outbox, stable source-reference idempotency and controlled retries; disabled by default.

### FloCafe supply bridge

The bridge is an optional staff-only tool under **WooCommerce → FloCafe Bridge**. It records a manually accepted supplier receipt or return against a stable FloCafe supply ID. It requires an HTTPS FloCafe base URL and a key scoped to \`supplies:write\`; the integration is disabled by default. The API key is encrypted using WordPress authentication salts and is never localized into browser JavaScript.

Every posting requires a unique receipt/delivery-note reference. The plugin persists the exact request in a local outbox before sending; the derived idempotency key stays stable across duplicate submissions and network retries. Transport errors, HTTP 429 and 5xx responses can retry with the same payload/key. HTTP 409 and other 4xx outcomes require manual review and are not retried automatically.

The bridge does not create purchase orders, supplier records, recipes, inventory counts, accounts payable or WooCommerce-to-ingredient stock synchronization. Do not enable it against production until a controlled HTTPS staging test reconciles stock before/after a receipt, replay, conflict and supplier return.

### Menu data and purchasing

The menu follows the owner-provided transcription. It is not a verified current price list. Conflicting bagel/dessert prices and unreadable product details remain marked as conflict or pending.

WooCommerce is authoritative for price, inventory, variant, purchasability, cart and checkout. A menu product can be added to the online cart only when the exact WooCommerce product is matched and the Store API says it is in stock and purchasable. Variable products hand off to their WooCommerce page. Transcribed prices are not sent to checkout.

### 3D concepts and serviceware prototypes

The 62 product GLBs/posters are procedural concepts. They are not verified photographs or exact reproductions of Koffein's real recipe, portion, glassware or plating. Public label:

\`MODELO 3D CONCEPTUAL · PRESENTACIÓN POR VALIDAR\`

The 29 serviceware/equipment models are parametric prototypes with proposed dimensions/materials. The menu-to-serviceware map is an art-direction proposal, not proof of the café's actual tableware. All prototypes require visual, proportion, ergonomic and material review.

Both viewers load only after customer interaction. Prototype labels stay visible.

### Incremental brand and conversion refinements — 0.3.4

This patch preserves the V15 experience and adds only small customer-facing refinements: clearer origin/roasting language, more direct navigation labels, accurate availability wording, and a WCAG AA contrast correction for the copper primary action. No menu records, product assets, 3D viewers, recommendation rules, pairing rules, Coffee Lab content, favorites behavior or checkout logic are replaced.

### Installation

1. Install the ZIP package in WordPress → Plugins → Add Plugin → Upload Plugin.
2. Activate **Koffein Coffee Experience**.
3. Add \`[koffein_experience]\` to the menu page.
4. Confirm the configured shop, cart, checkout and contact URLs.
5. Confirm WooCommerce product mappings, current prices, stock, variants and checkout before publishing.
6. Complete the client acceptance checklist in \`docs/CLIENT_ACCEPTANCE_CHECKLIST.md\`.

Do not publish production menu/checkout claims until the business has approved the catalog and the store has passed payment and mobile QA.

### Analytics consent

The site's consent manager must set \`window.KOFFEIN_ANALYTICS_CONSENT = true\` only after the visitor grants analytics consent. New Match, Pairing and Coffee Lab events use the same consent gate; the pairing registry ships empty and creates no customer-facing suggestion until Koffein approves a specific relation. Coffee Lab is optional learning and never creates a checkout or order. Favorites use \`localStorage\` only and fall back to session memory when browser storage is unavailable; they are not customer accounts, purchase history, or membership points. Without it, analytics remain local as \`koffein:analytics\` CustomEvents and are not pushed to \`window.dataLayer\`.

Search text is not transmitted; only query length may be measured.

### Canonical GitHub build

The workflow \`.github/workflows/koffein-menu-v15-build.yml\` validates code, menu/mapping contracts and factory geometry. Its PR run can omit push-only regeneration/publishing steps; the installable 0.3.5 package is built by the Commerce and Premium validation workflows. The 0.3.5 package currently includes 91 GLBs (62 menu concepts and 29 serviceware models).

Run the menu contract tests:

\`\`\`bash
node --test tests/kcx-menu-v15.test.mjs
\`\`\`

Run the Python factory tests:

\`\`\`bash
PYTHONPATH=photo2geometry/factory/src python -m unittest discover -s photo2geometry/factory/tests -v
\`\`\`

### Release boundary

The 0.3.5 code and plugin package are merged into \`main\`. The package has passed automated validation and archive-integrity checks. It has **not** been installed on the live Koffein WordPress site or tested against that site's real payment, tax, shipping or checkout configuration. A green CI result means automated checks and package creation succeeded; it does not mean a live transaction or production deployment occurred.
