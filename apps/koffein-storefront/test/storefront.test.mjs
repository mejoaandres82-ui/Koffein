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

test("all 91 GLB concept assets are copied", async () => {
  const all = await filesRecursively(path.join(distDir, "assets"));
  const glbs = all.filter((file) => file.toLowerCase().endsWith(".glb"));
  assert.equal(glbs.length, 91);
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


test("premium visual pass is loaded and the hero uses Koffein's official-space photo", async () => {
  const html = await readFile(path.join(distDir, "index.html"), "utf8");
  assert.match(html, /fonts\\.googleapis\\.com\\/css2\\?family=DM\\+Serif\\+Display/);
  assert.match(html, /kcx-design-pass\\.css/);
  assert.match(html, /koffein_barra_02\\.png/);
  assert.match(html, /og:image/);
});

test("manifest photography and editorial copy reach product card and detail renderers", async () => {
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  assert.match(script, /photoUrl: item\\.photoUrl/);
  assert.match(script, /photoAlt: item\\.photoAlt/);
  assert.match(script, /editorialDescription: item\\.editorialDescription/);
  assert.match(script, /function usesConceptImage\\(product\\)/);
  assert.match(script, /function imageAltFor\\(product\\)/);
  assert.match(script, /product\\.editorialDescription \\|\\| product\\.description/);
});

test("premium design pass supports readable mobile type and reduced motion", async () => {
  const css = await readFile(path.join(distDir, "assets/kcx-design-pass.css"), "utf8");
  assert.match(css, /\\.kcx-root p\\s*\\{[^}]*font-size:\\s*16px/s);
  assert.match(css, /@media \\(max-width:\\s*640px\\)/);
  assert.match(css, /@media \\(prefers-reduced-motion:\\s*reduce\\)/);
  assert.match(css, /@media \\(hover:\\s*hover\\) and \\(pointer:\\s*fine\\)/);
});
