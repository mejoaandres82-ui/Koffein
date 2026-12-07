import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FACTORY = path.join(ROOT, "photo2geometry/factory");
const CATALOG_PATH = path.join(FACTORY, "catalog/utensils.v1.json");
const FACTORY_MANIFEST_PATH = path.join(FACTORY, "library/generated/factory_manifest.json");
const RENDER_MANIFEST_PATH = path.join(FACTORY, "library/generated/blender_render_manifest.json");
const MAP_PATH = path.join(ROOT, "catalog/kcx-menu-serviceware-map.v1.json");
const OUTPUT_ROOT = path.join(ROOT, "wordpress-plugin/koffein-coffee-experience/assets/serviceware");
const OUTPUT_MANIFEST = path.join(ROOT, "wordpress-plugin/koffein-coffee-experience/assets/kcx-serviceware-assets.v1.json");
const OUTPUT_MAP = path.join(ROOT, "wordpress-plugin/koffein-coffee-experience/assets/kcx-menu-serviceware-map.v1.json");

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function safeId(id) {
  return /^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(String(id || ""));
}

export function syncServicewareAssets(options = {}) {
  const root = path.resolve(options.root || ROOT);
  const catalog = options.catalog || readJson(path.join(root, "photo2geometry/factory/catalog/utensils.v1.json"));
  const factoryManifest = options.factoryManifest || readJson(path.join(root, "photo2geometry/factory/library/generated/factory_manifest.json"));
  const renderManifest = options.renderManifest || readJson(path.join(root, "photo2geometry/factory/library/generated/blender_render_manifest.json"));
  const mapping = options.mapping || readJson(path.join(root, "catalog/kcx-menu-serviceware-map.v1.json"));
  const write = options.write !== false;
  const generatedRoot = path.resolve(options.generatedRoot || path.join(root, "photo2geometry/factory/library/generated"));
  const outputRoot = path.resolve(options.outputRoot || OUTPUT_ROOT);
  const manifestPath = path.resolve(options.manifestPath || OUTPUT_MANIFEST);
  const mapPath = path.resolve(options.mapPath || OUTPUT_MAP);

  if (!Array.isArray(catalog.products) || catalog.products.length < 20) {
    throw new Error("El catálogo de utensilios debe contener al menos 20 SKUs.");
  }
  if (!Array.isArray(factoryManifest.products) || factoryManifest.products.length !== catalog.products.length) {
    throw new Error("El manifiesto geométrico no coincide con los SKUs del catálogo.");
  }
  if (!Array.isArray(renderManifest.rendered_products) || renderManifest.rendered_products.length !== catalog.products.length) {
    throw new Error("No se ha completado el render Cycles de todos los utensilios.");
  }
  if (!Array.isArray(mapping.assignments) || mapping.assignments.length !== 62) {
    throw new Error("El mapa de servicio debe cubrir los 62 productos del menú.");
  }

  const catalogById = new Map(catalog.products.map((item) => [item.product_id, item]));
  const buildById = new Map(factoryManifest.products.map((item) => [item.product_id, item]));
  const renderById = new Map(renderManifest.rendered_products.map((item) => [item.product_id, item]));
  const references = new Set(mapping.assignments.flatMap((assignment) => assignment.serviceware_ids || []));
  for (const id of references) {
    if (!catalogById.has(id)) throw new Error("El mapa utiliza un utensilio inexistente: " + id);
  }

  const assets = {};
  const copied = [];
  for (const [id, spec] of catalogById) {
    if (!safeId(id)) throw new Error("ID de utensilio inválido: " + id);
    const build = buildById.get(id);
    const render = renderById.get(id);
    if (!build || !render || build.commercial_ready === true) {
      throw new Error("Falta generación o el activo ya viene etiquetado como aprobado: " + id);
    }

    const folder = path.join(generatedRoot, id);
    const modelName = String(build.glb || (id + ".glb"));
    const renderName = String(render.render || (id + "_studio.png"));
    if (path.basename(modelName) !== modelName || path.basename(renderName) !== renderName) {
      throw new Error("Nombre de activo no permitido: " + id);
    }
    const modelBytes = readFileSync(path.join(folder, modelName));
    const renderBytes = readFileSync(path.join(folder, renderName));
    if (modelBytes.length < 12 || modelBytes.subarray(0, 4).toString("ascii") !== "glTF") {
      throw new Error("GLB inválido: " + id);
    }
    if (renderBytes.length < 8 || renderBytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
      throw new Error("Render PNG inválido: " + id);
    }

    const modelHash = sha256(modelBytes);
    const renderHash = sha256(renderBytes);
    assets[id] = {
      model: "models/" + id + ".glb",
      render: "renders/" + id + ".png",
      source: {
        factory_catalog: "photo2geometry/factory/catalog/utensils.v1.json",
        generated_glb: "photo2geometry/factory/library/generated/" + id + "/" + modelName,
        blender_scene: "photo2geometry/factory/library/generated/" + id + "/" + String(render.blend || (id + ".blend")),
        cycles_preview: "photo2geometry/factory/library/generated/" + id + "/" + renderName
      },
      dimensions_mm: spec.dimensions_mm,
      family: spec.family,
      shape: spec.shape,
      material: spec.material,
      quality_stage: build.quality_stage || "prototype",
      status: "prototype_generated",
      approved: false,
      approval_status: "pending_visual_ergonomic_material_review",
      commercial_ready: false,
      model_sha256: modelHash,
      render_sha256: renderHash,
      alt: "Prototipo 3D de " + id.replace(/_/g, " ") + ". Requiere revisión visual y ergonómica."
    };
    copied.push({ id, modelBytes, renderBytes, modelHash, renderHash });
  }

  const output = {
    schema_version: "1.0.0",
    factory_version: factoryManifest.factory_version || "unknown",
    product_count: copied.length,
    source_policy: "Generated geometry prototypes; dimensions and materials are design proposals, not measured serving-ware facts.",
    approval_policy: {
      approved: false,
      require_visual_review: true,
      require_ergonomic_review: true,
      require_material_qa: true,
      public_label: "PROTOTIPO 3D · VAJILLA PROPUESTA"
    },
    assets
  };

  if (write) {
    mkdirSync(path.join(outputRoot, "models"), { recursive: true });
    mkdirSync(path.join(outputRoot, "renders"), { recursive: true });
    for (const item of copied) {
      writeFileSync(path.join(outputRoot, "models", item.id + ".glb"), item.modelBytes);
      writeFileSync(path.join(outputRoot, "renders", item.id + ".png"), item.renderBytes);
    }
    writeFileSync(manifestPath, JSON.stringify(output, null, 2) + "\n", "utf8");
    writeFileSync(mapPath, JSON.stringify(mapping, null, 2) + "\n", "utf8");
  }

  return {
    manifest: output,
    copied: copied.map(({ id, modelBytes, renderBytes, modelHash, renderHash }) => ({
      id, modelBytes: modelBytes.length, renderBytes: renderBytes.length, modelHash, renderHash
    }))
  };
}

function main() {
  const checkOnly = process.argv.includes("--check");
  const result = syncServicewareAssets({ write: !checkOnly });
  const totalModelBytes = result.copied.reduce((sum, item) => sum + item.modelBytes, 0);
  const totalRenderBytes = result.copied.reduce((sum, item) => sum + item.renderBytes, 0);
  console.log("Utensilios sincronizados: " + result.copied.length);
  console.log("GLB: " + totalModelBytes + " bytes · Cycles PNG: " + totalRenderBytes + " bytes");
  console.log(checkOnly ? "Validación sin escritura: PASS" : "Biblioteca de servicio sincronizada con el menú.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error("Sincronización de utensilios falló:", error.message);
    process.exitCode = 1;
  }
}
