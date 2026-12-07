#!/usr/bin/env python3
"""OBSIDIAN PASS 4: deterministic high-resolution ceramic maps and audited hollow vessel mesh.

The approved Pass 3 radial profile is imported unchanged. The GLB source is converted
from the repository's Z-up authoring coordinates to glTF's mandated Y-up coordinates.
OBJ/STL remain Z-up and millimetres. Blender is the authoritative material/render/export stage.
"""
from __future__ import annotations
import argparse, json, math
from pathlib import Path
import cv2
import numpy as np
import trimesh
from PIL import Image, ImageStat
from build_reference_cup_realism_v2 import PROFILE

SEED = 20261206
SEGMENTS = 768
PROFILE_STEPS = 18
TEXTURE_SIZE = 4096
UV_REFERENCE_RADIUS_MM = 35.0
HEIGHT_RANGE_UM = 0.22
ROUGHNESS_MEAN = 0.235
ROUGHNESS_MIN = 0.205
ROUGHNESS_MAX = 0.265

def catmull_rom(points=PROFILE, steps=PROFILE_STEPS):
    p=np.asarray(points,dtype=np.float64); out=[]
    for i in range(len(p)-1):
        p0,p1=p[max(0,i-1)],p[i]; p2,p3=p[i+1],p[min(len(p)-1,i+2)]
        for j in range(steps):
            t=j/steps; t2=t*t; t3=t2*t
            out.append(.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t2+(-p0+3*p1-3*p2+p3)*t3))
    out.append(p[-1]); a=np.asarray(out); a[:,0]=np.maximum(a[:,0],0); a[:,1]=np.maximum(a[:,1],0)
    return a

def lathe_mesh(profile=PROFILE,segments=SEGMENTS,steps=PROFILE_STEPS):
    p=catmull_rom(profile,steps); arc=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    theta=np.arange(segments,dtype=np.float64)*(2*math.pi/segments)
    x=p[:,0:1]*np.cos(theta)[None,:]; y=p[:,0:1]*np.sin(theta)[None,:]
    z=np.broadcast_to(p[:,1:2],(len(p),segments))
    verts=np.vstack((np.stack((x,y,z),axis=-1).reshape(-1,3),[[0,0,0],[0,0,7.4]]))
    u=np.tile(np.arange(segments,dtype=float)/segments,len(p))
    v=np.repeat(arc/(2*math.pi*UV_REFERENCE_RADIUS_MM),segments)
    uv=np.vstack((np.column_stack((u,v)),[[.5,0],[.5,arc[-1]/(2*math.pi*UV_REFERENCE_RADIUS_MM)]]))
    rows=len(p); i=np.arange(rows-1)[:,None]; j=np.arange(segments)[None,:]; jn=(j+1)%segments
    a=i*segments+j; b=i*segments+jn; c=(i+1)*segments+jn; d=(i+1)*segments+j
    sides=np.empty(((rows-1)*segments*2,3),dtype=np.int64)
    sides[0::2]=np.stack((a,b,c),axis=-1).reshape(-1,3); sides[1::2]=np.stack((a,c,d),axis=-1).reshape(-1,3)
    cap=np.arange(segments); capn=(cap+1)%segments; bottom=rows*segments; inner=bottom+1
    faces=np.vstack((sides,np.column_stack((np.full(segments,bottom),capn,cap)),
                     np.column_stack((np.full(segments,inner),(rows-1)*segments+cap,(rows-1)*segments+capn))))
    mesh=trimesh.Trimesh(vertices=verts,faces=faces,process=False)
    mesh.visual=trimesh.visual.TextureVisuals(uv=uv); trimesh.repair.fix_normals(mesh)
    return mesh,float(arc[-1])

def periodic_noise(rng,size,grid):
    coarse=rng.normal(0,1,(grid,grid)).astype(np.float32)
    tiled=np.tile(coarse,(2,2)); enlarged=cv2.resize(tiled,(size*2,size*2),interpolation=cv2.INTER_CUBIC)
    start=size//2; out=enlarged[start:start+size,start:start+size].copy()
    del enlarged,tiled,coarse
    out-=float(out.mean()); out/=float(out.std())+1e-8
    return out

