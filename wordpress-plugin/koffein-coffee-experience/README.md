# Koffein Coffee Experience — WordPress plugin

Version: 0.1.1

A first integration layer for the Koffein website. It adds a shortcode-driven coffee discovery and commerce experience while preserving the existing WooCommerce shop, cart and checkout.

## Current scope

- Live product catalogue from WooCommerce Store API.
- Automatic product grouping into Bebidas, Alimentos, Café en grano and Extras using WooCommerce product categories and product text.
- Product cards using live WooCommerce images, prices, purchasability and stock.
- Coffee preference finder based only on words present in live product descriptions.
- Add-to-cart for purchasable simple products.
- Variable products link to their WooCommerce product page so customers can choose a real variation.
- Cart drawer backed by the WooCommerce Store API.
- Links to the existing WooCommerce cart and checkout.
- Roastery story section using only the public statement already published by Koffein.
- No customer profile, email or phone collection; discovery choices remain in page memory only.
- Accessible controls, keyboard operation, visible focus and reduced-motion behavior.

## Installation on a staging WordPress site

1. ZIP the koffein-coffee-experience directory.
2. In WordPress, open Plugins → Add New Plugin → Upload Plugin.
3. Upload the ZIP and activate it.
4. Create a new staging page called Experiencia Koffein.
5. Add the shortcode:

   [koffein_experience]

6. Preview on HTTPS and test products, cart, taxes, shipping, checkout and payment methods.
7. Do not replace the current homepage, shop or checkout until the staging review is approved.

Optional shortcode attributes:

- [koffein_experience show_finder="no"]
- [koffein_experience show_roastery="no"]

## WooCommerce behavior

The customer-facing Store API is used at /wp-json/wc/store/v1/. Product prices, images, stock and purchasability are read from WooCommerce. Cart writes use the Store API nonce and the cart token returned by the cart response where available.

The plugin does not contain or expose private WooCommerce REST API keys.

Simple purchasable products can be added directly. Variable products link to their existing product page to preserve WooCommerce's variation validation. The plugin does not fake a beverage order or claim that a purchase succeeded without a successful WooCommerce response.

## Important pre-publication requirements

- Confirm the live WooCommerce categories and ensure menu products are correctly categorized.
- Add the current approved beverage and food menu to WooCommerce before expecting those sections to populate.
- Confirm all prices, product options, allergens, ingredients and stock with Koffein.
- Test the actual Store API, cart session, checkout, taxes, shipping/pickup and payment gateway on HTTPS staging.
- Confirm the official logo URL and approve product photography.
- Review cookie/analytics consent before connecting GA4, Meta Pixel or CRM.
- Check compatibility with the live theme, cache, security and optimization plugins.

## Product category mapping

The front end recognizes category names/slugs and common product terms:

- bebidas, beverage, drink
- alimentos, food, bagel, bowl, postre
- cafe-en-grano, café, coffee, grano, roastery
- extras, extra, addon, complemento

WooCommerce category assignments should be the primary source. Product-name matching is only a fallback.

## Non-goals in 0.1.0

- No table ordering, kitchen tickets or POS integration.
- No customer accounts or loyalty wallet.
- No recurring payment/subscription engine.
- No CRM or email capture.
- No AI-generated recommendations.
- No custom checkout or payment handling.
- No production deployment.

## Files

- koffein-coffee-experience.php — WordPress shortcode and asset registration.
- assets/koffein-experience.css — scoped presentation layer.
- assets/koffein-experience.js — discovery, catalogue, product actions and cart client.
