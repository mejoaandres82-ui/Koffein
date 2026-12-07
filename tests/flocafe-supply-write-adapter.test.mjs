import test from "node:test";
import assert from "node:assert/strict";
import {
  createFloCafeSupplyWriteAdapter,
  FloCafeSupplyWriteError
} from "../integrations/flocafe/adapters/supply-write-adapter.mjs";

const approval = {
  ownerApproved: true,
  stagingVerified: true,
  liveEnabled: false,
  dataLabel: "STAGING_VERIFIED",
  externalSystem: "koffein",
  supplyMappings: {
    "sup_demo_coffee": {
      status: "APPROVED",
      supplyId: "sup_demo_coffee",
      approvedBy: "demo-owner",
      approvedAt: "2026-12-07T12:00:00-06:00",
      baseUnit: "g",
      evidence: "Synthetic FloCafe GET /api/supplies/sup_demo_coffee snapshot"
    }
  }
};

function response(status, payload, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: name => headers[name] ?? null },
    text: async () => JSON.stringify(payload)
  };
}

function capability() {
  return {
    openapi: "3.0.3",
    paths: {
      "/supplies/{id}/movements": {
        post: {
          "x-required-scope": "supplies:write",
          "x-idempotency-mode": "transactional-ledger-v1",
          "x-durable-ledger-reference": "integration_supply_posting"
        }
      }
    }
  };
}

function receipt() {
  return {
    eventId: "stock-posting:receipt-1:line-1",
    idempotencyKey: "koffein:procurement:receipt-1:line-1",
    movementType: "PURCHASE_RECEIPT",
    inventoryDirection: "INCREASE",
    supplyId: "sup_demo_coffee",
    quantityMilli: 500000,
    unit: "g",
    totalCostMinor: 12500,
    currency: "MXN",
    dataLabel: "VERIFIED"
  };
}

function supplierReturn() {
  return {
    eventId: "stock-return:return-1:line-1",
    idempotencyKey: "koffein:procurement:return:return-1:line-1",
    movementType: "SUPPLIER_RETURN",
    inventoryDirection: "DECREASE",
    supplyId: "sup_demo_coffee",
    quantityMilli: 250000,
    unit: "g",
    totalCostMinor: 6250,
    currency: "MXN",
    dataLabel: "VERIFIED"
  };
}

test("writes are disabled by default and no request is sent", async () => {
  let calls = 0;
  const adapter = createFloCafeSupplyWriteAdapter({
    baseUrl: "http://127.0.0.1:3001",
    getAccessToken: async () => "key",
    fetchImpl: async () => { calls += 1; return response(200, capability()); }
  });
  assert.equal(adapter.capabilities.defaultMode, "DISABLED");
  assert.equal(adapter.capabilities.writeMovements, false);
  await assert.rejects(
    () => adapter.postStockMovement(receipt()),
    error => error.code === "WRITE_DISABLED"
  );
  assert.equal(calls, 0);
});

test("STAGING requires explicit approval and permanently disabled live writes", () => {
  assert.throws(() => createFloCafeSupplyWriteAdapter({
    baseUrl: "http://127.0.0.1:3001",
    getAccessToken: async () => "key",
    mode: "STAGING"
  }), error => error.code === "STAGING_APPROVAL_REQUIRED");

  for (const change of [
    { liveEnabled: true },
    { ownerApproved: false },
    { stagingVerified: false },
    { dataLabel: "SIMULATION" },
    { externalSystem: "website" }
  ]) {
    assert.throws(() => createFloCafeSupplyWriteAdapter({
      baseUrl: "http://127.0.0.1:3001",
      getAccessToken: async () => "key",
      mode: "STAGING",
      approval: { ...approval, ...change }
    }), error => error.code === "STAGING_APPROVAL_REQUIRED");
  }
});

test("the server must advertise the transactional idempotency contract before writes", async () => {
  for (const openapi of [
    { paths: {} },
    { paths: { "/supplies/{id}/movements": { post: {
      "x-required-scope": "supplies:write",
      "x-idempotency-mode": "request-cache",
      "x-durable-ledger-reference": "integration_supply_posting"
    } } } },
    { paths: { "/supplies/{id}/movements": { post: {
      "x-required-scope": "inventory:write",
      "x-idempotency-mode": "transactional-ledger-v1",
      "x-durable-ledger-reference": "integration_supply_posting"
    } } } }
  ]) {
    const adapter = createFloCafeSupplyWriteAdapter({
      baseUrl: "http://127.0.0.1:3001",
      getAccessToken: async () => "key",
      mode: "STAGING",
      approval,
      fetchImpl: async () => response(200, openapi)
    });
    await assert.rejects(
      () => adapter.postStockMovement(receipt()),
      error => error.code === "ATOMIC_CAPABILITY_REQUIRED"
    );
  }
});

