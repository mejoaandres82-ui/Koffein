import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MENU_PATH = path.join(ROOT, "catalog/koffein-digital-menu.v15.json");
const SOURCE_PATH = path.join(ROOT, "catalog/kcx-menu-concept-source.v1.json");
const PLUGIN_MENU_PATH = path.join(ROOT, "wordpress-plugin/koffein-coffee-experience/assets/koffein-digital-menu.v15.json");
const PLUGIN_ASSETS = path.join(ROOT, "wordpress-plugin/koffein-coffee-experience/assets/menu-concepts");
const OUTPUT_MANIFEST = path.join(ROOT, "wordpress-plugin/koffein-coffee-experience/assets/kcx-menu-concept-assets.v1.json");

function readGitObject(root, commit, filePath) {
  if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error("El origen debe fijarse a un SHA inmutable de 40 caracteres.");
  if (filePath.startsWith("/") || filePath.split("/").includes("..")) throw new Error("Ruta de activo fuente no válida.");
  try {
    return execFileSync("git", ["show", commit + ":" + filePath], {
      cwd: root, encoding: null, maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"]
    });
  } catch {
    throw new Error("No se pudo leer el activo en el commit fijado: " + filePath);
  }
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function writeCanonicalMenu(menu, destination) {
  if (!menu || !Array.isArray(menu.products) || menu.products.length !== menu.product_count) {
    throw new Error("El menú fuente no cumple su propio conteo de productos.");
  }
  const outputPath = path.resolve(destination);
  mkdirSync(path.dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, JSON.stringify(menu, null, 2) + "\n", "utf8");
  return outputPath;
}

export function syncConceptMenuAssets(options = {}) {
  const root = path.resolve(options.root || ROOT);
  const menu = options.menu || JSON.parse(readFileSync(options.menuPath || MENU_PATH, "utf8"));
  const source = options.source || JSON.parse(readFileSync(options.sourcePath || SOURCE_PATH, "utf8"));
  const write = options.write !== false;
  const outputDir = path.resolve(options.outputDir || PLUGIN_ASSETS);
  const manifestPath = path.resolve(options.manifestPath || OUTPUT_MANIFEST);
  const pluginMenuPath = path.resolve(options.pluginMenuPath || PLUGIN_MENU_PATH);

  const commit = source.source_commit;
  if (!/^[a-f0-9]{40}$/.test(commit || "")) throw new Error("source_commit debe ser un SHA inmutable de 40 caracteres.");
  if (!Array.isArray(menu.products) || menu.products.length !== 62) {
    throw new Error("El catálogo V15 debe contener los 62 productos transcritos.");
  }
  if (source.expected_product_count !== menu.products.length) {
    throw new Error("El conteo esperado del origen 3D no coincide con el menú.");
  }
  if (source.policy?.approval_status !== "pending-koffein-review" ||
      source.policy?.use_as_concept_preview !== true ||
      source.policy?.not_verified_photography !== true) {
    throw new Error("La política debe conservar el estado conceptual y pendiente de revisión.");
  }

  const sourceManifestBytes = readGitObject(root, commit, source.source_manifest);
  const sourceManifest = JSON.parse(sourceManifestBytes.toString("utf8"));
  if (sourceManifest.catalogCount !== menu.products.length ||
      sourceManifest.generator !== "Koffein 3D Product Foundry / Blender procedural geometry") {
    throw new Error("El manifiesto upstream no corresponde al catálogo Foundry esperado.");
  }

  const assets = {};
  const copied = [];
  const missing = [];
  for (const product of menu.products) {
    const id = String(product.id || "");
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error("ID de producto inválido: " + id);
    const record = sourceManifest.assets && sourceManifest.assets[id];
    if (!record || record.status !== "ready" || record.kind !== "procedural-concept" ||
        record.approval !== "pending-koffein-review") {
      missing.push(id);
      continue;
    }

    const modelPath = String(record.model || "").replace(/^\//, "");
    const posterPath = String(record.poster || "").replace(/^\//, "");
    if (!modelPath.startsWith("models/") || !posterPath.startsWith("assets/products/")) {
      throw new Error("Las rutas fuente de " + id + " salen de los directorios permitidos.");
    }

    const modelBytes = readGitObject(root, commit, modelPath);
    const posterBytes = readGitObject(root, commit, posterPath);
    if (modelBytes.length < 12 || modelBytes.subarray(0, 4).toString("ascii") !== "glTF") {
      throw new Error("El GLB de " + id + " no tiene cabecera válida.");
    }
    if (posterBytes.length < 4 || posterBytes[0] !== 0xff || posterBytes[1] !== 0xd8 || posterBytes[2] !== 0xff) {
      throw new Error("El poster de " + id + " no es un JPEG válido.");
    }

    const modelName = id + ".glb";
    const posterName = id + ".jpg";
    const modelHash = sha256(modelBytes);
    const posterHash = sha256(posterBytes);
    assets[id] = {
      model: "models/" + modelName,
      poster: "posters/" + posterName,
      model_sha256: modelHash,
      poster_sha256: posterHash,
      source_commit: commit,
      source_manifest: source.source_manifest,
      generator: sourceManifest.generator,
      kind: "procedural-concept",
      status: "concept_preview",
      approved: false,
      approval_status: "pending-koffein-review",
      label: source.policy.public_label,
      alt: "Modelo tridimensional conceptual de " + product.name + ". Presentación y receta pendientes de validación."
    };
    copied.push({
      id,
      modelPath,
      posterPath,
      modelBytes: modelBytes.length,
      posterBytes: posterBytes.length,
      modelHash,
      posterHash,
      modelBytesData: modelBytes,
      posterBytesData: posterBytes
    });
  }

  if (missing.length) {
    throw new Error("Faltan modelos conceptuales en el manifiesto Foundry: " + missing.join(", "));
  }
  if (Object.keys(assets).length !== menu.products.length) {
    throw new Error("No se completó el mapeo 1:1 de productos a modelos 3D.");
  }

  const output = {
    schema_version: "1.0.0",
    menu_version: menu.menu_version,
    source_commit: commit,
    source_manifest: source.source_manifest,
    product_count: Object.keys(assets).length,
    policy: {
      kind: "procedural-concept",
      public_label: source.policy.public_label,
      approved: false,
      approval_status: "pending-koffein-review",
      description: "Assets 3D conceptuales generados automáticamente. No representan una fotografía verificada ni una réplica exacta de la receta, porción, cristalería o emplatado de Koffein.",
      do_not_use_as_verified_product_photography: true
    },
    assets
  };

  if (write) {
    writeCanonicalMenu(menu, pluginMenuPath);
    mkdirSync(path.join(outputDir, "models"), { recursive: true });
    mkdirSync(path.join(outputDir, "posters"), { recursive: true });
    for (const item of copied) {
      writeFileSync(path.join(outputDir, "models", item.id + ".glb"), item.modelBytesData);
      writeFileSync(path.join(outputDir, "posters", item.id + ".jpg"), item.posterBytesData);
    }
    writeFileSync(manifestPath, JSON.stringify(output, null, 2) + "\n", "utf8");
  }

  return {
    manifest: output,
    copied: copied.map(({ modelBytesData, posterBytesData, ...safe }) => safe)
  };
}

function main() {
  const checkOnly = process.argv.includes("--check");
  const result = syncConceptMenuAssets({ write: !checkOnly });
  const totalModelBytes = result.copied.reduce((sum, item) => sum + item.modelBytes, 0);
  const totalPosterBytes = result.copied.reduce((sum, item) => sum + item.posterBytes, 0);
  console.log("Productos con GLB conceptual: " + result.copied.length);
  console.log("GLB total: " + totalModelBytes + " bytes");
  console.log("Posters total: " + totalPosterBytes + " bytes");
  console.log(checkOnly ? "Validación sin escritura: PASS" : "Activos conceptuales y manifiesto sincronizados.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error("Sincronización de menú 3D falló:", error.message);
    process.exitCode = 1;
  }
}
