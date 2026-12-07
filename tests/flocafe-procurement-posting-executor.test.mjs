import test from "node:test";
import assert from "node:assert/strict";
import {
  createSupplier,
  createPurchaseOrder,
  approvePurchaseOrder,
  markPurchaseOrderOrdered,
  receivePurchaseOrder,
  claimStockPosting,
  markStockPostingBlocked,
  requeueBlockedStockPosting
} from "../integrations/flocafe/procurement/procurement-domain.mjs";
import { postPendingStockPosting } from "../integrations/flocafe/procurement/procurement-posting-executor.mjs";
const at = "2026-12-07T12:00:00-06:00";

function pendingEvent() {
  const supplier = createSupplier({
    supplierId: "posting-supplier",
    name: "Supplier staging verified",
    currency: "MXN",
    leadTimeDays: 1,
    dataLabel: "VERIFIED"
  });
  let order = createPurchaseOrder({
    purchaseOrderId: "posting-po",
    supplierId: supplier.supplierId,
    currency: "MXN",
    createdAt: at,
    createdBy: "owner",
    dataLabel: "VERIFIED",
    lines: [{
      lineId: "coffee",
      supplyId: "sup_demo_coffee",
      itemLabel: "Coffee beans",
      purchaseUnit: "KG",
      baseUnit: "G",
      conversionNumerator: 1000,
      conversionDenominator: 1,
      orderedQuantityMilli: 1000,
      unitCostMinor: 12000
    }]
  }, supplier);
  order = approvePurchaseOrder(order, { actorId: "owner", at });
  order = markPurchaseOrderOrdered(order, { actorId: "owner", at });
  return receivePurchaseOrder(order, {
    receiptId: "posting-receipt",
    receivedAt: at,
    lines: [{ lineId: "coffee", quantityMilli: 1000 }]
  }, { actorId: "storekeeper" }).stockPostingEvents[0];
}

test("verified staging event becomes POSTED after the adapter confirms a remote movement", async () => {
  const event = pendingEvent();
  const result = await postPendingStockPosting(event, {
    workerId: "posting-worker",
    claimedAt: "2026-12-07T12:01:00-06:00",
    completedAt: "2026-12-07T12:01:02-06:00",
    adapter: {
      postStockMovement: async claimed => {
        assert.equal(claimed.status, "IN_FLIGHT");
        return { status: "POSTED", remoteMovementId: "812", writesPerformed: true };
      }
    }
  });

  assert.equal(result.decision, "POSTED");
  assert.equal(result.nextEvent.status, "POSTED");
  assert.equal(result.nextEvent.remoteMovementId, "812");
  assert.equal(result.automaticRetry, false);
});

test("preflight capability or approval rejection becomes BLOCKED, not NEEDS_RECONCILIATION", async () => {
  const event = pendingEvent();
  const result = await postPendingStockPosting(event, {
    workerId: "posting-worker",
    claimedAt: "2026-12-07T12:01:00-06:00",
    completedAt: "2026-12-07T12:01:02-06:00",
    adapter: {
      postStockMovement: async () => {
        throw Object.assign(new Error("Atomic FloCafe contract is not installed"), {
          code: "ATOMIC_CAPABILITY_REQUIRED"
        });
      }
    }
  });
  assert.equal(result.decision, "BLOCKED_NOT_APPLIED");
  assert.equal(result.nextEvent.status, "BLOCKED");
  assert.equal(result.nextEvent.blockedCode, "ATOMIC_CAPABILITY_REQUIRED");
  assert.equal(result.remoteMutationPossible, false);
  assert.equal(result.automaticRetry, false);

});

test("an explicit 4xx non-application remains BLOCKED and never auto-retries", async () => {
  const event = pendingEvent();
  const result = await postPendingStockPosting(event, {
    workerId: "posting-worker",
    claimedAt: "2026-12-07T12:01:00-06:00",
    completedAt: "2026-12-07T12:01:02-06:00",
    adapter: {
      postStockMovement: async () => {
        throw Object.assign(new Error("Missing supplies:write scope"), {
          code: "missing_scope",
          details: { outcome: "NOT_APPLIED", writeAttempted: true, status: 403 }
        });
      }
    }
  });
  assert.equal(result.nextEvent.status, "BLOCKED");
  assert.equal(result.remoteMutationPossible, false);
});

test("a timeout or 5xx after POST becomes NEEDS_RECONCILIATION", async () => {
  for (const failure of [
    Object.assign(new Error("socket reset"), { code: "TRANSPORT_OUTCOME_UNKNOWN", details: { outcome: "UNKNOWN" } }),
    Object.assign(new Error("server failure"), { code: "SERVER_OUTCOME_UNKNOWN", details: { outcome: "UNKNOWN", status: 500 } }),
    Object.assign(new Error("body mismatch"), { code: "REMOTE_RESPONSE_UNKNOWN", details: { outcome: "UNKNOWN", writeAttempted: true } })
  ]) {
    const event = pendingEvent();
    let calls = 0;
    const result = await postPendingStockPosting(event, {
      workerId: "posting-worker",
      claimedAt: "2026-12-07T12:01:00-06:00",
      completedAt: "2026-12-07T12:01:02-06:00",
      adapter: { postStockMovement: async () => { calls += 1; throw failure; } }
    });
    assert.equal(calls, 1);
    assert.equal(result.decision, "REMOTE_OUTCOME_UNKNOWN");
    assert.equal(result.nextEvent.status, "NEEDS_RECONCILIATION");
    assert.equal(result.remoteMutationPossible, true);
    assert.equal(result.automaticRetry, false);
  }
});

test("BLOCKED events require an accountable operator before returning to PENDING", () => {
  const event = pendingEvent();
  const claimed = claimStockPosting(event, {
    workerId: "posting-worker",
    at: "2026-12-07T12:00:30-06:00"
  });
  const blocked = markStockPostingBlocked(claimed, {
    at: "2026-12-07T12:01:00-06:00",
    code: "ATOMIC_CAPABILITY_REQUIRED",
    reason: "The staging POS has not installed the upstream extension"
  });
  assert.throws(
    () => requeueBlockedStockPosting(blocked, {
      actorId: "",
      at: "2026-12-07T12:02:00-06:00",
      reason: "retry"
    }),
    error => error.code === "INVALID_FIELD"
  );
  const requeued = requeueBlockedStockPosting(blocked, {
    actorId: "demo-manager",
    at: "2026-12-07T12:02:00-06:00",
    reason: "Atomic v141 extension installed and capability verified"
  });
  assert.equal(requeued.status, "PENDING");
  assert.equal(requeued.requeuedBy, "demo-manager");
  assert.equal(requeued.requeueReason, "Atomic v141 extension installed and capability verified");
  assert.equal(requeued.idempotencyKey, event.idempotencyKey, "the stable key is never rotated");
});


test("an unpersistable remote movement ID remains unknown instead of leaving IN_FLIGHT", async () => {
  const event = pendingEvent();
  const result = await postPendingStockPosting(event, {
    workerId: "posting-worker",
    claimedAt: "2026-12-07T12:01:00-06:00",
    completedAt: "2026-12-07T12:01:02-06:00",
    adapter: {
      postStockMovement: async () => ({
        status: "POSTED",
        remoteMovementId: "R".repeat(161)
      })
    }
  });
  assert.equal(result.nextEvent.status, "NEEDS_RECONCILIATION");
  assert.equal(result.decision, "REMOTE_OUTCOME_UNKNOWN");
  assert.equal(result.automaticRetry, false);
});
