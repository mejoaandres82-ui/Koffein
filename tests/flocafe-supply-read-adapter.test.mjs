import test from "node:test";
import assert from "node:assert/strict";
import {
  FloCafeSupplyAdapterError,
  normalizeLocalFloCafeBaseUrl,
  createFloCafeSupplyReadAdapter,
  floCafeProcurementReasonMarker
} from "../integrations/flocafe/adapters/supply-read-adapter.mjs";

function response(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(payload)
  };
}

test("base URL policy allows only localhost and private/LAN FloCafe hosts", () => {
  assert.equal(normalizeLocalFloCafeBaseUrl("http://127.0.0.1:3001"),"http://127.0.0.1:3001");
  assert.equal(normalizeLocalFloCafeBaseUrl("https://flo.local:3001"),"https://flo.local:3001");
  assert.equal(normalizeLocalFloCafeBaseUrl("http://192.168.1.30:3001"),"http://192.168.1.30:3001");
  assert.throws(()=>normalizeLocalFloCafeBaseUrl("https://example.com"),e=>e.code==="UNSAFE_BASE_URL");
  assert.throws(()=>normalizeLocalFloCafeBaseUrl("http://192.168.1.30:3001/prefix"),e=>e.code==="UNSAFE_BASE_URL");
  assert.throws(()=>normalizeLocalFloCafeBaseUrl("http://user:secret@127.0.0.1:3001"),e=>e.code==="UNSAFE_BASE_URL");
});

test("read adapter requires a token callback and exposes no write capability", () => {
  assert.throws(()=>createFloCafeSupplyReadAdapter({
    baseUrl:"http://127.0.0.1:3001"
  }),e=>e.code==="TOKEN_PROVIDER_REQUIRED");
  const adapter=createFloCafeSupplyReadAdapter({
    baseUrl:"http://127.0.0.1:3001",
    getAccessToken:async()=>"demo-staff-token",
    fetchImpl:async()=>response(200,{supplies:[]})
  });
  assert.equal(adapter.capabilities.writeMovements,false);
  assert.equal("postSupplyMovement" in adapter,false);
});

test("supply and movement reads use bearer auth, no-store and GET only", async() => {
  const calls=[];
  const adapter=createFloCafeSupplyReadAdapter({
    baseUrl:"http://127.0.0.1:3001",
    getAccessToken:async()=>"staff-token",
    fetchImpl:async(url,options)=>{
      calls.push({url,options});
      if(url.includes("/movements")) return response(200,{movements:[],nextCursor:null});
      if(url.endsWith("/supplies/demo-supply")) return response(200,{supply:{id:"demo-supply",base_unit:"g"}});
      return response(200,{supplies:[{id:"demo-supply"}]});
    }
  });
  await adapter.listSupplies({search:"café verde"});
  await adapter.getSupply("demo-supply");
  await adapter.listSupplyMovements({supplyId:"demo-supply"});
  assert.equal(calls.length,3);
  for(const call of calls) {
    assert.equal(call.options.method,"GET");
    assert.equal(call.options.cache,"no-store");
    assert.equal(call.options.redirect,"error");
    assert.equal(call.options.headers.Authorization,"Bearer staff-token");
  }
});

test("movement reconciliation pages safely and matches the exact Koffein reason marker", async() => {
  const calls=[];
  const adapter=createFloCafeSupplyReadAdapter({
    baseUrl:"http://127.0.0.1:3001",
    getAccessToken:async()=>"staff-token",
    fetchImpl:async(url,options)=>{
      calls.push({url,options});
      const query=new URL(url).searchParams;
      if(query.get("before_id")==="900") {
        return response(200,{movements:[{
          id:700,supply_id:"demo-coffee",reference_type:null,
          reference_id:null,
          reason:floCafeProcurementReasonMarker("koffein:procurement:receipt-1:line-1"),
          movement_type:"receive",quantity_delta:500,unit:"g",stock_after:750
        }],nextCursor:null});
      }
      return response(200,{movements:[{
        id:900,supply_id:"demo-coffee",reference_type:"manual",
        reference_id:"other",movement_type:"adjustment",quantity_delta:1,unit:"g",stock_after:250,reason:"count"
      }],nextCursor:900});
    }
  });
  const movement=await adapter.findMovementByIdempotencyKey({
    supplyId:"demo-coffee",idempotencyKey:"koffein:procurement:receipt-1:line-1"
  });
  assert.equal(movement.id,700);
  assert.equal(calls.length,2);
  assert.ok(calls.every(c=>c.options.method==="GET"));
  assert.equal(new URL(calls[0].url).searchParams.get("search"),
    floCafeProcurementReasonMarker("koffein:procurement:receipt-1:line-1"));
});

