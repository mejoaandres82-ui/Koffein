# FloCafe channel read adapter and WooCommerce price parity

**Status:** read-only staging discovery and pure price comparator. No order POST, no API key in the browser, no production configuration.

## Pinned FloCafe read endpoints

| Endpoint | Required scope | Returned data |
|---|---|---|
| GET /api/integrations/v1/mappings | menu:read | { data: [{ entity_type, entity_id, external_id, in_sync, updated_at }] } |
| GET /api/integrations/v1/products | menu:read | POS product ID, name, current price, availability, variants and currency/fraction digits |
| GET /api/integrations/v1/addon-groups | menu:read | add-on groups with add-on IDs, current prices and availability |
| GET /api/integrations/v1/tables | tables:read | POS table IDs, number, availability and status |

FloCafe's paginated collections use limit (maximum 100), cursor and next_cursor. Mappings are returned as a single data array. Product/variant prices are decimal store units; response metadata includes currency and fraction_digits. The channel-order estimate specifically reads products.price, product_variants.price and addons.price. It does not use variant.online_price for its estimate.

## Read adapter behavior

File: integrations/flocafe/channel-orders/channel-read-adapter.mjs

- Gets the integration API key from a caller-owned callback; never stores or logs it.
- Reuses the localhost/private-LAN host allowlist.
- Allows only GET to mappings, products, add-on-groups and tables.
- Uses Bearer auth, cache no-store, redirect error, strict response parsing and cursor pagination.
- Rejects malformed rows, invalid cursors, currency/fraction-digit changes during a paginated snapshot, page-limit overflow and Demo-mode 403.
- Optional table reads require tables:read; menu, mapping, product and add-on reads require menu:read.
- Exposes writeOrders/writePayments/writeInventory/writeMenu as false. There is no POST method.

Use a key with only menu:read for catalogue/mapping discovery. Add tables:read only when validating dine-in table IDs. The future sender is a separate module and separately gated with orders:write. No payment or inventory scopes belong on the read key.

## WooCommerce ↔ FloCafe current-price comparison

Official WooCommerce Store API product responses expose prices.price as a string in the smallest currency unit, with currency_code and currency_minor_unit. FloCafe exposes product/variant/add-on price as a decimal amount plus currency and fraction_digits.

The exported pure helper compareWooToFloCafePriceParity() converts both representations to integer minor units and only returns MATCH for an exact equality when:
- currencies are equal and valid;
- minor-unit precision is identical;
- WooCommerce and POS tax display basis are both known and equal (INCLUSIVE or EXCLUSIVE); and
- the FloCafe decimal can be represented exactly at the configured precision.

Missing tax-basis configuration returns UNVERIFIED. A different currency, precision, tax basis or amount returns MISMATCH. A number that would need non-zero rounding returns UNVERIFIED. Do not use a rounded display label to authorize a request.

The human-approved mapping registry has a priceParityVerified flag and evidence reference for staging, but that is only an owner-reviewed assertion. A future server relay must fetch fresh current Woo Store API product/variation prices and fresh FloCafe product/variant prices for every checkout attempt, compare all selected items/add-ons, and reject missing/stale/mismatched data before sending a channel order. Any Woo/POS price change invalidates the previous parity approval. The comparison must use FloCafe products.price, product_variants.price and addons.price because the pinned channel-order estimate reads those POS prices; online_price is not used in that estimate.

## WooCommerce order retrieval boundary

The WooCommerce Store API is public and designed for customer-facing product/cart/checkout behavior. It does not provide an authenticated endpoint to look up arbitrary customer orders by ID or retrieve another customer's order data. A production relay therefore cannot treat Store API as an order-backoffice API. It needs an owner-approved server-side WooCommerce webhook or authenticated WooCommerce REST API integration, with secret storage on the server, order-status verification and webhook signature/replay validation.

The payload builder currently accepts a normalized WooCommerce order object supplied by the caller. It does not fetch orders, hold a WooCommerce secret, or submit an external order.

## Safety / current blockers

- No actual Koffein WooCommerce product/variation IDs or FloCafe POS IDs have been approved; the 62-product map remains UNMAPPED.
- FloCafe built-in Demo mode rejects the external Integration API. Do not bypass it; use a separate disposable non-Demo staging install populated only with synthetic data.
- API key and private POS endpoint are not configured.
- Owner-reviewed tax display basis and exact price parity evidence are not available.
- No Woo order webhook or authenticated server-side order reader is enabled.
- No live/automatic channel order submission exists.
- Paid WooCommerce orders are rejected by the payload builder because FloCafe channel orders are pay_later. A separate payment-reconciliation/payment-intent contract is required before any already-paid checkout can be represented in POS.
- Delivery is blocked until a reviewed address/dispatch contract exists.

## Sources

- FloCafe: main/routes/integration-api.ts; main/services/integrations/read.ts; main/services/channel-orders.ts; shared/channel-orders.ts; shared/integrations.ts.
- WooCommerce official Store API docs: https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/products
- WooCommerce Store API overview: https://developer.woocommerce.com/docs/apis/store-api/

## Price parity helper tests

The test suite covers exact MXN minor-unit equality (for example, Woo Store API "5500" vs FloCafe 55.00), one-cent differences, currency mismatch, fraction-digit mismatch, tax display basis mismatch/unknown, invalid Woo minor amounts and POS decimal precision that would require non-zero rounding. All non-MATCH outcomes block approval.
