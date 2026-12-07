#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { verifyApprovedHandoff } from "../research/apply-approved-handoff.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MANIFEST_PATH = path.join(ROOT, "assets/models/koffein-product-models.v13.json");
const GLB_VALIDATOR = path.join(ROOT, "tools/glb/validate-glb.mjs");

function fail(message) {
  throw new Error(message);
}

function isInside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

export function createApprovedViewerEntry({ productId, productName, approved, glbReady }) {
  if (typeof productId !== "string" || !/^[a-z0-9_]+$/.test(productId)) {
    fail("product_id inválido para el manifiesto V13.");
  }
  if (approved !== true) fail("No se puede registrar un modelo sin aprobación humana y gate de investigación.");
  if (glbReady !== true) fail("No se puede registrar un GLB que no haya pasado validación.");
  if (typeof productName !== "string" || !productName.trim()) fail("Falta el nombre confirmado del producto.");
  return {
    src: "../products/" + productId + "/exports/" + productId + ".glb",
    status: "approved_glb_ready",
    alt: "Modelo 3D aprobado de " + productName.trim() + " de Koffein",
    auto_rotate: false,
    approval_required: true
  };
}

export function mergeApprovedViewerEntry(manifest, productId, entry) {
  if (!manifest || typeof manifest !== "object" || !manifest.models || typeof manifest.models !== "object") {
    fail("El manifiesto de modelos V13 no tiene una sección models válida.");
  }
  if (!entry || entry.status !== "approved_glb_ready" || entry.approval_required !== true) {
    fail("La entrada no cumple el contrato de modelo aprobado.");
  }
  return {
    ...manifest,
    models: {
      ...manifest.models,
      [productId]: entry
    }
  };
}

export function registerApprovedModel(root, productId) {
  if (typeof productId !== "string" || !/^[a-z0-9_]+$/.test(productId)) {
    fail("product_id inválido.");
  }

  // This checks the complete human approval gate and the SHA-256-bound handoff.
  const verified = verifyApprovedHandoff(root, productId);
  const report = verified.docs["research-report"];
  const approval = verified.docs.approval;
  const quality = verified.docs["quality-report"];

  if (approval.status !== "approved" || quality.status !== "approved") {
    fail("El paquete aún no tiene aprobación humana y QA independiente aprobados.");
  }
  const productName = report.product_name || verified.docs["production-instructions"].product_name || productId;

  const productsRoot = path.join(root, "assets/products");
  const glbPath = path.join(productsRoot, productId, "exports", productId + ".glb");
  if (!isInside(productsRoot, glbPath) || !fs.existsSync(glbPath) || !fs.statSync(glbPath).isFile()) {
    fail("No existe el GLB final esperado: assets/products/" + productId + "/exports/" + productId + ".glb");
  }
  if (fs.statSync(glbPath).size === 0) fail("El GLB final está vacío.");

  const qaDir = path.join(productsRoot, productId, "qa");
  fs.mkdirSync(qaDir, { recursive: true });
  const reportPath = path.join(qaDir, productId + "__v13-viewer-glb-validation.json");
  const validation = spawnSync(process.execPath, [GLB_VALIDATOR, glbPath, reportPath], {
    cwd: root,
    encoding: "utf8",
    timeout: 120000
  });
  if (validation.error) fail("No se pudo ejecutar Khronos glTF Validator: " + validation.error.message);
  if (validation.status !== 0) fail("El GLB no pasó Khronos validation. " + (validation.stderr || validation.stdout || ""));

  const relativeToModels = path.posix.join("..", "products", productId, "exports", productId + ".glb");
  const entry = createApprovedViewerEntry({
    productId,
    productName,
    approved: true,
    glbReady: fs.existsSync(glbPath) && fs.statSync(glbPath).size > 0
  });
  if (entry.src !== relativeToModels) fail("La ruta calculada del modelo no coincide con el contrato del visor.");

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
  const nextManifest = mergeApprovedViewerEntry(manifest, productId, entry);
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(nextManifest, null, 2) + "\n", "utf8");

  return {
    status: "approved_glb_registered_in_v13_viewer",
    product_id: productId,
    sku_or_woocommerce_mapping_unchanged: true,
    model_path: "assets/products/" + productId + "/exports/" + productId + ".glb",
    validation_report: path.relative(root, reportPath),
    manifest_path: path.relative(root, MANIFEST_PATH)
  };
}

function main(argv) {
  const index = argv.indexOf("--product-id");
  const productId = index >= 0 ? argv[index + 1] : null;
  if (!productId || argv.length !== 2 || index !== 0) {
    fail("Uso: node tools/glb/sync-approved-to-v13-viewer.mjs --product-id <id>");
  }
  const result = registerApprovedModel(ROOT, productId);
  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error("[koffein-v13-viewer-sync] " + error.message);
    process.exitCode = 1;
  }
}
