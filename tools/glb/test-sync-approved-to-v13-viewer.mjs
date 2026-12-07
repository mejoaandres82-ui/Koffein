import test from "node:test";
import assert from "node:assert/strict";
import { createApprovedViewerEntry, mergeApprovedViewerEntry } from "./sync-approved-to-v13-viewer.mjs";

test("creates a stable GLB path for an approved product", () => {
  const entry = createApprovedViewerEntry({
    productId: "espresso_doble",
    productName: "Espresso doble",
    approved: true,
    glbReady: true
  });
  assert.equal(entry.src, "../products/espresso_doble/exports/espresso_doble.glb");
  assert.equal(entry.status, "approved_glb_ready");
  assert.equal(entry.auto_rotate, false);
  assert.equal(entry.approval_required, true);
});

test("does not register a model without explicit approval", () => {
  assert.throws(() => createApprovedViewerEntry({
    productId: "espresso_doble",
    productName: "Espresso doble",
    approved: false,
    glbReady: true
  }), /aprobación humana/);
});

test("does not register a missing or invalid GLB", () => {
  assert.throws(() => createApprovedViewerEntry({
    productId: "espresso_doble",
    productName: "Espresso doble",
    approved: true,
    glbReady: false
  }), /GLB/);
});

test("rejects path-like product IDs and unknown names", () => {
  assert.throws(() => createApprovedViewerEntry({
    productId: "../espresso",
    productName: "Espresso",
    approved: true,
    glbReady: true
  }), /product_id/);
  assert.throws(() => createApprovedViewerEntry({
    productId: "espresso_doble",
    productName: "",
    approved: true,
    glbReady: true
  }), /nombre confirmado/);
});

test("merges one approved product without deleting other model entries", () => {
  const manifest = {
    schema_version: "1.0.0",
    models: {
      matcha: { src: null, status: "awaiting_approved_glb" }
    }
  };
  const entry = createApprovedViewerEntry({
    productId: "espresso_doble",
    productName: "Espresso doble",
    approved: true,
    glbReady: true
  });
  const updated = mergeApprovedViewerEntry(manifest, "espresso_doble", entry);
  assert.ok(updated.models.matcha);
  assert.equal(updated.models.espresso_doble.status, "approved_glb_ready");
  assert.equal(manifest.models.espresso_doble, undefined);
});
