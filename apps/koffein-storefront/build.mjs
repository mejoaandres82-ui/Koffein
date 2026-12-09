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

  // The redesigned menu is photo-first and does not ship 3D model viewers or model payloads.
  const retiredAssets = [
    "menu-concepts",
    "serviceware",
    "kcx-menu-3d.css",
    "kcx-product-3d.js",
    "kcx-shared-model-viewer.js",
    "kcx-menu-concepts.js",
    "kcx-menu-concept-assets.v1.json",
    "kcx-product-models.v1.json",
    "kcx-menu-serviceware-map.v1.json",
    "kcx-serviceware-assets.v1.json",
    "kcx-serviceware.js"
  ];
  for (const asset of retiredAssets) {
    await rm(path.join(outputAssets, asset), { recursive: true, force: true });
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
    throw new Error(`The photo-first storefront must not publish 3D model files; found ${glbCount}.`);
  }
  const forbidden3dFiles = assets.filter((file) =>
    /(?:model-viewer|kcx-product-3d|kcx-menu-concepts|kcx-serviceware)/i.test(file)
  );
  if (forbidden3dFiles.length) {
    throw new Error(`The photo-first storefront must not publish 3D modules: ${forbidden3dFiles.join(", ")}.`);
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
