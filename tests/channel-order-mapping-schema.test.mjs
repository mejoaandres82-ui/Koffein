import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { validateChannelOrderRegistry } from "../integrations/flocafe/channel-orders/channel-order-payload.mjs";

const registry = JSON.parse(readFileSync(
  new URL("../catalog/koffein-flocafe-channel-map.v1.json", import.meta.url),"utf8"
));
const schema = JSON.parse(readFileSync(
  new URL("../contracts/koffein-os/v1/channel-order-mapping.schema.json", import.meta.url),"utf8"
));
const ajv = new Ajv2020({ allErrors:true, strict:false });
addFormats(ajv);
const validate = ajv.compile(schema);

test("the unmapped 62-item Koffein registry validates against the channel map schema",()=>{
  assert.equal(validate(registry),true,JSON.stringify(validate.errors,null,2));
  assert.equal(registry.products.length,62);
  assert.ok(registry.products.every(p=>p.status==="UNMAPPED"));
  assert.equal(registry.approval.liveEnabled,false);
});

test("registry has unique menu IDs and Woo slugs; no product or POS IDs are inferred",()=>{
  const menuIds=registry.products.map(p=>p.koffeinMenuId);
  const slugs=registry.products.map(p=>p.wooSlug);
  assert.equal(new Set(menuIds).size,62);
  assert.equal(new Set(slugs).size,62);
  assert.ok(registry.products.every(p=>p.wooProductId===null && p.floCafeProductId===null));
});

test("an owner-approved staging copy may map explicit IDs but cannot enable live",()=>{
  const staging=structuredClone(registry);
  staging.environment="STAGING";
  staging.dataLabel="STAGING_VERIFIED";
  staging.approval.ownerApproved=true;
  staging.approval.stagingVerified=true;
  staging.approval.priceParityVerified=true;
  staging.approval.priceParityEvidence="Synthetic staging price parity verification";
  staging.products[0]={
    ...staging.products[0],
    wooProductId:101,
    wooProductType:"simple",
    floCafeProductId:"pos-product-101",
    status:"APPROVED",
    approvedBy:"demo-owner",
    approvedAt:"2026-12-07T18:00:00Z",
    evidence:"Verified against synthetic FloCafe staging menu"
  };
  assert.equal(validate(staging),true,JSON.stringify(validate.errors,null,2));
  assert.equal(staging.approval.liveEnabled,false);
});

test("schema rejects invented, incomplete or live-enabled mappings; runtime enforces field uniqueness",()=>{
  const duplicate=structuredClone(registry);
  duplicate.products[1].koffeinMenuId=duplicate.products[0].koffeinMenuId;
  assert.equal(validate(duplicate),true,"JSON Schema cannot express uniqueness of a selected property.");
  assert.equal(new Set(duplicate.products.map(p=>p.koffeinMenuId)).size,61);
  assert.throws(()=>validateChannelOrderRegistry(duplicate),
    error=>error.code==="DUPLICATE_MAPPING");

  const live=structuredClone(registry);
  live.approval.liveEnabled=true;
  assert.equal(validate(live),false);

  const unknown=structuredClone(registry);
  unknown.products[0].floCafeProductId="guessed-pos-id";
  unknown.products[0].status="UNMAPPED";
  assert.equal(validate(unknown),false);
});
