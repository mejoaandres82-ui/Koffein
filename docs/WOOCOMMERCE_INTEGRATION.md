# KOFFEIN — WooCommerce Integration Plan

## Goal
Use the existing WooCommerce shop as the source of truth for current product, price, currency, variants, stock, cart totals and checkout.

## Store API
Use the customer-facing Store API namespace:
`/wp-json/wc/store/v1/`

Endpoints to validate in Koffein's actual installation:
- `GET /products`
- `GET /cart`
- `POST /cart/add-item`
- `POST /cart/update-item`
- `POST /cart/remove-item`
- `GET /checkout`
- `POST /checkout`

Verify the actual fields, extensions, payment methods, taxes and fulfillment settings.

## Security
- Store API supports customer-facing commerce.
- Cart and checkout writes use the current session Nonce Token or Cart Token as required.
- Do not place administrative WooCommerce REST API keys in browser JS or public source.
- Administrative API access, if required, belongs server-side with least-privilege credentials.
- Store secrets in deployment environment variables, not GitHub.

## Product mapping
Build a mapping table for each product: menu_product_id, WooCommerce product ID, variation ID (if relevant), SKU, category, status, approved image and reconciliation notes.

Unmapped products cannot be added to cart; show an approved “consultar en barra” state.

## Conflict rules
- WooCommerce price wins over transcribed menu price.
- Do not guess variants, sizes or stock.
- Prevent add-to-cart for unavailable products.
- Never report success until WooCommerce confirms the order.
- Preserve the transcription as a historical record; record reconciliations separately.

## Required access
Authorized collaborator access or staging, confirmed payment gateway and pickup/delivery behavior, current product catalogue, and test order workflow. Do not send passwords or API secrets in chat.

## Official documentation
- Store API: https://developer.woocommerce.com/docs/apis/store-api/
- Cart: https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/cart/
- Checkout: https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/checkout/
