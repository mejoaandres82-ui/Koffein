import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(appDir, "dist");

test("release build is a static gastronomic menu, not an online shop", async () => {
  const html = await readFile(path.join(distDir, "index.html"), "utf8");
  const script = await readFile(path.join(distDir, "assets", "koffein-experience.js"), "utf8");

  assert.match(html, /staticMenuOnly:\s*true/);
  assert.match(html, /kcx-menu-redesign\.css/);
  assert.match(html, /kcx-menu-editorial\.js/);
  assert.doesNotMatch(html, /kcx-product-3d\.js|kcx-menu-concepts\.js|model-viewer/);
  assert.match(script, /var storePromise = config\.staticMenuOnly\s*\?\s*Promise\.resolve\(\[\]\)/);
  assert.match(script, /if \(config\.staticMenuOnly\) \{\s*state\.cart = null;\s*state\.cartLoaded = false;/);
  assert.match(script, /if \(config\.staticMenuOnly\) \{\s*throw new Error\(/);
  assert.match(script, /function productDietaryMarkup/);
  assert.match(script, /kcx-product-hook/);
  assert.match(script, /kcx-product-specs/);
  assert.doesNotMatch(script, /function openProductDialog/);
});

test("release build preserves 62 canonical products and ships zero model payloads", async () => {
  const menu = JSON.parse(await readFile(path.join(distDir, "assets", "koffein-digital-menu.v15.json"), "utf8"));

  async function countGlb(directory) {
    let count = 0;
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) count += await countGlb(fullPath);
      else if (entry.isFile() && entry.name.toLowerCase().endsWith(".glb")) count += 1;
    }
    return count;
  }

  assert.equal(menu.products.length, 62);
  assert.equal(await countGlb(distDir), 0);
});
