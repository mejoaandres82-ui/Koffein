#!/usr/bin/env python3
"""Editable Blender studio, Principled ceramic shader, six Cycles views and glTF exports."""
from __future__ import annotations
import argparse, hashlib, json, math, sys
from pathlib import Path
import bpy
from mathutils import Vector

def parse_args():
    p=argparse.ArgumentParser()
    p.add_argument("--input-dir",required=True); p.add_argument("--output-dir",required=True)
    p.add_argument("--samples",type=int,default=128); p.add_argument("--resolution",type=int,default=1600)
    argv=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    return p.parse_args(argv)

def set_input(node,names,value):
    for name in names:
        s=node.inputs.get(name)
        if s is not None: s.default_value=value; return name
    raise RuntimeError("Principled input not found: "+str(names))

def load_image(path,space):
    if not path.is_file(): raise FileNotFoundError(path)
    im=bpy.data.images.load(str(path),check_existing=False)
    im.colorspace_settings.name=space; im.pack()  # keep the valid absolute source path while packing
    return im

def fix_uv_seam(mesh):
    layer=mesh.uv_layers.active
    if layer is None: raise RuntimeError("Missing UV layer")
    count=0
    for poly in mesh.polygons:
        ids=list(poly.loop_indices); u=[layer.data[i].uv.x for i in ids]
        if max(u)-min(u)>.5:
            for i in ids:
                if layer.data[i].uv.x<.5: layer.data[i].uv.x+=1
            count+=1
    return count

def ceramic(root):
    mat=bpy.data.materials.new("OBSIDIAN | PASS 4 | satin black glazed ceramic"); mat.use_nodes=True
    nt=mat.node_tree; nt.nodes.clear(); nodes=nt.nodes; links=nt.links
    out=nodes.new("ShaderNodeOutputMaterial"); out.location=(850,100)
    bsdf=nodes.new("ShaderNodeBsdfPrincipled"); bsdf.location=(570,100)
    bsdf.label="Dielectric black glaze | non-metallic"
    set_input(bsdf,["Base Color"],(.04,.04,.04,1)); set_input(bsdf,["Metallic"],0.0)
    set_input(bsdf,["IOR"],1.52); set_input(bsdf,["Roughness"],.235)
    set_input(bsdf,["Coat Weight","Clearcoat"],.12); set_input(bsdf,["Coat Roughness","Clearcoat Roughness"],.21)
    try: set_input(bsdf,["Coat IOR"],1.5)
    except RuntimeError: pass
    set_input(bsdf,["Transmission Weight","Transmission"],0.0)
    set_input(bsdf,["Subsurface Weight","Subsurface"],0.0)
    set_input(bsdf,["Anisotropic IOR Level","Anisotropic"],0.0)
    links.new(bsdf.outputs["BSDF"],out.inputs["Surface"])
    maps={}
    for key,filename,space,loc in [
      ("base","pass4_basecolor_srgb.png","sRGB",(-950,400)),
      ("roughness","pass4_roughness.png","Non-Color",(-950,120)),
      ("normal","pass4_tangent_normal.png","Non-Color",(-950,-180)),
      ("height","pass4_microheight_16bit.png","Non-Color",(-950,-470)),
      ("ao","pass4_ao.png","Non-Color",(-950,-720)),
      ("metallic","pass4_metallic.png","Non-Color",(-950,-990))]:
        n=nodes.new("ShaderNodeTexImage"); n.location=loc; n.label=key.upper()+" | "+space
        n.image=load_image(root/filename,space); n.extension="REPEAT"; n.interpolation="Linear"; maps[key]=n
    links.new(maps["base"].outputs["Color"],bsdf.inputs["Base Color"])
    links.new(maps["roughness"].outputs["Color"],bsdf.inputs["Roughness"])
    normal=nodes.new("ShaderNodeNormalMap"); normal.location=(-390,-120); normal.space="TANGENT"
    normal.inputs["Strength"].default_value=.75
    links.new(maps["normal"].outputs["Color"],normal.inputs["Color"])
    bump=nodes.new("ShaderNodeBump"); bump.location=(80,-130)
    bump.inputs["Strength"].default_value=.24; bump.inputs["Distance"].default_value=2.2e-7
    links.new(maps["height"].outputs["Color"],bump.inputs["Height"])
    links.new(normal.outputs["Normal"],bump.inputs["Normal"])
    links.new(bump.outputs["Normal"],bsdf.inputs["Normal"])
    mat["material_class"]="black glazed ceramic / dielectric"; mat["metallic"]=0.0
    mat["ior"]=1.52; mat["roughness_mean"]=.235; mat["coat_weight"]=.12
    mat["coat_roughness"]=.21; mat["height_map_peak_to_valley_um"]=.22
    mat["height_is_shader_microrelief_not_mesh_displacement"]=True
    mat["physical_glaze_calibration"]="not laboratory measured; literature-informed look-development prior"
    return mat,{k:list(v.image.size) for k,v in maps.items()}

