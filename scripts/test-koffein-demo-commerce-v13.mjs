import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const catalog = JSON.parse(await readFile(new URL("../catalog/demo-commerce-catalog.v1.json", import.meta.url), "utf8"));
const html = await readFile(new URL("../prototypes/koffein_neuro_motion_commerce_v13.html", import.meta.url), "utf8");
const moduleSource = await readFile(new URL("../assets/js/koffein-commerce-ui.v13.mjs", import.meta.url), "utf8");

assert.equal(catalog.mode, "DEMO_ONLY");
assert.equal(catalog.commerce_policy.simulation_only, true);
assert.equal(catalog.commerce_policy.live_cart_mutations, false);
assert.equal(catalog.commerce_policy.live_checkout, false);
assert.equal(catalog.commerce_policy.payment_processing, false);
assert.equal(catalog.commerce_policy.personal_data_collection, false);
assert.equal(catalog.items.length, catalog.product_count);
assert.equal(catalog.menu_sample_count, 27);
assert.equal(catalog.retail_sample_count, 3);
assert.equal(catalog.items.length, 30);

const ids = new Set();
for (const item of catalog.items) {
  assert.ok(item.id && !ids.has(item.id), "Product IDs must be unique.");
  ids.add(item.id);
  assert.equal(item.simulation_only, true);
  assert.equal(item.recipe_status.includes("SYNTHETIC") || item.type === "coffee_retail_sample", true);
  assert.match(item.allergen_status, /NOT VERIFIED/);
  assert.ok(Number.isFinite(item.demo_price_mxn) && item.demo_price_mxn > 0);
  assert.ok(Array.isArray(item.variants) && item.variants.length > 0);
  for (const variant of item.variants) {
    assert.match(variant.id, /^DEMO-/);
    assert.equal(variant.simulation_only, true);
    assert.equal(variant.woo_product_id, null);
    assert.equal(variant.woo_variation_id, null);
    assert.ok(Number.isFinite(variant.price_mxn) && variant.price_mxn > 0);
  }
  for (const component of item.sample_recipe) {
    assert.equal(component.synthetic, true);
    assert.ok(component.amount > 0);
  }
}
assert.equal(new Set(catalog.archetypes).size, catalog.archetypes.length);
assert.ok(catalog.archetypes.includes("coffee_bag"));
assert.ok(catalog.archetypes.includes("matcha_beverage"));

assert.match(html, /ENTORNO DEMO/);
assert.match(html, /commerceCheckoutPanel/);
assert.match(html, /Confirmar pedido de muestra|Simular checkout/);
assert.match(html, /DEMO SOLAMENTE/);
assert.doesNotMatch(html, /Checkout en validación/);

// The customer-facing sample-cart module makes exactly one fetch: to its bundled
// synthetic catalog. It must never call Store API cart, checkout or payment routes.
assert.equal((moduleSource.match(/fetch\(/g) || []).length, 1);
assert.match(moduleSource, /catalog\/demo-commerce-catalog\.v1\.json/);
assert.doesNotMatch(moduleSource, /WooCommerceCartClient|Cart-Token|\/cart\/items|\/checkout|payment_data/);
assert.match(moduleSource, /SIMULATED_NOT_SUBMITTED/);
assert.match(moduleSource, /NO_PAYMENT/);
assert.match(moduleSource, /personal_data_collection/);

console.log("PASS: 30 demo products, synthetic prices/recipes/variants, zero real cart/checkout/payment calls, and visible DEMO disclosure.");
