import { cp, mkdir, readFile, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(appDir, "../..");
const sourceAssets = path.join(appDir, "source-assets");
const outputDir = path.join(appDir, "dist");
const outputAssets = path.join(outputDir, "assets");
const MAX_WORKERS_ASSET_FILE_BYTES = 25 * 1024 * 1024;
const MAX_WORKERS_ASSET_FILES = 20_000;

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
  const html = await readFile(path.join(appDir, "index.html"), "utf8");
  const storefrontScript = await readFile(path.join(sourceAssets, "koffein-experience.js"), "utf8");

  if (!/staticMenuOnly:\s*true/.test(html)) {
    throw new Error("Production storefront must explicitly run with staticMenuOnly: true.");
  }
  if (!/var storePromise = config\.staticMenuOnly\s*\?\s*Promise\.resolve\(\[\]\)/.test(storefrontScript)) {
    throw new Error("Static menu mode must bypass the WooCommerce products API.");
  }
  if (!/if \(config\.staticMenuOnly\) \{\s*state\.cart = null;\s*state\.cartLoaded = false;/.test(storefrontScript)) {
    throw new Error("Static menu mode must not initialize a remote cart.");
  }
  if (!/if \(config\.staticMenuOnly\) \{\s*throw new Error\(/.test(storefrontScript)) {
    throw new Error("Static menu mode must fail closed for any accidental commerce API call.");
  }

  await rm(outputDir, { recursive: true, force: true });
  await mkdir(outputAssets, { recursive: true });
  await cp(sourceAssets, outputAssets, { recursive: true });
  // The customer-facing release ships the catalogue and photography only.
  // Remove procedural models, concept posters, serviceware renders and their loaders.
  for (const relative of [
    "models",
    "menu-concepts/models",
    "serviceware",
    "kcx-product-models.v1.json",
    "kcx-menu-concept-assets.v1.json",
    "kcx-serviceware-assets.v1.json",
    "kcx-menu-serviceware-map.v1.json",
    "kcx-menu-3d.css",
    "kcx-product-3d.js",
    "kcx-shared-model-viewer.js",
    "kcx-menu-concepts.js",
    "kcx-serviceware.js",
    "kcx-coffee-lab.js",
    "kcx-coffee-lab.css",
    "kcx-coffee-lab.v7.json"
  ]) {
    await rm(path.join(outputAssets, relative), { recursive: true, force: true });
  }
  const conceptPosters = path.join(outputAssets, "menu-concepts", "posters");
  if (await stat(conceptPosters).catch(() => null)) {
    for (const name of await readdir(conceptPosters)) {
      if (name !== "doble.jpg") await rm(path.join(conceptPosters, name), { recursive: true, force: true });
    }
  }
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
  if (glbCount !== 0) {
    throw new Error(`Production output must not contain 3D models; found ${glbCount} GLB files.`);
  }

  let totalBytes = 0;
  for (const file of assets) totalBytes += (await stat(file)).size;

  console.log(JSON.stringify({
    output: path.relative(repoRoot, outputDir),
    menuProducts: menu.products.length,
    glbAssets: glbCount,
    productsWithPhotography: menu.products.filter((product) => typeof product.photoUrl === "string" && product.photoUrl).length,
    files: assets.length,
    bytes: totalBytes
  }, null, 2));
}

main().catch((error) => {
  console.error("[koffein-storefront-build]", error);
  process.exitCode = 1;
});
