import test from "node:test";
import assert from "node:assert/strict";
import {
  reconcileUnknownStockPosting,
  ProcurementReconciliationError
} from "../integrations/flocafe/procurement/procurement-reconciliation.mjs";
import {
  createFloCafeSupplyReadAdapter,
  floCafeProcurementReasonMarker
} from "../integrations/flocafe/adapters/supply-read-adapter.mjs";

function unknownEvent() {
  return {
    eventId: "stock-posting:receipt-1:line-1",
    idempotencyKey: "koffein:procurement:receipt-1:line-1",
    movementType: "PURCHASE_RECEIPT",
    inventoryDirection: "INCREASE",
    receiptId: "receipt-1",
    purchaseOrderId: "po-1",
    supplierId: "supplier-1",
    supplyId: "supply-coffee",
    quantityMilli: 500000,
    unit: "g",
    totalCostMinor: 12500,
    currency: "MXN",
    status: "NEEDS_RECONCILIATION",
    attempts: 1,
    createdAt: "2026-12-07T12:00:00-06:00",
    unknownAt: "2026-12-07T12:05:00-06:00",
    unknownReason: "Synthetic network timeout after request",
    dataLabel: "SIMULATION"
  };
}

test("a matching read-only FloCafe movement resolves the outbox as POSTED", async () => {
  const event = unknownEvent();
  const original = structuredClone(event);
  let calls = 0;
  const result = await reconcileUnknownStockPosting(event, {
    actorId: "demo-manager",
    at: "2026-12-07T12:10:00-06:00",
    adapter: {
      inspectStockPosting: async (received, options) => {
        calls += 1;
        assert.equal(received.idempotencyKey, event.idempotencyKey);
        assert.deepEqual(options, { signal: undefined });
        return {
          status: "FOUND_MATCHING_MOVEMENT",
          safeToRetry: false,
          movement: {
            id: 9042,
            supply_id: event.supplyId,
            reason: "KOFFEIN_OS_PROCUREMENT:" + event.idempotencyKey
          }
        };
      }
    }
  });

  assert.equal(calls, 1);
  assert.equal(result.decision, "REMOTE_MOVEMENT_CONFIRMED");
  assert.equal(result.nextEvent.status, "POSTED");
  assert.equal(result.nextEvent.remoteMovementId, "9042");
  assert.equal(result.nextEvent.reconciledAs, "FOUND_REMOTE_MOVEMENT");
  assert.equal(result.nextEvent.reconciledBy, "demo-manager");
  assert.equal(result.nextEvent.reconciledAt, "2026-12-07T12:10:00-06:00");
  assert.equal(result.mayRetry, false);
  assert.equal(result.writesPerformed, false);
  assert.deepEqual(event, original, "the input event remains immutable");
});

test("a missing row in the current read snapshot does not mark the event absent or retryable", async () => {
  const event = unknownEvent();
  const result = await reconcileUnknownStockPosting(event, {
    actorId: "demo-manager",
    at: "2026-12-07T12:10:00-06:00",
    adapter: {
      inspectStockPosting: async () => ({
        status: "NOT_FOUND_IN_CURRENT_LEDGER",
        safeToRetry: false,
        message: "Read snapshot does not prove that a previous write was not committed"
      })
    }
  });

  assert.equal(result.decision, "HUMAN_CONFIRMATION_REQUIRED");
  assert.equal(result.nextEvent.status, "NEEDS_RECONCILIATION");
  assert.equal(result.nextEvent.reconciledAs, undefined);
  assert.equal(result.mayRetry, false);
  assert.equal(result.writesPerformed, false);
});

test("remote duplicate or conflicting ledger evidence is propagated without state mutation", async () => {
  const event = unknownEvent();
  const original = structuredClone(event);
  for (const code of ["DUPLICATE_REMOTE_MOVEMENTS", "REMOTE_MOVEMENT_CONFLICT"]) {
    await assert.rejects(
      () => reconcileUnknownStockPosting(event, {
        actorId: "demo-manager",
        at: "2026-12-07T12:10:00-06:00",
        adapter: {
          inspectStockPosting: async () => {
            throw Object.assign(new Error("Remote evidence conflict"), { code });
          }
        }
      }),
      error => error.code === code
    );
    assert.deepEqual(event, original);
  }
});

