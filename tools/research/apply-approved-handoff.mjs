#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validatePacket } from "./validate-research-packet.mjs";

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..");
const PACKETS=path.join(ROOT,"assets/product-intake/research");
const BUILDER=path.join(ROOT,"tools/blender/build_product_scene.py");
const GLB_VALIDATOR=path.join(ROOT,"tools/glb/validate-glb.mjs");
const ARTIFACTS=["research-report","reference-analysis","geometry-spec","production-instructions","quality-report","approval"];

const readJson=file=>JSON.parse(fs.readFileSync(file,"utf8"));
const sha256=file=>crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const finitePositive=value=>typeof value==="number"&&Number.isFinite(value)&&value>0;
const inside=(root,candidate)=>candidate===root||candidate.startsWith(root+path.sep);

function fail(message){throw new Error(message)}
function resolveRepoFile(root,relative){
  if(typeof relative!=="string"||!relative.trim())fail("Se requiere una ruta local de referencia.");
  const absolute=path.resolve(root,relative);
  if(!inside(root,absolute))fail("La ruta de referencia intenta salir del repositorio: "+relative);
  if(!fs.existsSync(absolute)||!fs.statSync(absolute).isFile())fail("No existe el archivo de referencia: "+relative);
  return absolute;
}

export function verifyApprovedHandoff(root,productId){
  if(!/^[a-z0-9_]+$/.test(productId))fail("product_id inválido.");
  const folder=path.join(root,"assets/product-intake/research",productId);
  const packetResult=validatePacket(productId,{root,gate:true});
  if(!packetResult.gate_passed)fail("Research gate bloqueado: "+JSON.stringify(packetResult.errors.length?packetResult.errors:packetResult.gate_checks));
  const handoffPath=path.join(folder,"production-handoff.json");
  if(!fs.existsSync(handoffPath))fail("No existe production-handoff.json. Primero ejecuta prepare-production-handoff.");
  const handoff=readJson(handoffPath);
  if(handoff.document_type!=="koffein_approved_production_handoff"||handoff.product_id!==productId||handoff.authorization?.status!=="approved")fail("El handoff no es una autorización válida para este producto.");
  for(const name of ARTIFACTS){
    const source=path.join(folder,name+".json");
    const expected=handoff.artifact_sha256?.[name];
    if(!expected||sha256(source)!==expected)fail("Handoff obsoleto: cambió "+name+".json después de aprobarse. Regenera aprobación y handoff.");
  }
  const docs={};
  for(const name of ARTIFACTS)docs[name]=readJson(path.join(folder,name+".json"));
  return {folder,handoff,docs,packetResult};
}

function requireEvidenceIds(ids,sourceRegister,label){
  if(!Array.isArray(ids)||!ids.length)fail(label+": falta evidencia E1.");
  for(const id of ids){
    const source=sourceRegister.find(item=>item.source_id===id);
    if(!source||source.evidence_class!=="E1"||source.verification_status!=="verified")fail(label+": la fuente "+id+" no es E1 verificada.");
  }
}

