#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..");
const read=file=>JSON.parse(fs.readFileSync(path.join(ROOT,file),"utf8"));

export function validateReplicaMap(assetLibrary,sourceRegistry,replicaMap,layerStack){
 const errors=[],warnings=[];
 const mint=new Set((assetLibrary.external_candidates||[]).map(x=>x.slug));
 const polySource=(sourceRegistry.sources||[]).find(x=>x.id==="polyhaven-cc0-models");
 const poly=new Set((polySource?.selected_assets||[]).map(x=>x.asset_id));
 if(!polySource)errors.push("Poly Haven source registry entry is missing.");
 if(assetLibrary.policies?.replica_first!==true)errors.push("Asset policy must declare replica_first.");
 if(assetLibrary.policies?.source_assets_immutable!==true)errors.push("Original assets must be immutable.");
 if(assetLibrary.policies?.refinement_only_on_duplicate!==true)errors.push("Refinement must run on a duplicate.");

 const products=replicaMap.product_mappings||[];
 const retail=replicaMap.retail_mappings||[];
 const intake=replicaMap.unstructured_menu_intake||[];
 const targets=replicaMap.targets||[];
 if(!products.length&&!retail.length&&!intake.length&&!targets.length)errors.push("Replica source map has no targets.");
 if(products.length!==27)errors.push("Expected 27 product-level mappings.");
 if(retail.length!==3)errors.push("Expected three retail package mappings.");

 const validateReference=(owner,raw)=>{
  const source=typeof raw==="string"?raw:(raw&&typeof raw==="object"?(raw.source_id||raw.candidate_id||""):"");
  if(!source){errors.push(owner+": source reference must be a string or contain source_id.");return;}
  if(source.startsWith("mint/")&&!mint.has(source.slice(5)))errors.push(owner+": unknown Mint source "+source);
  if(source.startsWith("polyhaven/")&&!poly.has(source.slice(10)))errors.push(owner+": unknown Poly Haven source "+source);
 };
 for(const target of targets){
  const owner=target.target||"unnamed target";
  if(!target.target||!target.mapping||!target.status)errors.push(owner+": target needs target/mapping/status.");
  for(const candidate of target.candidates||[])validateReference(owner,candidate);
  if(target.status==="analog_only"&&/exact|approved/i.test(target.mapping))errors.push(owner+": analog cannot be labelled exact/approved.");
  if(target.storefront_approved===true)errors.push(owner+": source mapping cannot approve a storefront asset.");
 }
 for(const item of products){
  const owner=item.product_id||"unnamed product mapping";
  if(!item.product_id||!item.published_product_base_status)errors.push(owner+": product mapping lacks product_id or published_product_base_status.");
  for(const candidate of item.published_component_or_reference_candidates||[])validateReference(owner,candidate);
  if(item.storefront_approved===true)errors.push(owner+": product source mapping cannot approve a storefront asset.");
 }
 for(const item of retail){
  const owner=item.product_id||"unnamed retail mapping";
  if(!item.product_id||!item.published_product_base_status)errors.push(owner+": retail mapping lacks product_id or published_product_base_status.");
  for(const candidate of item.source_candidates||[])validateReference(owner,candidate);
  if(item.storefront_approved===true)errors.push(owner+": retail source mapping cannot approve a storefront asset.");
 }
 for(const item of intake){
  const owner=item.group||"unnamed unstructured intake";
  if(!item.group||!item.status)errors.push(owner+": unstructured intake requires group/status.");
  for(const candidate of item.candidates||[])validateReference(owner,candidate);
  if(item.storefront_approved===true)errors.push(owner+": unstructured intake cannot approve a storefront asset.");
 }

 const orders=(layerStack.layers||[]).map(x=>x.order);
 if(orders.some((value,index)=>value!==index))errors.push("Realism stack layer order must be contiguous from zero.");
 const ids=(layerStack.layers||[]).map(x=>x.id);
 for(const required of ["SOURCE_IMMUTABILITY","REPLICA_COPY","PBR_PRESERVATION","MACRO_SURFACE","MICRO_SURFACE","SECONDARY_GEOMETRY","PHYSICAL_COMPONENTS","CONTACT_AND_EDGE","PRESENTATION","EXPORT_QA"]){
  if(!ids.includes(required))errors.push("Realism stack is missing layer "+required);
 }
 if(layerStack.safeguards?.source_geometry_immutable!==true)errors.push("Source geometry immutability safeguard is missing.");
 if(layerStack.safeguards?.source_materials_immutable!==true)errors.push("Source material immutability safeguard is missing.");
 if(layerStack.safeguards?.source_uvs_preserved!==true)errors.push("Source UV preservation safeguard is missing.");
 if(layerStack.safeguards?.scale_requires_metric_anchor!==true)errors.push("Metric-scale anchor safeguard is missing.");
 if((assetLibrary.external_candidates||[]).length<15)warnings.push("Published base library has fewer than 15 candidates.");
 return {
  valid:errors.length===0,errors,warnings,
  target_count:targets.length+products.length+retail.length+intake.length,
  product_mapping_count:products.length,retail_mapping_count:retail.length,
  unstructured_intake_count:intake.length,
  mint_candidate_count:mint.size,polyhaven_asset_count:poly.size,realism_layer_count:ids.length
 };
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
