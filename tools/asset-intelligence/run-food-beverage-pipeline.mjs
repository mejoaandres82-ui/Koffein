#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildRequirements } from "./build-requirements-matrix.mjs";
import { validateReplicaMap } from "./validate-replica-source-map.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FILES = {
  catalog: "catalog/koffein_content_model_v7.json",
  registry: "catalog/product_3d_asset_registry.json",
  assetLibrary: "catalog/food-beverage-asset-library.v1.json",
  sourceRegistry: "catalog/food-beverage-source-registry.v1.json",
  sourceMap: "catalog/replica-source-map.v1.json",
  layerStack: "catalog/realism-layer-stack.v1.json",
  requirements: "catalog/food-beverage-requirements.v1.json",
  pipeline: "catalog/food-beverage-pipeline-manifest.v1.json",
  mintAcquisition: "assets/3d-library/external/mint-cc0/acquisition-manifest.v1.json",
  polyhavenAcquisition: "assets/3d-library/external/polyhaven/acquisition-manifest.v1.json",
  previewIndex: "assets/3d-library/review-previews/review-preview-index.v1.json"
};

function readJson(relative, optional = false) {
  const absolute = path.join(ROOT, relative);
  if (!fs.existsSync(absolute)) {
    if (optional) return null;
    throw new Error("Required pipeline input is missing: " + relative);
  }
  return JSON.parse(fs.readFileSync(absolute, "utf8"));
}

function writeJson(relative, value) {
  const absolute = path.join(ROOT, relative);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, JSON.stringify(value, null, 2) + "\n", "utf8");
}

function repoPath(relative) {
  const normalized = String(relative || "").replace(/\\/g, "/");
  const absolute = path.resolve(ROOT, normalized);
  const rel = path.relative(ROOT, absolute);
  if (!normalized || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("Unsafe repository path: " + relative);
  }
  return absolute;
}

function sha256File(absolute) {
  return createHash("sha256").update(fs.readFileSync(absolute)).digest("hex");
}

export function classifyAssetAvailability(fileExists, hashMatches = true) {
  if (!fileExists) return "awaiting_acquisition";
  if (!hashMatches) return "integrity_mismatch";
  return "acquired_hash_verified_pending_visual_review";
}

export function classifyProductMapping(mapping, resolvedSources = []) {
  const baseStatus = String(mapping.published_product_base_status || "");
  const noExactBase = baseStatus.includes("no_exact");
  const hasAvailableSource = resolvedSources.some((item) => item.preview_eligible === true);
  return {
    status: noExactBase
      ? (hasAvailableSource ? "candidate_reference_only_no_exact_product_base" : "blocked_no_exact_product_base")
      : (hasAvailableSource ? "candidate_review_required" : "awaiting_published_base"),
    storefront_eligible: false,
    product_identity_confirmed: false,
    requires_owner_visual_approval: true
  };
}

function normalizeReference(reference) {
  if (typeof reference === "string") return { source_id: reference, mapping_semantics: "reference_only" };
  if (!reference || typeof reference !== "object") return null;
  const sourceId = reference.source_id || reference.candidate_id || reference.source;
  if (typeof sourceId !== "string" || !sourceId.includes("/")) return null;
  return { ...reference, source_id: sourceId };
}

function collectUsages(sourceMap) {
  const usages = new Map();
  const add = (raw, ownerType, ownerId) => {
    const ref = normalizeReference(raw);
    if (!ref) return;
    const list = usages.get(ref.source_id) || [];
    list.push({
      owner_type: ownerType,
      owner_id: ownerId,
      mapping_semantics: ref.mapping_semantics || "reference_only",
      reason: ref.reason || null
    });
    usages.set(ref.source_id, list);
  };
  for (const item of sourceMap.product_mappings || []) {
    for (const ref of item.published_component_or_reference_candidates || []) add(ref, "product", item.product_id);
  }
  for (const item of sourceMap.retail_mappings || []) {
    for (const ref of item.source_candidates || []) add(ref, "retail", item.product_id);
  }
  for (const item of sourceMap.unstructured_menu_intake || []) {
    for (const ref of item.candidates || []) add(ref, "unstructured_menu_intake", item.group);
    for (const ref of item.published_component_or_reference_candidates || []) add(ref, "unstructured_menu_intake", item.group);
  }
  for (const item of sourceMap.targets || []) {
    for (const ref of item.candidates || []) add(ref, "source_map_target", item.target);
  }
  return usages;
}

