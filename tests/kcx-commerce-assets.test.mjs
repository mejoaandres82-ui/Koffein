import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { validateManifest } from "../tools/validate-kcx-commerce-assets.mjs";
import { buildApprovedRecord } from "../tools/publish-approved-kcx-model.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(
  path.join(ROOT, "wordpress-plugin/koffein-coffee-experience/assets/kcx-product-models.v1.json"),
  "utf8"
));

test("el manifiesto inicial es válido y no publica modelos no aprobados", () => {
  assert.deepEqual(validateManifest(manifest), []);
  assert.equal(Object.keys(manifest.models).length, 0);
});

test("un registro pendiente nunca puede exponer un archivo GLB", () => {
  const invalid = {
    ...manifest,
    models: {
      taza: { status: "pending_approval", approved: false, src: "taza.glb" }
    }
  };
  assert.ok(validateManifest(invalid).some((error) => error.includes("no aprobado")));
});

test("un modelo aprobado exige revisor, procedencia, referencia y hash", () => {
  const invalid = {
    ...manifest,
    models: {
      taza: { status: "approved", approved: true, src: "taza.glb", alt: "Taza negra" }
    }
  };
  const errors = validateManifest(invalid, { verifyFiles: false });
  assert.ok(errors.some((error) => error.includes("approved_by")));
  assert.ok(errors.some((error) => error.includes("source_pipeline")));
  assert.ok(errors.some((error) => error.includes("approval_reference")));
  assert.ok(errors.some((error) => error.includes("SHA-256")));
});

