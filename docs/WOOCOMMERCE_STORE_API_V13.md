# Koffein — WooCommerce Store API V13

**Mode:** read-only storefront verification + official product-page handoff  
**Store origin:** `https://koffein.mx`  
**Implementation:** `assets/js/koffein-woocommerce-storefront.v13.mjs`

## What is implemented

- The V13 prototype queries the public WooCommerce Store API using the three already documented retail SKUs in one request: `/wp-json/wc/store/v1/products?sku=...`.
- Each result is reconciled by exact SKU, expected product slug, positive numeric product ID and official HTTPS origin.
- The origin cards show the API result for the current consultation: available, out of stock, not purchasable, missing SKU, duplicate SKU, identity mismatch, or connection unavailable.
- The API lookup is read-only. It uses `GET`, `credentials: omit`, and sends no WooCommerce REST API keys, customer identity, address or payment data.
- The live numeric IDs are used only in the current in-memory report. They are **not written** to the mapping file or committed to GitHub.
- Existing official product-page links remain active in every API state. The customer still selects weight and grind and confirms the final price on the official WooCommerce page.

## What is intentionally not implemented

- No cart creation or mutation from the V13 prototype.
- No checkout or payment submission.
- No browser storage of a Cart-Token or customer session.
- No live price is rendered in the prototype. The Store API product price can depend on variable-product configuration; the published ranges remain clearly labelled as ranges, while the product page remains authoritative for the selected weight/grind combination.
- No automatic mapping of a retail product to a beverage from the café menu.

## Verification and release boundary

- Unit tests cover exact SKU reconciliation, duplicate SKU, missing SKU, slug/domain mismatch, invalid IDs, availability states, HTTPS enforcement, and a credential-free read-only GET.
- GitHub Actions runs a separate live probe against the public Store API and writes a step summary. External reachability failures are reported as a warning rather than being misrepresented as a successful integration or breaking unrelated front-end validation.
- A successful server-side probe does not prove that the browser's deployment origin passes CORS. The live browser origin must be tested separately.
- The next safe commerce gate is to verify variant attributes and variation IDs from the public Store API, then test a cart using the Store API Cart-Token on an approved HTTPS origin. Checkout and payments remain disabled until a staging purchase test is explicitly completed.

## API contract references

- [WooCommerce Store API overview](https://developer.woocommerce.com/docs/apis/store-api/)
- [Products endpoint and SKU filtering](https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/products/)
- [Cart Tokens and cross-origin behavior](https://developer.woocommerce.com/docs/apis/store-api/cart-tokens/)

The Store API is designed for customer-facing product, cart and checkout experiences. WooCommerce documents public product lookup by SKU; cart-token use is separate from product discovery. This V13 increment deliberately stops at read-only validation.
