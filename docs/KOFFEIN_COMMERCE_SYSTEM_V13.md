# KOFFEIN — Coffee Discovery & Commerce System V13

**Implementation package:** wordpress-plugin/koffein-coffee-experience/  
**Target:** a staging WordPress page on koffein.mx, preserving the existing WooCommerce shop and checkout.  
**Release status:** prototype/integration candidate; not deployed to production.

## 1. Existing website and repository findings

The public site currently exposes Tienda, Tostadora and Contacto / Visítanos. The shop lists three packaged coffee products with variable price ranges. The Tostaduría page currently contains only a short placeholder. The website already exposes a shopping cart and checkout.

Repository review found prior V10 interactive prototypes, a V7 structured content model, and the V12 plan for a segmented menu. The V12 roadmap explicitly states that WooCommerce was not yet connected and that menu prices and recipes need validation.

This V13 package therefore does not replace the V10/V12 historical assets. It adds a WordPress integration path that can be installed on a staging page.

## 2. Product objective

Turn the current web presence into a connected path:

**Discover → Understand → Select → Add to cart → Checkout → Return**

The experience has two consumer modes:
- **Quick choice:** browse products and act immediately.
- **Coffee discovery:** optionally explore taste preferences and coffee origins before choosing.

Education is optional. It never gates ordering.

## 3. Front-end modules

### A. Brand / hero
- Koffein Casa Tostadora positioning.
- Direct routes to explore products, find a coffee and visit the café.
- No forced modal, audio or autoplay video.

### B. Segmented catalogue
- Bebidas
- Alimentos
- Café en grano
- Extras

The live catalogue is retrieved from WooCommerce. Categories are mapped from WooCommerce category names/slugs; text matching is a fallback only. Empty segments explain that no products are currently published in that category rather than fabricating a menu.

### C. Coffee Finder
- Taste preference: fruit-forward, chocolate/sweet, floral, fresh/citrus or explore freely.
- Preparation preference: espresso, filter or no preference.
- Product recommendations are keyword-based against actual product name and description text.
- A result only claims a match when supported by live product text. Otherwise the customer sees all available products with a neutral explanation.
- Selection is ephemeral and is not written to a customer profile.

### D. Product cards
- Product name, actual product image, live WooCommerce price and availability.
- Short description from WooCommerce.
- Simple product: add to cart when purchasable and in stock.
- Variable product: open the WooCommerce product page to choose a valid size/grind variation.
- Unavailable or unmapped: no false order CTA.

### E. Cart
- Cart state, quantity and total read from WooCommerce Store API.
- Add, update and remove actions only report success after the API returns a successful response.
- Checkout button uses the existing WooCommerce checkout URL.

### F. Roastery story
- Uses the public Koffein statement that solar panels power its electric coffee roaster.
- Does not claim carbon neutrality, zero emissions or quantified environmental savings.
- Detailed traceability, producer, roast, Agtron, SCA, water and machine telemetry remain unpublished unless confirmed with Koffein.

## 4. Integration architecture

WordPress page
→ shortcode [koffein_experience]
→ scoped HTML root
→ vanilla JavaScript client
→ WooCommerce Store API (/wp-json/wc/store/v1/)
→ existing WooCommerce session, cart and checkout.

The PHP plugin provides:
- API root URL.
- WordPress REST nonce for Store API cart actions.
- Existing shop/cart/checkout/contact URLs.
- Official logo URL (to be checked on staging).

The browser never receives an authenticated WooCommerce REST API consumer key or secret.

### Store API calls

- GET /products?per_page=100
- GET /cart
- POST /cart/add-item
- POST /cart/update-item
- POST /cart/remove-item

Cart mutations pass the current Store API nonce and the returned Cart Token where available. The exact behavior must be verified against the installed WooCommerce version on staging.

Reference: https://developer.woocommerce.com/docs/apis/store-api/

## 5. Product data model

WooCommerce is the source of truth for:
- Price and currency.
- Stock and purchasability.
- Product/variation IDs.
- Product image.
- Product permalink.
- Current published description.

Recommended WooCommerce category slugs:
- bebidas
- alimentos
- cafe-en-grano
- extras

Recommended product attributes for menu products:
- Serving temperature (only when confirmed).
- Size (only when sold as a real variation).
- Milk/base options (only when operationally supported).
- Dietary/allergen attributes (only after explicit verification).
- Grind type and bag weight for packaged coffee.

Do not publish unverified menu transcriptions as live purchasable products.

## 6. Commercial measurement

The client dispatches privacy-neutral custom browser events:
- kcx:catalog_loaded
- kcx:segment_changed
- kcx:finder_completed
- kcx:product_opened
- kcx:add_to_cart
- kcx:add_to_cart_error
- kcx:cart_opened
- kcx:checkout_clicked

No email, phone, name or raw customer identifier is sent in these events. GA4/Meta/CRM integration is deliberately not enabled until consent and the site's cookie configuration are reviewed.

Metrics to establish after a baseline:
- Catalogue view → product view.
- Product view → add-to-cart.
- Add-to-cart → checkout.
- Checkout completion.
- Category-level demand.
- Coffee finder completion and result click-through.
- Returning customer and repeat purchase from WooCommerce reporting.

No sales uplift is assumed.

## 7. Accessibility and performance

- Semantic navigation and buttons.
- Keyboard-operable tabs, finder and cart.
- Visible focus states and ARIA live regions.
- prefers-reduced-motion support.
- Lazy-load product images.
- No framework or mandatory external animation library.
- No WebGL dependency in this commerce integration layer.
- Error, loading, empty and out-of-stock states.

## 8. Rollout sequence

1. Install only on HTTPS staging.
2. Confirm plugin compatibility with WordPress, WooCommerce, active theme, cache and security plugins.
3. Validate Store API product response and cart token/nonce behavior.
4. Map live coffee products to categories and validate variable product handoff.
5. Create approved beverage/food/extras products or a validated menu data source.
6. Test simple products, variable products, sold-out products, quantity changes, cart persistence, coupons, taxes, shipping/pickup and checkout.
7. Validate mobile, keyboard, screen reader basics and reduced-motion.
8. Review event/consent behavior.
9. Obtain Koffein approval for copy, images and operational claims.
10. Deploy only after staging sign-off.

## 9. Known limitations in 0.1.0

- No authorized access to the live WordPress admin or hosting was used.
- No production files were changed on koffein.mx.
- No test order or payment was submitted.
- Current live web catalogue lists only the packaged coffee products; drinks and food need an approved WooCommerce product mapping to populate those sections.
- The official logo URL and theme compatibility need live staging verification.
- Customer loyalty, subscriptions, order-at-table and B2B workflows are later modules, not included in this first implementation.

## 10. Acceptance criteria

- The shortcode renders without affecting existing pages.
- All products shown come from WooCommerce, not hardcoded guessed prices.
- The displayed price and stock state match the Store API.
- Simple purchasable products can be added and the cart total updates from WooCommerce.
- Variable products link to the actual product page for valid variation selection.
- Unavailable products cannot be added.
- Checkout goes to the existing WooCommerce checkout.
- Empty categories and API failure states are understandable.
- The finder never invents a product match.
- No private API secret or customer data is stored in front-end code.
