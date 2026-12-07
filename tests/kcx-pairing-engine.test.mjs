import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const engine = require("../wordpress-plugin/koffein-coffee-experience/assets/kcx-pairing-engine.js");
const emptyRules = JSON.parse(readFileSync(
  new URL("../wordpress-plugin/koffein-coffee-experience/assets/kcx-pairing-rules.v1.json", import.meta.url),
  "utf8"
));

function liveProduct(id, overrides = {}) {
  return {
    id,
    menuId: id,
    name: id,
    storeProduct: {
      id: overrides.storeId || 100,
      type: overrides.type || "simple",
      is_in_stock: overrides.inStock !== false,
      is_purchasable: overrides.purchasable !== false,
      prices: { price: "5000", currency_code: "MXN", currency_minor_unit: 2 }
    }
  };
}

function rulesFor(rule) {
  return {
    ...emptyRules,
    approved_pairings: rule ? [rule] : []
  };
}

function approvedRule(overrides = {}) {
  return {
    id: "pair-001",
    primary_product_id: "latte",
    paired_product_id: "brownie",
    type: "complementary",
    priority: 10,
    reason: "Relación editorial aprobada por Koffein.",
    status: "approved",
    approved: true,
    approved_by: "Koffein product owner",
    approved_at: "2026-12-07T00:00:00.000Z",
    ...overrides
  };
}

test("la configuración inicial no muestra maridajes sin reglas aprobadas", () => {
  const products = [liveProduct("latte"), liveProduct("brownie")];
  assert.deepEqual(engine.findPairings(products[0], products, emptyRules), []);
});

test("solo se muestran relaciones con aprobación humana completa", () => {
  const products = [liveProduct("latte"), liveProduct("brownie")];
  const pending = approvedRule({ status: "pending", approved: false });
  assert.deepEqual(engine.findPairings(products[0], products, rulesFor(pending)), []);
  const missingReviewer = approvedRule({ approved_by: "" });
  assert.deepEqual(engine.findPairings(products[0], products, rulesFor(missingReviewer)), []);
});

test("exige precio y disponibilidad vivos, además de un producto simple comprable", () => {
  const primary = liveProduct("latte");
  const available = liveProduct("brownie", { storeId: 202 });
  const outOfStock = liveProduct("cookie", { storeId: 203, inStock: false });
  const variable = liveProduct("bagel", { storeId: 204, type: "variable" });
  const rules = {
    ...emptyRules,
    approved_pairings: [
      approvedRule({ paired_product_id: "brownie", id: "ok" }),
      approvedRule({ paired_product_id: "cookie", id: "out" }),
      approvedRule({ paired_product_id: "bagel", id: "variable" })
    ]
  };
  const results = engine.findPairings(primary, [primary, available, outOfStock, variable], rules);
  assert.deepEqual(results.map((item) => item.product.id), ["brownie"]);
  assert.equal(results[0].commerce.canAddToCart, true);
  assert.deepEqual(results[0].commerce.price, available.storeProduct.prices);
});

test("no modifica precios, no aplica descuentos y rechaza reglas que alteren precio", () => {
  const primary = liveProduct("latte");
  const companion = liveProduct("brownie", { storeId: 202 });
  const originalPrice = companion.storeProduct.prices.price;
  const discounted = approvedRule({ discount: 10 });
  assert.deepEqual(engine.findPairings(primary, [primary, companion], rulesFor(discounted)), []);
  assert.equal(companion.storeProduct.prices.price, originalPrice);
});

test("prioriza reglas por prioridad, elimina duplicados y limita a dos recomendaciones", () => {
  const primary = liveProduct("latte");
  const products = [primary, liveProduct("brownie", { storeId: 202 }), liveProduct("cookie", { storeId: 203 }), liveProduct("muffin", { storeId: 204 })];
  const rules = {
    ...emptyRules,
    approved_pairings: [
      approvedRule({ id: "low", paired_product_id: "brownie", priority: 1 }),
      approvedRule({ id: "high", paired_product_id: "cookie", priority: 20 }),
      approvedRule({ id: "second", paired_product_id: "muffin", priority: 10 }),
      approvedRule({ id: "duplicate", paired_product_id: "cookie", priority: 5 })
    ]
  };
  const results = engine.findPairings(primary, products, rules, 8);
  assert.deepEqual(results.map((item) => item.product.id), ["cookie", "muffin"]);
  assert.deepEqual(results.map((item) => item.rank), [1, 2]);
});

test("el engine no muestra productos sin una coincidencia exacta con la carta", () => {
  const primary = liveProduct("latte");
  const companion = liveProduct("brownie", { storeId: 202 });
  const mismatched = approvedRule({ primary_product_id: "cappuccino" });
  assert.deepEqual(engine.findPairings(primary, [primary, companion], rulesFor(mismatched)), []);
});