function inspectLocalAsset(relativePath, expectedHash) {
  if (!relativePath) return { file_exists: false, sha256: null, hash_matches: false };
  const absolute = repoPath(relativePath);
  if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) {
    return { file_exists: false, sha256: null, hash_matches: false };
  }
  const actual = sha256File(absolute);
  return { file_exists: true, sha256: actual, hash_matches: !expectedHash || actual === expectedHash };
}

function buildCandidateSources({ assetLibrary, sourceRegistry, mintAcquisition, polyAcquisition, usages }) {
  const candidates = [];
  const mintSource = (sourceRegistry.sources || []).find((item) => item.id === "mint-free-3d-models") || {};
  const mintAcquired = new Map((mintAcquisition?.assets || []).map((item) => [item.slug, item]));
  for (const candidate of assetLibrary.external_candidates || []) {
    const acquired = mintAcquired.get(candidate.slug);
    const sourcePath = acquired?.path || ("assets/3d-library/external/mint-cc0/" + candidate.slug + ".glb");
    const expectedHash = acquired?.sha256 || null;
    const integrity = inspectLocalAsset(sourcePath, expectedHash);
    const status = classifyAssetAvailability(integrity.file_exists, integrity.hash_matches);
    if (status === "integrity_mismatch") throw new Error("Mint source SHA-256 mismatch: " + candidate.slug);
    candidates.push({
      source_id: "mint/" + candidate.slug,
      source_type: "mint_glb",
      candidate_id: candidate.id,
      slug: candidate.slug,
      name: candidate.slug.replace(/-/g, " "),
      role: candidate.role,
      mapping_semantics: candidate.mapping_semantics || null,
      candidate_group: candidate.candidate_group || null,
      source_repository: mintSource.repository || "mintdotgg/free-3d-models",
      source_commit: mintSource.pinned_commit || null,
      source_page: acquired?.source_page || null,
      license: acquired?.license || mintSource.license || "CC0-1.0",
      license_verified: acquired?.license_verified_from_pinned_file === true,
      source_path: sourcePath,
      expected_sha256: expectedHash,
      actual_sha256: integrity.sha256,
      file_exists: integrity.file_exists,
      hash_matches: integrity.hash_matches,
      status,
      preview_eligible: integrity.file_exists && integrity.hash_matches,
      storefront_approved: false,
      used_by: usages.get("mint/" + candidate.slug) || []
    });
  }

  const polySource = (sourceRegistry.sources || []).find((item) => item.id === "polyhaven-cc0-models") || {};
  const polyAcquired = new Map((polyAcquisition?.assets || []).map((item) => [item.asset_id, item]));
  for (const selected of polySource.selected_assets || []) {
    const assetId = selected.asset_id;
    const acquired = polyAcquired.get(assetId);
    const sourcePath = acquired?.main_file || ("assets/3d-library/external/polyhaven/" + assetId + "/");
    const expectedHash = acquired?.main_integrity?.sha256 || null;
    let integrity = { file_exists: false, sha256: null, hash_matches: false };
    if (acquired?.main_file) integrity = inspectLocalAsset(sourcePath, expectedHash);
    const status = classifyAssetAvailability(integrity.file_exists, integrity.hash_matches);
    if (status === "integrity_mismatch") throw new Error("Poly Haven source SHA-256 mismatch: " + assetId);
    candidates.push({
      source_id: "polyhaven/" + assetId,
      source_type: "polyhaven_blend",
      candidate_id: "polyhaven-" + assetId,
      slug: assetId,
      name: acquired?.name || assetId.replace(/_/g, " "),
      role: selected.role || "published_model_reference",
      mapping_semantics: selected.mapping_semantics || null,
      source_repository: "Poly Haven",
      source_commit: null,
      source_page: acquired?.page || selected.page || ("https://polyhaven.com/a/" + assetId),
      license: acquired?.license || polySource.license || "CC0-1.0",
      license_verified: (acquired?.license || polySource.license) === "CC0-1.0",
      visible_credit: acquired?.credit || ("Powered by Poly Haven — " + assetId + " (CC0)"),
      source_path: acquired?.main_file || null,
      expected_sha256: expectedHash,
      actual_sha256: integrity.sha256,
      file_exists: integrity.file_exists,
      hash_matches: integrity.hash_matches,
      status,
      preview_eligible: integrity.file_exists && integrity.hash_matches,
      storefront_approved: false,
      used_by: usages.get("polyhaven/" + assetId) || []
    });
  }
  return candidates;
}

