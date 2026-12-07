import test from "node:test";
import assert from "node:assert/strict";
import {
  ProcurementError,
  createSupplier,
  createPurchaseOrder,
  approvePurchaseOrder,
  markPurchaseOrderOrdered,
  cancelPurchaseOrder,
  receivePurchaseOrder,
  claimStockPosting,
  markStockPostingSucceeded,
  markStockPostingUnknown,
  resolveUnknownStockPosting
} from "../integrations/flocafe/procurement/procurement-domain.mjs";

const at = "2026-12-07T12:00:00-06:00";
const supplier = createSupplier({
  supplierId: "demo-supplier-roastery",
  name: "Proveedor de demostración — SIMULACIÓN",
  currency: "MXN",
  leadTimeDays: 2,
  dataLabel: "SIMULATION"
});
const poInput = {
  purchaseOrderId: "demo-po-0001",
  supplierId: supplier.supplierId,
  currency: "MXN",
  createdAt: at,
  createdBy: "demo-manager",
  dataLabel: "SIMULATION",
  lines: [{
    lineId: "line-coffee",
    supplyId: "demo-supply-coffee",
    itemLabel: "Café verde de ejemplo",
    supplierSku: "DEMO-COFFEE-001",
    purchaseUnit: "KG",
    baseUnit: "G",
    conversionNumerator: 1000,
    conversionDenominator: 1,
    orderedQuantityMilli: 2000,
    unitCostMinor: 18000,
    minimumOrderQuantityMilli: 1000
  }]
};
function openedOrder() {
  let po = createPurchaseOrder(poInput, supplier);
  po = approvePurchaseOrder(po, { actorId: "demo-owner", at });
  po = markPurchaseOrderOrdered(po, { actorId: "demo-owner", at, externalReference: "DEMO-PO-0001" });
  return po;
}

test("purchase order snapshots supplier, currency, lines and total in integer minor units", () => {
  const po = createPurchaseOrder(poInput, supplier);
  assert.equal(po.status, "DRAFT");
  assert.equal(po.subtotalMinor, 36000);
  assert.equal(po.currency, "MXN");
  assert.equal(po.lines[0].receivedQuantityMilli, 0);
  assert.equal(po.dataLabel, "SIMULATION");
});

test("minimum order, supplier status and currency mismatches fail closed", () => {
  assert.throws(() => createPurchaseOrder({
    ...poInput, currency: "USD"
  }, supplier), error => error instanceof ProcurementError && error.code === "CURRENCY_MISMATCH");
  assert.throws(() => createPurchaseOrder({
    ...poInput,
    lines: [{ ...poInput.lines[0], orderedQuantityMilli: 500 }]
  }, supplier), error => error instanceof ProcurementError && error.code === "BELOW_MINIMUM_ORDER");
  assert.throws(() => createPurchaseOrder(poInput, { ...supplier, active: false }),
    error => error instanceof ProcurementError && error.code === "SUPPLIER_UNAVAILABLE");
});

test("order state machine blocks receipt before approval and ordering", () => {
  const draft = createPurchaseOrder(poInput, supplier);
  assert.throws(() => receivePurchaseOrder(draft, {
    receiptId: "receipt-1", receivedAt: at, lines: [{ lineId: "line-coffee", quantityMilli: 500 }]
  }, { actorId: "demo-storekeeper" }), error => error.code === "INVALID_STATE");
  assert.throws(() => markPurchaseOrderOrdered(draft, { actorId: "demo-owner", at }),
    error => error.code === "INVALID_STATE");
});

test("partial receipt calculates exact base quantity and emits one deterministic stock event", () => {
  const po = openedOrder();
  const result = receivePurchaseOrder(po, {
    receiptId: "demo-receipt-1",
    receivedAt: at,
    lines: [{ lineId: "line-coffee", quantityMilli: 750 }]
  }, { actorId: "demo-storekeeper" });
  assert.equal(result.purchaseOrder.status, "PARTIALLY_RECEIVED");
  assert.equal(result.receipt.lines[0].baseQuantityMilli, 750000);
  assert.equal(result.receipt.lines[0].baseUnit, "G");
  assert.equal(result.receipt.lines[0].totalCostMinor, 13500);
  assert.equal(result.stockPostingEvents.length, 1);
  assert.equal(result.stockPostingEvents[0].status, "PENDING");
  assert.equal(result.stockPostingEvents[0].idempotencyKey, "koffein:procurement:demo-receipt-1:line-coffee");
});

