import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync
} from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateManifest } from "./validate-kcx-commerce-assets.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APPROVALS_PATH = path.join(ROOT, "catalog/kcx-product-asset-approvals.v1.json");
const OUTPUT_DIR = path.join(ROOT, "wordpress-plugin/koffein-coffee-experience/assets/models");
const OUTPUT_MANIFEST = path.join(ROOT, "wordpress-plugin/koffein-coffee-experience/assets/kcx-product-models.v1.json");

function requiredString(value, label) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${label} es obligatorio.`);
  }
  return value.trim();
}

function isInside(candidate, parent) {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function safeSourcePath(root, sourcePath, allowedRoots) {
  const normalized = requiredString(sourcePath, "source_path").replace(/\\/g, "/");
  if (normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized)) {
    throw new Error("source_path debe ser relativo al repositorio.");
  }
  const segments = normalized.split("/");
  if (segments.includes("..") || segments.includes(".") || normalized.includes("\0")) {
    throw new Error("source_path no puede contener segmentos de traversal.");
  }
  if (!normalized.toLowerCase().endsWith(".glb")) {
    throw new Error("source_path debe señalar un archivo .glb.");
  }
  if (!allowedRoots.some((prefix) => normalized.startsWith(prefix))) {
    throw new Error("source_path debe estar dentro de un directorio de producción autorizado.");
  }

  const absolute = path.resolve(root, normalized);
  const relative = path.relative(root, absolute);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("source_path se sale de la raíz del repositorio.");
  }
  return { absolute, normalized };
}

function safeSourceRef(value) {
  if (value == null || value === "") return null;
  const ref = requiredString(value, "source_ref");
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(ref) ||
      ref.includes("..") || ref.includes("@{") || ref.endsWith("/") ||
      ref.startsWith("-")) {
    throw new Error("source_ref no es un nombre de rama válido.");
  }
  return ref;
}

function readSourceBytes(root, sourcePath, allowedRoots, sourceRef) {
  const resolved = safeSourcePath(root, sourcePath, allowedRoots);
  if (sourceRef) {
    const gitObject = `refs/remotes/origin/${sourceRef}:${resolved.normalized}`;
    try {
      return execFileSync("git", ["show", gitObject], {
        cwd: root,
        encoding: null,
        maxBuffer: 512 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"]
      });
    } catch (error) {
      throw new Error(`No se pudo leer ${resolved.normalized} desde origin/${sourceRef}. Comprueba que la rama y el GLB existan en GitHub.`);
    }
  }

  if (!existsSync(resolved.absolute)) {
    throw new Error(`No existe el GLB fuente en la rama actual: ${resolved.normalized}`);
  }
  const realSource = realpathSync(resolved.absolute);
  if (!isInside(realSource, realpathSync(root))) {
    throw new Error("El GLB fuente se sale de la raíz del repositorio.");
  }
  return readFileSync(realSource);
}

export function syncApprovedModels(approvals, options = {}) {
  const root = path.resolve(options.root || ROOT);
  const outputDir = path.resolve(options.outputDir || OUTPUT_DIR);
  const manifestPath = path.resolve(options.manifestPath || OUTPUT_MANIFEST);
  const write = options.write !== false;

  if (!approvals || typeof approvals !== "object" || Array.isArray(approvals)) {
    throw new Error("El registro de aprobaciones debe ser un objeto JSON.");
  }
  if (approvals.schema_version !== "1.0.0") {
    throw new Error("schema_version debe ser 1.0.0.");
  }
  if (approvals.policy?.human_review_required !== true ||
      approvals.policy?.only_approved_assets_publish !== true) {
    throw new Error("La política exige revisión humana y publicación exclusiva de activos aprobados.");
  }

  const allowedRoots = approvals.policy.allowed_source_roots;
  if (!Array.isArray(allowedRoots) || !allowedRoots.length ||
      allowedRoots.some((prefix) => typeof prefix !== "string" ||
        !/^[a-z0-9_/-]+\/$/i.test(prefix) || prefix.split("/").includes(".."))) {
    throw new Error("allowed_source_roots debe contener prefijos relativos seguros.");
  }
  if (!Array.isArray(approvals.assets)) {
    throw new Error("assets debe ser un arreglo.");
  }

  const models = {};
  const approved = [];
  const seenSlugs = new Set();

  for (const [index, asset] of approvals.assets.entries()) {
    if (!asset || typeof asset !== "object" || Array.isArray(asset)) {
      throw new Error(`assets[${index}] debe ser un objeto.`);
    }
    // Draft/unapproved assets remain invisible to the storefront.
    if (asset.approved !== true) continue;

    const slug = requiredString(asset.product_slug, `assets[${index}].product_slug`);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new Error(`Slug de producto no válido: ${slug}`);
    }
    if (seenSlugs.has(slug)) {
      throw new Error(`Hay más de un modelo aprobado para el producto ${slug}.`);
    }
    seenSlugs.add(slug);

    const sourceRef = safeSourceRef(asset.source_ref);
    const sourcePath = safeSourcePath(root, asset.source_path, allowedRoots).normalized;
    const bytes = readSourceBytes(root, sourcePath, allowedRoots, sourceRef);
    if (bytes.length < 12 || bytes.subarray(0, 4).toString("ascii") !== "glTF") {
      throw new Error(`El archivo fuente de ${slug} no tiene cabecera GLB válida.`);
    }

    const approvedAt = requiredString(asset.approved_at, `assets[${index}].approved_at`);
    if (Number.isNaN(Date.parse(approvedAt))) {
      throw new Error(`approved_at de ${slug} debe ser una fecha ISO válida.`);
    }

    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const filename = `${slug}-${sha256.slice(0, 12)}.glb`;
    models[slug] = {
      src: filename,
      status: "approved",
      approved: true,
      approval_required: false,
      alt: requiredString(asset.alt, `assets[${index}].alt`),
      sha256,
      source_pipeline: requiredString(asset.source_pipeline, `assets[${index}].source_pipeline`),
      approval_reference: requiredString(asset.approval_reference, `assets[${index}].approval_reference`),
      approved_by: requiredString(asset.approved_by, `assets[${index}].approved_by`),
      approved_at: new Date(approvedAt).toISOString(),
      ...(sourceRef ? { source_ref: sourceRef } : {})
    };
    approved.push({ slug, source: sourcePath, sourceRef, filename, sha256, bytes: bytes.length });
  }

  const manifest = {
    schema_version: "1.0.0",
    project: "Koffein",
    policy: {
      only_approved_product_models: true,
      viewer_is_user_initiated: true,
      generated_or_placeholder_meshes_must_not_be_presented_as_exact_products: true,
      source_of_truth: "Approved GLB assets declared in catalog/kcx-product-asset-approvals.v1.json"
    },
    models
  };

  const contractErrors = validateManifest(manifest, { modelDir: outputDir, verifyFiles: false });
  if (contractErrors.length) throw new Error(contractErrors.join("\n"));

  if (write) {
    mkdirSync(outputDir, { recursive: true });
    for (const asset of approved) {
      const bytes = readSourceBytes(root, asset.source, allowedRoots, asset.sourceRef);
      const currentHash = createHash("sha256").update(bytes).digest("hex");
      if (currentHash !== asset.sha256) {
        throw new Error(`El origen de ${asset.slug} cambió durante la sincronización.`);
      }
      copyFileSync(
        asset.sourceRef ? writeSourceToTemporaryFile(bytes, outputDir, asset.filename) : path.resolve(root, asset.source),
        path.join(outputDir, asset.filename)
      );
    }

    const fileErrors = validateManifest(manifest, { modelDir: outputDir, verifyFiles: true });
    if (fileErrors.length) throw new Error(fileErrors.join("\n"));
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  }

  return { manifest, approved, errors: [] };
}

function writeSourceToTemporaryFile(bytes, outputDir, filename) {
  const temp = path.join(outputDir, `.${filename}.source.tmp`);
  writeFileSync(temp, bytes);
  return temp;
}

function main() {
  const approvals = JSON.parse(readFileSync(APPROVALS_PATH, "utf8"));
  const checkOnly = process.argv.includes("--check");
  const result = syncApprovedModels(approvals, { write: !checkOnly });
  console.log(`Activos 3D aprobados: ${result.approved.length}`);
  result.approved.forEach((asset) => {
    console.log(`- ${asset.slug}: ${asset.sourceRef ? `origin/${asset.sourceRef}:` : ""}${asset.source} -> ${asset.filename} [${asset.sha256}]`);
  });
  if (checkOnly) console.log("Validación sin escritura: PASS");
  else console.log("Registro público 3D actualizado.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error("Sincronización de modelos aprobados falló:", error.message);
    process.exitCode = 1;
  }
}