def save_maps(out:Path,size=TEXTURE_SIZE):
    rng=np.random.default_rng(SEED)
    n1=periodic_noise(rng,size,24); n2=periodic_noise(rng,size,112); n3=periodic_noise(rng,size,420)
    v=np.arange(size,dtype=np.float32)[:,None]
    throwing=np.repeat(np.sin(v/19*2*math.pi+.10*np.sin(v/81)),size,axis=1)
    envelope=np.ones(size,dtype=np.float32); envelope[:90]=np.linspace(.15,1,90); envelope[-140:]=np.linspace(1,.12,140)
    throwing*=envelope[:,None]
    height=.025*n1+.012*n2+.005*n3+.0025*throwing
    lo,hi=float(height.min()),float(height.max())
    if hi-lo>HEIGHT_RANGE_UM: height*=HEIGHT_RANGE_UM/(hi-lo); lo,hi=float(height.min()),float(height.max())
    hnorm=np.clip((height-lo)/max(hi-lo,1e-9),0,1)
    rough=np.clip(ROUGHNESS_MEAN+.008*n1+.005*n2+.002*n3,ROUGHNESS_MIN,ROUGHNESS_MAX)
    gray=np.clip(10+.14*n1+.07*n2+.025*n3,8.5,11.5).astype(np.uint8)
    base=np.repeat(gray[:,:,None],3,axis=2); ao=np.full((size,size),255,np.uint8); metal=np.zeros((size,size),np.uint8)
    rough8=np.clip(rough*255,0,255).astype(np.uint8); orm=np.stack((ao,rough8,metal),axis=-1)
    dh_du,dh_dv=np.gradient(height.astype(np.float32)); mmtexel=2*math.pi*UV_REFERENCE_RADIUS_MM/size
    sx=-(dh_du/1000)/mmtexel; sy=-(dh_dv/1000)/mmtexel; inv=1/np.sqrt(sx*sx+sy*sy+1)
    normal=np.clip(np.stack((128+127*sx*inv,128+127*sy*inv,128+127*inv),axis=-1),0,255).astype(np.uint8)
    Image.fromarray(base,"RGB").save(out/"pass4_basecolor_srgb.png",optimize=True)
    Image.fromarray(rough8,"L").save(out/"pass4_roughness.png",optimize=True)
    Image.fromarray(ao,"L").save(out/"pass4_ao.png",optimize=True)
    Image.fromarray(metal,"L").save(out/"pass4_metallic.png",optimize=True)
    Image.fromarray(orm,"RGB").save(out/"pass4_orm.png",optimize=True)
    Image.fromarray(normal,"RGB").save(out/"pass4_tangent_normal.png",optimize=True)
    Image.fromarray(np.clip(hnorm*65535,0,65535).astype(np.uint16),"I;16").save(out/"pass4_microheight_16bit.png",optimize=True)
    return {"resolution":[size,size],"seed":SEED,"height_encoding":"uint16 normalized; scale stated in material JSON",
      "height_peak_to_valley_um":round(hi-lo,6),"height_mean_um":round(float(height.mean()),6),
      "roughness_mean":round(float(rough.mean()),6),"roughness_min":float(rough.min()),"roughness_max":float(rough.max()),
      "basecolor_rgb_mean_8bit":[float(x) for x in base.mean(axis=(0,1))],"ao_is_neutral":True,"metallic_max":int(metal.max())}

def export_obj_seam_aware(mesh,path:Path):
    vertices=np.asarray(mesh.vertices); faces=np.asarray(mesh.faces,dtype=np.int64)
    uv=np.asarray(mesh.visual.uv,dtype=np.float64); normals=np.asarray(mesh.vertex_normals,dtype=np.float64)
    duplicate={}; uvfaces=uv[faces]
    for ids,uvs in zip(faces,uvfaces):
        if float(uvs[:,0].max()-uvs[:,0].min())>.5:
            for vid,uvc in zip(ids,uvs):
                if uvc[0]<.5 and int(vid) not in duplicate: duplicate[int(vid)]=len(uv)+len(duplicate)+1
    with path.open("w",encoding="utf-8",newline="\n") as f:
        f.write("mtllib obsidian_reference_cup_pass4.mtl\no OBSIDIAN_Reference_Cup\nusemtl OBSIDIAN_Black_Satin\ns 1\n")
        for x,y,z in vertices: f.write(f"v {x:.8f} {y:.8f} {z:.8f}\n")
        for u,v in uv: f.write(f"vt {u:.9f} {v:.9f}\n")
        for vid in duplicate:
            u,v=uv[vid]; f.write(f"vt {u+1:.9f} {v:.9f}\n")
        for x,y,z in normals: f.write(f"vn {x:.8f} {y:.8f} {z:.8f}\n")
        for ids,uvs in zip(faces,uvfaces):
            seam=float(uvs[:,0].max()-uvs[:,0].min())>.5; refs=[]
            for vid,uvc in zip(ids,uvs):
                vi=int(vid)+1; ti=duplicate.get(int(vid),int(vid)+1) if seam and uvc[0]<.5 else int(vid)+1
                refs.append(f"{vi}/{ti}/{vi}")
            f.write("f "+" ".join(refs)+"\n")