test("receipt retry is idempotent and conflicting reuse of the receipt ID is rejected", () => {
  const po = openedOrder();
  const receipt = {
    receiptId: "demo-receipt-1", receivedAt: at,
    lines: [{ lineId: "line-coffee", quantityMilli: 750 }]
  };
  const first = receivePurchaseOrder(po, receipt, { actorId: "demo-storekeeper" });
  const replay = receivePurchaseOrder(first.purchaseOrder, receipt, { actorId: "demo-storekeeper" });
  assert.equal(replay.duplicate, true);
  assert.equal(replay.stockPostingEvents.length, 0);
  assert.equal(replay.purchaseOrder.lines[0].receivedQuantityMilli, 750);
  assert.throws(() => receivePurchaseOrder(first.purchaseOrder, {
    ...receipt, lines: [{ lineId: "line-coffee", quantityMilli: 800 }]
  }, { actorId: "demo-storekeeper" }), error => error.code === "IDEMPOTENCY_CONFLICT");
});

test("over-receipt and unknown line IDs are rejected without changing the input order", () => {
  const po = openedOrder();
  assert.throws(() => receivePurchaseOrder(po, {
    receiptId: "demo-receipt-over", receivedAt: at,
    lines: [{ lineId: "line-coffee", quantityMilli: 2001 }]
  }, { actorId: "demo-storekeeper" }), error => error.code === "OVER_RECEIPT");
  assert.throws(() => receivePurchaseOrder(po, {
    receiptId: "demo-receipt-unknown", receivedAt: at,
    lines: [{ lineId: "not-a-po-line", quantityMilli: 100 }]
  }, { actorId: "demo-storekeeper" }), error => error.code === "UNKNOWN_PURCHASE_LINE");
  assert.equal(po.lines[0].receivedQuantityMilli, 0);
  assert.equal(po.status, "ORDERED");
});

test("two partial receipts transition the purchase order to fully received", () => {
  const first = receivePurchaseOrder(openedOrder(), {
    receiptId: "demo-receipt-a", receivedAt: at,
    lines: [{ lineId: "line-coffee", quantityMilli: 1000 }]
  }, { actorId: "demo-storekeeper" });
  const second = receivePurchaseOrder(first.purchaseOrder, {
    receiptId: "demo-receipt-b", receivedAt: "2026-12-08T12:00:00-06:00",
    lines: [{ lineId: "line-coffee", quantityMilli: 1000 }]
  }, { actorId: "demo-storekeeper" });
  assert.equal(second.purchaseOrder.status, "RECEIVED");
  assert.equal(second.purchaseOrder.lines[0].receivedQuantityMilli, 2000);
  const replay = receivePurchaseOrder(second.purchaseOrder, {
    receiptId: "demo-receipt-b",
    receivedAt: "2026-12-08T12:00:00-06:00",
    lines: [{ lineId: "line-coffee", quantityMilli: 1000 }]
  }, { actorId: "demo-storekeeper" });
  assert.equal(replay.duplicate, true);
  assert.equal(replay.stockPostingEvents.length, 0);
  assert.equal(replay.purchaseOrder.lines[0].receivedQuantityMilli, 2000);
});

test("stock outbox never blindly retries an unknown network outcome", () => {
  const received = receivePurchaseOrder(openedOrder(), {
    receiptId: "demo-receipt-outbox", receivedAt: at,
    lines: [{ lineId: "line-coffee", quantityMilli: 500 }]
  }, { actorId: "demo-storekeeper" });
  const claimed = claimStockPosting(received.stockPostingEvents[0], { workerId: "demo-worker", at });
  const unknown = markStockPostingUnknown(claimed, { at, reason: "Network timeout after submission" });
  assert.equal(unknown.status, "NEEDS_RECONCILIATION");
  assert.throws(() => claimStockPosting(unknown, { workerId: "demo-worker", at }),
    error => error.code === "OUTBOX_NOT_PENDING");
  assert.throws(() => resolveUnknownStockPosting(unknown, { actorId: "demo-manager", at }),
    error => error.code === "RECONCILIATION_REQUIRED");
  const absent = resolveUnknownStockPosting(unknown, {
    actorId: "demo-manager", at, confirmedAbsent: true
  });
  assert.equal(absent.status, "PENDING");
  const retried = claimStockPosting(absent, { workerId: "demo-worker", at });
  const posted = markStockPostingSucceeded(retried, { remoteMovementId: "flo-movement-991", at });
  assert.equal(posted.status, "POSTED");
  assert.equal(posted.attempts, 2);
});

test("cancellation after a goods receipt is prohibited; receipts remain auditable", () => {
  const result = receivePurchaseOrder(openedOrder(), {
    receiptId: "demo-receipt-cancel", receivedAt: at,
    lines: [{ lineId: "line-coffee", quantityMilli: 250 }]
  }, { actorId: "demo-storekeeper" });
  assert.throws(() => cancelPurchaseOrder(result.purchaseOrder, {
    actorId: "demo-manager", at, reason: "No longer needed"
  }), error => error.code === "INVALID_STATE" || error.code === "RECEIPTS_EXIST");
});
