from __future__ import annotations
import json, math
from pathlib import Path
from typing import Any
import numpy as np
import trimesh
from trimesh.visual.material import PBRMaterial

MATERIALS = {
 "black_ceramic":{"name":"Obsidian black glazed ceramic","color":[10,11,13,255],"metallic":0.0,"roughness":0.255},
 "white_ceramic":{"name":"White glazed ceramic","color":[224,220,210,255],"metallic":0.0,"roughness":0.24},
 "stainless_steel":{"name":"Brushed stainless steel","color":[190,196,201,255],"metallic":0.88,"roughness":0.27},
 "brushed_black_steel":{"name":"Black brushed stainless steel","color":[24,26,29,255],"metallic":0.82,"roughness":0.31},
 "borosilicate_glass":{"name":"Clear borosilicate glass","color":[218,231,239,88],"metallic":0.0,"roughness":0.075,"alpha_mode":"BLEND","double_sided":True},
 "bamboo":{"name":"Natural bamboo","color":[174,135,83,255],"metallic":0.0,"roughness":0.64},
 "matte_polymer":{"name":"Matte charcoal polymer","color":[45,48,51,255],"metallic":0.0,"roughness":0.42},
}
def material_for(key:str)->PBRMaterial:
 if key not in MATERIALS: raise ValueError(f"Unknown material preset: {key}")
 p=MATERIALS[key]
 return PBRMaterial(name=p["name"],baseColorFactor=p["color"],metallicFactor=p["metallic"],roughnessFactor=p["roughness"],doubleSided=p.get("double_sided",False),alphaMode=p.get("alpha_mode","OPAQUE"))

def lathe(profile:list[tuple[float,float]],segments:int=192)->trimesh.Trimesh:
 if len(profile)<5 or abs(profile[0][0])>1e-8 or abs(profile[-1][0])>1e-8: raise ValueError("Lathe profile must begin and end on the axis")
 rings=profile[1:-1]; verts=[]
 for r,z in rings:
  if r<=0: raise ValueError("Intermediate profile radii must be positive")
  for i in range(segments):
   a=2*math.pi*i/segments; verts.append([r*math.cos(a),r*math.sin(a),z])
 faces=[]; nr=len(rings)
 for j in range(nr-1):
  for i in range(segments):
   ni=(i+1)%segments; a=j*segments+i; b=j*segments+ni; c=(j+1)*segments+ni; d=(j+1)*segments+i
   faces.extend(([a,b,c],[a,c,d]))
 bottom=len(verts); verts.append([0,0,profile[0][1]])
 top=len(verts); verts.append([0,0,profile[-1][1]])
 last=(nr-1)*segments
 for i in range(segments):
  ni=(i+1)%segments; faces.append([bottom,ni,i]); faces.append([top,last+i,last+ni])
 m=trimesh.Trimesh(vertices=np.asarray(verts),faces=np.asarray(faces),process=True); trimesh.repair.fix_normals(m)
 return m

def vessel_profile(spec:dict[str,Any])->list[tuple[float,float]]:
 d=spec["dimensions_mm"]; kind=spec.get("shape","cup")
 h=float(d["height"]); top=float(d["top_diameter"])/2
 base=float(d.get("base_diameter",d["top_diameter"]*.72))/2
 wall=float(d.get("wall",3.8)); floor=float(d.get("floor",max(5.0,wall*1.5)))
 foot=float(d.get("foot_diameter",max(16.0,base*1.65)))/2; bulge=float(d.get("body_bulge",0.0))
 if kind in {"bowl","serving_bowl"}:
  base=float(d.get("base_diameter",top*.48))/2; foot=float(d.get("foot_diameter",base*1.55))/2; bulge=float(d.get("body_bulge",top*.09))
 elif kind in {"plate","saucer","tray"}:
  base=float(d.get("base_diameter",top*.60))/2; foot=float(d.get("foot_diameter",base*1.35))/2; bulge=float(d.get("body_bulge",top*.035))
 if h<=0 or top<=wall or base<=wall or floor<=0: raise ValueError("Invalid vessel dimensions")
 z0=min(max(1.4,h*.045),h*.16); rim=max(.7,min(1.8,wall*.30))
 p=[(0.0,0.0),(max(foot-1.2,1.0),0.0),(foot,.35),(base-.8,z0)]
 n=24
 for i in range(n+1):
  t=i/n; z=z0+t*(h-rim*2-z0); r=base+(top-base)*t+bulge*math.sin(math.pi*t); p.append((r,z))
 outer=p[-1][0]; inner=outer-wall
 p.extend([(outer+.15,h-rim*.45),(outer-.10,h-.05),(inner+.55,h),(inner-.05,h-.22),(inner,h-rim*2)])
 inner_base=max(foot+1.0,base-wall-.6)
 for i in range(n-1,-1,-1):
  t=i/n; z=z0+t*(h-rim*2-z0); r=inner_base+(inner-inner_base)*t+bulge*.55*math.sin(math.pi*t); p.append((r,z))
 p.extend([(inner_base-.4,floor+.8),(max(1.0,inner_base*.72),floor),(0.0,floor)])
 return p

