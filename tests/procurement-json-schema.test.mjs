import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import {
  createSupplier,
  createSupplierItem,
  buildReorderProposal,
  createPurchaseOrder,
  approvePurchaseOrder,
  markPurchaseOrderOrdered,
  receivePurchaseOrder,
  recordSupplierReturn,
  claimStockPosting,
  markStockPostingSucceeded,
  markStockPostingUnknown,
  resolveUnknownStockPosting,
  markStockPostingBlocked,
  requeueBlockedStockPosting
} from "../integrations/flocafe/procurement/procurement-domain.mjs";

const schema = JSON.parse(readFileSync(
  new URL("../contracts/koffein-os/v1/procurement.schema.json", import.meta.url),
  "utf8"
));
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const validate = ajv.compile(schema);
const at = "2026-12-07T12:00:00-06:00";

function validDomainPayload() {
  const supplier = createSupplier({
    supplierId: "ajv-supplier",
    name: "Proveedor Ajv — SIMULACIÓN",
    currency: "MXN",
    leadTimeDays: 2,
    paymentTerms: "SIMULACIÓN",
    dataLabel: "SIMULATION"
  });
  const supplierItem = createSupplierItem({
    supplierItemId: "ajv-supplier-item",
    supplyId: "ajv-supply-coffee",
    supplierSku: "AJV-COFFEE-001",
    itemLabel: "Café de prueba",
    purchaseUnit: "KG",
    baseUnit: "G",
    conversionNumerator: 1000,
    conversionDenominator: 1,
    packSizeMilli: 1000,
    minimumOrderQuantityMilli: 1000,
    quotedUnitCostMinor: 18000,
    currency: "MXN",
    priceEffectiveAt: at,
    quoteReference: "COTIZACIÓN SINTÉTICA",
    dataLabel: "SIMULATION"
  }, supplier);
  const reorderProposal = buildReorderProposal({
    supplierItem,
    onHandQuantityMilli: 0,
    averageDailyConsumptionMilli: 100000,
    leadTimeDays: 2,
    safetyDays: 1,
    minimumStockMilli: 0,
    dataLabel: "SIMULATION"
  });
  const purchaseOrder = createPurchaseOrder({
    purchaseOrderId: "ajv-po-001",
    supplierId: supplier.supplierId,
    currency: "MXN",
    createdAt: at,
    createdBy: "demo-manager",
    dataLabel: "SIMULATION",
    lines: [{
      lineId: "ajv-line-001",
      supplyId: supplierItem.supplyId,
      itemLabel: supplierItem.itemLabel,
      supplierSku: supplierItem.supplierSku,
      purchaseUnit: supplierItem.purchaseUnit,
      baseUnit: supplierItem.baseUnit,
      conversionNumerator: supplierItem.conversionNumerator,
      conversionDenominator: supplierItem.conversionDenominator,
      packSizeMilli: supplierItem.packSizeMilli,
      orderedQuantityMilli: 2000,
      unitCostMinor: supplierItem.quotedUnitCostMinor,
      minimumOrderQuantityMilli: supplierItem.minimumOrderQuantityMilli
    }]
  }, supplier);
  const ordered = markPurchaseOrderOrdered(
    approvePurchaseOrder(purchaseOrder, { actorId: "demo-owner", at }),
    { actorId: "demo-owner", at }
  );
  const received = receivePurchaseOrder(ordered, {
    receiptId: "ajv-receipt-001",
    receivedAt: at,
    lines: [{ lineId: "ajv-line-001", quantityMilli: 1000 }]
  }, { actorId: "demo-storekeeper" });
  const returned = recordSupplierReturn(received.purchaseOrder, {
    returnId: "ajv-return-001",
    returnedAt: at,
    supplierDocumentReference: "CREDIT-NOTE-DEMO-001",
    lines: [{ lineId: "ajv-line-001", quantityMilli: 100, reason: "Daño sintético" }]
  }, { actorId: "demo-manager" });
  return {
    dataLabel: "SIMULATION",
    supplier,
    supplierItem,
    reorderProposal,
    purchaseOrder: returned.purchaseOrder,
    stockPostingEvent: received.stockPostingEvents[0],
    supplierReturnStockEvent: returned.stockPostingEvents[0]
  };
}

test("Ajv validates actual supplier, PO, receipt, return, reorder and outbox domain output", () => {
  const payload = validDomainPayload();
  assert.equal(validate(payload), true, JSON.stringify(validate.errors, null, 2));
});

test("Ajv rejects live-looking records and invalid purchase safety invariants", () => {
  const payload = validDomainPayload();
  const livePayload = structuredClone(payload);
  livePayload.dataLabel = "LIVE";
  assert.equal(validate(livePayload), false);

  const autoSubmitPayload = structuredClone(payload);
  autoSubmitPayload.reorderProposal.autoSubmit = true;
  assert.equal(validate(autoSubmitPayload), false);

  const badPackPayload = structuredClone(payload);
  badPackPayload.purchaseOrder.lines[0].packSizeMilli = 0;
  assert.equal(validate(badPackPayload), false);

  const unknownFieldPayload = structuredClone(payload);
  unknownFieldPayload.purchaseOrder.lines[0].secretLivePrice = 12;
  assert.equal(validate(unknownFieldPayload), false);
});


