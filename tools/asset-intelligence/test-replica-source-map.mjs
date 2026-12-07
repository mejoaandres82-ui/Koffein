import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {validateReplicaMap} from "./validate-replica-source-map.mjs";

const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),"../..");
const read=file=>JSON.parse(fs.readFileSync(path.join(ROOT,file),"utf8"));
test("all published model references exist in the pinned CC0 registries",()=>{
 const result=validateReplicaMap(read("catalog/food-beverage-asset-library.v1.json"),read("catalog/food-beverage-source-registry.v1.json"),read("catalog/replica-source-map.v1.json"),read("catalog/realism-layer-stack.v1.json"));
 assert.equal(result.valid,true,result.errors.join("\n"));
 assert.ok(result.mint_candidate_count>=20);
 assert.equal(result.polyhaven_asset_count,3);
 const map=read("catalog/replica-source-map.v1.json");
 assert.equal(map.product_mappings.length,27);
 assert.equal(map.retail_mappings.length,3);
});
test("published analogs are never approved as exact storefront products",()=>{
 const map=read("catalog/replica-source-map.v1.json");
 for(const target of map.targets){
  if(target.status==="analog_only")assert.ok(!/exact|approved/i.test(target.mapping),target.target);
  assert.notEqual(target.storefront_approved,true,target.target);
 }
});
test("realism stack preserves source files and maps before adding detail",()=>{
 const stack=read("catalog/realism-layer-stack.v1.json");
 assert.equal(stack.layers[0].id,"SOURCE_IMMUTABILITY");
 assert.equal(stack.layers[1].id,"REPLICA_COPY");
 assert.equal(stack.layers[2].id,"PBR_PRESERVATION");
 assert.equal(stack.safeguards.source_geometry_immutable,true);
 assert.equal(stack.safeguards.source_uvs_preserved,true);
});
