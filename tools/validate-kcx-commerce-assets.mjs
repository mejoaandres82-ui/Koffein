import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_MANIFEST = path.join(
  ROOT,
  "wordpress-plugin/koffein-coffee-experience/assets/kcx-product-models.v1.json"
);
const DEFAULT_MODEL_DIR = path.join(
  ROOT,
  "wordpress-plugin/koffein-coffee-experience/assets/models"
);

export function validateManifest(manifest, options = {}) {
  const modelDir = options.modelDir || DEFAULT_MODEL_DIR;
  const verifyFiles = options.verifyFiles !== false;
  const errors = [];

  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    return ["El manifiesto debe ser un objeto JSON."];
  }
  if (manifest.schema_version !== "1.0.0") {
    errors.push("schema_version debe ser 1.0.0.");
  }
  if (!manifest.policy || manifest.policy.only_approved_product_models !== true) {
    errors.push("La política debe exigir modelos aprobados.");
  }
  if (!manifest.policy || manifest.policy.viewer_is_user_initiated !== true) {
    errors.push("El visor 3D debe iniciarse por acción del usuario.");
  }
  if (!manifest.models || typeof manifest.models !== "object" || Array.isArray(manifest.models)) {
    errors.push("models debe ser un objeto indexado por slug de producto.");
    return errors;
  }

  for (const [slug, record] of Object.entries(manifest.models)) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      errors.push(`Slug no válido: ${slug}`);
      continue;
    }
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      errors.push(`El registro de ${slug} debe ser un objeto.`);
      continue;
    }

    if (record.approved !== true || record.status !== "approved") {
      if (record.src) errors.push(`El registro no aprobado ${slug} no puede publicar src.`);
      if (record.status === "approved") errors.push(`El registro ${slug} no puede decir approved sin approved=true.`);
      continue;
    }

    if (typeof record.src !== "string" || record.src !== path.basename(record.src) || !record.src.endsWith(".glb")) {
      errors.push(`El src aprobado de ${slug} debe ser un nombre de archivo .glb local, sin rutas.`);
      continue;
    }
    if (typeof record.alt !== "string" || record.alt.trim().length < 8) {
      errors.push(`El modelo aprobado ${slug} necesita un alt descriptivo.`);
    }
    if (typeof record.approved_by !== "string" || !record.approved_by.trim()) {
      errors.push(`Falta approved_by para ${slug}.`);
    }
    if (typeof record.approved_at !== "string" || Number.isNaN(Date.parse(record.approved_at))) {
      errors.push(`Falta una fecha ISO válida approved_at para ${slug}.`);
    }
    if (typeof record.source_pipeline !== "string" || !record.source_pipeline.trim()) {
      errors.push(`Falta source_pipeline para ${slug}.`);
    }
    if (typeof record.approval_reference !== "string" || !record.approval_reference.trim()) {
      errors.push(`Falta approval_reference para ${slug}.`);
    }
    if (typeof record.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(record.sha256)) {
      errors.push(`Falta SHA-256 válido para ${slug}.`);
    }

    if (verifyFiles) {
      const filePath = path.join(modelDir, record.src);
      if (!existsSync(filePath)) {
        errors.push(`No existe el archivo GLB aprobado de ${slug}: ${record.src}`);
        continue;
      }
      const bytes = readFileSync(filePath);
      if (bytes.length < 12 || bytes.subarray(0, 4).toString("ascii") !== "glTF") {
        errors.push(`El archivo de ${slug} no tiene cabecera GLB válida.`);
        continue;
      }
      const actualHash = createHash("sha256").update(bytes).digest("hex");
      if (actualHash !== record.sha256) {
        errors.push(`El SHA-256 del archivo de ${slug} no coincide con el manifiesto.`);
      }
    }
  }

  return errors;
}

function main() {
  const manifest = JSON.parse(readFileSync(DEFAULT_MANIFEST, "utf8"));
  const errors = validateManifest(manifest);
  if (errors.length) {
    console.error("Validación de activos comerciales 3D: FAIL");
    errors.forEach((error) => console.error("- " + error));
    process.exitCode = 1;
    return;
  }
  console.log("Validación de activos comerciales 3D: PASS");
  console.log(`Modelos aprobados publicados: ${Object.values(manifest.models).filter((item) => item.approved === true).length}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
