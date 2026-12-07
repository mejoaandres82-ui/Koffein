import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  KoffeinChannelBridgeError,
  buildFloCafeChannelOrderRequest,
  assertChannelOrderPayloadHasNoMoneyOrPayment,
  validateChannelOrderRegistry
} from "../integrations/flocafe/channel-orders/channel-order-payload.mjs";

const sourceRegistry = JSON.parse(readFileSync(
  new URL("../catalog/koffein-flocafe-channel-map.v1.json", import.meta.url), "utf8"
));

function approvedRegistry() {
  const registry = structuredClone(sourceRegistry);
  registry.environment = "STAGING";
  registry.dataLabel = "STAGING_VERIFIED";
  registry.approval = {
    required: true,
    ownerApproved: true,
    stagingVerified: true,
    priceParityVerified: true,
    priceParityEvidence: "Synthetic staging price parity check",
    liveEnabled: false
  };
  registry.fulfillment.dineInTableMappingStatus = "STAGING_VERIFIED";
  registry.fulfillment.posTableIds = ["table-07"];
  const product = registry.products.find(p => p.koffeinMenuId === "cappuccino");
  product.wooProductId = 1001;
  product.wooProductType = "simple";
  product.floCafeProductId = "pos-product-cappuccino";
  product.status = "APPROVED";
  product.approvedBy = "demo-owner";
  product.approvedAt = "2026-12-07T18:00:00Z";
  product.evidence = "synthetic staging fixture";
  registry.variants = [{
    wooProductId: 2001,
    wooVariationId: 2002,
    floCafeProductId: "pos-product-variable",
    floCafeVariantId: "pos-variant-oat",
    status: "APPROVED",
    approvedBy: "demo-owner",
    approvedAt: "2026-12-07T18:00:00Z"
  }];
  const variable = registry.products.find(p => p.koffeinMenuId === "americano");
  variable.wooProductId = 2001;
  variable.wooProductType = "variable";
  variable.floCafeProductId = "pos-product-variable";
  variable.status = "APPROVED";
  variable.approvedBy = "demo-owner";
  variable.approvedAt = "2026-12-07T18:00:00Z";
  variable.evidence = "synthetic staging fixture";
  registry.addons = [{
    wooProductId: 1001,
    wooAddonId: 3001,
    floCafeAddonId: "pos-addon-oat",
    status: "APPROVED",
    approvedBy: "demo-owner",
    approvedAt: "2026-12-07T18:00:00Z"
  }];
  return registry;
}

function mappings() {
  return [
    {entity_type:"product", entity_id:"pos-product-cappuccino", external_id:"woo-product:1001", in_sync:true},
    {entity_type:"product", entity_id:"pos-product-variable", external_id:"woo-product:2001", in_sync:true},
    {entity_type:"product_variant", entity_id:"pos-variant-oat", external_id:"woo-variation:2002", in_sync:true},
    {entity_type:"addon", entity_id:"pos-addon-oat", external_id:"woo-addon:3001", in_sync:true}
  ];
}

function unpaidOrder(overrides = {}) {
  return {
    id: 12345,
    status: "pending",
    payment_status: "unpaid",
    payment_method: "not_required",
    transaction_id: "",
    fulfillment: {type:"takeaway"},
    customer: {first_name:"Ana",last_name:"Demo",phone:"+524421234567",email:"ana@example.test"},
    customerConsent: false,
    line_items: [{product_id:1001, variation_id:0, quantity:2, koffeinMenuId:"cappuccino"}],
    ...overrides
  };
}

test("the shipped 62-item V15 channel map starts fail-closed and has no invented POS IDs", () => {
  assert.equal(sourceRegistry.products.length, 62);
  assert.equal(sourceRegistry.approval.ownerApproved, false);
  assert.equal(sourceRegistry.approval.stagingVerified, false);
  assert.equal(sourceRegistry.approval.liveEnabled, false);
  assert.ok(sourceRegistry.products.every(p =>
    p.status === "UNMAPPED" && p.wooProductId === null && p.floCafeProductId === null
  ));
  assert.equal(new Set(sourceRegistry.products.map(p=>p.koffeinMenuId)).size,62);
});

test("the bridge requires an approved staging map and never enables live", () => {
  assert.throws(() => buildFloCafeChannelOrderRequest({
    order:unpaidOrder(),registry:sourceRegistry,posMappings:mappings()
  }), error=>error.code==="ENVIRONMENT_BLOCKED");
  const registry=approvedRegistry();
  registry.approval.liveEnabled=true;
  assert.throws(()=>buildFloCafeChannelOrderRequest({
    order:unpaidOrder(),registry,posMappings:mappings()
  }),error=>error.code==="LIVE_BRIDGE_DISABLED");
});

