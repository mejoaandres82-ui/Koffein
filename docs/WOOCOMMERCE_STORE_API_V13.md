# Koffein — WooCommerce Store API V13

**Mode:** read-only storefront verification + official product-page handoff  
**Store origin:** `https://koffein.mx`  
**Implementation:** `assets/js/koffein-woocommerce-storefront.v13.mjs`

## What is implemented

- The V13 prototype queries the public WooCommerce Store API using the three already documented retail SKUs in one request: `/wp-json/wc/store/v1/products?sku=...`.
- Each result is reconciled by exact SKU, expected product slug, positive numeric product ID and official HTTPS origin.
- The origin cards show the API result for the current consultation: available, out of stock, not purchasable, missing SKU, duplicate SKU, identity mismatch, or connection unavailable.
- The API lookup is read-only. It uses `GET`, `credentials: omit`, and sends no WooCommerce REST API keys, customer identity, address or payment data.
- The live numeric parent IDs are used only in the current in-memory report. They are **not written** to the mapping file or committed to GitHub.
- A second read-only request per variable parent uses `type=variation&parent=<id>` to discover public variation IDs, labels/attributes, and each variation's availability. The V13 origin cards now render the currently reported pack sizes and availability as a live, read-only hint when the browser origin can reach the API. Variation IDs are not persisted to the catalogue or frontend manifest.
- Existing official product-page links remain active in every API state. The customer still selects weight and grind and confirms the final price on the official WooCommerce page.

## What is intentionally not implemented

- No cart creation or mutation from the V13 prototype.
- No checkout or payment submission.
- No browser storage of a Cart-Token or customer session.
- No live price is rendered in the prototype. The Store API product price can depend on variable-product configuration; the published ranges remain clearly labelled as ranges, while the product page remains authoritative for the selected weight/grind combination.
- No automatic mapping of a retail product to a beverage from the café menu.

## Verification and release boundary

- Unit tests cover exact SKU reconciliation, duplicate SKU, missing SKU, slug/domain mismatch, invalid IDs, availability states, HTTPS enforcement, product variation queries scoped to a verified parent, and credential-free read-only GET requests.
- The live probe successfully connected to `https://koffein.mx/wp-json/wc/store/v1/products` on 6 December 2026 (22:21 Querétaro / 7 December 2026 04:21 UTC). It found the three exact mapped SKUs and confirmed each as a variable, purchasable, in-stock product with options. Current parent IDs observed: Bourbune `126`, Dinastía `127`, El Mirador `49`. These are an observation snapshot, not hardcoded IDs.
- GitHub Actions runs a separate live probe against the public Store API and writes a step summary. External reachability failures are reported as a warning rather than being misrepresented as a successful integration or breaking unrelated front-end validation.
- A successful server-side probe does not prove that the browser's deployment origin passes CORS. The live browser origin must be tested separately; on browser fetch failure, the origin cards keep the official WooCommerce product links and ask the customer to choose weight/grind there.
- The 6 December 2026 live variation probe returned 4, 3 and 3 variation records respectively for Bourbune, Dinastía and El Mirador. All ten were reported in-stock and purchasable. The public variation labels exposed only `Peso`; grind is not assumed to be a Store API variation.
- The live variation lookup now queries variant records separately for each verified variable parent. Its IDs/options are a read-only snapshot; they still need a browser-origin/CORS check and a human review before using them to construct a customer cart.
- The next safe commerce gate is to test a cart using the Store API Cart-Token on an approved HTTPS origin. Before doing so, the shop's handling of grind selection must be confirmed: the current public variation records only expose weight labels. Checkout and payments remain disabled until a staging purchase test is explicitly completed.

## API contract references

- [WooCommerce Store API overview](https://developer.woocommerce.com/docs/apis/store-api/)
- [Products endpoint and SKU filtering](https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/products/)
- [Cart Tokens and cross-origin behavior](https://developer.woocommerce.com/docs/apis/store-api/cart-tokens/)

The Store API is designed for customer-facing product, cart and checkout experiences. WooCommerce documents product lookup by comma-separated SKU and notes that variations are excluded by default, but can be retrieved with `type=variation`. This V13 increment deliberately stops at read-only product/variation validation.
