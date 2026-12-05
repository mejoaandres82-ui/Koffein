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

test("does not treat an unchanged catalogue as work", () => {\n  const same = { items: [{ id: "x", name: "X" }] };\n  assert.equal(changedProductIds(same, same).length, 0);\n});\n