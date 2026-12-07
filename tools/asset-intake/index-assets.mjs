#!/usr/bin/env node
/**
 * Koffein Product Image Intake Indexer
 * - No external dependencies.
 * - Reads the canonical V7 catalogue and the manual image inbox.
 * - Matches filenames to product IDs or explicit aliases.
 * - Writes a review-only image index; it does not approve or publish images.
 *
 * Examples:
 *   node tools/asset-intake/index-assets.mjs
 *   node tools/asset-intake/index-assets.mjs --check
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CATALOG_PATH = path.join(ROOT, "catalog/koffein_content_model_v7.json");
const ALIASES_PATH = path.join(ROOT, "assets/product-intake/aliases.json");
const INBOX_PATH = path.join(ROOT, "assets/product-intake/incoming");
const OUTPUT_PATH = path.join(ROOT, "catalog/product-image-index.json");
const POLICY_PATH = path.join(ROOT, "assets/product-intake/intake-policy.v1.json");
const CHECK_ONLY = process.argv.includes("--check");
const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif"]);
const VIEW_ALIASES = new Map([
  ["front", "front"], ["frente", "front"], ["f", "front"],
  ["three-quarter", "three-quarter"], ["three_quarter", "three-quarter"],
  ["45", "three-quarter"], ["45deg", "three-quarter"], ["3q", "three-quarter"],
  ["side", "side"], ["lateral", "side"], ["perfil", "side"],
  ["back", "back"], ["posterior", "back"], ["trasera", "back"],
  ["top", "top"], ["overhead", "top"], ["cenital", "top"],
  ["detail", "detail"], ["detalle", "detail"], ["texture", "detail"], ["textura", "detail"],
  ["pour", "pour"], ["vertido", "pour"], ["pouring", "pour"],
  ["action", "action"], ["preparation", "action"], ["preparacion", "action"],
]);

function normalize(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

async function walk(directory) {
  let entries;
  try { entries = await fs.readdir(directory, { withFileTypes: true }); }
  catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const found = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...await walk(full));
    else if (entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) found.push(full);
  }
  return found;
}

function buildResolver(products, aliases) {
  const map = new Map();
  for (const product of products) {
    map.set(normalize(product.id), product.id);
    map.set(normalize(product.name), product.id);
  }
  for (const [alias, productId] of Object.entries(aliases)) {
    if (alias.startsWith("_")) continue;
    if (!products.some((product) => product.id === productId)) {
      throw new Error(`Alias "${alias}" references unknown product ID "${productId}".`);
    }
    map.set(normalize(alias), productId);
  }
  return map;
}

function matchFilename(filename, resolver) {
  const extension = path.extname(filename);
  const stem = path.basename(filename, extension);
  const normalizedStem = normalize(stem);
  const candidates = [...resolver.keys()]
    .filter((key) => normalizedStem === key || normalizedStem.startsWith(key + "_"))
    .sort((a, b) => b.length - a.length);

  if (candidates.length === 0) {
    return { matched: false, reason: "No product ID, name or alias matched the filename." };
  }
  const longestLength = candidates[0].length;
  const best = candidates.filter((candidate) => candidate.length === longestLength);
  const productIds = [...new Set(best.map((candidate) => resolver.get(candidate)))];
  if (productIds.length !== 1) {
    return { matched: false, reason: "Filename matches multiple products; use a more specific product alias." };
  }

  const productId = productIds[0];
  const remainder = normalizedStem.slice(longestLength).replace(/^_+/, "");
  const sequenceMatch = remainder.match(/^(\d{1,3})(?:_|$)(.*)$/);
  const sequence = sequenceMatch ? Number(sequenceMatch[1]) : null;
  const rawView = sequenceMatch?.[2] || "";
  const viewParts = rawView.split("_").filter(Boolean);
  const viewCandidate = viewParts.join("-");
  const view = VIEW_ALIASES.get(viewCandidate) || VIEW_ALIASES.get(viewParts[0]) || "unspecified";

  return {
    matched: true,
    product_id: productId,
    sequence,
    view,
    filename: path.basename(filename),
  };
}

async function main() {
  const policy = JSON.parse(await fs.readFile(POLICY_PATH, "utf8"));
  if (policy.photo_intake?.enabled !== true || policy.photo_intake?.accepts_uploads !== true) {
    console.log(JSON.stringify({
      status: "disabled",
      mode: "photo-intake-disabled",
      policy: path.relative(ROOT, POLICY_PATH),
      reason: policy.photo_intake?.reason || "Photo intake is disabled by project policy.",
      scanned: false,
      files_indexed: 0,
      existing_files: "left_untouched",
      generated_index: "not_modified"
    }, null, 2));
    return;
  }
  const catalogue = JSON.parse(await fs.readFile(CATALOG_PATH, "utf8"));
  const aliasData = JSON.parse(await fs.readFile(ALIASES_PATH, "utf8"));
  const products = Array.isArray(catalogue.items) ? catalogue.items : [];
  if (!products.length) throw new Error("The catalogue has no items to index.");

  const resolver = buildResolver(products, aliasData);
  const imageFiles = await walk(INBOX_PATH);
  const byProduct = new Map(products.map((product) => [product.id, []]));
  const unmatched = [];

  for (const absolutePath of imageFiles) {
    const relativePath = path.relative(ROOT, absolutePath).split(path.sep).join("/");
    const result = matchFilename(path.basename(absolutePath), resolver);
    if (!result.matched) {
      unmatched.push({ file: relativePath, reason: result.reason });
      continue;
    }
    const product = products.find((entry) => entry.id === result.product_id);
    byProduct.get(result.product_id).push({
      file: relativePath,
      sequence: result.sequence,
      view: result.view,
      extension: path.extname(absolutePath).slice(1).toLowerCase(),
      review_status: "pending_review",
      generated_model_status: "not_generated",
      source_product_status: product.verify === true ? "catalogue_data_requires_confirmation" : "catalogue_transcription_not_live_verified",
    });
  }

  const indexedProducts = products.map((product) => ({
    product_id: product.id,
    product_name: product.name,
    category: product.category,
    source_verification_flag: product.verify === true ? "needs_confirmation" : "transcribed_not_live_verified",
    images: byProduct.get(product.id).sort((a, b) =>
      (a.sequence ?? 999) - (b.sequence ?? 999) || a.file.localeCompare(b.file)
    ),
    image_count: byProduct.get(product.id).length,
    model_asset: null,
    model_status: "awaiting_reference_review",
  }));

  const output = {
    schema_version: "1.0.0",
    generated_at: new Date().toISOString(),
    source_catalog: "catalog/koffein_content_model_v7.json",
    asset_root: "assets/product-intake/incoming",
    supported_extensions: [...IMAGE_EXTENSIONS],
    products: indexedProducts,
    unmatched_images: unmatched,
    totals: {
      catalogue_products: products.length,
      indexed_images: imageFiles.length - unmatched.length,
      unmatched_images: unmatched.length,
      products_with_images: indexedProducts.filter((product) => product.image_count > 0).length,
      products_without_images: indexedProducts.filter((product) => product.image_count === 0).length,
    },
    publication_rule: "No photograph or generated model is approved for publication until human review confirms that it represents the actual Koffein serving.",
  };

  if (!CHECK_ONLY) {
    await fs.writeFile(OUTPUT_PATH, JSON.stringify(output, null, 2) + "\n", "utf8");
  }
  console.log(JSON.stringify({
    mode: CHECK_ONLY ? "check-only" : "written",
    output: path.relative(ROOT, OUTPUT_PATH),
    totals: output.totals,
    unmatched_images: unmatched,
  }, null, 2));
}

main().catch((error) => {
  console.error("[Koffein asset intake]", error.message);
  process.exitCode = 1;
});
