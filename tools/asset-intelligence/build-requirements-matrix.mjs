#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..");
const CATALOG=path.join(ROOT,"catalog/koffein_content_model_v7.json");
const REGISTRY=path.join(ROOT,"catalog/product_3d_asset_registry.json");
const OUTPUT=path.join(ROOT,"catalog/food-beverage-requirements.v1.json");

function readJson(file){return JSON.parse(fs.readFileSync(file,"utf8"));}

function inferArchetype(product){
  const ingredients=(product.ingredients||[]).map(x=>String(x).toLowerCase());
  const category=String(product.category||"").toLowerCase();
  if(category==="extras") return "modifier_or_addon";
  if(category==="frio") return "cold_beverage";
  if(category==="infusiones") return "tea_or_infusion";
  if(category==="cacao") return "cacao_or_chocolate_beverage";
  if(category==="sodas") return "packaged_or_mixer_beverage";
  if(category==="barra"){
    if(ingredients.some(x=>x.includes("tónica"))) return "coffee_tonic_mixer_beverage";
    if(ingredients.some(x=>x.includes("mineral"))) return "coffee_mineral_mixer_beverage";
    if(ingredients.some(x=>x.includes("leche"))) return "espresso_milk_beverage";
    if(ingredients.some(x=>x.includes("cocoa"))) return "coffee_cacao_beverage";
    if(ingredients.some(x=>x.includes("hielo"))) return "shaken_or_iced_coffee";
    return "espresso_beverage";
  }
  return "unclassified_requires_owner_review";
}

function componentsFor(product,archetype){
  const ingredients=(product.ingredients||[]).map(x=>String(x).toLowerCase());
  const parts=[];
  const add=(id,reason,conditional=false)=>parts.push({component:id,requirement:conditional?"conditional":"required_as_scene_component",evidence:reason});
  if(archetype==="modifier_or_addon"){
    add("modifier_visual_or_recipe_delta","Catalog category is extras; confirm whether it is a standalone sellable product or an add-on.");
  }else{
    add("product_specific_geometry","Each product must have its own product scene/configuration.");
    add("serving_vessel_interior_profile","Exact serving vessel and measured interior radius/z profile are absent from current product source photos.");
    add("liquid_body","Beverage category requires a separate 3D liquid body; volume and fill height remain unconfirmed.");
    add("liquid_surface_and_meniscus","Surface geometry depends on actual product reference and preparation.");
  }
  if(ingredients.some(x=>x.includes("espresso")||x.includes("café")||x==="cafe")) add("coffee_or_espresso_liquid","Coffee/espresso is explicitly present in the catalog ingredient list.");
  if(ingredients.some(x=>x.includes("leche"))) {
    add("milk_liquid","Milk appears in the catalog ingredient list.");
    add("milk_microfoam","Only if the actual bar preparation and product photo confirms microfoam.",true);
    add("latte_art","Only if product-specific Koffein service reference confirms latte art.",true);
  }
  if(ingredients.some(x=>x.includes("cocoa")||x.includes("cacao"))) add("cocoa_or_chocolate_component","Cocoa/cacao appears in the ingredient list.");
  if(ingredients.some(x=>x.includes("agua tónica"))) add("tonic_liquid_and_carbonation","Tonic water appears in the ingredient list; brand, recipe, bubbles and layers need confirmation.");
  if(ingredients.some(x=>x.includes("agua mineral"))) add("mineral_water_component","Mineral water appears in the ingredient list; carbonation/brand/volume need confirmation.");
  if(ingredients.some(x=>x.includes("agua"))) add("water_component","Water appears in the ingredient list; exact water type and serving details need confirmation.");
  if(ingredients.some(x=>x.includes("hielo"))) add("ice_geometry","Ice appears in the ingredient list; cube shape/count/size need reference confirmation.");
  if(ingredients.some(x=>x.includes("té")||x.includes("te ")||x.includes("matcha")||x.includes("menta")||x.includes("rosa")||x.includes("bergamota")||x.includes("jazmín"))) {
    add("tea_or_botanical_liquid","Tea or botanical ingredients appear in the catalog; botanical geometry only when visible and confirmed.");
  }
  if(ingredients.some(x=>x.includes("helado"))) add("ice_cream_geometry","Ice cream appears in the ingredient list; flavor, scoop shape, count and serving must be confirmed.");
  if(ingredients.some(x=>x.includes("azúcar"))) add("sweetener_component","Sugar appears in the ingredient list; visibility and surface appearance are not assumed.");
  return parts;
}

function candidateMatches(product,candidate){
  const ingredients=(product.ingredients||[]).join(" ").toLowerCase();
  const name=String(product.name||"").toLowerCase();
  switch(candidate.slug){
    case "ice-cube": return ingredients.includes("hielo")||name.includes("cold brew");
    case "avocado-half": return ingredients.includes("aguacate")||name.includes("pavo")||name.includes("roast beef");
    case "cheesecake-slice": return name.includes("cheesecake");
    case "chocolate-brownie": return name.includes("brownie");
    case "yellow-lemon": return name.includes("limón")||name.includes("lemon");
    case "chocolate-chip-cookie": return name.includes("galleta")||name.includes("cookie");
    default:return false;
  }
}