test("an unmapped or out-of-sync POS product fails closed", () => {
  const registry=approvedRegistry();
  registry.products.find(p=>p.koffeinMenuId==="cappuccino").status="BLOCKED";
  assert.throws(()=>buildFloCafeChannelOrderRequest({
    order:unpaidOrder(),registry,posMappings:mappings()
  }),error=>error.code==="PRODUCT_NOT_APPROVED");

  const stale=mappings().map(x=>({...x}));
  stale[0].in_sync=false;
  assert.throws(()=>buildFloCafeChannelOrderRequest({
    order:unpaidOrder(),registry:approvedRegistry(),posMappings:stale
  }),error=>error.code==="POS_MAPPING_OUT_OF_SYNC");
});

test("a verified simple product creates an idempotent pay-later channel request", () => {
  const request=buildFloCafeChannelOrderRequest({
    order:unpaidOrder(),
    registry:approvedRegistry(),
    posMappings:mappings()
  });
  assert.equal(request.method,"POST");
  assert.equal(request.path,"/api/integrations/v1/channel-orders");
  assert.equal(request.headers["Idempotency-Key"],"koffein-woo-order-12345");
  assert.equal(request.body.gateway_order_id,"koffein-woo-12345");
  assert.equal(request.body.order_type,"takeaway");
  assert.equal(request.body.items[0].product_id,"pos-product-cappuccino");
  assert.equal(request.body.items[0].quantity,2);
  assert.equal(request.body.items[0].variant_id,undefined);
  assert.equal(request.body.source,undefined);
  assert.equal(request.body.payment_intent,undefined);
  assert.equal(request.mode,"STAGING_DRY_RUN_ONLY");
  assert.equal(request.networkSubmitted,false);
  assert.equal(assertChannelOrderPayloadHasNoMoneyOrPayment(request),true);
});

test("variable products need a selected, approved, in-sync variation mapping", () => {
  const registry=approvedRegistry();
  const order=unpaidOrder({
    line_items:[{product_id:2001,variation_id:0,quantity:1,koffeinMenuId:"americano"}]
  });
  assert.throws(()=>buildFloCafeChannelOrderRequest({
    order,registry,posMappings:mappings()
  }),error=>error.code==="VARIATION_REQUIRED");

  order.line_items[0].variation_id=2002;
  const request=buildFloCafeChannelOrderRequest({order,registry,posMappings:mappings()});
  assert.equal(request.body.items[0].product_id,"pos-product-variable");
  assert.equal(request.body.items[0].variant_id,"pos-variant-oat");
});

test("add-ons need an approved POS add-on mapping", () => {
  const request=buildFloCafeChannelOrderRequest({
    order:unpaidOrder({
      line_items:[{product_id:1001,variation_id:0,quantity:1,addons:[{wooAddonId:3001,quantity:1}]}]
    }),
    registry:approvedRegistry(),
    posMappings:mappings()
  });
  assert.deepEqual(request.body.items[0].addons,[{id:"pos-addon-oat",quantity:1}]);
});

test("paid, processing or transaction-bearing WooCommerce orders are blocked", () => {
  for(const overrides of [
    {status:"processing"},
    {payment_status:"paid"},
    {transaction_id:"stripe-live-123"},
    {payment_method:"stripe"}
  ]) {
    assert.throws(()=>buildFloCafeChannelOrderRequest({
      order:unpaidOrder(overrides),registry:approvedRegistry(),posMappings:mappings()
    }));
  }
});

test("fulfillment and table IDs must be explicit and internally consistent", () => {
  assert.throws(()=>buildFloCafeChannelOrderRequest({
    order:unpaidOrder({fulfillment:{type:"dine_in"}}),
    registry:approvedRegistry(),posMappings:mappings()
  }),error=>error.code==="POS_TABLE_REQUIRED");
  const dineIn=buildFloCafeChannelOrderRequest({
    order:unpaidOrder({fulfillment:{type:"dine_in",posTableId:"table-07"}}),
    registry:approvedRegistry(),posMappings:mappings()
  });
  assert.equal(dineIn.body.table_id,"table-07");
  assert.throws(()=>buildFloCafeChannelOrderRequest({
    order:unpaidOrder({fulfillment:{type:"delivery",posTableId:"table-07"}}),
    registry:approvedRegistry(),posMappings:mappings()
  }),error=>error.code==="DELIVERY_ADDRESS_NOT_SUPPORTED");
});

test("customer PII is omitted by default and limited to name/phone with explicit consent", () => {
  const privateRequest=buildFloCafeChannelOrderRequest({
    order:unpaidOrder(),registry:approvedRegistry(),posMappings:mappings()
  });
  assert.equal(privateRequest.body.customer,undefined);

  const consented=buildFloCafeChannelOrderRequest({
    order:unpaidOrder({customerConsent:true}),
    registry:approvedRegistry(),posMappings:mappings()
  });
  assert.deepEqual(consented.body.customer,{name:"Ana Demo",phone:"+524421234567"});
  assert.equal("email" in consented.body.customer,false);
});

