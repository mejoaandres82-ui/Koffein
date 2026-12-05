#!/usr/bin/env node
import { spawnSync } from "node:child_process";

const result = spawnSync(
  process.execPath,
  ["tools/scene-spec/create-product-scene-draft.mjs", "--product-id", "americano", "--dry-run"],
  { encoding: "utf8", cwd: process.cwd() }
);
if (result.status !== 0) {
  process.stderr.write(result.stderr || result.stdout);
  process.exit(result.status || 1);
}
const draft = JSON.parse(result.stdout);
if (draft.suggested_archetype !== "espresso_long_beverage") {
  throw new Error("Americano must map to espresso_long_beverage; got " + draft.suggested_archetype);
}
if (draft.view_research_slots !== 6) {
  throw new Error("Expected six per-view research slots.");
}
console.log("Product scene draft generator passed: Americano -> espresso_long_beverage.");