test("a purchase receipt posts a positive receive with exact integer-minor cost and a stable key", async () => {
  const calls = [];
  const adapter = createFloCafeSupplyWriteAdapter({
    baseUrl: "http://127.0.0.1:3001",
    getAccessToken: async () => "staging-key",
    mode: "STAGING",
    approval,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith("/openapi.json")) return response(200, capability());
      return response(201, {
        movement: {
          id: 321,
          supply_id: "sup_demo_coffee",
          movement_type: "receive",
          quantity_delta: 500,
          unit: "g",
          reference_type: "integration_supply_posting",
          reference_id: "koffein:" + receipt().idempotencyKey,
          reason: "KOFFEIN_OS_PROCUREMENT:koffein:procurement:receipt-1:line-1"
        }
      });
    }
  });
  const result = await adapter.postStockMovement(receipt());
  assert.equal(result.status, "POSTED");
  assert.equal(result.remoteMovementId, "321");
  assert.equal(calls.length, 2);
  assert.equal(calls[1].options.method, "POST");
  assert.equal(calls[1].options.headers["Idempotency-Key"], receipt().idempotencyKey);
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    movement_type: "receive",
    quantity: 500,
    unit: "g",
    currency: "MXN",
    total_cost_minor: 12500
  });
  assert.equal(result.writesPerformed, true);
});

test("a supplier return posts a negative adjustment and retains the credit amount", async () => {
  let postedBody;
  const adapter = createFloCafeSupplyWriteAdapter({
    baseUrl: "http://127.0.0.1:3001",
    getAccessToken: async () => "staging-key",
    mode: "STAGING",
    approval,
    fetchImpl: async (url, options) => {
      if (url.endsWith("/openapi.json")) return response(200, capability());
      postedBody = JSON.parse(options.body);
      return response(201, {
        movement: {
          id: 322,
          supply_id: "sup_demo_coffee",
          movement_type: "adjustment",
          quantity_delta: -250,
          unit: "g",
          reference_type: "integration_supply_posting",
          reference_id: "koffein:" + supplierReturn().idempotencyKey
        }
      });
    }
  });
  const result = await adapter.postStockMovement(supplierReturn());
  assert.equal(result.remoteMovementId, "322");
  assert.equal(postedBody.movement_type, "adjustment");
  assert.equal(postedBody.quantity, -250);
  assert.equal(postedBody.credit_total_minor, 6250);
  assert.equal(postedBody.total_cost_minor, undefined);
});

test("a response that does not match supply movement identity is refused", async () => {
  const adapter = createFloCafeSupplyWriteAdapter({
    baseUrl: "http://127.0.0.1:3001",
    getAccessToken: async () => "staging-key",
    mode: "STAGING",
    approval,
    fetchImpl: async url => url.endsWith("/openapi.json")
      ? response(200, capability())
      : response(201, { movement: {
          id: 323,
          supply_id: "another-supply",
          movement_type: "receive",
          quantity_delta: 500,
          unit: "g",
          reference_type: "integration_supply_posting",
          reference_id: "koffein:" + receipt().idempotencyKey
        } })
  });
  await assert.rejects(
    () => adapter.postStockMovement(receipt()),
    error => error.code === "REMOTE_RESPONSE_UNKNOWN" && error.details.outcome === "UNKNOWN"
  );
});

test("a network timeout is an unknown outcome and is never retried inside the adapter", async () => {
  let postCalls = 0;
  const adapter = createFloCafeSupplyWriteAdapter({
    baseUrl: "http://127.0.0.1:3001",
    getAccessToken: async () => "staging-key",
    mode: "STAGING",
    approval,
    fetchImpl: async url => {
      if (url.endsWith("/openapi.json")) return response(200, capability());
      postCalls += 1;
      throw new Error("synthetic connection reset");
    }
  });
  await assert.rejects(
    () => adapter.postStockMovement(receipt()),
    error => error.code === "TRANSPORT_OUTCOME_UNKNOWN"
  );
  assert.equal(postCalls, 1);
});

test("paths and credentials remain constrained to local FloCafe and API bearer keys", async () => {
  assert.throws(() => createFloCafeSupplyWriteAdapter({
    baseUrl: "https://example.com",
    getAccessToken: async () => "key",
    mode: "STAGING",
    approval
  }), error => error.code === "UNSAFE_BASE_URL");

  let callOptions;
  const adapter = createFloCafeSupplyWriteAdapter({
    baseUrl: "http://127.0.0.1:3001",
    getAccessToken: async () => "secret-token",
    mode: "STAGING",
    approval,
    fetchImpl: async (url, options) => {
      callOptions = options;
      return url.endsWith("/openapi.json")
        ? response(200, capability())
        : response(201, { movement: {
            id: 324,supply_id:"sup_demo_coffee",movement_type:"receive",
            quantity_delta:500,unit:"g",
            reference_type:"integration_supply_posting",
            reference_id:"koffein:"+receipt().idempotencyKey
          } });
    }
  });
  await adapter.postStockMovement(receipt());
  assert.equal(callOptions.method, "POST");
  assert.equal(callOptions.cache, "no-store");
  assert.equal(callOptions.redirect, "error");
  assert.equal(callOptions.headers.Authorization, "Bearer secret-token");
});