test("only unresolved outbox events and a read inspection adapter are accepted", async () => {
  await assert.rejects(
    () => reconcileUnknownStockPosting({ ...unknownEvent(), status: "PENDING" }, {
      adapter: { inspectStockPosting: async () => ({}) }
    }),
    error => error instanceof ProcurementReconciliationError && error.code === "OUTBOX_NOT_UNKNOWN"
  );
  await assert.rejects(
    () => reconcileUnknownStockPosting(unknownEvent(), { adapter: {} }),
    error => error.code === "READ_ADAPTER_REQUIRED"
  );
});

test("the reconciler fails closed on unsafe or unknown adapter responses", async () => {
  const event = unknownEvent();
  await assert.rejects(
    () => reconcileUnknownStockPosting(event, {
      adapter: { inspectStockPosting: async () => ({
        status: "NOT_FOUND_IN_CURRENT_LEDGER",
        safeToRetry: true
      }) }
    }),
    error => error.code === "UNSAFE_INSPECTION_RESULT"
  );
  await assert.rejects(
    () => reconcileUnknownStockPosting(event, {
      adapter: { inspectStockPosting: async () => ({
        status: "UNKNOWN",
        safeToRetry: false
      }) }
    }),
    error => error.code === "UNKNOWN_INSPECTION_STATUS"
  );
});

test("a found ledger row without a stable remote ID cannot acknowledge the outbox", async () => {
  const event = unknownEvent();
  await assert.rejects(
    () => reconcileUnknownStockPosting(event, {
      actorId: "demo-manager",
      at: "2026-12-07T12:10:00-06:00",
      adapter: { inspectStockPosting: async () => ({
        status: "FOUND_MATCHING_MOVEMENT",
        safeToRetry: false,
        movement: { id: null }
      }) }
    }),
    error => error.code === "REMOTE_MOVEMENT_ID_INVALID"
  );
  assert.equal(event.status, "NEEDS_RECONCILIATION");
});


test("the full read-only adapter reconciles receipts and supplier returns with GET only", async () => {
  const scenarios = [
    {
      id: "receipt",
      event: unknownEvent(),
      movementType: "receive",
      quantityDelta: 500,
      expectedStatus: "POSTED"
    },
    {
      id: "return",
      event: {
        ...unknownEvent(),
        eventId: "stock-return:return-1:line-1",
        idempotencyKey: "koffein:procurement:return:return-1:line-1",
        movementType: "SUPPLIER_RETURN",
        inventoryDirection: "DECREASE",
        receiptId: undefined,
        returnId: "return-1",
        quantityMilli: 250000
      },
      movementType: "adjustment",
      quantityDelta: -250,
      expectedStatus: "POSTED"
    }
  ];

  for (const [index, scenario] of scenarios.entries()) {
    const calls = [];
    const adapter = createFloCafeSupplyReadAdapter({
      baseUrl: "http://127.0.0.1:3001",
      getAccessToken: async () => "synthetic-staff-token",
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({
            movements: [{
              id: 9500 + index,
              supply_id: scenario.event.supplyId,
              reference_type: null,
              reference_id: null,
              movement_type: scenario.movementType,
              quantity_delta: scenario.quantityDelta,
              unit: scenario.event.unit,
              stock_after: index === 0 ? 750 : 250,
              reason: floCafeProcurementReasonMarker(scenario.event.idempotencyKey)
            }],
            nextCursor: null
          })
        };
      }
    });

    const result = await reconcileUnknownStockPosting(scenario.event, {
      adapter,
      actorId: "demo-manager",
      at: "2026-12-07T12:20:00-06:00"
    });

    assert.equal(result.decision, "REMOTE_MOVEMENT_CONFIRMED");
    assert.equal(result.nextEvent.status, scenario.expectedStatus);
    assert.equal(result.nextEvent.reconciledAs, "FOUND_REMOTE_MOVEMENT");
    assert.equal(result.writesPerformed, false);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].options.method, "GET");
    assert.match(calls[0].url, /\/api\/supplies\/movements\?/);
  }
});
