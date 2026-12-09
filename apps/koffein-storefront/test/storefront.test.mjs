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

test("static storefront output exists and loads the integrated menu", async () => {
  const html = await readFile(path.join(distDir, "index.html"), "utf8");
  assert.ok(html.includes("data-kcx-root"));
  assert.ok(html.includes("staticMenuOnly: true"));
  assert.ok(html.toLowerCase().includes("la compra en línea no está habilitada"));
  assert.ok(html.includes("kcx-menu-redesign.css"));
  assert.ok(html.includes("kcx-menu-editorial.js"));
  assert.ok(!html.includes("kcx-product-3d.js"));
  assert.ok(!html.includes("kcx-menu-concepts.js"));
  assert.ok(!html.includes("model-viewer"));
  assert.ok(!html.includes("kcx-product-dialog"));
});

test("canonical V15 menu contains exactly 62 products", async () => {
  const manifest = JSON.parse(await readFile(path.join(distDir, "assets/koffein-digital-menu.v15.json"), "utf8"));
  assert.equal(manifest.products.length, 62);
});

test("static mode blocks WooCommerce requests and cart session", async () => {
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  assert.ok(script.includes("var storePromise = config.staticMenuOnly"));
  assert.ok(script.includes("? Promise.resolve([])"));
  assert.ok(script.includes("El menú digital está en modo informativo; la compra web no está habilitada."));
  assert.ok(script.includes("state.cart = null;"));
  assert.ok(script.includes("state.cartLoaded = false;"));
});

test("product cards contain the hook, value, ingredients and dietary specifications inline", async () => {
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  assert.ok(script.includes("function cardMarkup(product, index)"));
  assert.ok(script.includes("kcx-product-hook"));
  assert.ok(script.includes("kcx-product-value"));
  assert.ok(script.includes("kcx-product-ingredients"));
  assert.ok(script.includes("function productDietaryMarkup(product)"));
  assert.ok(script.includes("kcx-product-specs"));
  assert.ok(!script.includes("function openProductDialog"));
  assert.ok(!script.includes("function mountApprovedPairings"));
});

test("editorial file contains per-product copy, photo mappings and pending nutrition fields", async () => {
  const editorial = await readFile(path.join(distDir, "assets/kcx-menu-editorial.js"), "utf8");
  assert.ok(editorial.includes("¿Te basta una pausa breve?"));
  assert.ok(editorial.includes("bagel-serrano"));
  assert.ok(editorial.includes("sugarFree"));
  assert.ok(editorial.includes("noAddedSugar"));
  assert.ok(editorial.includes("lactoseFree"));
  assert.ok(editorial.includes("glutenFree"));
  assert.ok(editorial.includes("Por confirmar con Koffein"));
  assert.ok(editorial.includes("Imagen temporal") || editorial.includes("referencias visuales"));
  assert.ok(editorial.includes("images.pexels.com"));
});

