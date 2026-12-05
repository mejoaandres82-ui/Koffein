import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { mapApprovedHandoffToScene } from "./apply-approved-handoff.mjs";

function fixture() {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"koffein-handoff-"));
  const imgA="assets/product-intake/incoming/espresso-front.jpg";
  const imgB="assets/product-intake/incoming/espresso-top.jpg";
  for(const rel of [imgA,imgB]){
    const file=path.join(root,rel);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,"test image bytes");
  }
  const source=(id)=>({source_id:id,evidence_class:"E1",verification_status:"verified"});
  const docs={
    "research-report":{product_id:"espresso_doble",source_register:[source("measurements"),source("material"),source("front-photo"),source("top-photo")]},
    "reference-analysis":{
      product_id:"espresso_doble",analysis_status:"human_reviewed",
      references:[
        {reference_id:"front",source_id:"front-photo",source_url:null,local_path:imgA,view:"front",role:"koffein_product_identity",evidence_class:"E1",analysis_status:"human_reviewed",approval_status:"approved",license_status:"verified_commercially_usable"},
        {reference_id:"top",source_id:"top-photo",source_url:null,local_path:imgB,view:"top",role:"koffein_product_identity",evidence_class:"E1",analysis_status:"human_reviewed",approval_status:"approved",license_status:"verified_commercially_usable"}
      ]
    },
    "geometry-spec":{
      product_id:"espresso_doble",status:"approved",scale_status:"measured",
      dimensions_mm:{height_mm:40,outer_diameter_mm:60,inner_diameter_mm:48,wall_thickness_mm:2},
      vessel_profile_curve_mm:[[0,0],[25,0],[30,5],[30,35],[24,40],[24,5],[0,5]],
      dimension_evidence_ids:["measurements"],evidence_links:["measurements"],
      liquid_fill:{fill_height_ratio:0.65,interior_floor_z_mm:2,evidence_ids:["measurements"]},
      vessel_material:{material_type:"ceramic",base_color_srgb:"#E8E0D2",roughness:0.32,metallic:0,evidence_ids:["material"]},
      crema:{visibility:"confirmed_not_visible",evidence_ids:["front-photo"]}
    },
    "production-instructions":{product_id:"espresso_doble",target_archetype:"espresso_beverage",builder:{tool:"Blender",adapter_status:"implemented"}}
  };
  const base={
    product_id:"espresso_doble",product_archetype:"espresso_beverage",product:{id:"espresso_doble"},
    status:"awaiting_individual_reference_photos",
    sources_of_truth:{},
    reference_contract:{reference_images:[]},
    geometry:{status:"pending",coordinate_system:{real_world_scale:"unresolved"},parts:{vessel:{},espresso_liquid:{},crema:{visibility:"enable_only_if_visible_in_approved_product_photographs"}}},
    materials:{vessel:{},espresso_liquid:{}},
    quality_assurance:{approval_status:"not_started",reviewer_notes:null,approved_by:null,approved_at:null},
    unresolved_fields:["Approved product photographs","Physical vessel dimensions","Liquid fill height","Vessel material","Some unrelated creative task"]
  };
  const handoff={product_id:"espresso_doble",created_at:"2026-12-05T00:00:00Z",artifact_sha256:{"research-report":"aaa"}};
  return {root,base,handoff,docs,imgA,imgB};
}

test("maps approved E1 geometry/photos to the Blender espresso adapter contract",()=>{
  const f=fixture();
  try{
    const scene=mapApprovedHandoffToScene(f.base,f.handoff,f.docs,f.root);
    assert.equal(scene.status,"ready_for_build");
    assert.deepEqual(scene.geometry.parts.vessel.profile_curve,f.docs["geometry-spec"].vessel_profile_curve_mm);
    assert.equal(scene.geometry.parts.vessel.dimensions_mm.height_mm,40);
    assert.equal(scene.geometry.parts.espresso_liquid.fill_height_ratio,0.65);
    assert.equal(scene.materials.vessel.material_type,"ceramic");
    assert.equal(scene.reference_contract.reference_images.length,2);
    assert.equal(scene.reference_contract.reference_images[0].approval_status,"approved");
    assert.equal(scene.sources_of_truth.production_handoff.path,"assets/product-intake/research/espresso_doble/production-handoff.json");
  } finally { fs.rmSync(f.root,{recursive:true,force:true}); }
});


test("mapped scene passes the actual Blender final-mode preflight contract",()=>{
  const f=fixture();
  try{
    const repository=process.cwd();
    const base=JSON.parse(fs.readFileSync(path.join(repository,"catalog/3d-scenes/espresso_doble.scene.json"),"utf8"));
    const scene=mapApprovedHandoffToScene(base,f.handoff,f.docs,f.root);
    const specPath=path.join(f.root,"production-scene.generated.json");
    fs.writeFileSync(specPath,JSON.stringify(scene,null,2));
    const result=spawnSync(process.env.PYTHON||"python3",[
      path.join(repository,"tools/blender/build_product_scene.py"),
      "--spec",specPath,"--mode","validate-final","--output-root",f.root
    ],{cwd:repository,encoding:"utf8"});
    assert.equal(result.status,0,(result.stdout||"")+"\n"+(result.stderr||""));
  } finally { fs.rmSync(f.root,{recursive:true,force:true}); }
});

test("rejects missing evidence instead of filling Blender geometry with guesses",()=>{
  const f=fixture();
  try{
    f.docs["geometry-spec"].dimensions_mm.height_mm=null;
    assert.throws(()=>mapApprovedHandoffToScene(f.base,f.handoff,f.docs,f.root),/height_mm/);
  } finally { fs.rmSync(f.root,{recursive:true,force:true}); }
});

test("rejects a reference path that escapes the repository",()=>{
  const f=fixture();
  try{
    f.docs["reference-analysis"].references[0].local_path="../../../../outside.jpg";
    assert.throws(()=>mapApprovedHandoffToScene(f.base,f.handoff,f.docs,f.root),/salir del repositorio/);
  } finally { fs.rmSync(f.root,{recursive:true,force:true}); }
});

test("rejects external inspiration as actual Koffein identity",()=>{
  const f=fixture();
  try{
    f.docs["reference-analysis"].references[0].role="geometry_inspiration";
    assert.throws(()=>mapApprovedHandoffToScene(f.base,f.handoff,f.docs,f.root),/dos fotos reales aprobadas/);
  } finally { fs.rmSync(f.root,{recursive:true,force:true}); }
});
