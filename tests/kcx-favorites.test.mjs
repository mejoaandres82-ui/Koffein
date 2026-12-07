import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const menu = JSON.parse(readFileSync(
  new URL("../catalog/koffein-digital-menu.v15.json", import.meta.url),
  "utf8"
));

const require = createRequire(import.meta.url);
const favorites = require("../wordpress-plugin/koffein-coffee-experience/assets/kcx-favorites.js");

function memoryStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); }
  };
}

test("favorites store only validated product slugs and persists a local list", () => {
  const storage = memoryStorage();
  const store = favorites.create(storage);
  const result = store.toggle("bagel-serrano");
  assert.equal(result.saved, true);
  assert.equal(result.persistent, true);
  assert.equal(store.has("bagel-serrano"), true);
  assert.deepEqual(store.getAll(), ["bagel-serrano"]);
  assert.equal(JSON.parse(storage.getItem(favorites.STORAGE_KEY))[0], "bagel-serrano");
});

test("toggling a favorite twice removes it without duplicates", () => {
  const store = favorites.create(memoryStorage());
  store.toggle("latte");
  const result = store.toggle("latte");
  assert.equal(result.saved, false);
  assert.equal(store.has("latte"), false);
  assert.equal(store.count(), 0);
});

test("reload reads valid local slugs and cleans invalid or duplicate values", () => {
  const storage = memoryStorage({
    [favorites.STORAGE_KEY]: JSON.stringify(["latte", "latte", "../orders", "", 4, "bagel-roast-beef"])
  });
  const store = favorites.create(storage);
  assert.deepEqual(store.getAll(), ["latte", "bagel-roast-beef"]);
  assert.equal(store.has(".."), false);
  assert.equal(store.isPersistent(), true);
});

test("corrupted or inaccessible browser storage falls back to in-memory favorites", () => {
  const corrupted = memoryStorage({ [favorites.STORAGE_KEY]: "{not-json" });
  const store = favorites.create(corrupted);
  assert.equal(store.isPersistent(), false);
  const result = store.toggle("americano");
  assert.equal(result.saved, true);
  assert.equal(result.persistent, true);

  const denied = {
    getItem() { throw new Error("storage denied"); },
    setItem() { throw new Error("quota denied"); }
  };
  const fallback = favorites.create(denied);
  const temporary = fallback.toggle("espresso");
  assert.equal(temporary.saved, true);
  assert.equal(temporary.persistent, false);
  assert.equal(fallback.has("espresso"), true);
});

test("favorite IDs are bounded, and storage never accepts arbitrary user data", () => {
  const tooLong = "a".repeat(90);
  const values = Array.from({ length: 120 }, (_, index) => "product-" + index);
  const store = favorites.create(memoryStorage({ [favorites.STORAGE_KEY]: JSON.stringify(values.concat([tooLong, "email@example.com"])) }));
  assert.equal(store.count(), 100);
  assert.equal(store.has(tooLong), false);
  assert.equal(store.has("email@example.com"), false);
});

test("clear removes only the local favorites key contents", () => {
  const storage = memoryStorage({ other: "untouched" });
  const store = favorites.create(storage);
  store.toggle("flat-white");
  store.clear();
  assert.equal(store.count(), 0);
  assert.equal(storage.getItem("other"), "untouched");
  assert.deepEqual(JSON.parse(storage.getItem(favorites.STORAGE_KEY)), []);
});


test("favorites never exceed 100 and a new save at the limit is reported explicitly", () => {
  const ids = Array.from({ length: 100 }, (_, index) => "product-" + index);
  const store = favorites.create(memoryStorage({
    [favorites.STORAGE_KEY]: JSON.stringify(ids)
  }));
  const rejected = store.toggle("new-product");
  assert.equal(store.count(), 100);
  assert.equal(rejected.valid, true);
  assert.equal(rejected.saved, false);
  assert.equal(rejected.limitReached, true);
  assert.equal(store.has("new-product"), false);
  assert.equal(store.has("product-0"), true);
});


test("all 62 canonical menu product IDs are valid favorites keys", () => {
  assert.equal(menu.products.length, 62);
  const invalid = menu.products
    .map((product) => product.id)
    .filter((id) => favorites.cleanIds([id]).length !== 1);
  assert.deepEqual(invalid, []);
});