test("Wrangler targets the tracked Worker and its generated static assets", async () => {
  const config = JSON.parse(await readFile(path.join(appDir, "wrangler.jsonc"), "utf8"));
  assert.equal(config.name, "koffein-digital-menu");
  assert.equal(config.main, "./worker.js");
  assert.equal(config.workers_dev, true);
  assert.equal(config.assets.directory, "./dist");
  assert.equal(config.assets.binding, "ASSETS");
  assert.deepEqual(config.assets.run_worker_first, ["/*"]);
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
  const request = new Request("https://koffein-digital-menu.koffein.workers.dev/assets/koffein-digital-menu.v15.json");
  const response = await worker.fetch(request, {
    ASSETS: {
      fetch: async () => new Response("{}", {
        headers: { "Content-Type": "text/css", "Cache-Control": "public, max-age=3600" }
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

test("the photo-first release ships zero 3D model payloads or viewer modules", async () => {
  const all = await filesRecursively(path.join(distDir, "assets"));
  const glbs = all.filter((file) => file.toLowerCase().endsWith(".glb"));
  assert.equal(glbs.length, 0);
  const names = all.map((file) => path.basename(file).toLowerCase());
  for (const forbidden of [
    "kcx-product-3d.js",
    "kcx-shared-model-viewer.js",
    "kcx-menu-concepts.js",
    "kcx-menu-concept-assets.v1.json",
    "kcx-product-models.v1.json",
    "kcx-serviceware.js"
  ]) {
    assert.ok(!names.includes(forbidden), `Unexpected 3D asset shipped: ${forbidden}`);
  }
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

test("the main brand photo and typography metadata remain in the page", async () => {
  const html = await readFile(path.join(distDir, "index.html"), "utf8");
  assert.ok(html.includes("family=Bodoni+Moda"));
  assert.ok(html.includes("kcx-menu-redesign.css"));
  assert.ok(html.includes("koffein_barra_02.png"));
  assert.ok(html.includes('property="og:image"'));
});

test("photo-first CSS supports mobile cards and reduced motion", async () => {
  const css = await readFile(path.join(distDir, "assets/kcx-menu-redesign.css"), "utf8");
  assert.ok(css.includes("grid-template-columns:1fr") || css.includes("grid-template-columns: 1fr"));
  assert.ok(css.includes("@media(max-width:760px)"));
  assert.ok(css.includes("@media(prefers-reduced-motion:reduce)"));
  assert.ok(css.includes("kcx-card-enter"));
});

test("animated steam uses an accessible reduced-motion static alternative", async () => {
  const html = await readFile(path.join(distDir, "index.html"), "utf8");
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  const motion = await readFile(path.join(distDir, "assets/kcx-coffee-steam-motion.svg"), "utf8");
  const still = await readFile(path.join(distDir, "assets/kcx-coffee-steam-still.svg"), "utf8");
  assert.ok(html.includes("kcx-menu-redesign.css"));
  assert.ok(script.includes("kcx-coffee-steam-motion.svg"));
  assert.ok(script.includes("prefers-reduced-motion: reduce"));
  assert.ok(motion.includes("repeatCount"));
  assert.ok(still.includes("<svg"));
  assert.ok(!still.includes("<animate"));
});

test("catalogue renders progressively instead of mounting all 62 product cards at once", async () => {
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  const css = await readFile(path.join(distDir, "assets/kcx-menu-redesign.css"), "utf8");
  assert.ok(script.includes("var PAGE_SIZE = 8;"));
  assert.ok(script.includes("visibleProducts = products.slice(0, visibleCount)"));
  assert.ok(script.includes('data-action="load-more"'));
  assert.ok(script.includes('action === "load-more"'));
  assert.ok(script.includes('fetchpriority="low"'));
  assert.ok(css.includes(".kcx-load-more"));
  assert.ok(css.includes(".kcx-product-ingredients,.kcx-lottie-site .kcx-product-specs"));
});

test("ingredient and dietary specifications remain within the product card but start collapsed", async () => {
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  assert.ok(script.includes('<details class="kcx-product-ingredients">'));
  assert.ok(script.includes('<details class="kcx-product-specs"'));
  assert.ok(script.includes("Por validar con Koffein"));
});

test("premium full website includes house story, navigation, location and motion assets", async () => {
  const html = await readFile(path.join(distDir, "index.html"), "utf8");
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  const motion = await readFile(path.join(distDir, "assets/kcx-motion.js"), "utf8");
  const motionCss = await readFile(path.join(distDir, "assets/kcx-motion.css"), "utf8");
  const design = await readFile(path.join(distDir, "assets/kcx-menu-redesign.css"), "utf8");
  assert.ok(html.includes("kcx-motion.css"));
  assert.ok(html.includes("kcx-motion.js"));
  assert.ok(html.includes("mapsUrl:"));
  assert.ok(html.includes("family=Manrope"));
  assert.ok(script.includes('href="#kcx-oficio"'));
  assert.ok(script.includes('id="kcx-oficio"'));
  assert.ok(script.includes('id="kcx-catalogue"'));
  assert.ok(script.includes('id="kcx-visit"'));
  assert.ok(script.includes('class="kcx-footer-main"'));
  assert.ok(script.includes("paneles solares para alimentar su tostador eléctrico"));
  assert.ok(!script.includes('kcx-photo-note href='));
  assert.ok(motion.includes(".kcx-house-story-copy"));
  assert.ok(motion.includes(".kcx-product-photo"));
  assert.ok(motionCss.includes("@media (prefers-reduced-motion: reduce)"));
  assert.ok(design.includes(".kcx-route-nav"));
  assert.ok(design.includes(".kcx-visit"));
  assert.ok(design.includes("@media(max-width:760px)"));
});

test("full-site sections keep the intended story-to-menu-to-visit order", async () => {
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  const positions = [
    script.indexOf('          \'<section class="kcx-hero kcx-hero-lottie"'),
    script.indexOf('          \'<nav class="kcx-route-nav"'),
    script.indexOf("          houseStory +"),
    script.indexOf("          finder +"),
    script.indexOf("          journal +"),
    script.indexOf('          \'<section class="kcx-catalogue"'),
    script.indexOf("          visit +"),
    script.indexOf('        \'<footer class="kcx-footer"')
  ];
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual(positions, [...positions].sort((a,b) => a-b));
});

test("Worker applies security headers and explicit cache rules to every static asset", async () => {
  const cases = [
    { path: "/", expected: "no-store" },
    { path: "/assets/kcx-menu-redesign.css", expected: "no-store" },
    { path: "/assets/kcx-motion.js", expected: "no-store" },
    { path: "/assets/koffein-digital-menu.v15.json", expected: "public, max-age=3600" }
  ];
  for (const item of cases) {
    const response = await worker.fetch(
      new Request("https://koffein-digital-menu.koffein.workers.dev" + item.path),
      { ASSETS: { fetch: async () => new Response("asset", { headers: { "Cache-Control": "public, max-age=5" } }) } }
    );
    assert.equal(response.headers.get("Cache-Control"), item.expected, item.path);
    assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
    assert.equal(response.headers.get("Referrer-Policy"), "strict-origin-when-cross-origin");
    assert.equal(response.headers.get("X-Frame-Options"), "SAMEORIGIN");
  }
});


test("Lottie-inspired bean hero is local, self-contained and keeps the Koffein story", async () => {
  const html = await readFile(path.join(distDir, "index.html"), "utf8");
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  const bean = await readFile(path.join(distDir, "assets/kcx-bean-hero.svg"), "utf8");
  assert.ok(html.includes("family=Bodoni+Moda"));
  assert.ok(html.includes('href="#kcx-bean-hero.svg"') === false);
  assert.ok(script.includes("kcx-hero-lottie"));
  assert.ok(script.includes("kcx-bean-hero.svg"));
  assert.ok(script.includes("kcx-hero-geometry"));
  assert.ok(script.includes("kcx-route-nav"));
  assert.ok(script.includes("kcx-house-story"));
  assert.ok(script.includes("kcx-finder"));
  assert.ok(bean.includes("<radialGradient"));
  assert.ok(bean.includes("clipPath"));
});

test("bean motion is restrained, pointer-aware and respects reduced motion", async () => {
  const css = await readFile(path.join(distDir, "assets/kcx-menu-redesign.css"), "utf8");
  const motion = await readFile(path.join(distDir, "assets/kcx-motion.js"), "utf8");
  const motionCss = await readFile(path.join(distDir, "assets/kcx-motion.css"), "utf8");
  assert.ok(css.includes("kcx-bean-float"));
  assert.ok(css.includes("kcx-bean-small-a"));
  assert.ok(css.includes("kcx-line-draw"));
  assert.ok(css.includes("@media(prefers-reduced-motion:reduce)"));
  assert.ok(motion.includes("pointermove"));
  assert.ok(motion.includes("--pointer-x"));
  assert.ok(motion.includes("IntersectionObserver"));
  assert.ok(motionCss.includes("@media (prefers-reduced-motion: reduce)"));
});

test("hero and story sections use normal flow rather than negative overlay offsets", async () => {
  const css = await readFile(path.join(distDir, "assets/kcx-menu-redesign.css"), "utf8");
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  assert.ok(css.includes("grid-template-columns:minmax(0,.88fr) minmax(0,1.12fr)"));
  assert.ok(css.includes("grid-template-columns:minmax(0,1fr) minmax(0,1fr)"));
  assert.ok(!css.includes("margin:-112px"));
  assert.ok(!css.includes(".kcx-hero-copy{position:absolute"));
  assert.ok(script.includes('class="kcx-hero-visual"'));
  assert.ok(script.includes('class="kcx-house-story"'));
});

test("the full menu keeps all 62 source products, filters, search, favorites and progressive loading", async () => {
  const manifest = JSON.parse(await readFile(path.join(distDir, "assets/koffein-digital-menu.v15.json"), "utf8"));
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  assert.equal(manifest.products.length, 62);
  for (const token of [
    'data-segment="all"',
    'data-segment="favorites"',
    'data-segment="drinks"',
    'data-segment="food"',
    'data-segment="beans"',
    'data-segment="extras"',
    'data-kcx-subcategories',
    'data-kcx-search',
    'data-action="favorite-toggle"',
    'data-action="load-more"',
    'PAGE_SIZE = 8'
  ]) assert.ok(script.includes(token), "Missing menu behaviour: " + token);
  assert.ok(script.includes("productDietaryMarkup(product)"));
  assert.ok(script.includes("pricesMentioned"));
});

test("Taste Explorer loads its recommendation engine before the storefront controller", async () => {
  const html = await readFile(path.join(distDir, "index.html"), "utf8");
  const engine = await readFile(path.join(distDir, "assets/kcx-recommendation-engine.js"), "utf8");
  const script = await readFile(path.join(distDir, "assets/koffein-experience.js"), "utf8");
  const engineIndex = html.indexOf('src="/assets/kcx-recommendation-engine.js"');
  const storefrontIndex = html.indexOf('src="/assets/koffein-experience.js"');
  assert.ok(engineIndex >= 0);
  assert.ok(storefrontIndex > engineIndex);
  assert.ok(engine.includes("recommend: recommend"));
  assert.ok(script.includes("window.KCXRecommendationEngine"));
});
