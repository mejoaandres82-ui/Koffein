#!/usr/bin/env node
/**
 * Create a data-backed draft 3D scene JSON for one Koffein catalogue item.
 *
 * Usage:
 *   node tools/scene-spec/create-product-scene-draft.mjs --product-id americano
 *   node tools/scene-spec/create-product-scene-draft.mjs --product-id espresso_doble --archetype espresso_beverage --force
 *
 * This script creates a safe draft only. ChatGPT must research each view and
 * complete the pattern analysis before Blender final mode can be used.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const CATALOG_PATH = path.join(ROOT, "catalog/koffein_content_model_v7.json");
const TEMPLATE_PATH = path.join(ROOT, "catalog/3d-scenes/product-scene.template.json");
const ARCHETYPES_PATH = path.join(ROOT, "catalog/3d-scenes/product-archetypes.v1.json");
const OUTPUT_DIR = path.join(ROOT, "catalog/3d-scenes");

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--force") args.force = true;
    else if (token === "--dry-run") args.dryRun = true;
    else if (token.startsWith("--") && argv[i + 1] && !argv[i + 1].startsWith("--")) {
      args[token.slice(2)] = argv[++i];
    } else {
      throw new Error("Argumento desconocido o incompleto: " + token);
    }
  }
  if (!args["product-id"]) {
    throw new Error("Uso: node tools/scene-spec/create-product-scene-draft.mjs --product-id <id> [--archetype <id>] [--force] [--dry-run]");
  }
  return args;
}

function readJson(filePath) {
  if (!fs.existsSync(filePath)) throw new Error("No se encontró: " + filePath);
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function inferArchetype(item) {
  const category = String(item.category || "").toLowerCase();
  const ingredients = (item.ingredients || []).map((value) => String(value).toLowerCase());
  if (category === "infusiones") return "tea_or_infusion";
  if (category === "cacao") return "cacao_or_chocolate_beverage";
  if (ingredients.some((value) => value.includes("tónica") || value.includes("tonic") || value.includes("soda"))) return "carbonated_beverage";
  if (category === "barra" && ingredients.includes("espresso") && ingredients.includes("agua")) return "espresso_long_beverage";
  if (category === "barra" && ingredients.includes("leche")) return "espresso_milk_beverage";
  if (category === "barra" && ingredients.includes("espresso")) return "espresso_beverage";
  if (category === "frio" && (ingredients.some((value) => value.includes("tónica")))) return "carbonated_beverage";
  if (category === "frio") return "cold_beverage";
  if (category === "comida" || category === "alimentos") return "plated_food";
  return "other_unclassified";
}

function replaceTokens(value, product) {
  if (typeof value === "string") {
    return value
      .replaceAll("{PRODUCT_ID}", product.id)
      .replaceAll("{PRODUCT_NAME}", product.name)
      .replaceAll("{CATEGORY_ID}", product.category || "unknown");
  }
  if (Array.isArray(value)) return value.map((entry) => replaceTokens(entry, product));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, replaceTokens(entry, product)]));
  }
  return value;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const catalog = readJson(CATALOG_PATH);
  const template = readJson(TEMPLATE_PATH);
  const archetypeLibrary = readJson(ARCHETYPES_PATH);
  const item = (catalog.items || []).find((entry) => entry.id === args["product-id"]);
  if (!item) {
    throw new Error("El producto '" + args["product-id"] + "' no existe en catalog/koffein_content_model_v7.json. No se generó ningún archivo.");
  }

  const archetypeId = args.archetype || inferArchetype(item);
  const archetype = (archetypeLibrary.archetypes || []).find((entry) => entry.id === archetypeId);
  if (!archetype) throw new Error("Arquetipo desconocido: " + archetypeId);

  const draft = replaceTokens(template, item);
  draft.asset_id = "KOF-3D-" + item.id.toUpperCase();
  draft.product_id = item.id;
  draft.product_archetype = archetypeId;
  draft.archetype_status = "suggested_requires_human_review";
  draft.status = "awaiting_individual_reference_photos";
  draft.production_stage = "draft_created_research_required";
  draft.product = {
    id: item.id,
    name: item.name,
    category_id: item.category,
    source_group: "catalog/koffein_content_model_v7.json",
    menu_facts: {
      description: item.description || null,
      ingredients: item.ingredients || [],
      technical_notes: item.tech || null,
      story: item.story || null,
      catalogue_verification_status: item.verify === true ? "requires_confirmation" : "transcribed_not_live_verified",
      transcribed_price: item.price ?? null,
      price_status: item.price_status || "transcribed_not_live_verified",
      price_is_not_geometry_input: true
    }
  };
  draft.system_reference.archetype_id = archetypeId;
  draft.system_reference.archetype_status = "suggested_requires_human_review";
  draft.research_record.product_specific_questions = [
    "¿Qué detalles físicos están confirmados en las fotografías reales?",
    "¿Qué dimensiones pueden medirse directamente?",
    "¿Qué partes, capas y materiales existen realmente en este servicio?",
    "¿Qué proceso o movimiento está documentado y merece una simulación?"
  ];
  draft.research_record.physical_properties_to_confirm = archetype.required_evidence || [];
  draft.research_record.inspiration_sources = [];
  draft.research_record.note = "Draft generado a partir del catálogo. Completar investigación específica para cada vista antes de construir o aprobar el modelo.";
  draft.geometry.archetype_id = archetypeId;
  draft.geometry.status = "awaiting_per_view_research_and_reference_photos";
  draft.geometry.required_parts_by_archetype = archetype.geometry_parts || [];
  draft.geometry.model_method = archetype.model_method || "manual_product_specific_modeling";
  draft.geometry.special_constraints = archetype.special_constraints || [];
  draft.motion.product_specific_motion = [archetype.motion || "static_product_by_default"];
  draft.unresolved_fields = [
    "Arquetipo confirmado por revisión",
    "Fotografías reales aprobadas",
    "Dimensiones físicas o referencia de escala",
    "Geometría específica y materiales reales",
    "Investigación y composición de cada vista"
  ];
  draft.build_sequence = [
    "Revisar y confirmar el arquetipo sugerido: " + archetypeId,
    "Investigar patrones y referencias técnicas para cada view_id",
    "Adjuntar fotos originales y aprobar la referencia de identidad",
    "Completar geometría, medidas, materiales y parámetros físicos",
    "Validar el JSON contra product-scene.schema.json",
    "Construir con el adapter Blender correspondiente al arquetipo",
    "Renderizar hero y vistas de inspección desde la misma escena",
    "Componer una sola imagen lookbook de tres zonas",
    "Ejecutar QA visual y técnico",
    "Exportar, optimizar y probar GLB antes de publicación"
  ];

  const output = path.join(OUTPUT_DIR, item.id + ".scene.json");
  if (fs.existsSync(output) && !args.force) {
    throw new Error("Ya existe " + path.relative(ROOT, output) + ". No se sobrescribió. Usa --force solo si realmente quieres reemplazar el borrador.");
  }
  const serialized = JSON.stringify(draft, null, 2) + "\n";
  JSON.parse(serialized); // fail before writing if serialization is not valid JSON
  if (args.dryRun) {
    process.stdout.write(JSON.stringify({
      dry_run: true,
      product_id: item.id,
      product_name: item.name,
      suggested_archetype: archetypeId,
      output: path.relative(ROOT, output),
      view_research_slots: draft.view_research.length
    }, null, 2) + "\n");
    return;
  }
  fs.writeFileSync(output, serialized, "utf8");
  process.stdout.write(JSON.stringify({
    created: true,
    product_id: item.id,
    product_name: item.name,
    suggested_archetype: archetypeId,
    output: path.relative(ROOT, output),
    view_research_slots: draft.view_research.length,
    next_step: "ChatGPT must research and fill every view_research entry before Blender final mode."
  }, null, 2) + "\n");
}

try {
  main();
} catch (error) {
  console.error("[koffein-scene-draft] " + error.message);
  process.exitCode = 1;
}
