import test from "node:test";
import assert from "node:assert/strict";
import { changedProductIds } from "./run-product-factory.mjs";

test("detects only added and changed product records", () => {
  const before = { items: [{ id: "espresso", price: 40 }, { id: "latte", price: 50 }] };
  const after = { items: [{ id: "espresso", price: 42 }, { id: "latte", price: 50 }, { id: "tea", price: 35 }] };
  assert.deepEqual(changedProductIds(before, after), ["espresso", "tea"]);
});

test("returns no changes for identical catalogues", () => {
  const catalog = { items: [{ id: "espresso", price: 40 }] };
  assert.deepEqual(changedProductIds(catalog, catalog), []);
});


test("builds focused English reference queries for the espresso vessel archetype", async () => {
  const { buildReferenceQueries } = await import("./run-product-factory.mjs");
  const item = { id: "espresso_doble", name: "Espresso doble", category: "barra" };
  assert.deepEqual(buildReferenceQueries(item), [
    "espresso demitasse cup ceramic coffee service",
    "double espresso shot crema in small ceramic cup side view"
  ]);
});

test("uses a restrained two-query plan for other bar products", async () => {
  const { buildReferenceQueries } = await import("./run-product-factory.mjs");
  const queries = buildReferenceQueries({ id: "another_drink", name: "Americano", category: "barra" });
  assert.equal(queries.length, 2);
  assert.ok(queries.every(query => query.length > 12));
});
