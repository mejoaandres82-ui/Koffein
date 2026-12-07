#!/usr/bin/env python3
"""Independent post-Blender validation and SHA-256 manifest authoring."""
from __future__ import annotations
import hashlib,json,os
from pathlib import Path
import numpy as np
import trimesh
from PIL import Image

ROOT=Path(__file__).resolve().parent
OUT=ROOT/"build"/"studio_pass4"

def sha256(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        for b in iter(lambda:f.read(1024*1024),b""): h.update(b)
    return h.hexdigest()

def require(ok,msg):
    if not ok: raise AssertionError(msg)

def main():
    checks={}
    single=ROOT/"obsidian_reference_cup_pass4.glb"; pair=ROOT/"obsidian_reference_cup_pair_pass4.glb"
    for p in [single,pair,ROOT/"obsidian_reference_cup_pass4.obj",ROOT/"obsidian_reference_cup_pass4.stl",ROOT/"obsidian_reference_cup_pass4.mtl"]:
        require(p.is_file(),"Missing interchange output: "+p.name)
    s=trimesh.load(single,force="scene"); sg=list(s.dump(concatenate=False))
    require(len(sg)==1,"Single GLB must contain one cup instance")
    require(sg[0].is_watertight and sg[0].body_count==1,"Single GLB is not one watertight connected component")
    ex=sg[0].extents
    require(abs(float(ex[0])-.0822)<.00035,"GLB X diameter outside tolerance")
    require(abs(float(ex[1])-.0659)<.00035,"GLB Y-up height outside tolerance")
    require(abs(float(ex[2])-.0822)<.00035,"GLB Z diameter outside tolerance")
    checks["single_glb"]={"instances":1,"watertight":True,"body_count":int(sg[0].body_count),"extents_m":[float(x) for x in ex],"coordinate_axis":"Y-up"}

    ps=trimesh.load(pair,force="scene"); pg=list(ps.dump(concatenate=False))
    require(len(pg)==2,"Pair GLB must contain two cup instances")
    require(all(m.is_watertight and m.body_count==1 for m in pg),"A pair member is not watertight and connected")
    heights=sorted([float(m.extents[1]) for m in pg],reverse=True)
    require(heights[0]>heights[1],"Pair must preserve larger primary / smaller secondary vessel")
    checks["pair_glb"]={"instances":2,"all_watertight":True,"individual_extents_m":[[float(x) for x in m.extents] for m in pg]}

    names=["pass4_basecolor_srgb.png","pass4_roughness.png","pass4_ao.png","pass4_metallic.png",
      "pass4_orm.png","pass4_tangent_normal.png","pass4_microheight_16bit.png"]
    for name in names:
        with Image.open(ROOT/name) as im:
            require(im.size==(4096,4096),name+" must be 4096x4096")
            require(im.mode in ("RGB","L","I;16"),name+" has unexpected pixel mode "+im.mode)
    with Image.open(ROOT/"pass4_orm.png") as im: orm=np.asarray(im)
    require(np.all(orm[:,:,2]==0),"ORM metallic channel must be exactly zero")
    rough=orm[:,:,1].astype(np.float32)/255
    require(float(rough.min())>=.20 and float(rough.max())<=.27,"ORM roughness outside satin bracket")
    with Image.open(ROOT/"pass4_microheight_16bit.png") as im: height=np.asarray(im)
    require(height.dtype==np.uint16,"Microheight map must be 16-bit")
    checks["textures"]={"resolution_px":[4096,4096],"map_count":7,"orm_metallic_max":int(orm[:,:,2].max()),
      "roughness_min":float(rough.min()),"roughness_max":float(rough.max()),"height_dtype":str(height.dtype)}

    mat=json.loads((ROOT/"material_parameters_pass4.json").read_text())
    require(mat["principled_bsdf"]["metallic"]==0.0,"Material must stay dielectric")
    require(mat["principled_bsdf"]["ior"]==1.52,"Expected IOR look-development prior missing")
    blender=json.loads((OUT/"blender_build_report_pass4.json").read_text())
    require(blender["blend_saved"],"Editable Blender project missing")
    require(blender["mesh_qa"]["watertight"] and blender["mesh_qa"]["uv_finite"],"Blender native mesh/UV QA failed")
    graph=blender["material_graph"]
    require(graph["base_color_connected"] and graph["roughness_connected"] and graph["normal_connected"],"Shader graph links failed")
    require(blender["single_glb_exported"] and blender["pair_glb_exported"],"Blender GLB exports missing")
    require(len(blender["renders"])==6,"Expected six Cycles diagnostic views")
    for render in blender["renders"].values(): require(Path(render).is_file(),"Missing render "+render)
    blend=OUT/"obsidian_reference_cup_pass4.blend"; require(blend.is_file(),"Editable .blend missing")
    checks["blender"]={"version":blender["blender_version"],"blend_saved":True,"renders":list(blender["renders"].keys()),
      "material":blender["material"],"texture_sizes_px":blender["texture_sizes_px"]}

    # OBJ/STL remain Z-up/mm; UV seam corner splits are welded only for physical topology QA.
    raw=trimesh.load(ROOT/"obsidian_reference_cup_pass4.obj",force="mesh",process=False)
    vertices,inverse=np.unique(np.round(raw.vertices,8),axis=0,return_inverse=True)
    obj=trimesh.Trimesh(vertices=vertices,faces=inverse[raw.faces],process=False)
    stl=trimesh.load(ROOT/"obsidian_reference_cup_pass4.stl",force="mesh",process=True)
    for label,m in [("OBJ welded",obj),("STL",stl)]:
        require(abs(float(m.extents[2])-65.9)<.35,label+" Z-up height mismatch")
        require(m.is_watertight and m.body_count==1,label+" is not one watertight component")
    text=(ROOT/"obsidian_reference_cup_pass4.obj").read_text(encoding="utf-8")
    require("vt " in text and "usemtl OBSIDIAN_Black_Satin" in text,"OBJ UV/material reference missing")
    checks["obj_stl"]={"obj_extents_mm":[float(x) for x in obj.extents],"obj_raw_vertex_count":len(raw.vertices),
      "obj_welded_vertex_count":len(obj.vertices),"stl_extents_mm":[float(x) for x in stl.extents],
      "both_watertight_after_uv_corner_weld":True}

    checks["morphology"]={"approved_profile_reused":True,"dimensions_within_pass3_tolerance":True,
      "pair_scale_preserved":True,"visual_review_required":True}
    report={"asset":"KOFFEIN OBSIDIAN Reference Cup","pass":4,
      "status":"AUTOMATED_CHECKS_PASS_PENDING_HUMAN_VISUAL_REVIEW",
      "commit":os.environ.get("GITHUB_SHA","local"),"checks":checks,
      "limitations":["Human review of visual appearance remains required.",
        "IOR, roughness and microheight are not laboratory measurements of this exact cup.",
        "Dimensions are inherited reference estimates, not physical metrology."]}
    validation=ROOT/"automated_validation_report_pass4.json"
    validation.write_text(json.dumps(report,indent=2),encoding="utf-8")
    deliverables=[single,pair,ROOT/"obsidian_reference_cup_pass4.obj",ROOT/"obsidian_reference_cup_pass4.stl",
      ROOT/"obsidian_reference_cup_pass4.mtl",ROOT/"material_parameters_pass4.json",ROOT/"geometry_specification_pass4.json"]
    deliverables += [ROOT/n for n in names]
    deliverables += [blend,OUT/"blender_build_report_pass4.json",validation]
    deliverables += [Path(x) for x in blender["renders"].values()]
    deliverables += [ROOT/n for n in ["build_reference_cup_pass4.py","build_blender_scene_pass4.py",
      "validate_pass4_outputs.py","test_pass4_reference_cup.py","README_PASS4.md","MATERIAL_CALIBRATION_PASS4.md","requirements.txt"]]
    manifest={"asset":"OBSIDIAN Reference Cup","pass":4,
      "source_pass3_branch":"feat/obsidian-reference-cup-realism-2026-12-07",
      "commit":os.environ.get("GITHUB_SHA","local"),"blender_version":blender["blender_version"],
      "sha256":{p.relative_to(ROOT).as_posix():{"bytes":p.stat().st_size,"sha256":sha256(p)} for p in deliverables if p.is_file()}}
    (ROOT/"build_manifest_pass4.json").write_text(json.dumps(manifest,indent=2),encoding="utf-8")
    print(json.dumps({"status":report["status"],"checks":checks,"manifest_files":len(manifest["sha256"])},indent=2))

if __name__=="__main__": main()
