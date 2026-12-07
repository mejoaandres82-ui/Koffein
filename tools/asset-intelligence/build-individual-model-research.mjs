#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..");
const read=rel=>JSON.parse(fs.readFileSync(path.join(ROOT,rel),"utf8"));
const write=(file,value)=>{
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,JSON.stringify(value,null,2)+"\n","utf8");
};

function cite(source){
  return {source_id:source.id,title:source.title,url:source.url,kind:source.kind,year:source.year??null,scope:source.scope,limits:source.limit||null};
}
function makeProduct(product,reg,req,brief,sourceMap,archetypeMap){
  const prefix=product.id.toUpperCase();
  const archetype=archetypeMap.get(brief.archetype);
  if(!archetype) throw new Error("Unregistered archetype "+brief.archetype+" for "+product.id);
  const uniqueMeshes=brief.parts.map((entry,index)=>{
    const partName=entry.split(":")[0].trim().replace(/[^A-Za-z0-9]+/g,"_").toUpperCase();
    return {
      object_name:prefix+"__"+partName,
      role:partName.toLowerCase(),
      geometry_brief:entry,
      mesh_identity:"unique_to_this_product_scene",
      status:"blocked_pending_product_specific_reference"
    };
  });
  return {
    schema_version:"1.0.0",
    dossier_type:"koffein_individual_3d_model_research",
    model_id:"KOF-3D-"+prefix,
    product_id:product.id,
    product_name:product.name,
    dossier_status:"research_specified_geometry_blocked_pending_product_reference",
    final_model_built:false,
    storefront_approved:false,
    source_facts:{
      product_name:product.name,
      category:product.category,
      ingredients_as_recorded:product.ingredients||[],
      technical_note_as_recorded:product.tech||null,
      transcribed_price_mxn:product.price??null,
      price_status:product.price_status||"transcribed_not_live_verified",
      confirmation_status:product.confirmation_status||"not_recorded",
      editorial_status:product.editorial_status||null,
      registry_flag:reg.catalogue_flag,
      registry_model_status:reg.model_status,
      source_of_truth:"catalog/koffein_content_model_v7.json + docs/MENU_TRANSCRIPTION.md",
      limitation:"The structured catalogue is a draft based on transcription, not a live orderable catalogue or approved bar recipe."
    },
    individual_model_thesis:brief.thesis,
    archetype:{
      id:brief.archetype,
      label:archetype.label,
      library_status:archetype.status,
      geometry_method:archetype.model_method,
      final_blender_adapter_status:archetype.status==="implemented_first_adapter"?"implemented_for_first_supported_family":"not_implemented_final_adapter",
      design_rule:"The archetype provides a physical family and reusable construction method; the final scene, vessel, components and surface remain unique to this product."
    },
    independent_geometry_plan:{
      root_object:prefix+"__ROOT",
      coordinate_system:"Z-up; Blender authoring in metres; physical source dimensions recorded in millimetres.",
      absolute_scale_status:"unresolved_until_measurement_or_metric_anchor",
      dimensions_mm:null,
      bounding_box_mm:null,
      unique_meshes:uniqueMeshes,
      rules:[
        "Every product owns an independent root scene and unique final mesh set.",
        "Reusable code/material functions are allowed; a different product's final geometry may not be reused or recoloured as a stand-in.",
        "Every beverage volume must be a closed mesh constrained by its measured internal vessel profile.",
        "Foam, crema, art, ice, bubbles, botanical pieces, sauce, toppings and garnish are separate meshes only when confirmed by product-specific references.",
        "Never infer a vessel dimension or fill height from price, category, product name or transcribed ounces.",
        "No invented accessories, vessels, lids, labels or serving tools."
      ]
    },
    material_research:{
      material_roles:brief.materials,
      pbr_source:"catalog/pbr-material-library-food-beverage.v1.json",
      parameter_status:"uncalibrated_lookdev_not_laboratory_measurement",
      surface_microdetail:brief.detail,
      texture_outputs:["baseColor sRGB","roughness Non-Color","normal/tangent Non-Color","height/microheight where macro-visible","transmission/volume only after real viewer compatibility test"],
      calibration_rule:"Match owner-approved product reference photographs under fixed lighting/white balance. Scientific papers describe general physics, not the Koffein product recipe or exact appearance."
    },
    reference_capture_plan:brief.photos,
    research_sources:brief.refs.map(id=>{
      const source=sourceMap.get(id);
      if(!source) throw new Error("Unknown source "+id+" for "+product.id);
      return cite(source);
    }),
    evidence_separation:{
      catalog_facts:{ingredients:product.ingredients||[],technical_note:product.tech||null,confirmation:product.confirmation_status||null},
      science_scope:"The cited research supports generic physical behaviour such as foam structure, extraction, suspension, infusion colour and carbonation. It does not prove the specific Koffein recipe, vessel, portion, fill or visible presentation.",
      external_asset_candidates:req.external_asset_candidates||[],
      unknowns:["Exact approved serving photos","Exact vessel material and inner profile","Physical dimensions / scale anchor","Recipe and final fill level","Presence/absence of foam, crema, ice, bubbles, condensation, herbs, garnish and toppings"]
    },
    prohibited_inferences:brief.blockers,
    independent_build_sequence:[
      "Capture and approve this exact Koffein product, not a generic category reference.",
      "Measure the serving vessel/container and record a traceable scale anchor.",
      "Confirm recipe, ingredients, service state and visible components with the barista/product owner.",
      "Build this product's unique vessel and physical body under its own root object.",
      "Add optional parts only when the approved photographs show them.",
      "Calibrate PBR and surface microdetail from product photographs under controlled lighting.",
      "Render hero, front, side, top and macro views from the same Blender scene.",
      "Check silhouette, scale, contact, normals, topology, material response and fill.",
      "Export GLB, validate with Khronos, confirm tangents and test in the real web viewer.",
      "Run independent QA and human approval before registering any GLB in the store viewer."
    ],
    release_gate:{
      status:"blocked_pending_reference_measurement_adapter_and_human_approval",
      must_pass:["product-specific silhouette","scale measured or explicitly unresolved","unique mesh roles","correct physical material response","no unsupported garnish/foam/ice/layer","clean topology","Khronos validation","normal-map tangent attributes","production web-viewer check"],
      reject_if:["generic final mesh reused for another product","unverified vessel/material","ingredient converted to visible garnish without evidence","PBR preset claimed to be measured","invented recipe/portion/brand/packaging"]
    }
  };
}
function makeRetail(record,brief,sourceMap){
  const prefix=brief.slug.toUpperCase();
  const retailRefs=brief.refs||[];
  return {
    schema_version:"1.0.0",
    dossier_type:"koffein_individual_3d_model_research",
    model_id:prefix,
    product_id:record.id,
    product_name:record.name,
    dossier_status:"package_research_specified_geometry_blocked_pending_official_packaging_capture",
    final_model_built:false,
    storefront_approved:false,
    source_facts:{
      name:record.name,origin:record.origin,process:record.process,
      published_facts:record.published_facts,
      official_product_page:record.url,
      catalog_caveats:record.caveats||[]
    },
    individual_model_thesis:brief.thesis,
    archetype:{id:"retail_coffee_package",library_status:"design_pending"},
    independent_geometry_plan:{
      root_object:prefix+"__ROOT",
      scale_status:"unresolved_until_package_measurements",
      unique_meshes:brief.parts.map((entry,index)=>{
        const name=entry.split(":")[0].trim().replace(/[^A-Za-z0-9]+/g,"_").toUpperCase();
        return {object_name:prefix+"__"+name,geometry_brief:entry,mesh_identity:"unique_to_this_sku"};
      }),
      package_measurements:["package height/width/depth","gusset depth","top seal and bottom seam","zipper/valve only if shown","label extents","dimensions for each size"],
      bean_measurements:["single bean major/minor axis","centre crease","surface microtexture","roast colour variation","batch size distribution"]
    },
    material_research:{
      material_roles:brief.facts,
      physical_surface_plan:brief.blockers,
      output_maps:["pouch baseColor/roughness/normal","authorized label artwork","roasted-bean baseColor/roughness/normal"],
      artwork_policy:"Typography, marks, QR, origin and regulatory claims must come from the exact authorized package artwork, not generated or redrawn."
    },
    reference_capture_plan:brief.photos,
    research_sources:retailRefs.map(id=>{
      const source=sourceMap.get(id);
      if(!source) throw new Error("Unknown source "+id+" for "+record.id);
      return cite(source);
    }),
    explicit_unknowns:brief.unknowns,
    independent_build_sequence:["Capture exact front/back/side/top packaging photos.","Measure pouch, seals, gusset, closure and each weight variant.","Model a unique pouch body and folds from measured references.","Apply authorized official label artwork as a separate texture.","Create a unique roasted-bean batch calibrated from real bean macros.","Render package inspections and bean macro from the same SKU scene.","Run visual, technical and web-viewer QA."],
    release_gate:{status:"blocked_pending_official_artwork_dimensions_and_human_approval",must_pass:["exact package silhouette","exact label artwork and spelling","correct weight variant","real seams/closure","bean appearance matches batch","no unsupported origin/producer claims"],reject_if:["generic coffee bag","another SKU's label","invented QR/logo/valve/zipper","invented producer/variety/origin/tasting note"]}
  };
}
export function buildAllDossiers(catalog,registry,requirements,sourceRegistry,briefLibrary,archetypeLibrary){
  const sourceMap=new Map(sourceRegistry.sources.map(item=>[item.id,item]));
  const registryMap=new Map(registry.products.map(item=>[item.product_id,item]));
  const requirementMap=new Map(requirements.product_requirements.map(item=>[item.product_id,item]));
  const archetypeMap=new Map(archetypeLibrary.archetypes.map(item=>[item.id,item]));
  const products=briefLibrary.structured_products||{};
  const retail=briefLibrary.retail_packages||{};
  const outputs=[],missing=[];
  for(const product of catalog.items||[]){
    const reg=registryMap.get(product.id),req=requirementMap.get(product.id),brief=products[product.id];
    if(!reg||!req||!brief){missing.push(product.id);continue;}
    outputs.push({file:product.id+".json",product_id:product.id,dossier:makeProduct(product,reg,req,brief,sourceMap,archetypeMap)});
  }
  for(const record of catalog.retail_coffees||[]){
    const brief=retail[record.id];
    if(!brief){missing.push(record.id);continue;}
    if(!archetypeMap.has("retail_coffee_package")){missing.push(record.id+":retail_archetype");continue;}
    outputs.push({file:brief.slug+".json",product_id:record.id,dossier:makeRetail(record,brief,sourceMap)});
  }
  if(missing.length) throw new Error("Missing independent research dossier/registry mapping: "+missing.join(", "));
  const index={
    schema_version:"1.0.0",generated_at:new Date().toISOString(),project:"Koffein",
    dossier_count:outputs.length,structured_products:(catalog.items||[]).length,retail_packages:(catalog.retail_coffees||[]).length,
    final_models_built:0,storefront_approved:0,
    independent_model_rule:"Each product owns unique final geometry and product-specific material calibration. Shared code is tools, never a generic stand-in.",
    coverage:outputs.map(x=>({product_id:x.product_id,path:"research/food-beverage-assets/models/"+x.file,status:x.dossier.dossier_status,archetype:x.dossier.archetype.id})),
    note:"Other menu-transcription entries without structured product IDs are not included in this 30-record count."
  };
  return {outputs,index};
}
function main(){
  const catalog=read("catalog/koffein_content_model_v7.json");
  const registry=read("catalog/product_3d_asset_registry.json");
  const requirements=read("catalog/food-beverage-requirements.v1.json");
  const sources=read("catalog/food-beverage-research-source-registry.v1.json");
  const briefs=read("catalog/individual-product-model-briefs.v1.json");
  const archetypes=read("catalog/3d-scenes/product-archetypes.v1.json");
  const result=buildAllDossiers(catalog,registry,requirements,sources,briefs,archetypes);
  const out=path.join(ROOT,"research/food-beverage-assets/models");
  fs.mkdirSync(out,{recursive:true});
  for(const item of result.outputs)write(path.join(out,item.file),item.dossier);
  write(path.join(ROOT,"catalog/individual-3d-model-research-index.v1.json"),result.index);
  console.log(JSON.stringify({dossiers:result.index.dossier_count,structured:result.index.structured_products,retail:result.index.retail_packages,index:"catalog/individual-3d-model-research-index.v1.json"},null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) main();