def flatware_parts(kind:str,d:dict[str,Any])->list[tuple[str,trimesh.Trimesh]]:
 length=float(d.get("length",185)); width=float(d.get("handle_width",12)); thick=float(d.get("thickness",2.5))
 handle_len=length*.63; head_len=length-handle_len; parts=[]
 if kind in {"spoon","fork","knife"}:
  handle=trimesh.creation.box(extents=[handle_len,width,thick]); handle.apply_translation([handle_len/2-head_len/2,0,0]); parts.append(("handle",handle))
 if kind=="spoon":
  bowl=trimesh.creation.icosphere(subdivisions=4,radius=1.0); bowl.apply_scale([head_len*.52,width*1.38,thick*1.45]); bowl.apply_translation([-head_len*.30,0,0]); parts.append(("spoon_bowl_blockout",bowl))
 elif kind=="fork":
  head=trimesh.creation.box(extents=[head_len*.58,width*1.75,thick*.75]); head.apply_translation([-head_len*.30,0,0]); parts.append(("fork_head",head))
  tw=max(1.3,width*.16); gap=(width*1.75-4*tw)/3
  for i in range(4):
   y=-width*.875+tw/2+i*(tw+gap); tine=trimesh.creation.box(extents=[head_len*.42,tw,thick*.55]); tine.apply_translation([-head_len*.84,y,0]); parts.append((f"tine_{i+1}",tine))
 elif kind=="knife":
  blade=trimesh.creation.box(extents=[head_len,width*1.12,thick*.65]); blade.apply_translation([-head_len/2,0,0]); parts.append(("blade_blockout",blade))
 elif kind=="whisk":
  # Parametric matcha chasen blockout: central handle, collar and individually named bamboo tines.
  handle_mesh=trimesh.creation.cylinder(radius=max(width*.14,2.2),height=handle_len,sections=24)
  handle_mesh.apply_transform(trimesh.transformations.rotation_matrix(math.pi/2,[0,1,0]))
  handle_mesh.apply_translation([handle_len/2-head_len/2,0,0])
  parts.append(("bamboo_handle",handle_mesh))
  collar=trimesh.creation.cylinder(radius=max(width*.19,2.8),height=max(thick*2.6,3.2),sections=24)
  collar.apply_transform(trimesh.transformations.rotation_matrix(math.pi/2,[0,1,0]))
  collar.apply_translation([-head_len*.12,0,0])
  parts.append(("bamboo_collar",collar))
  count=max(8,min(32,int(d.get("tine_count",16))))
  for i in range(count):
   angle=2*math.pi*i/count
   spread=width*.38
   direction=np.asarray([-1.0,math.cos(angle)*.30,math.sin(angle)*.30],dtype=float)
   direction=direction/np.linalg.norm(direction)
   tine_length=head_len*.78
   tine=trimesh.creation.cylinder(radius=max(thick*.18,.22),height=tine_length,sections=8)
   source=np.asarray([0.0,0.0,1.0])
   axis=np.cross(source,direction)
   dot=float(np.clip(np.dot(source,direction),-1.0,1.0))
   if np.linalg.norm(axis)>1e-8:
    axis=axis/np.linalg.norm(axis)
    tine.apply_transform(trimesh.transformations.rotation_matrix(math.acos(dot),axis))
   elif dot<0:
    tine.apply_transform(trimesh.transformations.rotation_matrix(math.pi,[1,0,0]))
   start=np.asarray([-head_len*.12,math.cos(angle)*spread*.18,math.sin(angle)*spread*.18])
   end=start+direction*tine_length
   tine.apply_translation((start+end)*.5)
   parts.append((f"bamboo_tine_{i+1:02d}",tine))
 else: raise ValueError(f"Unsupported flatware kind: {kind}")
 return parts

def build_product(spec:dict[str,Any],output_dir:Path)->dict[str,Any]:
 pid=spec["product_id"]; family=spec["family"]; preset=spec["material"]; mat=material_for(preset); scene=trimesh.Scene(); parts=[]
 if family=="rotational_vessel":
  m=lathe(vessel_profile(spec),int(spec.get("quality",{}).get("radial_segments",192))); m.visual.material=mat; parts.append(m)
 elif family=="flatware":
  for _,m in flatware_parts(spec["shape"],spec["dimensions_mm"]): m.visual.material=mat; parts.append(m)
 else: raise ValueError(f"Unsupported family: {family}")
 for i,m in enumerate(parts):
  x=m.copy(); x.vertices*=.001
  scene.add_geometry(x,geom_name=f"{pid}_part_{i+1}",node_name=f"{pid}_part_{i+1}")
 output_dir.mkdir(parents=True,exist_ok=True); path=output_dir/f"{pid}.glb"; scene.export(path)
 bounds=np.asarray([m.bounds for m in parts])
 return {"product_id":pid,"family":family,"shape":spec["shape"],"material":preset,"glb":path.name,"glb_bytes":path.stat().st_size,"parts":len(parts),"part_watertight":[bool(m.is_watertight) for m in parts],"part_components":[int(m.body_count) for m in parts],"source_units":"millimeters","glb_units":"meters","bounds_mm":[bounds[:,0,:].min(axis=0).tolist(),bounds[:,1,:].max(axis=0).tolist()],"status":"prototype_generated","quality_stage":"parametric_blockout" if family=="flatware" else "parametric_vessel_candidate","commercial_ready":False,"required_next_gates":["Blender Cycles visual inspection","product-specific proportion and ergonomic review","PBR material QA","GLB independent-viewer inspection"]}

def build_catalog(catalog_path:Path,output_dir:Path)->list[dict[str,Any]]:
 catalog=json.loads(catalog_path.read_text(encoding="utf-8")); reports=[]
 for spec in catalog["products"]: reports.append(build_product(spec,output_dir/spec["product_id"]))
 (output_dir/"factory_manifest.json").write_text(json.dumps({"factory_version":"0.1.0","products":reports},indent=2),encoding="utf-8")
 return reports