export function buildRequirements(catalog,assetRegistry,sourceLibrary){
  const registered=new Map(assetRegistry.products.map(item=>[item.product_id,item]));
  const candidates=sourceLibrary.external_candidates||[];
  const items=(catalog.items||[]).map(product=>{
    const registry=registered.get(product.id)||null;
    const archetype=inferArchetype(product);
    const matching=candidates.filter(candidate=>candidateMatches(product,candidate)).map(candidate=>({
      candidate_id:candidate.id,slug:candidate.slug,role:candidate.role,
      candidate_status:candidate.status,storefront_approved:false,
      use_limit:candidate.role==="ingredient_component"||candidate.role==="reusable_beverage_component_candidate"
        ?"Possible reusable component only, subject to visual review."
        :"Product-shape or reference candidate only; must not be represented as the exact Koffein serving."
    }));
    return {
      product_id:product.id,
      product_name:product.name,
      source_catalog_category:product.category,
      catalog_price_mxn:product.price??null,
      catalog_price_status:product.price_status||"not_recorded",
      menu_transcription_reference:"docs/MENU_TRANSCRIPTION.md",
      live_menu_status:registry?.catalogue_flag||"not_confirmed",
      product_3d_model_status:registry?.model_status||"not_registered",
      product_confirmation_status:product.confirmation_status||"not_recorded",
      archetype_candidate:archetype,
      source_ingredients:[...(product.ingredients||[])],
      source_technical_note:product.tech||null,
      source_verification_flag:product.verify??null,
      geometry_requirements:componentsFor(product,archetype),
      serving_vessel:{
        approved_vessel_asset:null,
        obsidian_eligible_only_after_product_mapping:true,
        reference_photos:registry?.source_images||[],
        measured_interior_profile_mm:null,
        fill_height_mm:null,
        status:"blocked_pending_product_specific_reference_and_measurement"
      },
      external_asset_candidates:matching,
      product_scene_status:"not_built_from_unverified_source_data",
      storefront_asset_status:"not_registered",
      unresolved_source_fields:[
        "Current price and availability must be reconciled with live approved menu/WooCommerce.",
        "Serving vessel, dimensions, fill height and product presentation require owner-approved references.",
        "Recipe quantities, texture, foam, crema, ice, garnish and portion are not inferred from category names."
      ]
    };
  });
  const missing=assetRegistry.products.filter(item=>!catalog.items.some(product=>product.id===item.product_id)).map(item=>item.product_id);
  const unregistered=catalog.items.filter(item=>!registered.has(item.id)).map(item=>item.id);
  if(missing.length||unregistered.length) throw new Error("Catalog/3D registry mismatch; missing="+missing.join(",")+" unregistered="+unregistered.join(","));
  return {
    schema_version:"1.0.0",
    generated_at:new Date().toISOString(),
    project:"Koffein",
    source_catalog:"catalog/koffein_content_model_v7.json",
    source_3d_registry:"catalog/product_3d_asset_registry.json",
    source_menu_transcription:"docs/MENU_TRANSCRIPTION.md",
    counts:{
      catalog_products:items.length,
      registry_products:assetRegistry.products.length,
      awaiting_individual_reference_photos:items.filter(item=>item.product_3d_model_status==="awaiting_individual_reference_photos").length,
      storefront_registered:items.filter(item=>item.storefront_asset_status==="registered").length,
      products_with_external_candidates:items.filter(item=>item.external_asset_candidates.length).length
    },
    source_integrity_rules:[
      "The current product catalog is an enriched draft derived from a transcribed menu, not a verified live WooCommerce catalog.",
      "Raw menu transcription conflicts and unresolved names/prices remain in docs/MENU_TRANSCRIPTION.md and are not silently reconciled here.",
      "Candidate archetypes only organize asset requirements; they do not assert the exact recipe, geometry, vessel or visual presentation.",
      "External third-party assets remain unapproved until human visual comparison and product-specific review.",
      "Only the existing V13 hash-bound evidence, measured vessel, Khronos and human approval handoff can enable the storefront viewer."
    ],
    product_requirements:items,
    transcription_only_categories:[
      {category:"Métodos de preparación",items:["Chemex","Aeropress","V60","Prensa francesa","Cold Brew"],note:"Method-based products in the menu transcription; exact vessel, recipe and visual service require specific references."},
      {category:"Tisanas / frappés / smoothies",items:["Chai Herbal","Maracuyá","Moras de la Selva","Chai frappé","Taro frappé","Pumpkin Spice frappé","Mango smoothie","Fresa smoothie","Third smoothie (name unreadable)"],note:"Several items are not represented in the current 27-row product model. The unreadable smoothie name remains unresolved."},
      {category:"Matcha",items:["Usucha","Koicha","Frappé","Caliente"],note:"Distinct menu preparations; no product ID is inferred from a family name."},
      {category:"Otros alimentos",items:["Bagels (two menu price sets)","Savoury bowls (one name unreadable)","Strudel de manzana","Panqué","Cheesecake","Brownie","Galletas (flavour unspecified)","Pie de limón"],note:"Ingredient, plating, portion and exact product mapping remain pending."},
      {category:"Bebidas calientes / soda",items:["Taro caliente","P. Spice caliente","Chai caliente","Agua mineral","Soda"],note:"P. Spice requires its full name and recipe to be confirmed."}
    ],
    retail_coffee_assets:{
      catalog_path:"catalog/koffein_content_model_v7.json",
      product_ids:["KOF-RETAIL-001","KOF-RETAIL-002","KOF-RETAIL-003"],
      requirement:"Separate retail packaging / bag geometry and approved packaging graphics; do not reuse a beverage mesh as a coffee bag.",
      status:"outside_the_27_product_3d_registry"
    }
  };
}

export function main(){
  const catalog=readJson(CATALOG),registry=readJson(REGISTRY);
  const sourceLibrary=readJson(path.join(ROOT,"catalog/food-beverage-asset-library.v1.json"));
  const output=buildRequirements(catalog,registry,sourceLibrary);
  fs.writeFileSync(OUTPUT,JSON.stringify(output,null,2)+"\n","utf8");
  console.log(JSON.stringify({output:path.relative(ROOT,OUTPUT),counts:output.counts},null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) main();
