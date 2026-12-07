import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {buildAllDossiers} from "./build-individual-model-research.mjs";

const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),"../..");
const read=p=>JSON.parse(fs.readFileSync(path.join(ROOT,p),"utf8"));
const catalog=read("catalog/koffein_content_model_v7.json");
const registry=read("catalog/product_3d_asset_registry.json");
const requirements=read("catalog/food-beverage-requirements.v1.json");
const sources=read("catalog/food-beverage-research-source-registry.v1.json");
const briefs=read("catalog/individual-product-model-briefs.v1.json");
const archetypes=read("catalog/3d-scenes/product-archetypes.v1.json");

test("creates one independent dossier per structured product and each retail coffee",()=>{
 const result=buildAllDossiers(catalog,registry,requirements,sources,briefs,archetypes);
 assert.equal(result.index.structured_products,27);
 assert.equal(result.index.retail_packages,3);
 assert.equal(result.index.dossier_count,30);
 assert.equal(new Set(result.outputs.map(x=>x.dossier.model_id)).size,30);
 for(const item of result.outputs){
  assert.ok(item.dossier.individual_model_thesis.length>20,item.product_id);
  assert.ok(item.dossier.independent_geometry_plan.unique_meshes.length>=1,item.product_id);
  assert.ok(item.dossier.research_sources.length>0,item.product_id);
  assert.equal(item.dossier.final_model_built,false);
  assert.equal(item.dossier.storefront_approved,false);
 }
});

test("keeps different physical families and unresolved product facts separate",()=>{
 const result=buildAllDossiers(catalog,registry,requirements,sources,briefs,archetypes);
 const get=id=>result.outputs.find(x=>x.product_id===id).dossier;
 assert.equal(get("americano").archetype.id,"espresso_long_beverage");
 assert.equal(get("cappuccino").archetype.id,"espresso_milk_beverage");
 assert.equal(get("affogato").archetype.id,"affogato_dessert_beverage");
 assert.equal(get("shakerato").archetype.id,"shaken_espresso_beverage");
 assert.equal(get("matcha_puro").archetype.id,"matcha_beverage");
 assert.equal(get("cold_brew_mineral").archetype.id,"mineral_water_beverage");
 assert.equal(get("coca").archetype.id,"branded_carbonated_beverage");
 assert.equal(get("extra_espresso").archetype.id,"espresso_addon");
 assert.ok(get("americano").prohibited_inferences.some(x=>x.includes("9 oz")));
 assert.ok(get("matcha_puro").prohibited_inferences.some(x=>x.toLowerCase().includes("milk")));
});

test("retail package products have separate mesh namespaces",()=>{
 const result=buildAllDossiers(catalog,registry,requirements,sources,briefs,archetypes);
 const packs=result.outputs.filter(x=>x.dossier.archetype.id==="retail_coffee_package");
 assert.equal(packs.length,3);
 assert.equal(new Set(packs.map(x=>x.dossier.independent_geometry_plan.unique_meshes[0].object_name)).size,3);
});
