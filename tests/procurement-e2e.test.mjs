import test from "node:test";
import assert from "node:assert/strict";
import {
  createSupplier,
  createPurchaseOrder,
  approvePurchaseOrder,
  markPurchaseOrderOrdered,
  receivePurchaseOrder,
  recordSupplierReturn,
  claimStockPosting,
  markStockPostingSucceeded,
  markStockPostingUnknown,
  resolveUnknownStockPosting
} from "../integrations/flocafe/procurement/procurement-domain.mjs";

const timestamp = (day, hour = "12:00:00") => `2026-12-${String(day).padStart(2,"0")}T${hour}-06:00`;

test("end-to-end procurement: supplier → PO → partial receipt → reconciled stock events → full receipt → idempotent replay", () => {
  const supplier = createSupplier({
    supplierId: "demo-e2e-supplier",
    name: "Proveedor E2E — SIMULACIÓN",
    currency: "MXN",
    leadTimeDays: 2,
    dataLabel: "SIMULATION"
  });

  let order = createPurchaseOrder({
    purchaseOrderId: "demo-e2e-po",
    supplierId: supplier.supplierId,
    currency: "MXN",
    createdAt: timestamp(7),
    createdBy: "demo-manager",
    dataLabel: "SIMULATION",
    lines: [
      {
        lineId: "coffee",
        supplyId: "demo-coffee-beans",
        itemLabel: "Café de prueba",
        purchaseUnit: "KG",
        baseUnit: "G",
        conversionNumerator: 1000,
        conversionDenominator: 1,
        orderedQuantityMilli: 2000,
        unitCostMinor: 18000
      },
      {
        lineId: "milk",
        supplyId: "demo-milk",
        itemLabel: "Leche de prueba",
        purchaseUnit: "L",
        baseUnit: "ML",
        conversionNumerator: 1000,
        conversionDenominator: 1,
        orderedQuantityMilli: 5000,
        unitCostMinor: 3200
      }
    ]
  }, supplier);

  order = approvePurchaseOrder(order,{actorId:"demo-owner",at:timestamp(7,"12:01:00")});
  order = markPurchaseOrderOrdered(order,{actorId:"demo-owner",at:timestamp(7,"12:02:00")});
  assert.equal(order.status,"ORDERED");

  const partialInput = {
    receiptId:"demo-e2e-receipt-partial",
    receivedAt:timestamp(8),
    lines:[
      {lineId:"coffee",quantityMilli:500},
      {lineId:"milk",quantityMilli:2500}
    ]
  };
  const partial = receivePurchaseOrder(order,partialInput,{actorId:"demo-storekeeper"});
  order = partial.purchaseOrder;
  assert.equal(order.status,"PARTIALLY_RECEIVED");
  assert.equal(partial.stockPostingEvents.length,2);
  assert.deepEqual(partial.stockPostingEvents.map(e=>e.quantityMilli),[500000,2500000]);
  assert.ok(partial.stockPostingEvents.every(e=>e.status==="PENDING"));

  // Coffee write times out after the remote request. Reconcile before any retry.
  let coffeeEvent = claimStockPosting(partial.stockPostingEvents[0],{
    workerId:"demo-outbox-worker",at:timestamp(8,"12:01:00")
  });
  coffeeEvent = markStockPostingUnknown(coffeeEvent,{
    at:timestamp(8,"12:02:00"),reason:"Synthetic timeout after request submission"
  });
  assert.equal(coffeeEvent.status,"NEEDS_RECONCILIATION");
  assert.throws(
    ()=>claimStockPosting(coffeeEvent,{workerId:"demo-outbox-worker",at:timestamp(8,"12:03:00")}),
    error=>error.code==="OUTBOX_NOT_PENDING"
  );

  coffeeEvent = resolveUnknownStockPosting(coffeeEvent,{
    actorId:"demo-manager",at:timestamp(8,"12:04:00"),confirmedAbsent:true
  });
  coffeeEvent = claimStockPosting(coffeeEvent,{
    workerId:"demo-outbox-worker",at:timestamp(8,"12:05:00")
  });
  coffeeEvent = markStockPostingSucceeded(coffeeEvent,{
    remoteMovementId:"DEMO-MOVEMENT-COFFEE-1",at:timestamp(8,"12:06:00")
  });

  let milkEvent = claimStockPosting(partial.stockPostingEvents[1],{
    workerId:"demo-outbox-worker",at:timestamp(8,"12:01:00")
  });
  milkEvent = markStockPostingSucceeded(milkEvent,{
    remoteMovementId:"DEMO-MOVEMENT-MILK-1",at:timestamp(8,"12:02:00")
  });

  // Retrying the same receipt produces no additional inventory events.
  const partialReplay = receivePurchaseOrder(order,partialInput,{actorId:"demo-storekeeper"});
  assert.equal(partialReplay.duplicate,true);
  assert.equal(partialReplay.stockPostingEvents.length,0);
  assert.equal(partialReplay.purchaseOrder.lines[0].receivedQuantityMilli,500);
  assert.equal(partialReplay.purchaseOrder.lines[1].receivedQuantityMilli,2500);

  const finalInput = {
    receiptId:"demo-e2e-receipt-final",
    receivedAt:timestamp(9),
    lines:[
      {lineId:"coffee",quantityMilli:1500},
      {lineId:"milk",quantityMilli:2500}
    ]
  };
  const finalReceipt = receivePurchaseOrder(order,finalInput,{actorId:"demo-storekeeper"});
  order = finalReceipt.purchaseOrder;
  assert.equal(order.status,"RECEIVED");
  assert.equal(order.lines[0].receivedQuantityMilli,2000);
  assert.equal(order.lines[1].receivedQuantityMilli,5000);
  assert.equal(finalReceipt.stockPostingEvents.length,2);

  // The final receipt can also be replayed without changing the received totals.
  const finalReplay = receivePurchaseOrder(order,finalInput,{actorId:"demo-storekeeper"});
  assert.equal(finalReplay.duplicate,true);
  assert.equal(finalReplay.stockPostingEvents.length,0);
  assert.equal(finalReplay.purchaseOrder.receipts.length,2);

  const allMovementEvents = [
    ...partial.stockPostingEvents,
    ...finalReceipt.stockPostingEvents
  ];
  assert.equal(allMovementEvents.length,4);
  assert.equal(new Set(allMovementEvents.map(e=>e.idempotencyKey)).size,4);
  assert.equal(new Set([coffeeEvent.remoteMovementId,milkEvent.remoteMovementId]).size,2);
  assert.equal(coffeeEvent.attempts,2);
  assert.equal(milkEvent.attempts,1);
  assert.ok([coffeeEvent,milkEvent].every(e=>e.status==="POSTED"));
  assert.equal(order.dataLabel,"SIMULATION");

  // Return a damaged portion to the supplier; it must create a stock decrease and a credit snapshot.
  const supplierReturnInput = {
    returnId:"demo-e2e-return-1",
    returnedAt:timestamp(10),
    supplierDocumentReference:"NOTA-CREDITO-DEMO-002",
    lines:[{lineId:"coffee",quantityMilli:250,reason:"Empaque dañado — SIMULACIÓN"}]
  };
  const supplierReturn = recordSupplierReturn(order,supplierReturnInput,{actorId:"demo-manager"});
  order = supplierReturn.purchaseOrder;
  assert.equal(order.lines[0].receivedQuantityMilli,2000);
  assert.equal(order.lines[0].returnedQuantityMilli,250);
  assert.equal(supplierReturn.supplierReturn.creditTotalMinor,4500);
  assert.equal(supplierReturn.stockPostingEvents[0].movementType,"SUPPLIER_RETURN");
  assert.equal(supplierReturn.stockPostingEvents[0].inventoryDirection,"DECREASE");
  assert.equal(supplierReturn.stockPostingEvents[0].quantityMilli,250000);
  const returnReplay = recordSupplierReturn(order,supplierReturnInput,{actorId:"demo-manager"});
  assert.equal(returnReplay.duplicate,true);
  assert.equal(returnReplay.stockPostingEvents.length,0);
  assert.equal(returnReplay.purchaseOrder.lines[0].returnedQuantityMilli,250);
});
