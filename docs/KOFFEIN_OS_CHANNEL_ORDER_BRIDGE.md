# Koffein → FloCafe channel-order bridge

**Status:** contract and payload builder implemented; no HTTP submission enabled.  
**Target:** FloCafe's external channel-order inbox, not its direct POS-order/payment endpoint.  
**Environment:** owner-approved staging only; current mapping registry is entirely UNMAPPED.

## Why this route

FloCafe exposes `POST /api/integrations/v1/channel-orders`. It requires the `orders:write` scope, an `Idempotency-Key` header and a server-bound external-system identity. The API binds `source` to `api:<external_system>`; callers cannot spoof it. It validates active POS products, selected variants and add-ons, calculates the estimated subtotal from the POS catalogue and stores the order in the channel inbox for cashier review or the owner-configured acceptance policy.

The same `(source, gateway_order_id)` is deduplicated by FloCafe even if an external caller resends the same order. Integration writes are also persisted and replayed by the API's idempotency store. The endpoint is disabled in FloCafe's built-in Demo mode.

Sources in the pinned upstream:
- `shared/integrations.ts` — scopes and permissions.
- `main/routes/integration-api.ts` — route, Demo gate, request idempotency.
- `main/services/integrations/orders.ts` — source binding and payment-intent restriction.
- `main/services/channel-orders.ts` — product/variant/add-on validation, inbox dedupe, POS-side estimate.
- `shared/channel-orders.ts` — payload shapes and input limits.

## Critical payment boundary

FloCafe's integration API deliberately rejects `payment_intent: "pay_now"` and `manual_method_id` for `POST /channel-orders`. The accepted channel order defaults to `pay_later`, to be handled by the café staff/POS.

Therefore this bridge **must not forward a WooCommerce order that has already been paid or has a payment transaction**. Doing so would create a pay-later POS order and could cause a second charge. The payload builder refuses:
- WooCommerce statuses other than `pending` / `on-hold`.
- any `payment_status` other than `unpaid`.
- a non-empty transaction ID.
- a payment method other than the explicit `not_required` value.

It does not transform completed, processing or paid WooCommerce checkouts into FloCafe channel orders. A separate online-payment reconciliation design would be required before those flows could be accepted, including settlement, refunds, taxes, accounting and duplicate-payment controls. No `payments:record` API scope is granted here.

## Source-of-truth model

| Data | Authority |
|---|---|
| Product identity and POS availability | FloCafe POS catalogue |
| Current storefront product ID, variation and purchasability | WooCommerce Store API |
| Customer-facing narrative, product concepts and menu presentation | Koffein V15 / WooCommerce experience |
| Accepted POS price, order estimate and taxes | FloCafe POS |
| Payment | Not transferred by this bridge; collected later at the POS |
| Inventory and recipe consumption | FloCafe POS supply/recipe ledger |

The menu transcription `catalog/koffein-digital-menu.v15.json` is not a POS catalogue. It contains 62 entries and their Woo slugs, but all V15 rows currently say `orderable: false`; the front-end resolves live Woo product objects by `woocommerceSlug`. That flag in the static source is not permission to create a POS order. The WordPress experience uses Store API IDs, in-stock/purchasable state and live cart prices. Variable Woo products are handed off to their product page.

The new registry `catalog/koffein-flocafe-channel-map.v1.json` starts with 62 entries and **all 62 are UNMAPPED**. It contains no guessed WooCommerce IDs or FloCafe IDs. The approved registry must be separately prepared after the owner reviews the exact Woo product/variation and exact POS product/variant identities.

## Mapping contract

Stable external identifiers for FloCafe's `GET /mappings` are:

- product: `woo-product:<WooCommerce product ID>`
- variation: `woo-variation:<WooCommerce variation ID>`
- add-on: `woo-addon:<Woo add-on ID>`

A valid staging mapping must:
1. Be explicitly approved in the Koffein mapping registry.
2. Resolve to exactly one FloCafe `GET /mappings` row of the matching entity type and external ID.
3. Have `in_sync: true` in the current mapping snapshot.
4. Match the approved FloCafe entity ID in the Koffein registry.
5. For a variable product, include the selected Woo variation and a matching FloCafe `product_variant` mapping that belongs to the approved parent product.
6. For an add-on, include a matching `addon` map. Unmapped modifiers are rejected; the builder does not send display names as POS identifiers.

No fuzzy matching, name-only mapping, SKU guessing or transcription-derived POS ID is accepted.

## Payload and privacy rules