def write_material_spec(out,stats):
    data={"asset":"KOFFEIN / OBSIDIAN Reference Cup","pass":4,"classification":"black glazed ceramic / dielectric look-development",
      "physical_measurements":"No laboratory measurement exists for this exact cup; parameter values are render approximations, not product metrology.",
      "principled_bsdf":{"base_color_texture":"pass4_basecolor_srgb.png","base_color_space":"sRGB","metallic":0.0,"ior":1.52,
        "roughness_texture":"pass4_roughness.png","roughness_mean":stats["roughness_mean"],"roughness_art_direction_range":[ROUGHNESS_MIN,ROUGHNESS_MAX],
        "coat_weight":0.12,"coat_ior":1.5,"coat_roughness":0.21,"transmission":0.0,"subsurface":0.0,"anisotropic":0.0,
        "ior_rationale":"Within reported 1.48–1.65 class range for silicate/borosilicate glaze systems; not measured on this cup.",
        "roughness_rationale":"Satin look-development choice; Blender roughness is not profilometer Ra."},
      "maps":{"base_color":{"file":"pass4_basecolor_srgb.png","channels":"RGB","color_space":"sRGB"},
        "roughness":{"file":"pass4_roughness.png","channel":"R","color_space":"Non-Color"},
        "ambient_occlusion":{"file":"pass4_ao.png","channel":"R","color_space":"Non-Color","encoding":"neutral 1.0"},
        "metallic":{"file":"pass4_metallic.png","channel":"R","color_space":"Non-Color","encoding":"0.0"},
        "orm":{"file":"pass4_orm.png","channels":{"R":"AO","G":"roughness","B":"metallic"},"color_space":"Non-Color"},
        "normal":{"file":"pass4_tangent_normal.png","space":"tangent","color_space":"Non-Color"},
        "height":{"file":"pass4_microheight_16bit.png","format":"16-bit grayscale","normalized_range_um":[0,stats["height_peak_to_valley_um"]],"color_space":"Non-Color"}},
      "texture_stats":stats,
      "evidence_and_sources":[
        {"claim":"glTF 2.0 uses right-handed +Y-up metres; base color sRGB and normal/metallic-roughness/occlusion linear","source":"Khronos glTF 2.0 specification","url":"https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html"},
        {"claim":"silicate/borosilicate glaze class range 1.48–1.65","source":"Yildiz (2024), Journal of the Australian Ceramic Society","url":"https://doi.org/10.1007/s41779-024-01058-y"},
        {"claim":"ceramic glaze Ra varies with formulation and finish; Ra is not peak-to-valley height","source":"Sheikhattar et al. (2016), Materials Characterization","url":"https://doi.org/10.1016/j.matchar.2016.07.003"},
        {"claim":"Principled BSDF provides dielectric IOR/roughness and a separate coat layer","source":"Blender 5.2 LTS Principled BSDF manual","url":"https://docs.blender.org/manual/en/latest/render/shader_nodes/shader/principled.html"},
        {"claim":"composition-specific lead/cadmium-free silicate/borate glaze examples near IOR 1.52 ±0.005","source":"European Patent EP0509792A2; not OBSIDIAN chemistry","url":"https://data.epo.org/publication-server/rest/v1.2/patents/EP0509792NWA2/document.pdf"}],
      "reproducibility":{"seed":SEED,"generator":"build_reference_cup_pass4.py","geometry_source":"Pass 3 PROFILE imported unchanged","rendered_glaze_calibration":"not laboratory calibrated"}}
    (out/"material_parameters_pass4.json").write_text(json.dumps(data,indent=2),encoding="utf-8")

