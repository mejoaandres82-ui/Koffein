import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../worker.js";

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
  assert.ok(html.includes("data-kcx-root"));
  assert.ok(html.includes("staticMenuOnly: true"));
  assert.ok(html.toLowerCase().includes("la compra en línea aún no está habilitada"));
});

test("canonical V15 menu contains exactly 62 products", async () => {
  const manifest = JSON.parse(await readFile(path.join(distDir, "assets/koffein-digital-menu.v15.json"), "utf8"));
  assert.equal(manifest.products.length, 62);
});

test("standalone script disables WooCommerce requests and cart session", async () => {
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  assert.ok(script.includes("var storePromise = config.staticMenuOnly"));
  assert.ok(script.includes("? Promise.resolve([])"));
  assert.ok(script.includes("El menú digital está en modo informativo; la compra web no está habilitada."));
  assert.ok(script.includes("state.cart = null;"));
  assert.ok(script.includes("state.cartLoaded = false;"));
});

test("Wrangler targets the tracked Worker and its generated static assets", async () => {
  const config = JSON.parse(await readFile(path.join(appDir, "wrangler.jsonc"), "utf8"));
  assert.equal(config.name, "koffein-digital-menu");
  assert.equal(config.main, "./worker.js");
  assert.equal(config.workers_dev, true);
  assert.equal(config.assets.directory, "./dist");
  assert.equal(config.assets.binding, "ASSETS");
  assert.deepEqual(config.assets.run_worker_first, [
    "/",
    "/index.html",
    "/assets/koffein-experience.js",
    "/assets/kcx-design-pass.css"
  ]);
});

test("tracked Worker adds security headers and avoids stale entrypoint caching", async () => {
  const request = new Request("https://koffein-digital-menu.koffein.workers.dev/");
  const response = await worker.fetch(request, {
    ASSETS: {
      fetch: async () => new Response("index", {
        headers: { "Content-Type": "text/html", "Cache-Control": "public, max-age=3600" }
      })
    }
  });
  assert.equal(await response.text(), "index");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(response.headers.get("Referrer-Policy"), "strict-origin-when-cross-origin");
  assert.equal(response.headers.get("Permissions-Policy"), "camera=(), microphone=(), geolocation=()");
  assert.equal(response.headers.get("X-Frame-Options"), "SAMEORIGIN");
});

test("non-entrypoint assets preserve their configured cache policy when Worker is invoked", async () => {
  const request = new Request("https://koffein-digital-menu.koffein.workers.dev/assets/kcx-menu-concept-assets.v1.json");
  const response = await worker.fetch(request, {
    ASSETS: {
      fetch: async () => new Response("{}", {
        headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" }
      })
    }
  });
  assert.equal(response.headers.get("Cache-Control"), "public, max-age=3600");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
});

test("package exposes pinned Wrangler deploy and dry-run commands", async () => {
  const pkg = JSON.parse(await readFile(path.join(appDir, "package.json"), "utf8"));
  assert.ok(pkg.scripts["deploy:dry-run"].includes("wrangler@4.171.1 deploy --dry-run"));
  assert.ok(pkg.scripts.deploy.includes("wrangler@4.171.1 deploy"));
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
  assert.ok(html.includes("family=DM+Serif+Display"));
  assert.ok(html.includes("kcx-design-pass.css"));
  assert.ok(html.includes("koffein_barra_02.png"));
  assert.ok(html.includes('property="og:image"'));
});

test("manifest photography and editorial copy reach product card and detail renderers", async () => {
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  assert.ok(script.includes("photoUrl: item.photoUrl"));
  assert.ok(script.includes("photoAlt: item.photoAlt"));
  assert.ok(script.includes("editorialDescription: item.editorialDescription"));
  assert.ok(script.includes("function usesConceptImage(product)"));
  assert.ok(script.includes("function imageAltFor(product)"));
  assert.ok(script.includes("product.editorialDescription || product.description"));
});

test("premium design pass supports readable mobile type and reduced motion", async () => {
  const css = await readFile(path.join(distDir, "assets/kcx-design-pass.css"), "utf8");
  assert.ok(css.includes("font-size: 16px"));
  assert.ok(css.includes("@media (max-width: 640px)"));
  assert.ok(css.includes("@media (prefers-reduced-motion: reduce)"));
  assert.ok(css.includes("@media (hover: hover) and (pointer: fine)"));
});