def aim(obj,target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()

def area(name,loc,target,power,w,h):
    data=bpy.data.lights.new(name,"AREA"); data.energy=power; data.shape="RECTANGLE"
    data.size=w; data.size_y=h
    obj=bpy.data.objects.new(name,data); bpy.context.collection.objects.link(obj)
    obj.location=loc; aim(obj,target); return obj

def camera(name,loc,target,lens=70,focus=None,fstop=8,focus_distance=None):
    data=bpy.data.cameras.new(name); obj=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj); obj.location=loc; aim(obj,target)
    data.lens=lens; data.clip_start=.001; data.clip_end=100
    data.dof.use_dof=focus is not None or focus_distance is not None
    if focus is not None: data.dof.focus_object=focus
    elif focus_distance is not None: data.dof.focus_distance=float(focus_distance)
    if data.dof.use_dof: data.dof.aperture_fstop=fstop
    return obj

def export_glb(path,objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects: o.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    bpy.ops.export_scene.gltf(filepath=str(path),export_format="GLB",use_selection=True,
      export_apply=False,export_yup=True,export_materials="EXPORT",export_image_format="AUTO")
    bpy.ops.object.select_all(action="DESELECT")

def sha256(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        for b in iter(lambda:f.read(1024*1024),b""): h.update(b)
    return h.hexdigest()

def main():
    a=parse_args(); root=Path(a.input_dir).resolve(); out=Path(a.output_dir).resolve()
    out.mkdir(parents=True,exist_ok=True)
    bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
    for coll in (bpy.data.meshes,bpy.data.curves,bpy.data.materials,bpy.data.cameras,bpy.data.lights,bpy.data.images):
        for block in list(coll):
            if block.users==0: coll.remove(block)
    source=root/"obsidian_geometry_source_yup.glb"
    if not source.is_file(): raise FileNotFoundError(source)
    bpy.ops.import_scene.gltf(filepath=str(source))
    meshes=[o for o in bpy.context.scene.objects if o.type=="MESH"]
    if len(meshes)!=1: raise RuntimeError(f"Expected one cup mesh, found {len(meshes)}")
    front=meshes[0]; front.name="OBSIDIAN | foreground reference cup"
    seam_faces=fix_uv_seam(front.data); mat,map_sizes=ceramic(root)
    front.data.materials.clear(); front.data.materials.append(mat)
    for p in front.data.polygons: p.use_smooth=True
    front["role"]="primary cup; approved profile retained"
    front["uv_seam_faces_repaired"]=seam_faces
    rear=front.copy(); rear.data=front.data; bpy.context.collection.objects.link(rear)
    rear.name="OBSIDIAN | secondary presentation cup"
    rear.location=(-.105,.090,0); rear.scale=(.84,.84,.84)
    rear["role"]="secondary cup; same mesh; 0.84 scale"

    bpy.ops.mesh.primitive_plane_add(size=2,location=(0,0,-.00012))
    floor=bpy.context.object; floor.name="STUDIO | seamless near-black sweep"
    fm=bpy.data.materials.new("STUDIO | graphite matte"); fm.use_nodes=True
    fbsdf=fm.node_tree.nodes.get("Principled BSDF")
    fbsdf.inputs["Base Color"].default_value=(.0015,.0016,.0018,1); fbsdf.inputs["Roughness"].default_value=.94
    floor.data.materials.append(fm)
    world=bpy.data.worlds.new("OBSIDIAN | black studio world"); world.use_nodes=True
    world.node_tree.nodes["Background"].inputs["Color"].default_value=(.001,.0011,.0013,1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value=.025
    bpy.context.scene.world=world
    area("KEY | tall narrow softbox",(-.16,-.12,.20),(0,0,.035),18,.070,.24)
    area("FILL | broad low strip",(.15,-.18,.10),(0,0,.030),5.5,.20,.045)
    area("RIM | rear vertical strip",(-.04,.17,.17),(0,0,.040),13,.045,.21)
    area("TOP | rim tracer",(.03,.02,.25),(0,0,.055),4,.12,.08)

    scene=bpy.context.scene; scene.render.engine="CYCLES"
    scene.cycles.samples=max(64,a.samples); scene.cycles.use_denoising=True
    try: scene.cycles.use_preview_denoising=True
    except Exception: pass
    scene.render.resolution_x=a.resolution; scene.render.resolution_y=int(a.resolution*.75)
    scene.render.resolution_percentage=100; scene.render.image_settings.file_format="PNG"
    scene.render.image_settings.color_mode="RGB"; scene.render.image_settings.color_depth="8"
    scene.render.film_transparent=False; scene.view_settings.view_transform="AgX"
    try: scene.view_settings.look="AgX - Medium High Contrast"
    except Exception: pass
    scene.render.threads_mode="FIXED"; scene.render.threads=4
    try: scene.cycles.device="CPU"
    except Exception: pass

    views=[
      ("01_front_three_quarter",(.145,-.205,.135),(0,0,.031),72,front,8),
      ("02_top_opening",(0,-.025,.245),(0,0,0),72,front,9),
      ("03_side_profile",(0,-.250,.075),(0,0,.032),78,front,9),
      ("04_interior_closeup",(.010,-.125,.205),(0,0,.050),85,front,8),
      ("05_macro_glaze_detail",(.105,-.112,.060),(.030,-.036,.043),105,None,5)]
    renders={}
    for name,loc,target,lens,focus,fstop in views:
        fd=(Vector(target)-Vector(loc)).length if name=="05_macro_glaze_detail" else None
        cam=camera("CAMERA | "+name,loc,target,lens,focus,fstop,fd)
        scene.camera=cam; scene.render.filepath=str(out/(name+".png"))
        bpy.ops.render.render(write_still=True); renders[name]=str(out/(name+".png"))
        bpy.data.objects.remove(cam,do_unlink=True)
    paircam=camera("CAMERA | 06 paired composition",(.22,-.39,.24),(-.035,.030,.030),58,front,9)
    scene.camera=paircam; scene.render.filepath=str(out/"06_two_cup_composition.png")
    bpy.ops.render.render(write_still=True); renders["06_two_cup_composition"]=str(out/"06_two_cup_composition.png")

    import bmesh
    bm=bmesh.new(); bm.from_mesh(front.data)
    nonmanifold=sum(1 for e in bm.edges if not e.is_manifold); bm.free()
    uv=[tuple(float(x) for x in v.uv) for v in front.data.uv_layers.active.data]
    uvfinite=all(math.isfinite(x) for p in uv for x in p)
    meshqa={"vertices":len(front.data.vertices),"faces":len(front.data.polygons),"non_manifold_edges":nonmanifold,
      "watertight":nonmanifold==0,"all_polygons_smooth":all(p.use_smooth for p in front.data.polygons),
      "uv_finite":uvfinite,"uv_loop_count":len(uv),"uv_u_min":min(x[0] for x in uv),"uv_u_max":max(x[0] for x in uv),
      "dimensions_m":[float(x) for x in front.dimensions]}
    if not meshqa["watertight"] or not uvfinite: raise RuntimeError(f"Blender mesh/UV audit failed: {meshqa}")
    pnode=next(n for n in mat.node_tree.nodes if n.type=="BSDF_PRINCIPLED")
    def linked(socket): return any(l.to_socket==socket for l in mat.node_tree.links)
    coat=pnode.inputs.get("Coat Weight")
    if coat is None: coat=pnode.inputs.get("Clearcoat")
    graph={"principled_present":True,"base_color_connected":linked(pnode.inputs["Base Color"]),
      "roughness_connected":linked(pnode.inputs["Roughness"]),"normal_connected":linked(pnode.inputs["Normal"]),
      "metallic_value":float(pnode.inputs["Metallic"].default_value),"ior_value":float(pnode.inputs["IOR"].default_value),
      "coat_weight":float(coat.default_value) if coat else None,
      "microheight_bump_node_present":any(n.type=="BUMP" for n in mat.node_tree.nodes),
      "tangent_normal_node_present":any(n.type=="NORMAL_MAP" for n in mat.node_tree.nodes)}
    if not all([graph["base_color_connected"],graph["roughness_connected"],graph["normal_connected"]]):
        raise RuntimeError(f"Blender shader graph audit failed: {graph}")

    blend=out/"obsidian_reference_cup_pass4.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend))
    export_glb(root/"obsidian_reference_cup_pass4.glb",[front])
    export_glb(root/"obsidian_reference_cup_pair_pass4.glb",[front,rear])
    report={"asset":"KOFFEIN OBSIDIAN Reference Cup","pass":4,"blender_version":bpy.app.version_string,
      "source_geometry":"Pass 3 approved profile; tessellation increased only","source_glb_axis":"Y-up metres",
      "imported_mesh_dimensions_m":[round(float(x),6) for x in front.dimensions],"uv_seam_faces_repaired":seam_faces,
      "uv_loop_count":len(uv),"mesh_qa":meshqa,"material_graph":graph,"texture_sizes_px":map_sizes,
      "material":{"metallic":0.0,"ior":1.52,"roughness_art_direction_mean":.235,"coat_weight":.12,
        "coat_roughness":.21,"height_bump_distance_m":2.2e-7,"shader_displacement_enabled":False},
      "render_engine":scene.render.engine,"samples":scene.cycles.samples,
      "resolution":[scene.render.resolution_x,scene.render.resolution_y],"renders":renders,
      "blend_saved":blend.is_file(),"single_glb_exported":(root/"obsidian_reference_cup_pass4.glb").is_file(),
      "pair_glb_exported":(root/"obsidian_reference_cup_pair_pass4.glb").is_file(),
      "automated_visual_qa":"not asserted; human inspection required",
      "warnings":["IOR and roughness are look-development approximations, not lab measurements.",
        "Microheight is shader-space representation, not literal geometric displacement.",
        "Dimensions are inherited reference estimates, not physical metrology."]}
    (out/"blender_build_report_pass4.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    files=[root/"obsidian_reference_cup_pass4.glb",root/"obsidian_reference_cup_pair_pass4.glb",
      root/"obsidian_reference_cup_pass4.obj",root/"obsidian_reference_cup_pass4.stl",root/"obsidian_reference_cup_pass4.mtl",
      root/"material_parameters_pass4.json",root/"geometry_specification_pass4.json"]
    files += [root/n for n in ["pass4_basecolor_srgb.png","pass4_roughness.png","pass4_ao.png","pass4_metallic.png","pass4_orm.png","pass4_tangent_normal.png","pass4_microheight_16bit.png"]]
    files += [blend,out/"blender_build_report_pass4.json"]+[Path(v) for v in renders.values()]
    manifest={"asset":"OBSIDIAN Reference Cup","pass":4,"source_pass3_branch":"feat/obsidian-reference-cup-realism-2026-12-07",
      "blender_version":bpy.app.version_string,"files":{p.name:{"bytes":p.stat().st_size,"sha256":sha256(p)} for p in files if p.is_file()}}
    (out/"build_manifest_pass4.json").write_text(json.dumps(manifest,indent=2),encoding="utf-8")
    print(json.dumps({"report":report,"manifest_files":len(manifest["files"])},indent=2))

if __name__=="__main__": main()
