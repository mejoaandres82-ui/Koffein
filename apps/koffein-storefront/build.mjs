import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(appDir, "../..");
const sourcePlugin = path.join(repoRoot, "wordpress-plugin/koffein-coffee-experience");
const sourceAssets = path.join(sourcePlugin, "assets");
const outputDir = path.join(appDir, "dist");
const outputAssets = path.join(outputDir, "assets");
const MAX_WORKERS_ASSET_FILE_BYTES = 25 * 1024 * 1024;
const MAX_WORKERS_ASSET_FILES = 20_000;

function replaceExactly(source, original, replacement, label) {
  const count = source.split(original).length - 1;
  if (count !== 1) {
    throw new Error(`Expected exactly one ${label} patch anchor; found ${count}.`);
  }
  return source.replace(original, replacement);
}

async function walkFiles(directory, result = []) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) await walkFiles(fullPath, result);
    else if (entry.isFile()) result.push(fullPath);
  }
  return result;
}

async function main() {
  await stat(sourceAssets);
  await rm(outputDir, { recursive: true, force: true });
  await mkdir(outputAssets, { recursive: true });
  await cp(sourceAssets, outputAssets, { recursive: true });

  let storefrontScript = await readFile(path.join(outputAssets, "koffein-experience.js"), "utf8");

  const wooProductsBlock = `      var storePromise = apiRequest("products?per_page=100&orderby=menu_order&order=asc")
        .then(function (products) { return Array.isArray(products) ? products : []; })
        .catch(function (error) {
          state.storeConnected = false;
          state.storeError = error && error.message ? error.message : "WooCommerce no respondió.";
          return [];
        });`;

  const staticProductsBlock = `      var storePromise = config.staticMenuOnly
        ? Promise.resolve([])
        : apiRequest("products?per_page=100&orderby=menu_order&order=asc")
          .then(function (products) { return Array.isArray(products) ? products : []; })
          .catch(function (error) {
            state.storeConnected = false;
            state.storeError = error && error.message ? error.message : "WooCommerce no respondió.";
            return [];
          });`;

  storefrontScript = replaceExactly(
    storefrontScript,
    wooProductsBlock,
    staticProductsBlock,
    "static menu product-source"
  );

  storefrontScript = replaceExactly(
    storefrontScript,
    "      state.storeConnected = !state.storeError;",
    "      state.storeConnected = !config.staticMenuOnly && !state.storeError;",
    "static menu connection-state"
  );

  const wooCartBlock = `      // The full transcribed menu stays usable when Store API cart/session is unavailable.
      try {
        state.cart = await apiRequest("cart");
        state.cartLoaded = true;
      } catch (cartError) {
        state.cart = null;
        state.cartLoaded = false;
        showToast("La carta está disponible; el carrito de WooCommerce no respondió.", "error");
      }
      renderCart();`;

  const staticCartBlock = `      if (config.staticMenuOnly) {
        state.cart = null;
        state.cartLoaded = false;
      } else {
        // The full transcribed menu stays usable when Store API cart/session is unavailable.
        try {
          state.cart = await apiRequest("cart");
          state.cartLoaded = true;
        } catch (cartError) {
          state.cart = null;
          state.cartLoaded = false;
          showToast("La carta está disponible; el carrito de WooCommerce no respondió.", "error");
        }
      }
      renderCart();`;

  storefrontScript = replaceExactly(
    storefrontScript,
    wooCartBlock,
    staticCartBlock,
    "static menu cart"
  );

  await writeFile(path.join(outputAssets, "koffein-experience.js"), storefrontScript, "utf8");
  await cp(path.join(appDir, "index.html"), path.join(outputDir, "index.html"));
  await cp(path.join(appDir, "_headers"), path.join(outputDir, "_headers"));
  await cp(path.join(appDir, "robots.txt"), path.join(outputDir, "robots.txt"));

  const assets = await walkFiles(outputDir);
  if (assets.length > MAX_WORKERS_ASSET_FILES) {
    throw new Error(`Cloudflare Workers Static Assets file limit exceeded: ${assets.length} > ${MAX_WORKERS_ASSET_FILES}.`);
  }

  const oversized = [];
  for (const file of assets) {
    const fileStat = await stat(file);
    if (fileStat.size > MAX_WORKERS_ASSET_FILE_BYTES) {
      oversized.push({ file: path.relative(outputDir, file), bytes: fileStat.size });
    }
  }
  if (oversized.length) {
    throw new Error(`Cloudflare Workers Static Assets individual asset limit exceeded: ${JSON.stringify(oversized)}`);
  }

  const menu = JSON.parse(await readFile(path.join(outputAssets, "koffein-digital-menu.v15.json"), "utf8"));
  if (!Array.isArray(menu.products) || menu.products.length !== 62) {
    throw new Error("The standalone build must include the canonical 62-item V15 menu.");
  }

  const glbCount = assets.filter((file) => file.toLowerCase().endsWith(".glb")).length;
  if (glbCount !== 91) {
    throw new Error(`Expected 91 approved-concept GLB assets (62 menu + 29 serviceware); found ${glbCount}.`);
  }

  let totalBytes = 0;
  for (const file of assets) totalBytes += (await stat(file)).size;

  console.log(JSON.stringify({
    output: path.relative(repoRoot, outputDir),
    menuProducts: menu.products.length,
    glbAssets: glbCount,
    files: assets.length,
    bytes: totalBytes
  }, null, 2));
}

main().catch((error) => {
  console.error("[koffein-storefront-build]", error);
  process.exitCode = 1;
});
