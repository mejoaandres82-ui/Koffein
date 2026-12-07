import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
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