test("stock posting inspection distinguishes found, absent snapshot and conflicting movement", async() => {
  let mode="found";
  const adapter=createFloCafeSupplyReadAdapter({
    baseUrl:"http://127.0.0.1:3001",
    getAccessToken:async()=>"staff-token",
    fetchImpl:async()=> {
      if(mode==="absent") return response(200,{movements:[],nextCursor:null});
      if(mode==="conflict") return response(200,{movements:[{
        id:501,supply_id:"demo-coffee",reference_type:null,
        reference_id:null,
        reason:floCafeProcurementReasonMarker("koffein:procurement:receipt-1:line-1"),
        movement_type:"adjustment",quantity_delta:-500,unit:"g",stock_after:250
      }],nextCursor:null});
      return response(200,{movements:[{
        id:501,supply_id:"demo-coffee",reference_type:null,
        reference_id:null,
        reason:floCafeProcurementReasonMarker("koffein:procurement:receipt-1:line-1"),
        movement_type:"receive",quantity_delta:500,unit:"g",stock_after:750
      }],nextCursor:null});
    }
  });
  const event={
    supplyId:"demo-coffee",idempotencyKey:"koffein:procurement:receipt-1:line-1",
    movementType:"PURCHASE_RECEIPT",inventoryDirection:"INCREASE",
    quantityMilli:500000,unit:"g"
  };
  const found=await adapter.inspectStockPosting(event);
  assert.equal(found.status,"FOUND_MATCHING_MOVEMENT");
  assert.equal(found.safeToRetry,false);
  mode="absent";
  const absent=await adapter.inspectStockPosting(event);
  assert.equal(absent.status,"NOT_FOUND_IN_CURRENT_LEDGER");
  assert.equal(absent.safeToRetry,false);
  mode="conflict";
  await assert.rejects(()=>adapter.inspectStockPosting(event),e=>e.code==="REMOTE_MOVEMENT_CONFLICT");
});

test("built-in FloCafe demo guard is surfaced explicitly and never bypassed", async() => {
  const adapter=createFloCafeSupplyReadAdapter({
    baseUrl:"http://127.0.0.1:3001",
    getAccessToken:async()=>"demo-staff-token",
    fetchImpl:async()=>response(403,{code:"demo_mode",error:"demo_mode"})
  });
  await assert.rejects(()=>adapter.listSupplies(),e=>e.code==="DEMO_MODE_GUARD");
});


test("unreferenced manual FloCafe ledger rows are valid and never match a Procurement reference", async() => {
  const adapter=createFloCafeSupplyReadAdapter({
    baseUrl:"http://127.0.0.1:3001",
    getAccessToken:async()=>"staff-token",
    fetchImpl:async()=>response(200,{
      movements:[{
        id:800,
        supply_id:"demo-coffee",
        reference_type:null,
        reference_id:null,
        movement_type:"adjustment",
        quantity_delta:50,
        unit:"G",
        stock_after:800,
        reason:"Conteo manual"
      }],
      nextCursor:null
    })
  });

  const page=await adapter.listSupplyMovements({supplyId:"demo-coffee"});
  assert.equal(page.movements.length,1);
  assert.equal(page.movements[0].reference_type,null);
  assert.equal(page.movements[0].reference_id,null);

  const match=await adapter.findMovementByIdempotencyKey({
    supplyId:"demo-coffee",
    idempotencyKey:"koffein:procurement:receipt-absent:line-1"
  });
  assert.equal(match,null);
});


