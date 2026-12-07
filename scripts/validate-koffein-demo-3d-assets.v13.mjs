import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(new URL("..", import.meta.url).pathname, "..");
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
const registeredPaths = new Set(Object.values(manifest.models || {}).map(entry => entry.src).filter(Boolean));
for (const output of summary.outputs) {
  const path = resolve(root, output.glb);
  assert.ok(path.startsWith(resolve(root, "assets/products") + sep));
  await stat(path);
  assert.ok(output.glb.endsWith("__DEMO.glb"));
  assert.ok(!registeredPaths.has(output.glb.replace(/^assets\/models\//, "")));
  const reportPath = resolve(root, output.qa_report);
  const report = JSON.parse(await readFile(reportPath, "utf8"));
  assert.equal(report.demo_only, true);
  assert.equal(report.simulation_only, true);
  assert.equal(report.final_approval, false);
  assert.equal(report.human_review_required, true);
}
console.log("PASS: all 30 DEMO GLBs exist, have synthetic QA provenance, and remain outside the approved public model manifest.");