test("the request never includes price, tax, payment, transaction or stock state", () => {
  const request=buildFloCafeChannelOrderRequest({
    order:unpaidOrder(),registry:approvedRegistry(),posMappings:mappings()
  });
  assert.equal(assertChannelOrderPayloadHasNoMoneyOrPayment(request.body),true);
  for(const forbidden of ["price","total","subtotal","tax","payment","payment_status","transaction_id","stock","currency"]) {
    assert.equal(forbidden in request.body,false);
  }
});

test("all line quantities must be whole numbers within FloCafe channel limits", () => {
  for(const quantity of [0,-1,1.5,100]) {
    assert.throws(()=>buildFloCafeChannelOrderRequest({
      order:unpaidOrder({line_items:[{product_id:1001,quantity,koffeinMenuId:"cappuccino"}]}),
      registry:approvedRegistry(),posMappings:mappings()
    }),error=>error.code==="INVALID_QUANTITY");
  }
});

test("same WooCommerce order always produces the same gateway ID and idempotency key", () => {
  const first=buildFloCafeChannelOrderRequest({
    order:unpaidOrder(),registry:approvedRegistry(),posMappings:mappings()
  });
  const second=buildFloCafeChannelOrderRequest({
    order:unpaidOrder(),registry:approvedRegistry(),posMappings:mappings()
  });
  assert.equal(first.body.gateway_order_id,second.body.gateway_order_id);
  assert.equal(first.headers["Idempotency-Key"],second.headers["Idempotency-Key"]);
});


test("runtime registry validation rejects duplicate product identity and partial mappings",()=>{
  const duplicate=approvedRegistry();
  duplicate.products[1].koffeinMenuId=duplicate.products[0].koffeinMenuId;
  assert.throws(()=>validateChannelOrderRegistry(duplicate),error=>error.code==="DUPLICATE_MAPPING");

  const unmappedWithId=structuredClone(approvedRegistry());
  const unmappedProduct=unmappedWithId.products.find(p=>p.koffeinMenuId==="cappuccino");
  unmappedProduct.status="UNMAPPED";
  unmappedProduct.wooProductId=999;
  assert.throws(()=>validateChannelOrderRegistry(unmappedWithId),error=>error.code==="UNMAPPED_ROW_HAS_IDS");

  const incompleteApproved=structuredClone(approvedRegistry());
  incompleteApproved.products.find(p=>p.koffeinMenuId==="cappuccino").approvedAt=null;
  assert.throws(()=>validateChannelOrderRegistry(incompleteApproved),error=>error.code==="APPROVED_PRODUCT_INCOMPLETE");

  const duplicateWoo=structuredClone(approvedRegistry());
  duplicateWoo.products[1].wooProductId=1001;
  assert.throws(()=>validateChannelOrderRegistry(duplicateWoo),error=>error.code==="DUPLICATE_MAPPING");
});


test("staging requests fail closed without documented WooCommerce/POS price parity",()=>{
  const registry=approvedRegistry();
  registry.approval.priceParityVerified=false;
  registry.approval.priceParityEvidence=null;
  assert.throws(()=>buildFloCafeChannelOrderRequest({
    order:unpaidOrder(),registry,posMappings:mappings()
  }),error=>error.code==="MAPPING_APPROVAL_REQUIRED");
});

test("delivery requests are blocked until a supported address contract exists",()=>{
  assert.throws(()=>buildFloCafeChannelOrderRequest({
    order:unpaidOrder({fulfillment:{type:"delivery"}}),
    registry:approvedRegistry(),
    posMappings:mappings()
  }),error=>error.code==="DELIVERY_ADDRESS_NOT_SUPPORTED");
});

test("gateway order identifiers respect FloCafe's 100-character limit",()=>{
  const longOrder=unpaidOrder({id:"X".repeat(90)});
  assert.throws(()=>buildFloCafeChannelOrderRequest({
    order:longOrder,registry:approvedRegistry(),posMappings:mappings()
  }),error=>error.code==="GATEWAY_ORDER_ID_TOO_LONG");
});


test("builder accepts the exact FloCafe GET /mappings data envelope",()=>{
  const request=buildFloCafeChannelOrderRequest({
    order:unpaidOrder(),
    registry:approvedRegistry(),
    posMappings:{data:mappings()}
  });
  assert.equal(request.body.items[0].product_id,"pos-product-cappuccino");
});

test("builder rejects malformed or incomplete POS mapping rows",()=>{
  assert.throws(()=>buildFloCafeChannelOrderRequest({
    order:unpaidOrder(),
    registry:approvedRegistry(),
    posMappings:{data:[{entity_type:"product",entity_id:"p1",external_id:"woo-product:1001"}]}
  }),error=>error.code==="INVALID_POS_MAPPING");
});
