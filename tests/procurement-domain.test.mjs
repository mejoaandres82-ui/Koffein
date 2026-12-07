import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ProcurementError,
  createSupplier,
  createPurchaseOrder,
  createSupplierItem,
  buildReorderProposal,
  approvePurchaseOrder,
  markPurchaseOrderOrdered,
  cancelPurchaseOrder,
  receivePurchaseOrder,
  recordSupplierReturn,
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

test("purchase orders must be multiples of the supplier pack size", () => {
  assert.throws(() => createPurchaseOrder({
    ...poInput,
    lines: [{ ...poInput.lines[0], packSizeMilli: 1000, orderedQuantityMilli: 1500 }]
  }, supplier), error => error instanceof ProcurementError && error.code === "PACK_SIZE_MISMATCH");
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


test("supplier item snapshots SKU, pack, unit conversion and quoted cost", () => {
  const item = createSupplierItem({
    supplierItemId: "demo-supplier-item-coffee",
    supplyId: "demo-supply-coffee",
    supplierSku: "BEAN-001",
    itemLabel: "Café de ejemplo",
    purchaseUnit: "KG",
    baseUnit: "G",
    conversionNumerator: 1000,
    conversionDenominator: 1,
    packSizeMilli: 1000,
    minimumOrderQuantityMilli: 2000,
    quotedUnitCostMinor: 18000,
    currency: "MXN",
    priceEffectiveAt: at,
    quoteReference: "QUOTE-DEMO-001",
    dataLabel: "SIMULATION"
  }, supplier);
  assert.equal(item.supplierId,supplier.supplierId);
  assert.equal(item.packSizeMilli,1000);
  assert.equal(item.minimumOrderQuantityMilli,2000);
  assert.equal(item.quotedUnitCostMinor,18000);
  assert.equal(item.dataLabel,"SIMULATION");
});

test("reorder advisor rounds to pack size and MOQ without submitting an order", () => {
  const item = createSupplierItem({
    supplierItemId: "demo-supplier-item-milk",
    supplyId: "demo-supply-milk",
    supplierSku: "MILK-001",
    itemLabel: "Leche de ejemplo",
    purchaseUnit: "L",
    baseUnit: "ML",
    conversionNumerator: 1000,
    conversionDenominator: 1,
    packSizeMilli: 1000,
    minimumOrderQuantityMilli: 3000,
    quotedUnitCostMinor: 3200,
    currency: "MXN",
    priceEffectiveAt: at,
    dataLabel: "SIMULATION"
  }, supplier);
  const proposal = buildReorderProposal({
    supplierItem: item,
    onHandQuantityMilli: 1500000,
    averageDailyConsumptionMilli: 1000000,
    leadTimeDays: 2,
    safetyDays: 1,
    minimumStockMilli: 500000,
    dataLabel: "SIMULATION"
  });
  assert.equal(proposal.status,"SUGGESTED");
  assert.equal(proposal.targetQuantityMilli,3500000);
  assert.equal(proposal.rawRequiredBaseQuantityMilli,2000000);
  assert.equal(proposal.baseUnit,"ML");
  assert.equal(proposal.requiredPurchaseQuantityMilliBeforePack,2000);
  assert.equal(proposal.recommendedOrderQuantityMilli,3000);
  assert.equal(proposal.recommendedPurchaseUnit,"L");
  assert.equal(proposal.estimatedCostMinor,9600);
  assert.equal(proposal.requiresApproval,true);
  assert.equal(proposal.autoSubmit,false);
});

test("reorder advisor returns no-action when stock covers lead time and safety demand", () => {
  const item = createSupplierItem({
    supplierItemId:"demo-supplier-item-tea",supplyId:"demo-tea",supplierSku:"TEA-001",
    itemLabel:"Té de ejemplo",purchaseUnit:"KG",baseUnit:"G",
    conversionNumerator:1000,conversionDenominator:1,packSizeMilli:1000,
    minimumOrderQuantityMilli:1000,quotedUnitCostMinor:10000,currency:"MXN",
    priceEffectiveAt:at,dataLabel:"SIMULATION"
  },supplier);
  const proposal = buildReorderProposal({
    supplierItem:item,onHandQuantityMilli:8000000,averageDailyConsumptionMilli:500000,
    leadTimeDays:3,safetyDays:2,minimumStockMilli:1000000
  });
  assert.equal(proposal.status,"NO_ACTION");
  assert.equal(proposal.recommendedOrderQuantityMilli,0);
  assert.equal(proposal.autoSubmit,false);
});

test("reorder advisor rejects invalid stock and negative planning horizons", () => {
  const item = createSupplierItem({
    supplierItemId:"demo-supplier-item-oats",supplyId:"demo-oats",supplierSku:"OATS-001",
    itemLabel:"Avena de ejemplo",purchaseUnit:"KG",baseUnit:"G",
    conversionNumerator:1000,conversionDenominator:1,packSizeMilli:1000,
    minimumOrderQuantityMilli:1000,quotedUnitCostMinor:7000,currency:"MXN",
    priceEffectiveAt:at,dataLabel:"SIMULATION"
  },supplier);
  assert.throws(()=>buildReorderProposal({
    supplierItem:item,onHandQuantityMilli:-1,averageDailyConsumptionMilli:100,
    leadTimeDays:2
  }),error=>error.code==="INVALID_AMOUNT");
  assert.throws(()=>buildReorderProposal({
    supplierItem:item,onHandQuantityMilli:100,averageDailyConsumptionMilli:100,
    leadTimeDays:-1
  }),error=>error.code==="INVALID_LEAD_TIME");
});


test("procurement schema covers supplier-item and reorder-proposal contracts", () => {
  const schema = JSON.parse(readFileSync(
    new URL("../contracts/koffein-os/v1/procurement.schema.json", import.meta.url),
    "utf8"
  ));
  assert.ok(schema.$defs.SupplierItem);
  assert.ok(schema.$defs.ReorderProposal);
  assert.deepEqual(schema.properties.supplierItem, { "$ref": "#/$defs/SupplierItem" });
  assert.deepEqual(schema.properties.reorderProposal, { "$ref": "#/$defs/ReorderProposal" });
  assert.equal(schema.$defs.ReorderProposal.properties.requiresApproval.const, true);
  assert.equal(schema.$defs.ReorderProposal.properties.autoSubmit.const, false);
});


test("supplier, PO, receipt and outbox domain objects match their closed JSON Schema contracts", () => {
  const schema = JSON.parse(readFileSync(
    new URL("../contracts/koffein-os/v1/procurement.schema.json", import.meta.url),
    "utf8"
  ));
  function resolveRef(ref) {
    return ref.slice(2).split("/").reduce((value,key)=>value[key],schema);
  }
  function assertShape(definition,value,label) {
    const resolved=definition.$ref?resolveRef(definition.$ref):definition;
    if(resolved.type!=="object" || !value || typeof value!=="object" || Array.isArray(value)) return;
    for(const key of resolved.required||[]) {
      assert.ok(Object.hasOwn(value,key),label+" missing "+key);
    }
    if(resolved.additionalProperties===false) {
      for(const key of Object.keys(value)) {
        assert.ok(Object.hasOwn(resolved.properties||{},key),label+" has unexpected "+key);
      }
    }
    for(const [key,child] of Object.entries(resolved.properties||{})) {
      if(!Object.hasOwn(value,key)) continue;
      const childSchema=child.$ref?resolveRef(child.$ref):child;
      if(childSchema.type==="object") assertShape(child,value[key],label+"."+key);
      if(childSchema.type==="array" && Array.isArray(value[key])) {
        for(let i=0;i<value[key].length;i++) assertShape(childSchema.items,value[key][i],label+"."+key+"["+i+"]");
      }
    }
  }

  const supplier=createSupplier({
    supplierId:"schema-supplier",name:"Proveedor schema demo",currency:"MXN",
    leadTimeDays:2,paymentTerms:"SIMULACIÓN",dataLabel:"SIMULATION"
  });
  const item=createSupplierItem({
    supplierItemId:"schema-item",supplyId:"schema-supply",supplierSku:"SKU-1",
    itemLabel:"Insumo demo",purchaseUnit:"KG",baseUnit:"G",
    conversionNumerator:1000,conversionDenominator:1,
    packSizeMilli:1000,minimumOrderQuantityMilli:2000,
    quotedUnitCostMinor:12000,currency:"MXN",priceEffectiveAt:at,
    quoteReference:"QUOTE-DEMO",dataLabel:"SIMULATION"
  },supplier);
  const proposal=buildReorderProposal({
    supplierItem:item,onHandQuantityMilli:0,averageDailyConsumptionMilli:100000,
    leadTimeDays:2,safetyDays:1,minimumStockMilli:0,dataLabel:"SIMULATION"
  });
  const po=createPurchaseOrder({
    purchaseOrderId:"schema-po",supplierId:supplier.supplierId,currency:"MXN",
    createdAt:at,createdBy:"demo-manager",dataLabel:"SIMULATION",
    lines:[{
      lineId:"schema-line",supplyId:item.supplyId,itemLabel:item.itemLabel,supplierSku:item.supplierSku,
      purchaseUnit:item.purchaseUnit,baseUnit:item.baseUnit,
      conversionNumerator:item.conversionNumerator,conversionDenominator:item.conversionDenominator,
      packSizeMilli:item.packSizeMilli,orderedQuantityMilli:2000,
      unitCostMinor:item.quotedUnitCostMinor,minimumOrderQuantityMilli:item.minimumOrderQuantityMilli
    }]
  },supplier);
  const ordered=markPurchaseOrderOrdered(
    approvePurchaseOrder(po,{actorId:"demo-owner",at}),
    {actorId:"demo-owner",at}
  );
  const received=receivePurchaseOrder(ordered,{
    receiptId:"schema-receipt",receivedAt:at,
    lines:[{lineId:"schema-line",quantityMilli:1000}]
  },{actorId:"demo-storekeeper"});
  const event=received.stockPostingEvents[0];

  const supplierReturn=recordSupplierReturn(received.purchaseOrder,{
    returnId:"schema-return",returnedAt:at,
    supplierDocumentReference:"CREDIT-DEMO-001",
    lines:[{lineId:"schema-line",quantityMilli:100,reason:"Daño sintético"}]
  },{actorId:"demo-manager"});
  const returnEvent=supplierReturn.stockPostingEvents[0];

  assertShape(schema.properties.supplier,supplier,"supplier");
  assertShape(schema.properties.purchaseOrder,supplierReturn.purchaseOrder,"purchaseOrder");
  assertShape(schema.$defs.SupplierItem,item,"supplierItem");
  assertShape(schema.$defs.ReorderProposal,proposal,"reorderProposal");
  assertShape(schema.$defs.StockPostingEvent,event,"stockPostingEvent");
  assertShape(schema.$defs.StockPostingEvent,returnEvent,"supplierReturnStockEvent");
});


test("supplier returns cannot exceed received quantities and create an inventory decrease", () => {
  const first = receivePurchaseOrder(openedOrder(), {
    receiptId:"demo-return-receipt",
    receivedAt:at,
    lines:[{lineId:"line-coffee",quantityMilli:1000}]
  }, {actorId:"demo-storekeeper"});
  const returned = recordSupplierReturn(first.purchaseOrder,{
    returnId:"demo-return-1",
    returnedAt:"2026-12-08T13:00:00-06:00",
    supplierDocumentReference:"NOTA-CREDITO-DEMO-001",
    lines:[{lineId:"line-coffee",quantityMilli:250,reason:"Empaque dañado — SIMULACIÓN"}]
  },{actorId:"demo-manager"});
  assert.equal(returned.purchaseOrder.lines[0].receivedQuantityMilli,1000);
  assert.equal(returned.purchaseOrder.lines[0].returnedQuantityMilli,250);
  assert.equal(returned.supplierReturn.creditTotalMinor,4500);
  assert.equal(returned.stockPostingEvents.length,1);
  assert.equal(returned.stockPostingEvents[0].movementType,"SUPPLIER_RETURN");
  assert.equal(returned.stockPostingEvents[0].inventoryDirection,"DECREASE");
  assert.equal(returned.stockPostingEvents[0].quantityMilli,250000);
  assert.equal(returned.stockPostingEvents[0].idempotencyKey,"koffein:procurement:return:demo-return-1:line-coffee");
  assert.throws(()=>recordSupplierReturn(returned.purchaseOrder,{
    returnId:"demo-return-over",
    returnedAt:"2026-12-08T14:00:00-06:00",
    lines:[{lineId:"line-coffee",quantityMilli:751,reason:"Exceso"}]
  },{actorId:"demo-manager"}),error=>error.code==="OVER_RETURN");
});

test("supplier return replay is idempotent and conflicting reuse is rejected", () => {
  const first = receivePurchaseOrder(openedOrder(), {
    receiptId:"demo-return-replay-receipt",receivedAt:at,
    lines:[{lineId:"line-coffee",quantityMilli:1000}]
  }, {actorId:"demo-storekeeper"});
  const input={
    returnId:"demo-return-replay",
    returnedAt:"2026-12-08T13:00:00-06:00",
    lines:[{lineId:"line-coffee",quantityMilli:250,reason:"Producto incorrecto"}]
  };
  const created=recordSupplierReturn(first.purchaseOrder,input,{actorId:"demo-manager"});
  const replay=recordSupplierReturn(created.purchaseOrder,input,{actorId:"demo-manager"});
  assert.equal(replay.duplicate,true);
  assert.equal(replay.stockPostingEvents.length,0);
  assert.equal(replay.purchaseOrder.lines[0].returnedQuantityMilli,250);
  assert.throws(()=>recordSupplierReturn(created.purchaseOrder,{
    ...input,lines:[{lineId:"line-coffee",quantityMilli:300,reason:"Producto incorrecto"}]
  },{actorId:"demo-manager"}),error=>error.code==="IDEMPOTENCY_CONFLICT");
});