export function mapApprovedHandoffToScene(baseScene,handoff,docs,root){
  const productId=handoff.product_id;
  const instructions=docs["production-instructions"];
  const geometry=docs["geometry-spec"];
  const refs=docs["reference-analysis"];
  const report=docs["research-report"];
  if(baseScene.product_id!==productId||baseScene.product?.id!==productId)fail("La escena base no corresponde al producto aprobado.");
  if(instructions.target_archetype!==baseScene.product_archetype)fail("El arquetipo del handoff no coincide con la escena.");
  if(baseScene.product_archetype!=="espresso_beverage")fail("Este adaptador solo implementa espresso_beverage; no se generaliza a otros arquetipos.");
  if(instructions.builder?.tool!=="Blender"||instructions.builder?.adapter_status!=="implemented")fail("Las instrucciones no declaran un adaptador Blender implementado.");
  if(geometry.status!=="approved"||geometry.scale_status!=="measured")fail("La geometría debe estar aprobada y tener escala medida para build final.");
  const dimensions=geometry.dimensions_mm||{};
  for(const key of ["height_mm","outer_diameter_mm","inner_diameter_mm","wall_thickness_mm"])if(!finitePositive(dimensions[key]))fail("Falta dimensión positiva medida: dimensions_mm."+key);
  if(!Array.isArray(geometry.vessel_profile_curve_mm)||geometry.vessel_profile_curve_mm.length<5)fail("vessel_profile_curve_mm debe contener al menos cinco puntos.");
  for(let i=0;i<geometry.vessel_profile_curve_mm.length;i++){
    const point=geometry.vessel_profile_curve_mm[i];
    if(!Array.isArray(point)||point.length!==2||!point.every(v=>typeof v==="number"&&Number.isFinite(v)&&v>=0))fail("Perfil radial inválido en punto "+i+".");
  }
  if(dimensions.inner_diameter_mm>=dimensions.outer_diameter_mm)fail("El diámetro interior debe ser menor que el exterior.");
  const profileMaxRadius=Math.max(...geometry.vessel_profile_curve_mm.map(point=>point[0]));
  const profileMaxZ=Math.max(...geometry.vessel_profile_curve_mm.map(point=>point[1]));
  if(Math.abs(profileMaxRadius*2-dimensions.outer_diameter_mm)>Math.max(1,dimensions.outer_diameter_mm*0.05))fail("El perfil no coincide con el diámetro exterior medido.");
  if(Math.abs(profileMaxZ-dimensions.height_mm)>Math.max(1,dimensions.height_mm*0.05))fail("El perfil no coincide con la altura medida.");
  requireEvidenceIds(geometry.dimension_evidence_ids,report.source_register,"Dimensiones");
  requireEvidenceIds(geometry.evidence_links,report.source_register,"Perfil geométrico");
  const fill=geometry.liquid_fill;
  if(!fill||!Number.isFinite(fill.fill_height_ratio)||fill.fill_height_ratio<=0||fill.fill_height_ratio>=1||!Number.isFinite(fill.interior_floor_z_mm)||fill.interior_floor_z_mm<0)fail("liquid_fill requiere ratio e interior_floor_z_mm medidos.");
  if(fill.interior_floor_z_mm>=dimensions.height_mm)fail("El piso interior debe estar por debajo del borde del recipiente.");
  requireEvidenceIds(fill.evidence_ids,report.source_register,"Nivel de líquido");
  const crema=geometry.crema;
  if(!crema||!["confirmed_visible","confirmed_not_visible"].includes(crema.visibility))fail("La presencia/ausencia de crema debe resolverse con evidencia antes del build final.");
  if(crema.visibility==="confirmed_visible"){
    if(!finitePositive(crema.thickness_mm))fail("Crema visible confirmada requiere thickness_mm medido.");
    requireEvidenceIds(crema.evidence_ids,report.source_register,"Capa de crema");
  }
  const vesselMaterial=geometry.vessel_material;
  if(!vesselMaterial||!["ceramic","glass","metal","other_confirmed"].includes(vesselMaterial.material_type))fail("vessel_material.material_type debe estar confirmado.");
  if(typeof vesselMaterial.base_color_srgb!=="string"||!/^#[0-9a-f]{6}$/i.test(vesselMaterial.base_color_srgb)||!Number.isFinite(vesselMaterial.roughness)||vesselMaterial.roughness<0||vesselMaterial.roughness>1)fail("Material del recipiente incompleto o inválido.");
  if(vesselMaterial.material_type==="glass"&&(!Number.isFinite(vesselMaterial.transmission)||!Number.isFinite(vesselMaterial.ior)))fail("Un recipiente de vidrio requiere transmission e IOR documentados.");
  requireEvidenceIds(vesselMaterial.evidence_ids,report.source_register,"Material del recipiente");

  if(refs.analysis_status!=="human_reviewed")fail("reference-analysis debe estar human_reviewed.");
  const accepted=(refs.references||[]).filter(ref=>ref.role==="koffein_product_identity"&&ref.evidence_class==="E1"&&ref.approval_status==="approved"&&ref.analysis_status==="human_reviewed");
  const views=new Set(accepted.map(ref=>ref.view).filter(Boolean));
  if(accepted.length<2||views.size<2)fail("Se requieren al menos dos fotos reales aprobadas desde dos vistas distintas.");
  const approvedImages=accepted.map(ref=>{
    const source=report.source_register.find(item=>item.source_id===ref.source_id);
    if(!source||source.evidence_class!=="E1"||source.verification_status!=="verified")fail("La foto "+ref.reference_id+" no tiene fuente E1 verificada.");
    if(ref.license_status!=="verified_commercially_usable")fail("La licencia/permiso comercial no está verificado para "+ref.reference_id+".");
    resolveRepoFile(root,ref.local_path);
    return {
      path:ref.local_path,
      approval_status:"approved",
      role:"koffein_product_identity",
      source_id:ref.source_id,
      reference_id:ref.reference_id,
      view:ref.view
    };
  });

  const scene=JSON.parse(JSON.stringify(baseScene));
  scene.status="ready_for_build";
  scene.geometry.status="approved_from_research_packet";
  scene.geometry.coordinate_system.real_world_scale="measured_from_e1_research_packet";
  scene.geometry.parts.vessel.profile_curve=geometry.vessel_profile_curve_mm;
  scene.geometry.parts.vessel.dimensions_mm={
    height_mm:dimensions.height_mm,
    max_diameter_mm:dimensions.outer_diameter_mm,
    wall_thickness_mm:dimensions.wall_thickness_mm
  };
  scene.geometry.parts.vessel.wall_thickness_mm=dimensions.wall_thickness_mm;
  scene.geometry.parts.vessel.status="measured_and_human_approved";
  scene.geometry.parts.espresso_liquid.fill_height_ratio=fill.fill_height_ratio;
  scene.geometry.parts.espresso_liquid.interior_floor_z_mm=fill.interior_floor_z_mm;
  scene.geometry.parts.espresso_liquid.status="measured_and_human_approved";
  scene.geometry.parts.crema.visibility=crema.visibility==="confirmed_visible"?"confirmed_visible_in_approved_photos":"not_visible_in_approved_photos";
  if(crema.visibility==="confirmed_visible")scene.geometry.parts.crema.thickness_mm=crema.thickness_mm;
  scene.materials.vessel={
    material_type:vesselMaterial.material_type,
    base_color_srgb:vesselMaterial.base_color_srgb,
    roughness:vesselMaterial.roughness,
    metallic:vesselMaterial.metallic??0,
    transmission:vesselMaterial.transmission??0,
    ior:vesselMaterial.ior??null,
    evidence_status:"e1_verified_and_human_approved"
  };
  scene.reference_contract.reference_images=approvedImages;
  scene.sources_of_truth.production_handoff={
    path:"assets/product-intake/research/"+productId+"/production-handoff.json",
    created_at:handoff.created_at,
    artifact_sha256:handoff.artifact_sha256
  };
  scene.quality_assurance.reviewer_notes="Scene generated from a hash-verified, human-approved research packet. Render and GLB QA remain pending.";
  scene.quality_assurance.approval_status="not_started";
  scene.quality_assurance.approved_by=null;
  scene.quality_assurance.approved_at=null;
  scene.unresolved_fields=(scene.unresolved_fields||[]).filter(field=>![
    "Approved product photographs",
    "Physical vessel dimensions",
    "Liquid fill height",
    "Vessel material"
  ].includes(field));
  return scene;
}

function run(command,args,options={}){
  const result=spawnSync(command,args,{cwd:ROOT,encoding:"utf8",...options});
  if(result.error)fail("No se pudo ejecutar "+command+": "+result.error.message);
  if(result.status!==0)fail(command+" terminó con código "+result.status+".\n"+(result.stdout||"")+"\n"+(result.stderr||""));
  return result.stdout||"";
}

export function prepareApprovedScene(root,productId,{build=false}={}){
  const {folder,handoff,docs}=verifyApprovedHandoff(root,productId);
  const basePath=path.join(root,"catalog/3d-scenes",productId+".scene.json");
  const baseScene=readJson(basePath);
  const generated=mapApprovedHandoffToScene(baseScene,handoff,docs,root);
  const generatedPath=path.join(folder,"production-scene.generated.json");
  const tempPath=path.join(folder,".production-scene.validation.tmp.json");
  fs.writeFileSync(tempPath,JSON.stringify(generated,null,2)+"\n","utf8");
  try{
    run(process.env.PYTHON||"python3",[BUILDER,"--spec",tempPath,"--mode","validate-final","--output-root",root]);
  }finally{
    if(fs.existsSync(tempPath))fs.unlinkSync(tempPath);
  }
  fs.writeFileSync(generatedPath,JSON.stringify(generated,null,2)+"\n","utf8");
  const result={status:"scene_prepared_and_blender_validated",product_id:productId,scene_path:path.relative(root,generatedPath),build_executed:false};
  if(build){
    run(process.env.BLENDER||"blender",["-b","--python",BUILDER,"--","--spec",generatedPath,"--mode","final","--output-root",root,"--render-lookbook"]);
    const glb=path.join(root,"assets/products",productId,"exports",productId+".glb");
    if(!fs.existsSync(glb)||fs.statSync(glb).size===0)fail("Blender no generó un GLB válido.");
    run(process.env.NODE||"node",[GLB_VALIDATOR,glb]);
    result.build_executed=true;
    result.blend_path="assets/products/"+productId+"/model/"+productId+".blend";
    result.glb_path=path.relative(root,glb);
    result.render_folder="assets/products/"+productId+"/renders";
    result.qa_report="assets/products/"+productId+"/qa/"+productId+"__build-report.json";
  }
  return result;
}

function main(argv){
  const i=argv.indexOf("--product-id"),id=i>=0?argv[i+1]:null,build=argv.includes("--build");
  if(!id||!/^([a-z0-9_]+)$/.test(id)||argv.some(x=>!["--product-id",id,"--build"].includes(x)))fail("Uso: node tools/research/apply-approved-handoff.mjs --product-id <id> [--build]");
  const result=prepareApprovedScene(ROOT,id,{build});
  console.log(JSON.stringify(result,null,2));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{main(process.argv.slice(2));}catch(error){console.error("[approved-handoff] "+error.message);process.exitCode=1;}
}
