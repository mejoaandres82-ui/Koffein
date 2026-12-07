#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..");
const read=file=>JSON.parse(fs.readFileSync(path.join(ROOT,file),"utf8"));

export function validateReplicaMap(assetLibrary,sourceRegistry,replicaMap,layerStack){
 const errors=[], warnings=[];
 const mint=new Set(assetLibrary.external_candidates.map(x=>x.slug));
 const polySource=sourceRegistry.sources.find(x=>x.id==="polyhaven-cc0-models");
 const poly=new Set((polySource?.selected_assets||[]).map(x=>x.asset_id));
 if(!polySource)errors.push("Poly Haven source registry entry is missing.");
 if(!assetLibrary.policies?.replica_first)errors.push("Asset policy must declare replica_first.");
 if(!assetLibrary.policies?.source_assets_immutable)errors.push("Original assets must be immutable.");
 if(!assetLibrary.policies?.refinement_only_on_duplicate)errors.push("Refinement must run on a duplicate.");
 const targets=[...(replicaMap.targets||[]),...(replicaMap.product_mappings||[]),...(replicaMap.retail_mappings||[]),...(replicaMap.unstructured_menu_intake||[])];
 if(!targets.length)errors.push("Replica source map has no targets.");
 if((replicaMap.product_mappings||[]).length!==27)errors.push("Expected 27 product-level mappings.");
 if((replicaMap.retail_mappings||[]).length!==3)errors.push("Expected three retail package mappings.");
 for(const target of targets){
  if(!target.target||!target.mapping||!target.status)errors.push("Every target needs target/mapping/status.");
  for(const candidate of target.candidates||[]){
   const owner=target.target||target.product_id||target.group;
   if(candidate.startsWith("mint/")&&!mint.has(candidate.slice(5)))errors.push(owner+": unknown Mint source "+candidate);
   if(candidate.startsWith("polyhaven/")&&!poly.has(candidate.slice(10)))errors.push(owner+": unknown Poly Haven source "+candidate);
  }
  for(const candidate of target.published_component_or_reference_candidates||[]){
   const owner=target.target||target.product_id||target.group;
   const source=candidate.source_id||"";
   if(source.startsWith("mint/")&&!mint.has(source.slice(5)))errors.push(owner+": unknown Mint source "+source);
   if(source.startsWith("polyhaven/")&&!poly.has(source.slice(10)))errors.push(owner+": unknown Poly Haven source "+source);
  }
  const owner=target.target||target.product_id||target.group;
  if(target.status==="analog_only"&&/exact|approved/i.test(target.mapping))errors.push(owner+": analog cannot be labelled exact/approved.");
  if(target.storefront_approved===true)errors.push(owner+": source mapping cannot approve a storefront asset.");
 }
 const orders=(layerStack.layers||[]).map(x=>x.order);
 if(orders.some((v,i)=>v!==i))errors.push("Realism stack layer order must be contiguous from zero.");
 const ids=(layerStack.layers||[]).map(x=>x.id);
 for(const required of ["SOURCE_IMMUTABILITY","REPLICA_COPY","PBR_PRESERVATION","MACRO_SURFACE","MICRO_SURFACE","SECONDARY_GEOMETRY","PHYSICAL_COMPONENTS","CONTACT_AND_EDGE","PRESENTATION","EXPORT_QA"]){
  if(!ids.includes(required))errors.push("Realism stack is missing layer "+required);
 }
 if(layerStack.safeguards?.source_geometry_immutable!==true)errors.push("Source geometry immutability safeguard is missing.");
 if(layerStack.safeguards?.source_materials_immutable!==true)errors.push("Source material immutability safeguard is missing.");
 if(layerStack.safeguards?.source_uvs_preserved!==true)errors.push("Source UV preservation safeguard is missing.");
 if(layerStack.safeguards?.scale_requires_metric_anchor!==true)errors.push("Metric-scale anchor safeguard is missing.");
 if(assetLibrary.external_candidates.length<15)warnings.push("Published base library has fewer than 15 candidates.");
 return {valid:errors.length===0,errors,warnings,target_count:targets.length,mint_candidate_count:assetLibrary.external_candidates.length,polyhaven_asset_count:poly.size,realism_layer_count:ids.length};
}

function main(){
 const result=validateReplicaMap(
  read("catalog/food-beverage-asset-library.v1.json"),
  read("catalog/food-beverage-source-registry.v1.json"),
  read("catalog/replica-source-map.v1.json"),
  read("catalog/realism-layer-stack.v1.json")
 );
 console.log(JSON.stringify(result,null,2));
 if(!result.valid)process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main();
