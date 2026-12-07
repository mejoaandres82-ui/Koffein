# Koffein — WooCommerce Store API V13

**Mode:** read-only storefront verification + standalone Cart-Token cart client (not wired into the public UI)  
**Store origin:** `https://koffein.mx`  
**Read-only catalog:** `assets/js/koffein-woocommerce-storefront.v13.mjs`  
**Cart client:** `assets/js/koffein-woocommerce-cart.v13.mjs`

## What is implemented

- The V13 prototype queries the public WooCommerce Store API using the three already documented retail SKUs in one request: `/wp-json/wc/store/v1/products?sku=...`.
- Each result is reconciled by exact SKU, expected product slug, positive numeric product ID and official HTTPS origin.
- The origin cards show the API result for the current consultation: available, out of stock, not purchasable, missing SKU, duplicate SKU, identity mismatch, or connection unavailable.
- The API lookup is read-only. It uses `GET`, `credentials: omit`, and sends no WooCommerce REST API keys, customer identity, address or payment data.
- The live numeric parent IDs are used only in the current in-memory report. They are **not written** to the mapping file or committed to GitHub.
- A second read-only request per variable parent uses `type=variation&parent=<id>` to discover public variation IDs, labels/attributes, and each variation's availability. The V13 origin cards now render the currently reported pack sizes and availability as a live, read-only hint when the browser origin can reach the API. Variation IDs are not persisted to the catalogue or frontend manifest.
- Existing official product-page links remain active in every API state. The customer still selects weight and grind and confirms the final price on the official WooCommerce page.
- A separate headless cart client is implemented but not initialized by the V13 prototype. It supports `GET /cart`, `POST /cart/items`, `PUT /cart/items/:key` and `DELETE /cart/items/:key` with a `Cart-Token` header.
- The client stores only the opaque Cart-Token in origin-scoped `sessionStorage`; it does not store customer addresses, identity, payment details or WooCommerce API keys. Requests use `credentials: "omit"` and `cache: "no-store"`.
- After each successful mutation, the client fetches the full cart again so totals and tax/shipping lines come from WooCommerce. It does not calculate price totals locally or automatically retry a non-idempotent add.
- The module fails closed if the browser cannot read the `Cart-Token` response header. Its tests use mocks only; the live cart routes have not been exercised.

## What is intentionally not implemented

- The Cart-Token service is not wired to V13 product cards, selection shortlist or any public cart UI.
- No browser-origin CORS verification or live mutation has been performed; the new cart client is an isolated integration module until this gate is passed.
- No checkout form, `PUT /checkout`, `POST /checkout`, payment or order confirmation is implemented.
- No customer session data is stored by the cart client. Only the anonymous Cart-Token is held in session-scoped storage.
- No live price is rendered in the prototype. The Store API product price can depend on variable-product configuration; the published ranges remain clearly labelled as ranges, while the product page remains authoritative for the selected weight/grind combination.
- No automatic mapping of a retail product to a beverage from the café menu.

## Verification and release boundary

- Existing read-only unit tests cover SKU reconciliation, duplicates, missing SKU, slug/domain mismatch, IDs, stock states, variation queries, HTTPS and credential-free GET requests.
- `scripts/test-koffein-woocommerce-cart.v13.mjs` covers Cart-Token storage, `credentials: omit`, GET/POST/PUT/DELETE route construction, variation parameter encoding, server-total refresh, invalid values, missing/exposed token behavior and HTTP errors. These are mocked unit tests; they do not contact the shop or create real cart contents.
- The live probe successfully connected to `https://koffein.mx/wp-json/wc/store/v1/products` on 6 December 2026 (22:21 Querétaro / 7 December 2026 04:21 UTC). It found the three exact mapped SKUs and confirmed each as a variable, purchasable, in-stock product with options. Current parent IDs observed: Bourbune `126`, Dinastía `127`, El Mirador `49`. These are an observation snapshot, not hardcoded IDs.
- GitHub Actions runs a separate live probe against the public Store API and writes a step summary. External reachability failures are reported as a warning rather than being misrepresented as a successful integration or breaking unrelated front-end validation.
- A successful server-side probe does not prove that the browser's deployment origin passes CORS. The live browser origin must be tested separately; on browser fetch failure, the origin cards keep the official WooCommerce product links and ask the customer to choose weight/grind there.
- The 6 December 2026 live variation probe returned 4, 3 and 3 variation records respectively for Bourbune, Dinastía and El Mirador. All ten were reported in-stock and purchasable. The public variation labels exposed only `Peso`; grind is not assumed to be a Store API variation.
- The live variation lookup now queries variant records separately for each verified variable parent. Its IDs/options are a read-only snapshot; they still need a browser-origin/CORS check and a human review before using them to construct a customer cart.
- Before wiring the cart to the menu, verify the actual HTTPS preview/staging origin can pass CORS preflight for the `Cart-Token` request header and can read the `Cart-Token` response header. WooCommerce documents that a token can be used instead of cookie sessions and that cross-origin requests without allowed credentials should use `credentials: omit`.
- Resolve the public SKU/variation selection model: the current variation snapshots exposed only the `Peso` attribute. Do not infer molienda selection, construct attribute values or use unverified IDs.
- Checkout remains disabled. WooCommerce documents that `POST /checkout` processes payment and creates the order, while expected gateway `payment_data` varies by payment provider. That requires an approved staging site, a specific payment gateway integration contract and human authorization; no payment POST was attempted.

## API contract references

- [WooCommerce Store API overview](https://developer.woocommerce.com/docs/apis/store-api/)
- [Products endpoint and SKU filtering](https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/products/)
- [Cart API](https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/cart/)
- [Cart Items API](https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/cart-items/)
- [Cart Tokens and cross-origin behavior](https://developer.woocommerce.com/docs/apis/store-api/cart-tokens/)
- [Checkout API](https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/checkout/)

The Store API is designed for customer-facing product, cart and checkout experiences. WooCommerce documents product lookup by comma-separated SKU and notes that variations are excluded by default, but can be retrieved with `type=variation`. The Cart-Token client now implements anonymous cart mechanics in isolation with mocked tests; it is not yet connected to the customer-facing prototype. The checkout/order-creation endpoint remains intentionally untouched.