test("una publicación aprobada válida coincide con el GLB y su checksum", () => {
  const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), "kcx-assets-"));
  const modelDir = path.join(temporaryRoot, "models");
  mkdirSync(modelDir, { recursive: true });
  try {
    const bytes = Buffer.concat([Buffer.from("glTF"), Buffer.alloc(20, 7)]);
    const sha = createHash("sha256").update(bytes).digest("hex");
    const filename = "taza-demo-" + sha.slice(0, 12) + ".glb";
    writeFileSync(path.join(modelDir, filename), bytes);

    const args = {
      "product-slug": "taza-demo",
      alt: "Taza de cerámica negra mate, vista en tres dimensiones",
      "source-pipeline": "photo2geometry",
      "approval-reference": "QA-2026-001",
      "approved-by": "Revisión visual de producto",
      "approved-at": "2026-12-06T12:00:00.000Z"
    };
    const record = buildApprovedRecord(args, filename, sha);
    const valid = {
      ...manifest,
      models: { "taza-demo": record }
    };
    assert.deepEqual(validateManifest(valid, { modelDir }), []);
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test("el generador rechaza slugs inseguros", () => {
  assert.throws(() => buildApprovedRecord({
    "product-slug": "../taza",
    alt: "Taza de prueba",
    "source-pipeline": "photo2geometry",
    "approval-reference": "QA-1",
    "approved-by": "Equipo",
    "approved-at": "2026-12-06T12:00:00.000Z"
  }, "taza.glb", "a".repeat(64)), /slug/i);
});

import { syncApprovedModels } from "../tools/sync-kcx-approved-assets.mjs";

function makeApprovalRegistry(assets, allowedRoots = ["models/"]) {
  return {
    schema_version: "1.0.0",
    policy: {
      human_review_required: true,
      only_approved_assets_publish: true,
      allowed_source_roots: allowedRoots
    },
    assets
  };
}

function approvedAsset(overrides = {}) {
  return {
    product_slug: "taza-demo",
    source_path: "models/taza-demo.glb",
    alt: "Taza de cerámica negra mate, vista en tres dimensiones",
    source_pipeline: "photo2geometry/factory",
    approved: true,
    approved_by: "Revisión humana QA",
    approved_at: "2026-12-06T12:00:00.000Z",
    approval_reference: "QA-2026-001",
    ...overrides
  };
}

test("la sincronización desde GitHub copia solo activos aprobados y crea el registro comercial", () => {
  const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), "kcx-sync-"));
  const sourceDir = path.join(temporaryRoot, "models");
  const destinationDir = path.join(temporaryRoot, "plugin-models");
  const outputManifest = path.join(temporaryRoot, "public-models.json");
  mkdirSync(sourceDir, { recursive: true });

  try {
    const bytes = Buffer.concat([Buffer.from("glTF"), Buffer.alloc(24, 9)]);
    writeFileSync(path.join(sourceDir, "taza-demo.glb"), bytes);

    const registry = makeApprovalRegistry([approvedAsset()]);
    const result = syncApprovedModels(registry, {
      root: temporaryRoot,
      outputDir: destinationDir,
      manifestPath: outputManifest
    });

    assert.equal(result.approved.length, 1);
    assert.equal(result.manifest.models["taza-demo"].approved, true);
    assert.ok(existsSync(path.join(destinationDir, result.approved[0].filename)));
    const stored = JSON.parse(readFileSync(outputManifest, "utf8"));
    assert.deepEqual(stored, result.manifest);
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test("un activo no aprobado no se publica ni exige que exista su archivo fuente", () => {
  const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), "kcx-draft-"));
  try {
    const registry = makeApprovalRegistry([
      approvedAsset({ approved: false, source_path: "models/not-yet-created.glb" })
    ]);
    const result = syncApprovedModels(registry, {
      root: temporaryRoot,
      outputDir: path.join(temporaryRoot, "out"),
      write: false
    });
    assert.equal(result.approved.length, 0);
    assert.deepEqual(result.manifest.models, {});
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test("la sincronización rechaza source paths con traversal", () => {
  const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), "kcx-traversal-"));
  try {
    const registry = makeApprovalRegistry([
      approvedAsset({ source_path: "models/../outside.glb" })
    ]);
    assert.throws(() => syncApprovedModels(registry, {
      root: temporaryRoot,
      outputDir: path.join(temporaryRoot, "out"),
      write: false
    }), /traversal/i);
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test("la sincronización impide publicar dos modelos aprobados para el mismo slug", () => {
  const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), "kcx-duplicate-"));
  mkdirSync(path.join(temporaryRoot, "models"), { recursive: true });
  try {
    const bytes = Buffer.concat([Buffer.from("glTF"), Buffer.alloc(24, 9)]);
    writeFileSync(path.join(temporaryRoot, "models/taza-demo.glb"), bytes);
    const registry = makeApprovalRegistry([
      approvedAsset(),
      approvedAsset({ source_path: "models/taza-demo.glb", approval_reference: "QA-2026-002" })
    ]);
    assert.throws(() => syncApprovedModels(registry, {
      root: temporaryRoot,
      outputDir: path.join(temporaryRoot, "out"),
      write: false
    }), /más de un modelo/i);
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test("la sincronización puede leer un GLB desde un commit upstream fijado por SHA", () => {
  const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), "kcx-upstream-"));
  mkdirSync(path.join(temporaryRoot, "models"), { recursive: true });

  try {
    execFileSync("git", ["init", "--quiet"], { cwd: temporaryRoot });
    execFileSync("git", ["config", "user.name", "Koffein asset test"], { cwd: temporaryRoot });
    execFileSync("git", ["config", "user.email", "assets-test@example.invalid"], { cwd: temporaryRoot });

    const bytes = Buffer.concat([Buffer.from("glTF"), Buffer.alloc(24, 5)]);
    writeFileSync(path.join(temporaryRoot, "models/taza-demo.glb"), bytes);
    execFileSync("git", ["add", "models/taza-demo.glb"], { cwd: temporaryRoot });
    execFileSync("git", ["commit", "-m", "fixture model"], { cwd: temporaryRoot });
    const sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: temporaryRoot,
      encoding: "utf8"
    }).trim();

    const registry = makeApprovalRegistry([
      approvedAsset({ source_ref: sourceCommit })
    ]);
    const outputDir = path.join(temporaryRoot, "published-models");
    const result = syncApprovedModels(registry, {
      root: temporaryRoot,
      outputDir,
      manifestPath: path.join(temporaryRoot, "public-models.json")
    });

    assert.equal(result.approved[0].sourceRef, sourceCommit);
    assert.equal(result.manifest.models["taza-demo"].source_ref, sourceCommit);
    assert.ok(existsSync(path.join(outputDir, result.approved[0].filename)));
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
});