export function buildPipelineManifest(inputs) {
  const {
    assetLibrary, sourceRegistry, sourceMap, layerStack,
    mintAcquisition = null, polyAcquisition = null, previewIndex = null,
    generatedAt = new Date().toISOString()
  } = inputs;
  const usages = collectUsages(sourceMap);
  const candidateSources = buildCandidateSources({
    assetLibrary, sourceRegistry, mintAcquisition, polyAcquisition, usages
  });
  const sourceById = new Map(candidateSources.map((item) => [item.source_id, item]));
  const productMappings = (sourceMap.product_mappings || []).map((mapping) => {
    const references = (mapping.published_component_or_reference_candidates || [])
      .map(normalizeReference).filter(Boolean)
      .map((ref) => ({
        ...ref,
        source: sourceById.get(ref.source_id) || null
      }));
    return {
      product_id: mapping.product_id,
      product_name: mapping.product_name,
      published_product_base_status: mapping.published_product_base_status,
      source_references: references,
      internal_vessel_candidate: mapping.internal_vessel_candidate || null,
      blockers: mapping.blockers || [],
      ...classifyProductMapping(mapping, references.map((item) => item.source).filter(Boolean)),
      generated_product_glb: null,
      product_scene_status: "not_built_pending_product_specific_evidence"
    };
  });
  const retailMappings = (sourceMap.retail_mappings || []).map((mapping) => {
    const references = (mapping.source_candidates || []).map(normalizeReference).filter(Boolean)
      .map((ref) => ({ ...ref, source: sourceById.get(ref.source_id) || null }));
    return {
      product_id: mapping.product_id,
      product_name: mapping.product_name,
      published_product_base_status: mapping.published_product_base_status,
      source_references: references,
      required_base: mapping.required_base || null,
      refinement_layers: mapping.refinement_layers || [],
      blockers: mapping.blockers || [],
      storefront_eligible: false,
      packaging_artwork_confirmed: false,
      measured_package_geometry_confirmed: false
    };
  });
  const unstructured = (sourceMap.unstructured_menu_intake || []).map((item) => {
    const references = (item.candidates || []).map(normalizeReference).filter(Boolean)
      .map((ref) => ({ ...ref, source: sourceById.get(ref.source_id) || null }));
    return {
      group: item.group,
      source_references: references,
      blockers: item.blockers || [],
      storefront_eligible: false,
      status: "reference_intake_only_not_a_confirmed_sku"
    };
  });
  const reviewCandidates = candidateSources.filter((item) => item.preview_eligible).map((item) => ({
    source_id: item.source_id,
    source_type: item.source_type,
    candidate_id: item.candidate_id,
    slug: item.slug,
    name: item.name,
    role: item.role,
    source_path: item.source_path,
    source_sha256: item.actual_sha256,
    output_directory: "assets/3d-library/review-previews/" + item.slug,
    preview_purpose: "published_source_visual_review_not_Koffein_product_identity",
    storefront_approved: false
  }));
  const previewRecords = previewIndex?.previews || [];
  const previewFailures = previewIndex?.failures || [];
  const previewIndexStatus = previewIndex
    ? (previewFailures.length ? "built_with_failures" : "built")
    : "not_built";

  return {
    schema_version: "1.0.0",
    system: "KOFFEIN_FOOD_BEVERAGE_ASSET_PIPELINE",
    pipeline_version: "1.0.0",
    generated_at: generatedAt,
    method: "replica_first_published_source_then_non_destructive_refinement",
    principles: [
      "Published source files are immutable and SHA-256 checked.",
      "Only duplicate objects/materials receive realism refinements.",
      "Product identity is separate from structural, ingredient and vessel references.",
      "No source candidate is automatically approved for the storefront.",
      "Product-specific geometry is blocked until approved photos, measurements and recipe evidence exist."
    ],
    inputs: FILES,
    counts: {
      product_mappings: productMappings.length,
      retail_package_mappings: retailMappings.length,
      unstructured_menu_groups: unstructured.length,
      mint_candidates: candidateSources.filter((item) => item.source_type === "mint_glb").length,
      polyhaven_candidates: candidateSources.filter((item) => item.source_type === "polyhaven_blend").length,
      acquired_hash_verified_sources: candidateSources.filter((item) => item.preview_eligible).length,
      review_previews_built: previewRecords.length,
      review_previews_failed: previewFailures.length,
      storefront_approved_assets: candidateSources.filter((item) => item.storefront_approved).length
    },
    gates: {
      source_map_validated: true,
      source_license_and_hash_required: true,
      source_geometry_and_materials_immutable: layerStack.safeguards?.source_geometry_immutable === true
        && layerStack.safeguards?.source_materials_immutable === true,
      human_visual_approval_required: true,
      product_photo_required: true,
      measured_vessel_required_for_beverages: true,
      independent_qa_required_for_product_export: true,
      existing_v13_hash_bound_handoff_required: true,
      automatic_storefront_registration: false
    },
    candidate_sources: candidateSources,
    product_mappings: productMappings,
    retail_mappings: retailMappings,
    unstructured_menu_intake: unstructured,
    review_preview_jobs: reviewCandidates,
    review_previews: {
      status: previewIndexStatus,
      index_path: FILES.previewIndex,
      previews: previewRecords,
      failures: previewFailures
    },
    viewer_handoff: {
      target_manifest: "assets/models/koffein-product-models.v13.json",
      current_policy: "Only products that pass the existing human approval, evidence, independent QA, hash-bound handoff and Khronos gates may be registered.",
      sync_tool: "tools/glb/sync-approved-to-v13-viewer.mjs",
      automatic_handoff_performed: false
    },
    storefront_approved: false
  };
}

