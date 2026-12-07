import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const engine = require("../wordpress-plugin/koffein-coffee-experience/assets/kcx-recommendation-engine.js");
const menu = JSON.parse(readFileSync(
  new URL("../catalog/koffein-digital-menu.v15.json", import.meta.url),
  "utf8"
));

const products = menu.products.map((product) => ({ ...product }));

test("el catálogo fuente conserva 62 productos y el recomendador no lo muta", () => {
  const before = JSON.stringify(products);
  engine.recommend(products, { family: "coffee", temperature: "any" });
  assert.equal(products.length, 62);
  assert.equal(JSON.stringify(products), before);
});

test("la familia café usa categorías explícitas de espresso, métodos y café en grano", () => {
  const results = engine.recommend(products, { family: "coffee", temperature: "any" }, 3);
  assert.equal(results.length, 3);
  assert.deepEqual(results.map((item) => item.product.id), ["doble", "americano", "cappuccino"]);
  assert.ok(results.every((item) => item.recommendationBasis === "explicit_menu_taxonomy"));
});

test("té y tisanas no se confunden con matcha ni cacao", () => {
  const results = engine.recommend(products, { family: "tea", temperature: "any" }, 3);
  assert.deepEqual(results.map((item) => item.product.id), ["jazmin", "good-feeling", "golden-lavanda"]);
  assert.ok(results.every((item) => ["Té", "Tisanas"].includes(item.product.category)));
});

test("el filtro frío usa solo categorías explícitas Frappé y Smoothies", () => {
  const results = engine.recommend(products, { family: "any", temperature: "cold" }, 3);
  assert.ok(results.length > 0);
  assert.ok(results.every((item) => ["Frappé", "Smoothies"].includes(item.product.category)));
  assert.ok(!results.some((item) => item.product.id === "cold-brew"));
});

test("el filtro caliente usa solo la categoría Bebidas calientes", () => {
  const results = engine.recommend(products, { family: "any", temperature: "hot" }, 3);
  assert.ok(results.length > 0);
  assert.ok(results.every((item) => item.product.category === "Bebidas calientes"));
});

test("los resultados incluyen una recomendación principal y como máximo dos alternativas", () => {
  const results = engine.recommend(products, { family: "any", temperature: "any" }, 20);
  assert.equal(results.length, 3);
  assert.deepEqual(results.map((item) => item.rank), [1, 2, 3]);
});

test("no inventa intensidad, dulzor, notas sensoriales, ingredientes ni temperatura", () => {
  const results = engine.recommend(products, { family: "coffee", temperature: "any" }, 3);
  for (const result of results) {
    assert.deepEqual(result.sensoryEvidence, []);
    assert.ok(!("intensity" in result.product));
    assert.ok(!("sweetness" in result.product));
    assert.ok(!("sensoryNotes" in result.product));
    assert.ok(!("temperature" in result.product));
    assert.ok(result.reasons.every((reason) => reason.evidence));
  }
});

test("no altera precios transcritos, pendientes ni conflictos", () => {
  const conflict = products.find((product) => product.id === "bagel-serrano");
  const pending = products.find((product) => product.id === "jazmin");
  const beforeConflict = conflict.price;
  const beforePending = pending.price;
  engine.recommend(products, { family: "food", temperature: "any" });
  assert.equal(conflict.price, beforeConflict);
  assert.equal(pending.price, beforePending);
  assert.equal(conflict.price, null);
  assert.equal(pending.price, null);
});

test("la disponibilidad y compra directa dependen únicamente del objeto vivo de WooCommerce", () => {
  const product = {
    id: "test-product",
    menuCategory: "Espresso",
    menuSegment: "Bebidas",
    storeProduct: { id: 123, is_in_stock: true, is_purchasable: true, type: "simple", prices: { price: "4500" } }
  };
  const variable = {
    ...product,
    id: "variable",
    storeProduct: { id: 124, is_in_stock: true, is_purchasable: true, type: "variable" }
  };
  const unavailable = {
    ...product,
    id: "unavailable",
    storeProduct: { id: 125, is_in_stock: false, is_purchasable: true, type: "simple" }
  };

  assert.equal(engine.inspectProduct(product).commerce.canAddToCart, true);
  assert.equal(engine.inspectProduct(variable).commerce.canAddToCart, false);
  assert.equal(engine.inspectProduct(variable).commerce.canChooseVariation, true);
  assert.equal(engine.inspectProduct(unavailable).commerce.canAddToCart, false);
  assert.equal(engine.inspectProduct({ id: "no-store", menuCategory: "Espresso" }).commerce.hasLiveProduct, false);
});

test("filtros incompatibles devuelven cero resultados en vez de recomendaciones ajenas", () => {
  const results = engine.recommend(products, { family: "tea", temperature: "cold" }, 3);
  assert.deepEqual(results, []);
});

test("preferencias no reconocidas caen de forma segura a exploración general", () => {
  const results = engine.recommend(products, { family: "invented", temperature: "unknown" }, 3);
  assert.equal(results.length, 3);
  assert.ok(results.every((item) => item.reasons[0].type === "exploration"));
});