test("capability lookup failures are not misclassified as unknown movement outcomes", async () => {
  const adapter = createFloCafeSupplyWriteAdapter({
    baseUrl: "http://127.0.0.1:3001",
    getAccessToken: async () => "staging-key",
    mode: "STAGING",
    approval,
    fetchImpl: async () => { throw new Error("synthetic GET timeout"); }
  });
  await assert.rejects(
    () => adapter.postStockMovement(receipt()),
    error => error.code === "TRANSPORT_UNAVAILABLE"
  );
});

test("a server 5xx after POST is classified as an unknown movement outcome", async () => {
  let writes = 0;
  const adapter = createFloCafeSupplyWriteAdapter({
    baseUrl: "http://127.0.0.1:3001",
    getAccessToken: async () => "staging-key",
    mode: "STAGING",
    approval,
    fetchImpl: async (url) => {
      if (url.endsWith("/openapi.json")) return response(200, capability());
      writes += 1;
      return response(500, { error: { code: "internal_error", message: "Synthetic server failure" } });
    }
  });
  await assert.rejects(
    () => adapter.postStockMovement(receipt()),
    error => error.code === "SERVER_OUTCOME_UNKNOWN"
  );
  assert.equal(writes, 1);
});


test("SIMULATION and UNCONFIRMED outbox events are blocked before the first network request", async () => {
  for (const dataLabel of ["SIMULATION", "UNCONFIRMED"]) {
    let calls = 0;
    const adapter = createFloCafeSupplyWriteAdapter({
      baseUrl: "http://127.0.0.1:3001",
      getAccessToken: async () => "staging-key",
      mode: "STAGING",
      approval,
      fetchImpl: async () => { calls += 1; return response(200, capability()); }
    });
    await assert.rejects(
      () => adapter.postStockMovement({ ...receipt(), dataLabel }),
      error => error.code === "STAGING_EVENT_REQUIRED"
    );
    assert.equal(calls, 0);
  }
});

test("HTTP 409 after POST is treated as unknown, not as a safe rejection", async () => {
  let writes = 0;
  const adapter = createFloCafeSupplyWriteAdapter({
    baseUrl: "http://127.0.0.1:3001",
    getAccessToken: async () => "staging-key",
    mode: "STAGING",
    approval,
    fetchImpl: async url => {
      if (url.endsWith("/openapi.json")) return response(200, capability());
      writes += 1;
      return response(409, { error: { code: "idempotency_conflict", message: "Key conflict" } });
    }
  });
  await assert.rejects(
    () => adapter.postStockMovement(receipt()),
    error => error.code === "SERVER_OUTCOME_UNKNOWN" && error.details.outcome === "UNKNOWN"
  );
  assert.equal(writes, 1);
});


test("an unapproved or mismatched FloCafe supply ID is refused before any network request", async () => {
  let calls = 0;
  const adapter = createFloCafeSupplyWriteAdapter({
    baseUrl: "http://127.0.0.1:3001",
    getAccessToken: async () => "staging-key",
    mode: "STAGING",
    approval,
    fetchImpl: async () => { calls += 1; return response(200, capability()); }
  });
  await assert.rejects(
    () => adapter.postStockMovement({ ...receipt(), supplyId: "sup_not_approved" }),
    error => error.code === "SUPPLY_MAPPING_REQUIRED"
  );
  assert.equal(calls, 0);
});

test("an incomplete supply mapping approval is rejected before OpenAPI discovery", async () => {
  let calls = 0;
  const invalidApproval = {
    ...approval,
    supplyMappings: {
      "sup_demo_coffee": {
        status: "APPROVED",
        supplyId: "sup_demo_coffee",
        approvedBy: "",
        approvedAt: "not-a-date",
        evidence: ""
      }
    }
  };
  const adapter = createFloCafeSupplyWriteAdapter({
    baseUrl: "http://127.0.0.1:3001",
    getAccessToken: async () => "staging-key",
    mode: "STAGING",
    approval: invalidApproval,
    fetchImpl: async () => { calls += 1; return response(200, capability()); }
  });
  await assert.rejects(
    () => adapter.postStockMovement(receipt()),
    error => error.code === "SUPPLY_MAPPING_REQUIRED"
  );
  assert.equal(calls, 0);
});


test("an approved supply mapping with a different base unit is refused before network access", async () => {
  let calls = 0;
  const mismatchedApproval = {
    ...approval,
    supplyMappings: {
      "sup_demo_coffee": {
        ...approval.supplyMappings["sup_demo_coffee"],
        baseUnit: "ml"
      }
    }
  };
  const adapter = createFloCafeSupplyWriteAdapter({
    baseUrl: "http://127.0.0.1:3001",
    getAccessToken: async () => "staging-key",
    mode: "STAGING",
    approval: mismatchedApproval,
    fetchImpl: async () => { calls += 1; return response(200, capability()); }
  });
  await assert.rejects(
    () => adapter.postStockMovement(receipt()),
    error => error.code === "SUPPLY_UNIT_MAPPING_MISMATCH"
  );
  assert.equal(calls, 0);
});