def write_geometry_spec(out,mesh,arc,stats):
    b=mesh.bounds
    data={"asset":"OBSIDIAN Reference Cup","pass":4,"units":"mm authoring/OBJ/STL; metres glTF",
      "morphology_preservation":{"source":"Pass 3 approved PROFILE imported without edits","silhouette_control_points_unchanged":True,
        "low_wide_cylinder":True,"handleless":True,"hollow_interior":True,"rounded_lower_transition":True,"refined_lip":True},
      "dimensions_mm":{"height":round(float(b[1,2]-b[0,2]),4),"maximum_outer_diameter":round(float(max(mesh.extents[:2])),4),
        "opening_diameter_estimate":73.3,"nominal_wall_thickness_estimate":4.6,"bottom_thickness_estimate":7.4,
        "evidence":"Inherited Pass 3 estimates inferred from photo; not physical measurements."},
      "mesh":{"radial_segments":SEGMENTS,"profile_steps":PROFILE_STEPS,"vertices":len(mesh.vertices),"faces":len(mesh.faces),
        "connected_components":int(mesh.body_count),"watertight":bool(mesh.is_watertight),"winding_consistent":bool(mesh.is_winding_consistent),
        "volume_positive":bool(mesh.volume>0),"profile_arc_length_mm":round(arc,5),"uv_vertex_count":len(mesh.visual.uv),
        "uv_finite":bool(np.isfinite(mesh.visual.uv).all()),"uv_min":mesh.visual.uv.min(axis=0).tolist(),"uv_max":mesh.visual.uv.max(axis=0).tolist(),
        "uv_reference_radius_mm":UV_REFERENCE_RADIUS_MM,
        "uv_texel_density_deviation_at_profile_radii_pct":[round((29/UV_REFERENCE_RADIUS_MM-1)*100,2),round((41.1/UV_REFERENCE_RADIUS_MM-1)*100,2)]},
      "coordinate_conventions":{"authoring":"Z-up right handed","glb":"Y-up right handed metres",
        "glb_conversion":"X rotation -90 degrees: (x,y,z) -> (x,z,-y)","obj_stl":"Z-up millimetres"},
      "pair_composition":{"secondary_scale":0.84,"secondary_translation_m":[-0.105,0.09,0],"relationship":"same source geometry; independent instance"},
      "texture_resolution":stats["resolution"],
      "known_limits":["Dimensions inferred, not physically measured.","Microheight is shader relief, not literal mesh displacement.","No manufacturing or food-contact certification."]}
    (out/"geometry_specification_pass4.json").write_text(json.dumps(data,indent=2),encoding="utf-8")

def main():
    p=argparse.ArgumentParser(); p.add_argument("--output-dir",default=str(Path(__file__).parent))
    p.add_argument("--texture-size",type=int,default=TEXTURE_SIZE); a=p.parse_args()
    out=Path(a.output_dir).resolve(); out.mkdir(parents=True,exist_ok=True)
    stats=save_maps(out,a.texture_size); mesh,arc=lathe_mesh()
    assert mesh.is_watertight and mesh.is_winding_consistent and mesh.body_count==1 and mesh.volume>0
    assert abs(float(mesh.extents[0])-82.2)<.35 and abs(float(mesh.extents[2])-65.9)<.35
    export_obj_seam_aware(mesh,out/"obsidian_reference_cup_pass4.obj")
    mesh.export(out/"obsidian_reference_cup_pass4.stl")
    (out/"obsidian_reference_cup_pass4.mtl").write_text(
      "newmtl OBSIDIAN_Black_Satin\nKa 0.010 0.010 0.010\nKd 0.040 0.040 0.040\nKs 0.22 0.22 0.22\nNs 64.0\nd 1.0\nillum 2\nmap_Kd pass4_basecolor_srgb.png\n",encoding="utf-8")
    source=mesh.copy(); source.apply_scale(.001)
    rx=np.array([[1,0,0,0],[0,0,1,0],[0,-1,0,0],[0,0,0,1]],dtype=float)
    source.apply_transform(rx)
    scene=trimesh.Scene(); scene.add_geometry(source,geom_name="OBSIDIAN approved hollow cup",node_name="OBSIDIAN approved hollow cup")
    scene.export(out/"obsidian_geometry_source_yup.glb")
    write_material_spec(out,stats); write_geometry_spec(out,mesh,arc,stats)
    print(json.dumps({"vertices":len(mesh.vertices),"faces":len(mesh.faces),"watertight":mesh.is_watertight,
      "bounds_mm":mesh.extents.tolist(),"textures":stats},indent=2))

if __name__=="__main__": main()