`integrations/flocafe/channel-orders/channel-order-payload.mjs` is a pure payload builder. It performs no network access. It:
- requires a mapping registry with `environment: STAGING`, `ownerApproved: true`, `stagingVerified: true`, `priceParityVerified: true`, a non-empty `priceParityEvidence` reference and `liveEnabled: false`;
- requires a fresh POS `GET /mappings` response and accepts its actual `{ data: [...] }` envelope; each row must contain `entity_type`, `entity_id`, `external_id` and `in_sync`;
- requires a WooCommerce order that is unpaid and has no transaction;
- requires explicit fulfillment type; dine-in also requires a real, previously verified FloCafe table ID; delivery is rejected because FloCafe's current channel-order payload has no delivery-address field;
- validates each line quantity is a whole number 1–99 and validates POS mappings;
- emits `gateway_order_id = koffein-woo-<Woo order ID>` (enforcing FloCafe's 100-character limit) and a stable `Idempotency-Key = koffein-woo-order-<Woo order ID>` (1–128 printable characters);
- omits `source` because FloCafe binds it from the API key;
- omits price, subtotal, tax, discount, payment, transaction, currency, stock and availability fields. FloCafe calculates its own estimate;
- omits customer details by default. Name and phone are included only when `customerConsent === true`; email and address are never copied by this adapter;
- returns `mode: STAGING_DRY_RUN_ONLY` and `networkSubmitted: false`. It does not submit the request.

The mapping template's `liveEnabled` field is schema-locked to `false`. The `priceParityVerified` flag is a human-reviewed staging assertion with an evidence reference; it is not a real-time price comparison. A future server-side relay must fetch fresh WooCommerce Store API and FloCafe POS product/variant prices for every submission, normalize currency and tax presentation, and reject any mismatch or stale snapshot before it can send a request. This module has no HTTP client and no live submission feature.

## Credentials and network boundary

A future staging connector will use a FloCafe Integration API key with the smallest necessary scopes:
- `orders:write` — required to submit the channel order.
- `menu:read` — required to read POS product mappings.
- `tables:read` — add only when the staging flow needs to resolve dine-in table IDs.

Do not grant `payments:record`, `inventory:write`, `menu:write` or `customers:read` to the order relay. Product-map maintenance is a separate owner operation requiring a short-lived setup credential with `menu:write`; revoke it after configuration. The API key is a server-side secret, shown once when created, and must never be shipped into WordPress/browser JavaScript or stored in the repository.

FloCafe runs on a trusted local/LAN network. A public WordPress host cannot normally reach a workstation's private LAN. A later deployment needs a reviewed outbound relay/polling or trusted tunnel design; do not expose POS API ports directly to the internet. Built-in Demo mode rejects the external Integration API, so staging tests must use a disposable non-Demo staging instance with synthetic catalogue data.

## Current readiness and blockers

| Gate | Current state |
|---|---|
| FloCafe route/API contract researched | Done |
| Payload builder and negative tests | Implemented |
| 62-product mapping registry | Present, all UNMAPPED |
| Owner approval / exact POS product IDs | Not available |
| Woo live Store API product/variation IDs | Not available in this demo repo; runtime only |
| POS mappings verified `in_sync` | Not available |
| FloCafe staging key and private endpoint | Not configured |
| Unpaid request/order path in Koffein website | Not implemented as a separate checkout mode |
| Automatic submission / network transport | Deliberately not implemented |
| Paid WooCommerce order reconciliation | Blocked; requires a distinct payment integration contract |
| Delivery-address payload / dispatch | Blocked; upstream channel-order DTO has no delivery address |
| Fresh price parity per order | Human staging evidence required now; runtime price comparison must be implemented before a sender exists |

Until those gates are satisfied, Koffein 0.3.4 remains unchanged and its normal WooCommerce cart/checkout remains independent of FloCafe. The bridge is an auditable contract and dry-run builder, not an active order integration.


## Additional fail-closed checks

- `gateway_order_id` is limited to 100 characters by FloCafe, so the builder rejects external Woo order IDs that would exceed this after adding its `koffein-woo-` prefix.
- Delivery requests are rejected; although FloCafe accepts `order_type: "delivery"`, its current channel-order input does not persist a delivery address or dispatch instructions. Sending such an order would be incomplete.
- Dine-in requires both a table ID and explicit inclusion in the staging-verified table registry.
- A staging approval must include a non-empty evidence reference for WooCommerce/POS price parity. This remains a human assertion in the dry-run contract; a future server transport must perform a fresh, per-order price comparison instead of trusting a stale registry boolean.
- The actual FloCafe mapping response is `{ data: [...] }`; the builder validates and unwraps that structure and checks every row's `entity_type`, `entity_id`, `external_id` and `in_sync`.


## Read-only catalogue snapshot and live price checks

The read-only discovery layer is documented in [Koffein OS Channel Read Adapter](KOFFEIN_OS_CHANNEL_READ_ADAPTER.md). It reads FloCafe mappings, products/variants, add-on groups and optional dining tables via the exact integration endpoints. It handles the actual mappings data envelope, paginates products/tables/add-ons and rejects currency drift.

The pure price parity comparator uses WooCommerce Store API minor-unit price strings and FloCafe POS decimal prices plus currency fraction digits. It requires a known matching tax-display basis. The staging registry's parity flag remains a human-approved evidence reference; it does not replace fresh per-order price comparison. A future sender must compare each current Woo product/variation/add-on price against the exact POS price before submission.

The Store API is not an arbitrary order-backoffice API: the future order relay needs an owner-approved signed WooCommerce webhook or authenticated REST API order reader. No such reader or secret is enabled here.
