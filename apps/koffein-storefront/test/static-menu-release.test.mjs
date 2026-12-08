import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(appDir, "dist");

test("release build is a static menu, not an online shop", async () => {
  const html = await readFile(path.join(distDir, "index.html"), "utf8");
  const script = await readFile(path.join(distDir, "assets", "koffein-experience.js"), "utf8");

  assert.match(html, /staticMenuOnly:\s*true/);
  assert.match(script, /var storePromise = config\.staticMenuOnly\s*\?\s*Promise\.resolve\(\[\]\)/);
  assert.match(script, /if \(config\.staticMenuOnly\) \{\s*state\.cart = null;\s*state\.cartLoaded = false;/);
  assert.match(script, /if \(config\.staticMenuOnly\) \{\s*throw new Error\(/);
  assert.doesNotMatch(script, /3D|Photo Geometry|Serviceware|Coffee Lab|conceptPoster|conceptual/i);
  assert.match(script, /config\.staticMenuOnly\s*\?\s*'<a class=\"kcx-shop-link\"/);
  assert.match(script, /config\.staticMenuOnly \? \"\"/);
});

test("release build preserves the canonical menu and excludes all 3D assets", async () => {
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
  const visibleIds = new Set(["smoothie-pendiente", "granel-500g", "granel-250g", "helado", "carga-espresso", "leche-vegetal", "chiles-soya", "honey-mustard"]);
  const visible = menu.products.filter((product) => !visibleIds.has(product.id));
  assert.equal(visible.length, 54);
  assert.ok(visible.every((product) => typeof product.photoUrl === "string" && product.photoUrl));
  const photos = visible.map((product) => product.photoUrl);
  assert.equal(new Set(photos).size, photos.length);
});