test("the Koffein idempotency marker fits FloCafe's reason field and is stable", () => {
  assert.equal(
    floCafeProcurementReasonMarker("koffein:procurement:receipt-1:line-1"),
    "KOFFEIN_OS_PROCUREMENT:koffein:procurement:receipt-1:line-1"
  );
  assert.throws(
    () => floCafeProcurementReasonMarker("x".repeat(500)),
    error => error.code === "INVALID_ARGUMENT"
  );
});

test("a marker with a different supply ID is never considered a matching remote movement", async() => {
  const adapter=createFloCafeSupplyReadAdapter({
    baseUrl:"http://127.0.0.1:3001",
    getAccessToken:async()=>"staff-token",
    fetchImpl:async()=>response(200,{
      movements:[{
        id:901,
        supply_id:"another-supply",
        reference_type:null,
        reference_id:null,
        movement_type:"receive",
        quantity_delta:500,
        unit:"g",
        stock_after:750,
        reason:floCafeProcurementReasonMarker("koffein:procurement:receipt-1:line-1")
      }],
      nextCursor:null
    })
  });
  const match=await adapter.findMovementByIdempotencyKey({
    supplyId:"demo-coffee",
    idempotencyKey:"koffein:procurement:receipt-1:line-1"
  });
  assert.equal(match,null);
});


test("atomic integration postings reconcile by durable reference as well as exact reason marker", async () => {
  const idempotencyKey = "koffein:procurement:receipt-durable:line-1";
  const adapter = createFloCafeSupplyReadAdapter({
    baseUrl: "http://127.0.0.1:3001",
    getAccessToken: async () => "staff-token",
    fetchImpl: async () => response(200, {
      movements: [{
        id: 902,
        supply_id: "demo-coffee",
        reference_type: "integration_supply_posting",
        reference_id: "koffein:" + idempotencyKey,
        reason: floCafeProcurementReasonMarker(idempotencyKey),
        movement_type: "receive",
        quantity_delta: 500,
        unit: "g",
        stock_after: 750
      }],
      nextCursor: null
    })
  });
  const result = await adapter.inspectStockPosting({
    supplyId: "demo-coffee",
    idempotencyKey,
    movementType: "PURCHASE_RECEIPT",
    inventoryDirection: "INCREASE",
    quantityMilli: 500000,
    unit: "g"
  });
  assert.equal(result.status, "FOUND_MATCHING_MOVEMENT");
  assert.equal(result.referenceMode, "DURABLE_LEDGER_REFERENCE");
  assert.equal(result.safeToRetry, false);
});

test("a wrong non-null integration reference blocks an otherwise matching ledger reason", async () => {
  const idempotencyKey = "koffein:procurement:receipt-ref-conflict:line-1";
  const adapter = createFloCafeSupplyReadAdapter({
    baseUrl: "http://127.0.0.1:3001",
    getAccessToken: async () => "staff-token",
    fetchImpl: async () => response(200, {
      movements: [{
        id: 903,
        supply_id: "demo-coffee",
        reference_type: "integration_supply_posting",
        reference_id: "koffein:another-key",
        reason: floCafeProcurementReasonMarker(idempotencyKey),
        movement_type: "receive",
        quantity_delta: 500,
        unit: "g",
        stock_after: 750
      }],
      nextCursor: null
    })
  });
  await assert.rejects(
    () => adapter.inspectStockPosting({
      supplyId: "demo-coffee",
      idempotencyKey,
      movementType: "PURCHASE_RECEIPT",
      inventoryDirection: "INCREASE",
      quantityMilli: 500000,
      unit: "g"
    }),
    error => error.code === "REMOTE_MOVEMENT_CONFLICT"
  );
});
