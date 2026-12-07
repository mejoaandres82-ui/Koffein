import test from "node:test";
import assert from "node:assert/strict";
import {buildRequirements} from "./build-requirements-matrix.mjs";

const candidateSource={external_candidates:[
{id:"avocado",slug:"avocado-half",role:"ingredient_component",status:"pending"},
{id:"cheesecake",slug:"cheesecake-slice",role:"product_form_candidate",status:"pending"},
{id:"brownie",slug:"chocolate-brownie",role:"product_form_candidate",status:"pending"},
{id:"cookie",slug:"chocolate-chip-cookie",role:"reference_only",status:"pending"},
{id:"ice",slug:"ice-cube",role:"reusable_beverage_component_candidate",status:"pending"},
{id:"lemon",slug:"yellow-lemon",role:"ingredient_reference_only",status:"pending"}
]};
function product(id,name,category,ingredients=[]){return {id,name,category,ingredients,price:40,verify:true,confirmation_status:"SIMULACIÓN / POR CONFIRMAR"};}
function registryFor(items){return {products:items.map(item=>({product_id:item.id,catalogue_flag:"requires_product_data_confirmation",model_status:"awaiting_individual_reference_photos",source_images:[]}))};}

test("builds one requirement record per current product and preserves source uncertainty",()=>{
 const items=[
  product("espresso","Espresso doble","barra",["Espresso"]),
  product("latte","Latte","barra",["Espresso","Leche"]),
  product("cold","Cold Brew","frio",["Café","Agua","Hielo"]),
  product("cake","Cheesecake","foods",[]),
  product("addon","Carga espresso","extras",["Espresso"])
 ];
 const result=buildRequirements({items},registryFor(items),candidateSource);
 assert.equal(result.counts.catalog_products,5);
 assert.equal(result.product_requirements[0].archetype_candidate,"espresso_beverage");
 assert.ok(result.product_requirements[1].geometry_requirements.some(x=>x.component==="milk_microfoam"&&x.requirement==="conditional"));
 assert.equal(result.product_requirements[2].archetype_candidate,"cold_beverage");
 assert.equal(result.product_requirements[2].external_asset_candidates[0].slug,"ice-cube");
 assert.equal(result.product_requirements[3].product_scene_status,"not_built_from_unverified_source_data");
 assert.equal(result.product_requirements[4].archetype_candidate,"modifier_or_addon");
 assert.equal(result.product_requirements[0].serving_vessel.measured_interior_profile_mm,null);
});

test("rejects drift between product and asset registry",()=>{
 const items=[product("espresso","Espresso doble","barra",["Espresso"])];
 assert.throws(()=>buildRequirements({items},{products:[]},candidateSource),/Catalog\/3D registry mismatch/);
});
