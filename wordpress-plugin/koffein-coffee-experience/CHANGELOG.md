## 0.3.5 — 2026-12-07

- Add an opt-in Winter Rituals 2026 seasonal visual layer scoped to the existing hero.
- Add a WordPress administrator setting under Settings → Koffein Experience to enable or disable the campaign.
- Reuse a Tabler Icons sparkles SVG with local hosting and third-party license attribution.
- Keep the existing menu, catalog, 3D concepts, prices, availability, recommendations, cart and checkout unchanged.
- Respect reduced-motion preferences and avoid third-party runtime/CDN dependencies.
- Add focused regression tests and update the CI package version to 0.3.5.

## 0.3.4 — 2026-12-07

- Refine the hero proposition around Mexican specialty coffee, the Querétaro roast and product discovery.
- Clarify the primary menu CTA and coffee-finder CTA without changing navigation structure.
- Add factual brand proof points for Mexican origin, local roasting and the electric roaster powered in part by solar-panel energy.
- Make the catalogue introduction more customer-oriented and action-focused.
- Align the visible product status with both WooCommerce stock and purchasability (`DISPONIBLE`, `AGOTADO` or `CONSULTAR EN BARRA`).
- Correct white-on-copper primary-button text to dark espresso for a 5.37:1 contrast ratio against the current copper token.
- Keep catalogue, 3D assets, product detail, WooCommerce cart/checkout, Match, Pairing, Coffee Lab and Favorites behavior unchanged.
- Add focused regression tests for brand copy, availability labels, CTA contrast and release-version consistency.

# Changelog

## 0.3.3 — 2026-12-07

- Add local-only product favorites and a dedicated Favorites menu filter.
- Persist only validated product slugs in browser localStorage (maximum 100); no customer identity, email, phone, order history or account data is stored.
- Fall back to in-memory favorites when browser storage is unavailable.
- Add accessibility states and consent-gated favorite_saved / favorite_removed analytics events.
- Add storage boundary, corruption, maximum-capacity and clear-behavior tests.

## 0.3.2 — 2026-12-07

- Add optional Coffee Lab section using the canonical V7 educational content model.
- Publish 27 preparation cards, three origin-coffee cards and three sourced technical explainers (Coffee Value Assessment, Agtron, water mineralization).
- Remove transcribed prices, ingredient arrays and unresolved menu records from the educational payload.
- Preserve SIMULACIÓN / POR CONFIRMAR status for unverified recipe parameters and lote caveats; withhold the conflicting Dinastía Altamirano sensory profile.
- Add Coffee Lab search, category/origin/technical filters, source links and accessible detail dialog.
- Keep education separate from checkout and order creation.
- Track Coffee Lab open/load events through the existing analytics consent gate.
- Add a deterministic sync tool and contract tests for provenance, optional learning and data boundaries.

## 0.3.1 — 2026-12-07

- Integrate Koffein Match with deterministic, explainable recommendations from explicit V15 menu taxonomy.
- Replace unsupported text-keyword taste matching with explicit category and temperature filters.
- Preserve the original 62-item menu and keep transcription conflicts and pending data unchanged.
- Add approved Smart Pairing engine with a fail-closed empty registry, required human approval and live WooCommerce eligibility.
- Reject automatic pairing discounts and price overrides.
- Track recommendation/pairing impressions, selections and confirmed cart additions through the existing consent gate.
- Keep the menu source synchronized into the WordPress plugin asset directory during V15 builds.
- Add regression tests for menu asset synchronization, recommendations and pairing contracts.

## 0.1.1 — 2026-12-07

- Add an accessible product-detail dialog using live WooCommerce product data.
- Display variable-product pricing as a starting price and route variant selection through the existing WooCommerce product page.
- Keep the catalogue usable when the cart session endpoint is temporarily unavailable.
- Distinguish an unavailable cart session from a genuinely empty cart.
- Refresh the Store API nonce returned by WooCommerce cart responses.
- Keep the existing checkout as the payment and order authority.

## 0.1.0 — 2026-12-06

- Initial WordPress shortcode integration.
- Live WooCommerce Store API catalogue and cart client.
- Segmented product discovery, optional coffee finder and roastery section.
