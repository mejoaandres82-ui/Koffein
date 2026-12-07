#!/usr/bin/env node
/**
 * Koffein Product Factory orchestrator. Runs only for an explicit product or a catalogue diff.
 * Searches openly licensed references, records provenance, creates one scene
 * draft per changed product, and explicitly preserves all unverified facts.
 *
 * No image files are downloaded. External references are not treated as
 * evidence of Koffein's actual serving. Vision analysis remains a separate,
 * optional adapter until a genuinely free and reliable runtime is configured.
 *
 * Usage:
 *   node tools/factory/run-product-factory.mjs --product-id espresso_doble
 *   node tools/factory/run-product-factory.mjs --changed-since <git-sha>
 *   node tools/factory/run-product-factory.mjs --product-id espresso_doble --plan-only
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CATALOG = path.join(ROOT, "catalog/koffein_content_model_v7.json");
const SEARCH = path.join(ROOT, "tools/reference-research/search-references.mjs");
const DRAFT = path.join(ROOT, "tools/scene-spec/create-product-scene-draft.mjs");
const RESEARCH_INIT = path.join(ROOT, "tools/research/init-research-package.mjs");
const RESEARCH_VALIDATE = path.join(ROOT, "tools/research/validate-research-packet.mjs");
const RESEARCH_ROOT = path.join(ROOT, "assets/product-intake/research");

function argsOf(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--plan-only") args.planOnly = true;
    else if (token.startsWith("--") && argv[i + 1] && !argv[i + 1].startsWith("--")) {
      args[token.slice(2)] = argv[++i];
    } else throw new Error("Argumento desconocido o incompleto: " + token);
  }
  if (!args["product-id"] && !args["changed-since"] && !args.all) {
    throw new Error("Indica --product-id <id>, --changed-since <sha> o --all.");
  }
  return args;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function runNode(file, argv) {
  const result = spawnSync(process.execPath, [file, ...argv], {
    cwd: ROOT, encoding: "utf8", timeout: 120000,
    env: { ...process.env, FORCE_COLOR: "0" }
  });
  if (result.error) throw result.error;
  return result;
}

function readPreviousCatalog(sha) {
  const result = spawnSync("git", ["show", sha + ":catalog/koffein_content_model_v7.json"], {
    cwd: ROOT, encoding: "utf8"
  });
  if (result.status !== 0) return null;
  try { return JSON.parse(result.stdout); } catch { return null; }
}

export function changedProductIds(previous, current) {
  const before = new Map((previous?.items || []).map((item) => [item.id, JSON.stringify(item)]));
  return (current.items || [])
    .filter((item) => before.get(item.id) !== JSON.stringify(item))
    .map((item) => item.id);
}

function selectProducts(args, catalog) {
  if (args["product-id"]) {
    const item = catalog.items.find((entry) => entry.id === args["product-id"]);
    if (!item) throw new Error("Producto no encontrado: " + args["product-id"]);
    return [item];
  }
  if (args["changed-since"]) {
    const previous = readPreviousCatalog(args["changed-since"]);
    if (!previous) return catalog.items;
    const changed = new Set(changedProductIds(previous, catalog));
    return catalog.items.filter((item) => changed.has(item.id));
  }
  return catalog.items;
}

export function buildReferenceQueries(item) {
  const id = String(item.id || "").toLowerCase();
  const category = String(item.category || "").toLowerCase();
  const plans = {
    espresso_doble: [
      "espresso demitasse cup ceramic coffee service",
      "double espresso shot crema in small ceramic cup side view"
    ],
    cold_brew: [
      "cold brew coffee glass beverage product photography",
      "iced black coffee glass condensation side view"
    ],
    cold_brew_tonic: [
      "coffee tonic layered espresso tonic glass beverage",
      "espresso tonic sparkling coffee drink glass product photography"
    ],
    matcha_puro: [
      "matcha usucha tea bowl whisk matcha preparation",
      "matcha green tea ceramic bowl overhead product photography"
    ],
    chai_casa: [
      "chai latte ceramic cup spiced milk tea",
      "masala chai tea cup steam product photography"
    ]
  };
  if (plans[id]) return plans[id];
  const family = {
    barra: ["specialty coffee drink served in ceramic cup", "coffee espresso milk beverage cup side view"],
    frio: ["cold coffee beverage glass condensation", "iced specialty coffee drink glass product photography"],
    infusiones: ["specialty tea infusion cup ceramic teapot", "matcha tea beverage bowl overhead photography"],
    cacao: ["hot chocolate cocoa ceramic cup close up", "chocolate beverage cup steam product photography"],
    sodas: ["sparkling mineral water drink glass condensation", "tonic soda beverage glass product photography"],
    extras: ["coffee espresso extra shot small cup", "coffee shop beverage add on product photography"]
  };
  return family[category] || [
    String(item.name || "specialty coffee product") + " coffee beverage product photography",
    "specialty coffee cafe serving vessel product reference"
  ];
}

function searchReferences(item, outputPath) {
  const queries = buildReferenceQueries(item);
  const results = [];
  const errors = [];

  // Run providers and query variants sequentially to respect public API limits.
  for (let index = 0; index < queries.length; index += 1) {
    const query = queries[index];
    const temporaryPath = outputPath + ".query-" + String(index + 1).padStart(2, "0") + ".tmp.json";
    const result = runNode(SEARCH, [
      "--query", query, "--provider", "both", "--limit", "8",
      "--role", "geometry_inspiration", "--out", temporaryPath
    ]);
    if (result.status !== 0 && result.status !== 2) {
      throw new Error("Falló la búsqueda para " + item.id + " (" + query + "): " + (result.stderr || result.stdout));
    }
    if (!fs.existsSync(temporaryPath)) throw new Error("No se generó el manifiesto de referencias para " + item.id);
    const partial = readJson(temporaryPath);
    fs.rmSync(temporaryPath, { force: true });
    results.push(...(partial.results || []));
    errors.push(...(partial.errors || []).map(error => ({ ...error, query })));
  }

  const unique = [...new Map(results.map(reference => [reference.id, reference])).values()];
  const manifest = {
    manifest_version: "1.0.0",
    query: queries.join(" | "),
    queries,
    retrieved_at: new Date().toISOString(),
    policy: "Metadata only. Verify license and attribution before commercial reuse. External references do not establish Koffein product identity.",
    errors,
    result_count: unique.length,
    results: unique
  };
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  return manifest;
}

function attachResearch(scenePath, product, manifests) {
  const scene = readJson(scenePath);
  const references = manifests.flatMap((manifest) => manifest.results || []);
  scene.research_record = scene.research_record || {};
  scene.research_record.inspiration_sources = references.map((ref) => ({
    reference_id: ref.id,
    provider: ref.provider,
    title: ref.title,
    creator: ref.creator,
    source_url: ref.source_url,
    image_url: ref.image_url,
    license: ref.license,
    license_url: ref.license_url,
    attribution: ref.attribution,
    assigned_role: ref.assigned_role,
    approval_status: "pending_review",
    evidence_class: "E2",
    use_limit: "Visual inspiration only; never evidence of the actual Koffein serving."
  }));
  scene.research_record.reference_search_status = references.length ? "metadata_found_pending_review" : "no_references_found";
  scene.research_record.vision_analysis_status = "not_run_no_free_remote_vision_runtime_configured";
  scene.research_record.external_references_are_not_product_identity = true;
  scene.research_record.scale_status = "unresolved_until_metric_anchor_or_direct_measurement";
  scene.research_record.research_queries = manifests.flatMap((manifest) => manifest.queries || [manifest.query]).filter(Boolean);
  for (const view of scene.view_research || []) {
    view.evidence_refs = references.map((ref) => ref.id);
    view.status = "provisional";
  }
  scene.unresolved_fields = [...new Set([
    ...(scene.unresolved_fields || []),
    "Análisis visual automatizado pendiente de un runtime de visión configurado",
    "Identidad de la presentación real de Koffein pendiente de fotografía aprobada",
    "Dimensiones absolutas pendientes de medición o ancla métrica"
  ])];
  scene.status = "awaiting_individual_reference_photos";
  scene.factory_status = "reference_discovery_completed_scene_draft_pending_vision";
  scene.production_stage = "reference_discovery_completed_scene_draft_pending_vision";
  fs.writeFileSync(scenePath, JSON.stringify(scene, null, 2) + "\n", "utf8");
  return { reference_count: references.length, scene_path: path.relative(ROOT, scenePath), product_id: product.id };
}

async function main() {
  const args = argsOf(process.argv.slice(2));
  const catalog = readJson(CATALOG);
  const products = selectProducts(args, catalog);
  if (!products.length) {
    console.log(JSON.stringify({ status: "no_catalogue_changes", processed: 0 }, null, 2));
    return;
  }
  const results = [];
  for (const product of products) {
    const folder = path.join(RESEARCH_ROOT, product.id);
    fs.mkdirSync(folder, { recursive: true });
    const manifestPath = path.join(folder, "reference-manifest.json");
    const scenePath = path.join(ROOT, "catalog/3d-scenes", product.id + ".scene.json");
    if (args.planOnly) {
      results.push({ product_id: product.id, name: product.name, queries: buildReferenceQueries(product), planned_outputs: [path.relative(ROOT, manifestPath), path.relative(ROOT, scenePath)] });
      continue;
    }
    const manifest = searchReferences(product, manifestPath);
    if (!fs.existsSync(scenePath)) {
      const draftResult = runNode(DRAFT, ["--product-id", product.id]);
      if (draftResult.status !== 0) throw new Error("Falló el borrador JSON para " + product.id + ": " + (draftResult.stderr || draftResult.stdout));
    }
    const attached = attachResearch(scenePath, product, [manifest]);
    const initResult = runNode(RESEARCH_INIT, ["--product-id", product.id]);
    if (initResult.status !== 0) throw new Error("No se pudo inicializar el expediente de investigación para " + product.id + ": " + (initResult.stderr || initResult.stdout));
    const validationResult = runNode(RESEARCH_VALIDATE, ["--product-id", product.id]);
    if (validationResult.status !== 0) throw new Error("El expediente de investigación no pasó validación estructural para " + product.id + ": " + (validationResult.stderr || validationResult.stdout));
    results.push({
      ...attached,
      research_package: "assets/product-intake/research/" + product.id,
      research_package_validation: "passed_structural_only",
      queries: manifest.queries || [manifest.query],
      providers_with_errors: (manifest.errors || []).map((entry) => entry.provider),
      image_downloads: 0,
      vision_analysis: "pending_runtime_configuration"
    });
  }
  console.log(JSON.stringify({
    factory_version: "0.1.0",
    status: args.planOnly ? "plan_only" : "reference_discovery_and_scene_drafts_complete",
    processed: results.length,
    vision_analysis_note: "No image descriptions are fabricated. Configure a free vision runtime before this stage can be automatic.",
    results
  }, null, 2));
}

if (
  !process.env.NODE_TEST_CONTEXT &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch((error) => {
    console.error("[koffein-product-factory] " + error.message);
    process.exitCode = 1;
  });
}
