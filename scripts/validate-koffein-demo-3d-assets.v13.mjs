import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const registry = JSON.parse(await readFile(resolve(root, "catalog/3d-scenes/generated-demo/demo-scene-registry.v1.json"), "utf8"));
const manifest = JSON.parse(await readFile(resolve(root, "assets/models/koffein-product-models.v13.json"), "utf8"));
const summaryPath = resolve(root, "assets/products/_demo-factory/demo-build-summary.v1.json");
const summary = JSON.parse(await readFile(summaryPath, "utf8"));

assert.equal(registry.mode, "DEMO_ONLY");
assert.equal(registry.product_count, 30);
assert.equal(registry.policy.public_viewer_registration, false);
assert.equal(summary.mode, "DEMO_ONLY");
assert.equal(summary.built_count, 30);
assert.equal(summary.expected_count, 30);
const publicIds = new Set(Object.keys(manifest.models || {}));
const seen = new Set();
let heroCount = 0;
for (const output of summary.outputs) {
  assert.ok(output.product_id && !seen.has(output.product_id));
  seen.add(output.product_id);
  assert.ok(!publicIds.has(output.product_id), "DEMO product is registered in the public viewer: " + output.product_id);
  const path = resolve(root, output.glb);
  assert.ok(path.startsWith(resolve(root, "assets/products") + sep));
  await stat(path);
  assert.ok(output.glb.endsWith("__DEMO.glb"));
  const reportPath = resolve(root, output.qa_report);
  const report = JSON.parse(await readFile(reportPath, "utf8"));
  assert.equal(report.demo_only, true);
  assert.equal(report.simulation_only, true);
  assert.equal(report.final_approval, false);
  assert.equal(report.human_review_required, true);

  assert.ok(typeof output.editorial_hero === "string" && output.editorial_hero.endsWith("__DEMO__editorial-hero.png"),
    "Every DEMO product requires its own editorial hero render: " + output.product_id);
  const heroPath = resolve(root, output.editorial_hero);
  assert.ok(heroPath.startsWith(resolve(root, "assets/products") + sep),
    "Editorial hero must stay inside assets/products: " + output.product_id);
  const heroBytes = await readFile(heroPath);
  assert.ok(heroBytes.length > 10000, "Editorial hero render is unexpectedly small: " + output.product_id);
  assert.deepEqual([...heroBytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10],
    "Editorial hero must be a valid PNG: " + output.product_id);
  assert.equal(heroBytes.readUInt32BE(16), 1200, "Editorial hero width must be 1200 px.");
  assert.equal(heroBytes.readUInt32BE(20), 1500, "Editorial hero height must be 1500 px.");
  assert.equal(report.generated_outputs.editorial_hero, output.editorial_hero,
    "QA provenance must point to the same editorial hero: " + output.product_id);
  heroCount += 1;
}
assert.equal(seen.size, 30);
assert.equal(heroCount, 30);
console.log("PASS: all 30 DEMO GLBs and 30 individual 1200x1500 editorial PNG renders exist, carry synthetic QA provenance, and remain outside the approved public model manifest.");
