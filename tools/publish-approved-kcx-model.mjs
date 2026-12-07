import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateManifest } from "./validate-kcx-commerce-assets.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST_PATH = path.join(
  ROOT,
  "wordpress-plugin/koffein-coffee-experience/assets/kcx-product-models.v1.json"
);
const MODEL_DIR = path.join(
  ROOT,
  "wordpress-plugin/koffein-coffee-experience/assets/models"
);

function parseArgs(argv) {
  const values = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (item === "--approved") {
      values.approved = true;
      continue;
    }
    if (!item.startsWith("--")) continue;
    const key = item.slice(2);
    values[key] = argv[index + 1];
    index += 1;
  }
  return values;
}

function requireValue(args, key) {
  const value = String(args[key] || "").trim();
  if (!value) throw new Error(`Falta --${key}.`);
  return value;
}

function printHelp() {
  console.log(`Publica un GLB de comercio únicamente después de una revisión humana.

Uso:
  node tools/publish-approved-kcx-model.mjs \\
    --source <archivo.glb> \\
    --product-slug <slug-woocommerce> \\
    --alt "<descripción accesible>" \\
    --source-pipeline <photo2geometry|3d-foundry|blender-scene|external> \\
    --approved-by "<revisor>" \\
    --approved-at "2026-12-06T12:00:00.000Z" \\
    --approval-reference "<PR, acta o registro de QA>" \\
    --approved

La bandera --approved es obligatoria. El script no publica activos por inferencia.
`);
}

export function buildApprovedRecord(args, filename, sha256) {
  const slug = requireValue(args, "product-slug");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error("El slug debe usar minúsculas, números y guiones.");
  }

  const approvedAt = requireValue(args, "approved-at");
  if (Number.isNaN(Date.parse(approvedAt))) {
    throw new Error("--approved-at debe ser una fecha ISO válida.");
  }

  return {
    src: filename,
    status: "approved",
    approved: true,
    approval_required: false,
    alt: requireValue(args, "alt"),
    sha256,
    source_pipeline: requireValue(args, "source-pipeline"),
    approval_reference: requireValue(args, "approval-reference"),
    approved_by: requireValue(args, "approved-by"),
    approved_at: new Date(approvedAt).toISOString()
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) return printHelp();
  if (args.approved !== true) {
    throw new Error("Publicación detenida: debes revisar el modelo y confirmar --approved.");
  }

  const source = path.resolve(requireValue(args, "source"));
  if (!source.toLowerCase().endsWith(".glb") || !existsSync(source)) {
    throw new Error("--source debe apuntar a un archivo .glb existente.");
  }

  const bytes = readFileSync(source);
  if (bytes.length < 12 || bytes.subarray(0, 4).toString("ascii") !== "glTF") {
    throw new Error("El archivo de origen no contiene una cabecera GLB válida.");
  }

  const slug = requireValue(args, "product-slug");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error("El slug debe usar minúsculas, números y guiones.");
  }

  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const filename = `${slug}-${sha256.slice(0, 12)}.glb`;
  const record = buildApprovedRecord(args, filename, sha256);

  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  if (manifest.models[slug] && manifest.models[slug].approved === true) {
    throw new Error(`El producto ${slug} ya tiene un modelo aprobado. Retira/revisa el registro anterior antes de reemplazarlo.`);
  }

  mkdirSync(MODEL_DIR, { recursive: true });
  const destination = path.join(MODEL_DIR, filename);
  const createdFile = !existsSync(destination);
  if (createdFile) copyFileSync(source, destination);

  const nextManifest = {
    ...manifest,
    models: {
      ...manifest.models,
      [slug]: record
    }
  };
  const errors = validateManifest(nextManifest, { modelDir: MODEL_DIR });
  if (errors.length) {
    if (createdFile) rmSync(destination, { force: true });
    throw new Error(errors.join("\n"));
  }

  const temporaryPath = MANIFEST_PATH + ".tmp";
  writeFileSync(temporaryPath, JSON.stringify(nextManifest, null, 2) + "\n", "utf8");
  renameSync(temporaryPath, MANIFEST_PATH);

  console.log(`Modelo publicado para WooCommerce slug: ${slug}`);
  console.log(`Archivo: wordpress-plugin/koffein-coffee-experience/assets/models/${filename}`);
  console.log(`SHA-256: ${sha256}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error("No se publicó ningún modelo:", error.message);
    process.exitCode = 1;
  }
}