function loadInputs() {
  const input = {
    catalog: readJson(FILES.catalog),
    registry: readJson(FILES.registry),
    assetLibrary: readJson(FILES.assetLibrary),
    sourceRegistry: readJson(FILES.sourceRegistry),
    sourceMap: readJson(FILES.sourceMap),
    layerStack: readJson(FILES.layerStack),
    mintAcquisition: readJson(FILES.mintAcquisition, true),
    polyAcquisition: readJson(FILES.polyhavenAcquisition, true)
  };
  return input;
}

function prepare() {
  const input = loadInputs();
  const validation = validateReplicaMap(input.assetLibrary, input.sourceRegistry, input.sourceMap, input.layerStack);
  if (!validation.valid) throw new Error("Replica source map validation failed: " + validation.errors.join("; "));
  const requirements = buildRequirements(input.catalog, input.registry, input.assetLibrary);
  writeJson(FILES.requirements, requirements);
  const manifest = buildPipelineManifest(input);
  writeJson(FILES.pipeline, manifest);
  return {
    mode: "prepare",
    requirements: FILES.requirements,
    pipeline_manifest: FILES.pipeline,
    product_mappings: manifest.counts.product_mappings,
    candidate_sources: manifest.candidate_sources.length,
    acquired_hash_verified_sources: manifest.counts.acquired_hash_verified_sources,
    review_preview_jobs: manifest.review_preview_jobs.length,
    storefront_approved_assets: manifest.counts.storefront_approved_assets
  };
}

function finalize() {
  const input = loadInputs();
  const previewIndex = readJson(FILES.previewIndex);
  const manifest = buildPipelineManifest({ ...input, previewIndex });
  const known = new Set(manifest.candidate_sources.map((item) => item.source_id));
  for (const preview of previewIndex.previews || []) {
    if (!known.has(preview.source_id)) throw new Error("Review preview references an unknown source: " + preview.source_id);
    if (preview.storefront_approved === true) throw new Error("Review preview cannot approve a storefront product: " + preview.source_id);
    for (const relative of [preview.blend_path, preview.image_path]) {
      if (!relative) continue;
      const absolute = repoPath(relative);
      if (!fs.existsSync(absolute)) throw new Error("Review preview output is missing: " + relative);
    }
  }
  writeJson(FILES.requirements, buildRequirements(input.catalog, input.registry, input.assetLibrary));
  writeJson(FILES.pipeline, manifest);
  return {
    mode: "finalize",
    pipeline_manifest: FILES.pipeline,
    preview_status: manifest.review_previews.status,
    preview_count: manifest.counts.review_previews_built,
    preview_failures: manifest.counts.review_previews_failed,
    storefront_approved_assets: manifest.counts.storefront_approved_assets
  };
}

function main() {
  const mode = process.argv.includes("--mode") ? process.argv[process.argv.indexOf("--mode") + 1] : "prepare";
  if (mode !== "prepare" && mode !== "finalize") throw new Error("Usage: node run-food-beverage-pipeline.mjs --mode prepare|finalize");
  const result = mode === "prepare" ? prepare() : finalize();
  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error("[koffein-food-beverage-pipeline] " + (error.stack || error.message || String(error)));
    process.exitCode = 1;
  }
}