test("Ajv validates each real outbox lifecycle transition", () => {
  const payload = validDomainPayload();
  const pending = payload.stockPostingEvent;
  assert.equal(validate(payload), true, JSON.stringify(validate.errors, null, 2));

  const inFlight = claimStockPosting(pending, {
    workerId: "demo-schema-worker",
    at
  });
  const inFlightPayload = { ...payload, stockPostingEvent: inFlight };
  assert.equal(validate(inFlightPayload), true, JSON.stringify(validate.errors, null, 2));

  const posted = markStockPostingSucceeded(inFlight, {
    remoteMovementId: "DEMO-REMOTE-001",
    at
  });
  assert.equal(validate({ ...payload, stockPostingEvent: posted }), true,
    JSON.stringify(validate.errors, null, 2));

  const claimedForUnknown = claimStockPosting(pending, {
    workerId: "demo-schema-worker",
    at
  });
  const unknown = markStockPostingUnknown(claimedForUnknown, {
    at,
    reason: "Synthetic timeout"
  });
  assert.equal(validate({ ...payload, stockPostingEvent: unknown }), true,
    JSON.stringify(validate.errors, null, 2));

  const foundRemote = resolveUnknownStockPosting(unknown, {
    actorId: "demo-manager",
    at,
    remoteMovementId: "DEMO-REMOTE-FOUND-001"
  });
  assert.equal(validate({ ...payload, stockPostingEvent: foundRemote }), true,
    JSON.stringify(validate.errors, null, 2));

  const confirmedAbsent = resolveUnknownStockPosting(unknown, {
    actorId: "demo-manager",
    at,
    confirmedAbsent: true
  });
  assert.equal(validate({ ...payload, stockPostingEvent: confirmedAbsent }), true,
    JSON.stringify(validate.errors, null, 2));
});

test("Ajv rejects impossible movement directions and incomplete outbox states", () => {
  const payload = validDomainPayload();

  const receiptWithDecrease = structuredClone(payload);
  receiptWithDecrease.stockPostingEvent.inventoryDirection = "DECREASE";
  assert.equal(validate(receiptWithDecrease), false);

  const returnWithIncrease = structuredClone(payload);
  returnWithIncrease.supplierReturnStockEvent.inventoryDirection = "INCREASE";
  assert.equal(validate(returnWithIncrease), false);

  const postedWithoutRemoteEvidence = structuredClone(payload);
  postedWithoutRemoteEvidence.stockPostingEvent.status = "POSTED";
  assert.equal(validate(postedWithoutRemoteEvidence), false);

  const inFlightWithoutClaim = structuredClone(payload);
  inFlightWithoutClaim.stockPostingEvent.status = "IN_FLIGHT";
  assert.equal(validate(inFlightWithoutClaim), false);

  const unknownWithoutReason = structuredClone(payload);
  unknownWithoutReason.stockPostingEvent.status = "NEEDS_RECONCILIATION";
  assert.equal(validate(unknownWithoutReason), false);

  const wrongMovementIdentity = structuredClone(payload);
  wrongMovementIdentity.stockPostingEvent.movementType = "SUPPLIER_RETURN";
  assert.equal(validate(wrongMovementIdentity), false);
});


test("Ajv validates blocked and manually requeued outbox lifecycle states", () => {
  const payload = validDomainPayload();
  const pending = payload.stockPostingEvent;
  const claimed = claimStockPosting(pending, {
    workerId: "demo-schema-worker",
    at
  });
  const blocked = markStockPostingBlocked(claimed, {
    at,
    code: "ATOMIC_CAPABILITY_REQUIRED",
    reason: "Synthetic staging server does not advertise the atomic contract"
  });
  assert.equal(blocked.status, "BLOCKED");
  assert.equal(validate({ ...payload, stockPostingEvent: blocked }), true,
    JSON.stringify(validate.errors, null, 2));

  const requeued = requeueBlockedStockPosting(blocked, {
    actorId: "demo-manager",
    at,
    reason: "Atomic extension installed and staging capability verified"
  });
  assert.equal(requeued.status, "PENDING");
  assert.equal(requeued.idempotencyKey, pending.idempotencyKey);
  assert.equal(validate({ ...payload, stockPostingEvent: requeued }), true,
    JSON.stringify(validate.errors, null, 2));

  const invalidBlocked = structuredClone(payload);
  invalidBlocked.stockPostingEvent.status = "BLOCKED";
  assert.equal(validate(invalidBlocked), false);
});
