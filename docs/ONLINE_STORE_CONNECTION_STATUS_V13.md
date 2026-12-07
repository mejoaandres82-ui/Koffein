# Koffein — Online Store Connection Status V13

**Verification date:** 6 December 2026  
**Store:** https://koffein.mx/  
**Current integration mode:** Direct handoff to official product detail pages

## What is verified

The public store lists three products in its online shop. Each product page provides variant selectors for **Peso** and **Molido**, a real Add to Cart action, and a SKU.

| Menu item | SKU | Public product-page price range | Official product page |
|---|---|---:|---|
| Bourbune Ambar · Natural · Puebla | `KFF-PUE-NAT-BAM` | $150–$2,125 MXN | https://koffein.mx/product/cafe-bourbune-ambar-natural-puebla/ |
| Dinastía Altamirano · Lavado · Veracruz | `KFF-VER-MED-DAL` | $200–$1,600 MXN | https://koffein.mx/product/cafe-dinastia-altamirano-lavado-veracruz/ |
| El Mirador · Lavado · Puebla | `KFF-PUE-LAV-MIR` | $220–$1,650 MXN | https://koffein.mx/product/cafe-el-mirador-lavado-puebla/ |

The product listing and detail pages were checked on 6 December 2026. These are ranges across variants, not a single price for every presentation. The official product page must remain the place where the customer chooses weight/grind, sees current stock and the final price, and adds the item to the existing WooCommerce cart.

## What V13 now does

- The three origin cards link directly to their corresponding official WooCommerce product pages.
- The cards surface the product SKU as a reconciliation key.
- The primary navigation has a direct **Comprar café en grano** route to the official shop.
- Menu beverage/food prices are clearly marked **transcribed, to be confirmed**; they are not presented as live store prices.
- The in-café shortlist remains separate from the online cart. It is not an order, booking or reservation.

## What remains deliberately unconnected

- WooCommerce numeric product IDs and variation IDs are not populated in the V13 mapping file.
- The Store API endpoints on the live host could not be validated by the available public inspection route. This does not prove that the API is disabled; it means the endpoint and CORS behavior remain unverified.
- No direct add-to-cart or checkout request is sent from the V13 prototype.
- No REST API keys or administrative credentials are required or stored in browser code.

## Next integration gate

Before implementing a headless cart on the production origin:

1. Retrieve the live product catalogue through `/wp-json/wc/store/v1/products` from a browser context on the same approved origin.
2. Reconcile each SKU to a numeric WooCommerce product ID; retrieve the variation IDs and allowed attributes for each presentation.
3. Confirm the menu is hosted on `koffein.mx` or an explicitly allowed origin. For a separate origin, verify CORS and the cart-token strategy with the store administrator.
4. Initialize a customer cart from `GET /cart`; retain the returned Cart-Token for headless requests, or use same-origin session cookies and the Store API Nonce as documented by WooCommerce.
5. Use WooCommerce-returned prices, stock and totals. Do not trust the transcribed menu values in the browser.
6. Test add, update, remove, cart totals and checkout on an HTTPS staging environment before any production release.

## Official technical references

- Store API overview: https://developer.woocommerce.com/docs/apis/store-api/
- Cart endpoints: https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/cart/
- Cart tokens: https://developer.woocommerce.com/docs/apis/store-api/cart-tokens/
- Nonce tokens: https://developer.woocommerce.com/docs/apis/store-api/nonce-tokens/

The Store API is intended for public customer-facing product/cart/checkout functionality and does not use private WooCommerce REST API keys for customer cart sessions. Writes require a valid Nonce Token or Cart Token. Do not bypass those checks in production.
