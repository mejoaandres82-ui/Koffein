import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(appDir, "dist");

async function filesRecursively(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const full = path.join(directory, entry.name);
    return entry.isDirectory() ? filesRecursively(full) : [full];
  }));
  return nested.flat();
}

test("static storefront output exists", async () => {
  const html = await readFile(path.join(distDir, "index.html"), "utf8");
  assert.match(html, /data-kcx-root/);
  assert.match(html, /staticMenuOnly:\s*true/);
  assert.match(html, /compra en línea aún no está habilitada/i);
});

test("canonical V15 menu contains exactly 62 products", async () => {
  const manifest = JSON.parse(await readFile(path.join(distDir, "assets/koffein-digital-menu.v15.json"), "utf8"));
  assert.equal(manifest.products.length, 62);
});

test("standalone script disables WooCommerce requests and cart session", async () => {
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  assert.match(script, /config\.staticMenuOnly\s*\?\s*Promise\.resolve\(\[\]\)/);
  assert.match(script, /!config\.staticMenuOnly\s*&&\s*!state\.storeError/);
  assert.match(script, /if \(config\.staticMenuOnly\) \{\s*state\.cart = null;/);
});

test("all 91 GLB concept assets are copied", async () => {
  const all = await filesRecursively(path.join(distDir, "assets"));
  const glbs = all.filter((file) => file.toLowerCase().endsWith(".glb"));
  assert.equal(glbs.length, 91);
});

test("each deployed file is within Cloudflare Pages file-size limit", async () => {
  const all = await filesRecursively(distDir);
  const oversized = [];
  for (const file of all) {
    const info = await stat(file);
    if (info.size > 25 * 1024 * 1024) oversized.push(path.relative(distDir, file));
  }
  assert.deepEqual(oversized, []);
});
