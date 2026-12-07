import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { writeCanonicalMenu } from "../tools/sync-kcx-menu-concepts.mjs";

const menu = JSON.parse(readFileSync(new URL("../catalog/koffein-digital-menu.v15.json", import.meta.url), "utf8"));
const utensilCatalog = JSON.parse(readFileSync(new URL("../photo2geometry/factory/catalog/utensils.v1.json", import.meta.url), "utf8"));
const servicewareMap = JSON.parse(readFileSync(new URL("../catalog/kcx-menu-serviceware-map.v1.json", import.meta.url), "utf8"));
const conceptSource = JSON.parse(readFileSync(new URL("../catalog/kcx-menu-concept-source.v1.json", import.meta.url), "utf8"));

test("V15 preserves all 62 products in the four original menu segments", () => {
  assert.equal(menu.product_count, 62);
  assert.equal(menu.products.length, 62);
  const distribution = menu.products.reduce((result, item) => {
    result[item.segment] = (result[item.segment] || 0) + 1;
    return result;
  }, {});
  assert.deepEqual(distribution, {
    Bebidas: 37,
    Alimentos: 14,
    "Café en grano": 6,
    Extras: 5
  });
});

test("menu IDs are unique and every source item retains provenance and its concept asset key", () => {
  const ids = menu.products.map((item) => item.id);
  assert.equal(new Set(ids).size, 62);
  for (const item of menu.products) {
    assert.ok(item.source, item.id + " must retain source");
    assert.equal(item.menu3dAssetId, item.id);
    assert.equal(item.livePriceSource, "woocommerce");
    assert.equal(item.orderableOnlyWhenLiveWooCommerceProductExists, true);
  }
});

test("transcription conflicts and unreadable fields are preserved, not silently reconciled", () => {
  const serrano = menu.products.find((item) => item.id === "bagel-serrano");
  const cheesecake = menu.products.find((item) => item.id === "cheesecake");
  const unknownSmoothie = menu.products.find((item) => item.id === "smoothie-pendiente");
  const tea = menu.products.find((item) => item.id === "jazmin");
  assert.equal(serrano.status, "conflict");
  assert.deepEqual(serrano.pricesMentioned, [95, 108]);
  assert.equal(cheesecake.status, "conflict");
  assert.deepEqual(cheesecake.pricesMentioned, [50, 60]);
  assert.equal(unknownSmoothie.status, "pending");
  assert.equal(unknownSmoothie.name, "Sabor por confirmar");
  assert.equal(tea.price, null);
});

test("all 62 menu products have an explicit serviceware mapping", () => {
  assert.equal(servicewareMap.assignments.length, 62);
  const menuIds = new Set(menu.products.map((item) => item.id));
  const assignedIds = new Set(servicewareMap.assignments.map((item) => item.product_id));
  assert.deepEqual([...menuIds].filter((id) => !assignedIds.has(id)), []);
  assert.deepEqual([...assignedIds].filter((id) => !menuIds.has(id)), []);
});

test("every referenced piece of serviceware exists in the 3D factory catalog", () => {
  assert.equal(utensilCatalog.products.length, 29);
  const catalogIds = new Set(utensilCatalog.products.map((item) => item.product_id));
  const usedIds = new Set(servicewareMap.assignments.flatMap((item) => item.serviceware_ids || []));
  assert.equal(usedIds.size, 29, "Every serviceware SKU must be assigned at least once.");
  assert.deepEqual([...usedIds].filter((id) => !catalogIds.has(id)), []);
});

test("manual brew methods use dedicated equipment models, not beverage placeholders", () => {
  const byProduct = new Map(servicewareMap.assignments.map((item) => [item.product_id, item]));
  assert.ok(byProduct.get("chemex").serviceware_ids.includes("chemex_carafe"));
  assert.ok(byProduct.get("aeropress").serviceware_ids.includes("aeropress_brewer"));
  assert.ok(byProduct.get("v60").serviceware_ids.includes("v60_dripper"));
  assert.ok(byProduct.get("prensa-francesa").serviceware_ids.includes("french_press"));
});

test("concept 3D assets remain explicitly unapproved previews", () => {
  assert.equal(conceptSource.expected_product_count, 62);
  assert.equal(conceptSource.policy.approval_status, "pending-koffein-review");
  assert.equal(conceptSource.policy.use_as_concept_preview, true);
  assert.equal(conceptSource.policy.not_verified_photography, true);
});


test("menu sync writes the canonical 62-product menu into the plugin asset path", () => {
  const tempRoot = mkdtempSync(path.join(os.tmpdir(), "kcx-v15-menu-sync-"));
  const pluginMenuPath = path.join(tempRoot, "plugin", "assets", "koffein-digital-menu.v15.json");
  try {
    const writtenPath = writeCanonicalMenu(menu, pluginMenuPath);
    const copied = JSON.parse(readFileSync(writtenPath, "utf8"));
    assert.equal(copied.product_count, 62);
    assert.equal(copied.products.length, 62);
    assert.deepEqual(copied, menu);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});
