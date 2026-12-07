import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const htmlPath = path.join(root, "prototypes", "koffein_neuro_motion_commerce_v13.html");
const manifestPath = path.join(root, "assets", "models", "koffein-product-models.v13.json");
const html = fs.readFileSync(htmlPath, "utf8");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const failures = [];

function check(condition, message) {
  if (!condition) failures.push(message);
}

check(html.includes("data-quick-add"), "Missing quick-save card action.");
check(html.includes("precio sintético de muestra") || html.includes("precio sintético"), "Menu prices are not clearly marked as generated demo values.");
check(html.includes("readLocalJSON") && html.includes("writeLocalJSON"), "Missing safe local-storage wrappers.");
check(html.includes("koffein.mx/shop/"), "Missing official store link.");
check(html.includes("Ver ficha oficial y opciones"), "Missing official product-page CTA.");
check(html.includes("KOFFEIN_ANALYTICS_CONSENT"), "Missing analytics consent gate.");
check(html.includes("product_impression"), "Missing product impression measurement.");
check(html.includes("prefers-reduced-motion"), "Missing reduced-motion handling.");
check(html.includes("product3dStage"), "Missing dormant GLB viewer stage.");
check(html.includes("koffein-product-3d-viewer.v13.js"), "Missing GLB viewer module reference.");
check(html.includes("aria-live=\"polite\""), "Missing polite live feedback.");
check(html.includes("Explorar tienda"), "Missing existing store continuation link.");
check(html.includes("No es un pedido") || html.includes("no procesa pagos"), "Missing honest shortlist boundary.");
check(manifest.schema_version === "1.0.0", "Unexpected product model manifest schema.");
check(manifest.policy?.only_approved_product_models === true, "Model approval policy is not explicit.");
const retailMapPath = path.join(root, "catalog", "koffein-online-store-mapping.v13.json");
const retailMap = JSON.parse(fs.readFileSync(retailMapPath, "utf8"));
check(Object.keys(retailMap.products || {}).length === 3, "Expected three official online coffee products.");
for (const [key, product] of Object.entries(retailMap.products || {})) {
  check(Boolean(product.sku && product.url), "Retail product is missing SKU or official URL: " + key);
  check(product.product_id === null, "Do not hardcode an unverified WooCommerce ID: " + key);
  check(Array.isArray(product.variation_ids) && product.variation_ids.length === 0, "Do not invent variation IDs: " + key);
}

const importMapMatch = html.match(/<script\s+type=["']importmap["'][^>]*>([\s\S]*?)<\/script>/i);
if (importMapMatch) {
  try {
    const map = JSON.parse(importMapMatch[1]);
    check(Boolean(map.imports?.three && map.imports?.["three/addons/"]), "Three.js import map is incomplete.");
  } catch {
    failures.push("Three.js import map is invalid JSON.");
  }
} else {
  failures.push("Missing Three.js import map.");
}

const scriptMatches = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
check(scriptMatches.length >= 5, "Expected inline scripts and the import map.");
for (let index = 0; index < scriptMatches.length; index += 1) {
  const attrs = scriptMatches[index][1];
  const code = scriptMatches[index][2];
  if (/\bsrc\s*=/.test(attrs) || /type=["']importmap["']/.test(attrs) || !code.trim()) continue;
  const isModule = /type=["']module["']/.test(attrs);
  const args = isModule ? ["--check", "--input-type=module", "-"] : ["--check", "-"];
  const result = spawnSync(process.execPath, args, { input: code, encoding: "utf8" });
  if (result.status !== 0) {
    failures.push("Inline script " + (index + 1) + " has a syntax error: " + (result.stderr || result.stdout || "unknown error"));
  }
}

for (const [productId, entry] of Object.entries(manifest.models || {})) {
  check(/^[a-z0-9_]+$/.test(productId), "Invalid product model key: " + productId);
  if (entry.src !== null) {
    const assetPath = path.resolve(root, "assets", "models", entry.src);
    check(assetPath.startsWith(path.resolve(root, "assets", "models") + path.sep), "Model path escapes assets/models: " + productId);
    check(fs.existsSync(assetPath), "Registered GLB does not exist: " + productId);
    check(entry.approval_required === true, "Model approval gate missing: " + productId);
  }
}

const viewerPath = path.join(root, "assets", "js", "koffein-product-3d-viewer.v13.js");
const viewer = fs.readFileSync(viewerPath, "utf8");
check(viewer.includes("if (requestToken !== loadToken) return false;"), "Viewer does not reject stale manifest requests.");
check(viewer.includes("if (controls.autoRotate)"), "Viewer does not gate its animation loop on auto-rotation.");
check(viewer.includes("controls.enableDamping = false;"), "Viewer is not configured for event-driven idle rendering.");

if (failures.length) {
  console.error("[koffein-v13] FAILED");
  failures.forEach(message => console.error(" - " + message));
  process.exitCode = 1;
} else {
  console.log("[koffein-v13] PASS — HTML hooks, model manifest and inline JavaScript syntax are valid.");
}
