import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(path.join(ROOT, "integrations/flocafe/procurement-demo/index.html"), "utf8");
const app = readFileSync(path.join(ROOT, "integrations/flocafe/procurement-demo/app.mjs"), "utf8");
const css = readFileSync(path.join(ROOT, "integrations/flocafe/procurement-demo/styles.css"), "utf8");
const domain = readFileSync(path.join(ROOT, "integrations/flocafe/procurement/procurement-domain.mjs"), "utf8");

test("procurement console exposes all intended operational views", () => {
  for (const view of ["overview","suppliers","orders","receipts","outbox"]) {
    assert.match(html, new RegExp('id="view-' + view + '"'));
    assert.match(html, new RegExp('data-view="' + view + '"'));
  }
});

test("the console labels every fixture and its simulated remote actions", () => {
  assert.match(html, /DEMO · SIMULATION/);
  assert.match(html, /nada se envía a FloCafe ni a Koffein real/i);
  assert.match(app, /SIMULATION/);
  assert.match(app, /Simular publicación/);
  assert.match(app, /Simular timeout/);
  assert.match(html, /No se ejecutan llamadas de red/);
});

test("the console uses the tested procurement domain and local-only persistence", () => {
  assert.match(app, /procurement-domain\.mjs/);
  assert.match(app, /localStorage/);
  assert.doesNotMatch(app, /\bfetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
});

test("the console has a responsive mobile layout and accessible status feedback", () => {
  assert.match(css, /@media\(max-width:700px\)/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /role="status"/);
});


test("the Koffein procurement demo uses MXN consistently in its form labels and options", () => {
  assert.match(html, /Costo por unidad \(MXN\)/);
  assert.match(html, /option value="MXN"/);
  assert.doesNotMatch(html, /option value="USD"/);
});


test("supplier catalog and reorder planner are wired to the domain engine", () => {
  assert.match(html, /id="supplier-item-form"/);
  assert.match(html, /id="supplier-item-list"/);
  assert.match(html, /id="reorder-form"/);
  assert.match(html, /NO AUTO-ORDER/);
  assert.match(html, /unidad base/i);
  assert.match(app, /createSupplierItem/);
  assert.match(app, /buildReorderProposal/);
  assert.match(app, /data-reorder-action/);
  assert.match(app, /requiresApproval/);
  assert.match(app, /autoSubmit/);
});

test("reorder recommendations convert base-unit demand to supplier purchase units", () => {
  assert.match(app, /Unidad de planeación|Stock y consumo en/);
  assert.match(app, /recommendedOrderQuantityMilli/);
  assert.match(app, /supplierItemId/);
  assert.match(app, /no se envió al proveedor/i);
});


test("supplier return and credit note workflow is exposed in the local demo console", () => {
  assert.match(html, /id="return-form"/);
  assert.match(html, /id="return-list"/);
  assert.match(html, /Referencia de nota de crédito/);
  assert.match(html, /no se emite ni valida una factura o CFDI/i);
  assert.match(app, /recordSupplierReturn/);
  assert.match(app, /supplierReturn\.creditTotalMinor/);
  assert.match(app, /inventoryDirection/);
  assert.match(app, /movementType/);
  assert.match(app, /inventoryDirection/);
  assert.match(domain, /SUPPLIER_RETURN/);
  assert.match(domain, /DECREASE/);
});


test("outbox exposes the exact FloCafe idempotency reason marker for manual reconciliation", () => {
  assert.match(app, /floCafeProcurementReasonMarker/);
  assert.match(app, /reason-marker/);
  assert.match(html, /razón exacta/i);
  assert.match(html, /no envía el movimiento/i);
});


test("the local demo can display a blocked outbox event and simulate an audited manual requeue", () => {
  assert.match(app, /requeueBlockedStockPosting/);
  assert.match(app, /data-outbox-action="requeue"/);
  assert.match(app, /BLOCKED/);
  assert.match(app, /Reapertura manual simulada/);
  assert.match(app, /actorId:"demo-manager"/);
  assert.match(app, /no se envía|nada se envía/i);
});
