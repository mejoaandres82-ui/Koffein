#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const REGISTRY_PATH = path.join(ROOT, "catalog/food-beverage-asset-library.v1.json");
const SOURCE_PATH = path.join(ROOT, "catalog/food-beverage-source-registry.v1.json");
const OUT_DEFAULT = path.join(ROOT, "assets/3d-library/external/mint-cc0");
const SOURCE_COMMIT = "30616e2cdbb52e363b8ed278ad15a488a6dfccf0";
const CATALOG_URL = "https://raw.githubusercontent.com/mintdotgg/free-3d-models/" + SOURCE_COMMIT + "/catalog.json";
const LICENSE_URL = "https://raw.githubusercontent.com/mintdotgg/free-3d-models/" + SOURCE_COMMIT + "/LICENSE";
const EXPECTED_LICENSE = "CC0 1.0 Universal";

export function validateModelUrl(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.hostname !== "cdn.mint.gg") throw new Error("Blocked model host/protocol: " + value);
  if (!/^\/owned-artifacts\/[a-f0-9]{64}$/.test(url.pathname)) throw new Error("Unexpected content-addressed model path: " + value);
  return url.toString();
}

export function inspectGlb(input) {
  const bytes = Buffer.isBuffer(input) ? input : Buffer.from(input);
  if (bytes.length < 20) throw new Error("GLB too small");
  if (bytes.toString("ascii", 0, 4) !== "glTF") throw new Error("Missing glTF binary magic");
  const version = bytes.readUInt32LE(4);
  const declaredLength = bytes.readUInt32LE(8);
  if (version !== 2) throw new Error("Only glTF 2.0 GLB is supported");
  if (declaredLength !== bytes.length) throw new Error("GLB header length does not match downloaded bytes");
  let offset = 12;
  let document = null;
  let binaryChunkBytes = 0;
  while (offset + 8 <= bytes.length) {
    const chunkLength = bytes.readUInt32LE(offset);
    const chunkType = bytes.readUInt32LE(offset + 4);
    offset += 8;
    if (offset + chunkLength > bytes.length) throw new Error("GLB chunk exceeds file boundary");
    if (chunkType === 0x4E4F534A) {
      if (document) throw new Error("GLB contains multiple JSON chunks");
      const jsonText = bytes.subarray(offset, offset + chunkLength).toString("utf8").replace(/[\u0000 ]+$/g, "");
      document = JSON.parse(jsonText);
    } else if (chunkType === 0x004E4942) {
      binaryChunkBytes += chunkLength;
    } else {
      throw new Error("Unsupported GLB chunk type: 0x" + chunkType.toString(16));
    }
    offset += chunkLength;
  }
  if (offset !== bytes.length) throw new Error("GLB contains trailing or malformed chunk bytes");
  if (!document || document.asset?.version !== "2.0") throw new Error("Missing glTF 2.0 JSON asset declaration");
  const meshes = Array.isArray(document.meshes) ? document.meshes : [];
  const primitives = meshes.flatMap((mesh) => Array.isArray(mesh.primitives) ? mesh.primitives : []);
  const materials = Array.isArray(document.materials) ? document.materials : [];
  const textures = Array.isArray(document.textures) ? document.textures : [];
  const images = Array.isArray(document.images) ? document.images : [];
  const accessors = Array.isArray(document.accessors) ? document.accessors : [];
  if (!meshes.length || !primitives.length) throw new Error("GLB has no mesh primitives");
  if (!materials.length) throw new Error("GLB has no material definitions");
  if (document.buffers?.length && binaryChunkBytes === 0 && !document.buffers.some((b) => b.uri)) {
    throw new Error("GLB declares binary buffers but contains no BIN chunk");
  }
  for (const mesh of meshes) {
    for (const primitive of mesh.primitives || []) {
      if (!primitive.attributes || primitive.attributes.POSITION === undefined) throw new Error("Mesh primitive has no POSITION attribute");
      if (!accessors[primitive.attributes.POSITION]) throw new Error("Primitive POSITION accessor is missing");
      if (primitive.material !== undefined && !materials[primitive.material]) throw new Error("Primitive references a missing material");
    }
  }
  let triangles = 0;
  for (const primitive of primitives) {
    const position = accessors[primitive.attributes.POSITION];
    const count = primitive.indices !== undefined ? Number(accessors[primitive.indices]?.count || 0) : Number(position?.count || 0);
    const mode = primitive.mode === undefined ? 4 : primitive.mode;
    if (mode === 4) triangles += Math.floor(count / 3);
  }
  return {
    gltf_version:"2.0",mesh_count:meshes.length,primitive_count:primitives.length,
    triangle_count_from_accessors:triangles,material_count:materials.length,
    texture_count:textures.length,image_count:images.length,accessor_count:accessors.length,
    embedded_binary_bytes:binaryChunkBytes,extensions_used:document.extensionsUsed || [],
    extensions_required:document.extensionsRequired || []
  };
}

