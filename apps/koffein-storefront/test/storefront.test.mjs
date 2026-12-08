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
  assert.match(html, /restaurantDashboardUrl:\s*"http:\/\/flo\.local:3001\/dashboard"/);
  assert.doesNotMatch(html, /kcx-(?:product-3d|menu-concepts|serviceware|shared-model-viewer|coffee-lab)/);
  assert.doesNotMatch(html, /MENÚ DIGITAL · VERSIÓN PILOTO/i);
  const script = await readFile(path.join(distDir, "assets", "koffein-experience.js"), "utf8");
  assert.match(script, /kcx-restaurant-entry/);
  assert.match(script, /target="_blank" rel="noopener noreferrer"/);
  const heroPosterDir = path.join(distDir, "assets/menu-concepts/posters");
  assert.deepEqual((await readdir(heroPosterDir)).sort(), ["doble.jpg"]);
  await readFile(path.join(heroPosterDir, "doble.jpg"));
  await assert.rejects(readdir(path.join(distDir, "assets/menu-concepts/models")));
  await assert.rejects(readdir(path.join(distDir, "assets/serviceware")));
});

test("canonical V15 menu contains 62 editorial records and 54 visible products with unique photos", async () => {
  const manifest = JSON.parse(await readFile(path.join(distDir, "assets/koffein-digital-menu.v15.json"), "utf8"));
  assert.equal(manifest.products.length, 62);
  assert.ok(manifest.products.every((product) => typeof product.editorialDescription === "string" && product.editorialDescription.length > 20));
  const photos = manifest.products.filter((product) => product.photoUrl).map((product) => product.photoUrl);
  assert.equal(new Set(photos).size, photos.length);
  const hiddenIds = new Set(["smoothie-pendiente", "granel-500g", "granel-250g", "helado", "carga-espresso", "leche-vegetal", "chiles-soya", "honey-mustard"]);
  const visible = manifest.products.filter((product) => !hiddenIds.has(product.id));
  assert.equal(visible.length, 54);
  assert.ok(visible.every((product) => Boolean(product.photoUrl)));
});

test("standalone script disables WooCommerce requests and cart session", async () => {
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  assert.match(script, /config\.staticMenuOnly\s*\?\s*Promise\.resolve\(\[\]\)/);
  assert.match(script, /!config\.staticMenuOnly\s*&&\s*!state\.storeError/);
  assert.match(script, /if \(config\.staticMenuOnly\) \{\s*state\.cart = null;/);
});

test("Wrangler targets Workers Static Assets with the generated dist directory", async () => {
  const config = JSON.parse(await readFile(path.join(appDir, "wrangler.jsonc"), "utf8"));
  assert.equal(config.name, "koffein-digital-menu");
  assert.equal(config.workers_dev, true);
  assert.equal(config.assets.directory, "./dist");
  assert.equal(config.assets.run_worker_first, false);
});

test("package exposes pinned Wrangler deploy and dry-run commands", async () => {
  const pkg = JSON.parse(await readFile(path.join(appDir, "package.json"), "utf8"));
  assert.match(pkg.scripts["deploy:dry-run"], /wrangler@4\.171\.1 deploy --dry-run/);
  assert.match(pkg.scripts.deploy, /wrangler@4\.171\.1 deploy/);
});

test("no 3D concept assets are shipped to production", async () => {
  const all = await filesRecursively(path.join(distDir, "assets"));
  const glbs = all.filter((file) => file.toLowerCase().endsWith(".glb"));
  assert.equal(glbs.length, 0);
});

test("Workers Static Assets file-count and per-file size limits are respected", async () => {
  const all = await filesRecursively(distDir);
  assert.ok(all.length <= 20_000, `Expected <= 20,000 files, found ${all.length}`);
  const oversized = [];
  for (const file of all) {
    const info = await stat(file);
    if (info.size > 25 * 1024 * 1024) oversized.push(path.relative(distDir, file));
  }
  assert.deepEqual(oversized, []);
});
