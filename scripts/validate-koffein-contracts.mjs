import { readFile, access } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";

const root = process.cwd();
const schemaDir = path.join(root, "packages/koffein-contracts/schemas");
const schemaFiles = [
  "catalog-product.schema.json",
  "service-order.schema.json",
  "stock-movement.schema.json",
];

async function readJson(file) {
  return JSON.parse(await readFile(path.join(schemaDir, file), "utf8"));
}

function assertRequiredProperties(schema, label) {
  assert.equal(schema.$schema, "https://json-schema.org/draft/2020-12/schema", label + " uses JSON Schema 2020-12");
  assert.equal(schema.type, "object", label + " is an object schema");
  assert.equal(schema.additionalProperties, false, label + " rejects undeclared fields");
  assert.ok(Array.isArray(schema.required) && schema.required.length > 0, label + " declares required fields");
  for (const key of schema.required) {
    assert.ok(schema.properties && Object.hasOwn(schema.properties, key), label + " declares required property " + key);
  }
}

const [catalog, order, movement] = await Promise.all(schemaFiles.map(readJson));
assertRequiredProperties(catalog, "catalog-product");
assertRequiredProperties(order, "service-order");
assertRequiredProperties(movement, "stock-movement");

assert.ok(catalog.properties.id && catalog.properties.name, "Catalog has stable ID and name");
assert.ok(catalog.properties.channels.items.enum.includes("store"), "Catalog supports Store channel");
assert.ok(catalog.properties.channels.items.enum.includes("menu"), "Catalog supports Menu channel");
assert.ok(catalog.properties.informationStatus.enum.includes("pending"), "Catalog preserves pending validation state");
assert.ok(catalog.properties.informationStatus.enum.includes("conflict"), "Catalog preserves conflicting source data");
assert.ok(catalog.properties.prices.items.properties.amountMinor, "Catalog prices use integer minor units");
assert.ok(catalog.properties.dietary.properties.lactoseFree.enum.includes("unknown"), "Dietary facts can remain unknown");

assert.ok(order.properties.idempotencyKey, "Service order carries an idempotency key");
assert.ok(order.properties.paymentState, "Service order keeps payment state explicit");
assert.ok(order.properties.lines.items.properties.unitPriceMinor, "Order lines snapshot their unit price");
assert.ok(order.properties.lines.items.properties.lineTotalMinor, "Order lines snapshot their total");

assert.ok(movement.properties.actorId, "Stock movement records its actor");
assert.ok(movement.properties.idempotencyKey, "Stock movement can be safely retried");
assert.ok(movement.properties.sourceId, "Stock movement points to its source event");
assert.ok(movement.properties.movementType.enum.includes("waste"), "Stock ledger supports waste");
assert.ok(movement.properties.movementType.enum.includes("recipe_consumption"), "Stock ledger supports recipe consumption");

const pkg = JSON.parse(await readFile(path.join(root, "packages/koffein-contracts/package.json"), "utf8"));
for (const [exportName, relativeTarget] of Object.entries(pkg.exports)) {
  assert.ok(exportName.startsWith("./schemas/"), "Contracts export names stay under ./schemas/");
  await access(path.join(root, "packages/koffein-contracts", relativeTarget.replace(/^\.\//, "")));
}

for (const doc of [
  "docs/GITHUB_REPOSITORY_RESEARCH_2026-12-09.md",
  "docs/KOFFEIN_ECOSYSTEM_ARCHITECTURE.md",
  "docs/FLOCAFE_CONTROL_SPIKE.md",
  "apps/koffein-store/README.md",
  "apps/koffein-control/README.md",
]) await access(path.join(root, doc));

const readme = await readFile(path.join(root, "README.md"), "utf8");
assert.ok(readme.includes("Koffein Store") && readme.includes("Koffein Menu") && readme.includes("Koffein Control"),
  "Root README describes all three products");

console.log(JSON.stringify({
  status: "pass",
  schemaFiles: schemaFiles.length,
  exports: Object.keys(pkg.exports).length,
  documentationFilesChecked: 5,
}, null, 2));