async function fetchText(url) {
  const response = await fetch(url, { signal:AbortSignal.timeout(90000) });
  if (!response.ok) throw new Error("HTTP " + response.status + " fetching " + url);
  return response.text();
}
async function fetchBytes(url) {
  const response = await fetch(validateModelUrl(url), { signal:AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error("HTTP " + response.status + " downloading " + url);
  return Buffer.from(await response.arrayBuffer());
}
async function main() {
  const outputArg = process.argv.find((arg) => arg.startsWith("--out="));
  const outputDir = outputArg ? path.resolve(outputArg.slice("--out=".length)) : OUT_DEFAULT;
  const registry = JSON.parse(await readFile(REGISTRY_PATH, "utf8"));
  const sources = JSON.parse(await readFile(SOURCE_PATH, "utf8"));
  const source = sources.sources.find((item) => item.id === "mint-free-3d-models");
  if (!source || source.pinned_commit !== SOURCE_COMMIT) throw new Error("Mint source pin does not match the approved source registry");
  const licenseText = await fetchText(LICENSE_URL);
  if (!licenseText.includes(EXPECTED_LICENSE)) throw new Error("Pinned source license does not identify CC0 1.0 Universal");
  const catalog = JSON.parse(await fetchText(CATALOG_URL));
  if (!Array.isArray(catalog)) throw new Error("Pinned source catalog must be an array");
  const catalogBySlug = new Map(catalog.map((item) => [item.slug, item]));
  await mkdir(outputDir, { recursive:true });
  const acquired = [];
  for (const candidate of registry.external_candidates) {
    const item = catalogBySlug.get(candidate.slug);
    if (!item) throw new Error("Source catalog is missing approved candidate slug: " + candidate.slug);
    if (!Number.isInteger(item.glbBytes) || item.glbBytes <= 0) throw new Error("Source catalog has no valid GLB byte count for " + candidate.slug);
    if (candidate.required_style && item.style !== candidate.required_style) throw new Error("Candidate style mismatch for " + candidate.slug);
    if (candidate.required_category && item.category !== candidate.required_category) throw new Error("Candidate category mismatch for " + candidate.slug);
    const bytes = await fetchBytes(item.glbUrl);
    if (bytes.length !== item.glbBytes) throw new Error("Byte count mismatch for " + candidate.slug + ": expected " + item.glbBytes + ", received " + bytes.length);
    const geometry = inspectGlb(bytes);
    if (geometry.material_count < 1) throw new Error("Candidate has no material: " + candidate.slug);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const targetPath = path.join(outputDir, candidate.slug + ".glb");
    await writeFile(targetPath, bytes);
    acquired.push({
      candidate_id:candidate.id,slug:candidate.slug,path:path.relative(ROOT,targetPath).split(path.sep).join("/"),
      source_repository:source.repository,source_commit:source.pinned_commit,source_page:item.url,
      source_download_url:item.glbUrl,license:source.license,license_url:source.license_url,
      license_verified_from_pinned_file:true,creator:item.creator || null,upstream_created_on:item.createdOn || null,
      upstream_style:item.style || null,upstream_category:item.category || null,
      catalog_expected_bytes:item.glbBytes,downloaded_bytes:bytes.length,
      catalog_expected_triangles:item.triangles ?? null,inspected:geometry,sha256,
      asset_status:"acquired_structurally_valid_pending_visual_review",storefront_approved:false,
      candidate_role:candidate.role,candidate_for:candidate.candidate_for,menu_evidence:candidate.menu_evidence
    });
    console.log("Acquired " + candidate.slug + " (" + bytes.length + " bytes; sha256 " + sha256 + ")");
  }
  const manifest = {
    schema_version:"1.0.0",generated_at:new Date().toISOString(),
    source_catalog_url:CATALOG_URL,source_license_url:LICENSE_URL,source_license:source.license,
    asset_count:acquired.length,
    policy:"Successful download and structural parsing are not visual approval, product identity, recipe validation or storefront approval.",
    assets:acquired
  };
  await writeFile(path.join(outputDir,"acquisition-manifest.v1.json"),JSON.stringify(manifest,null,2)+"\n","utf8");
  console.log("Wrote acquisition manifest for " + acquired.length + " CC0 source assets.");
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(error.stack || error.message || String(error)); process.exitCode = 1; });
}
