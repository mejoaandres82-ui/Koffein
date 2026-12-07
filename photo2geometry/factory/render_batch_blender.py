from __future__ import annotations
import argparse,json,sys
from pathlib import Path
import bpy
from mathutils import Vector

def arguments():
 p=argparse.ArgumentParser()
 p.add_argument("--input",required=True)
 p.add_argument("--samples",type=int,default=48)
 p.add_argument("--resolution",type=int,default=1200)
 argv=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
 return p.parse_args(argv)

def aim(obj,target):
 obj.rotation_euler=(Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()

def clear_scene():
 bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
 for group in (bpy.data.meshes,bpy.data.curves,bpy.data.materials,bpy.data.cameras,bpy.data.lights,bpy.data.images):
  for item in list(group):
   if item.users==0: group.remove(item)

def world_bounds(objects):
 pts=[]
 for obj in objects:
  if obj.type=="MESH":
   for corner in obj.bound_box: pts.append(obj.matrix_world @ Vector(corner))
 if not pts: raise RuntimeError("No mesh objects imported")
 lo=Vector(tuple(min(p[i] for p in pts) for i in range(3)))
 hi=Vector(tuple(max(p[i] for p in pts) for i in range(3)))
 return lo,hi

def area_light(name,location,target,power,width,height):
 data=bpy.data.lights.new(name,"AREA"); data.energy=power; data.shape="RECTANGLE"; data.size=width; data.size_y=height
 obj=bpy.data.objects.new(name,data); bpy.context.collection.objects.link(obj); obj.location=location; aim(obj,target)

def render_one(meshes,product_id,folder,samples,resolution):
 lo,hi=world_bounds(meshes); center=(lo+hi)*.5; ext=hi-lo; span=max(ext.x,ext.y,ext.z,.05)
 bpy.ops.mesh.primitive_plane_add(size=max(span*8,.8),location=(center.x,center.y,lo.z-.0008))
 floor=bpy.context.object; floor.name="STUDIO | charcoal matte floor"
 fm=bpy.data.materials.new("STUDIO | deep graphite"); fm.use_nodes=True
 fp=fm.node_tree.nodes.get("Principled BSDF"); fp.inputs["Base Color"].default_value=(.012,.013,.016,1); fp.inputs["Roughness"].default_value=.84
 floor.data.materials.append(fm)
 world=bpy.data.worlds.new("WORLD | dark studio"); world.use_nodes=True
 world.node_tree.nodes["Background"].inputs["Color"].default_value=(.004,.005,.007,1); world.node_tree.nodes["Background"].inputs["Strength"].default_value=.13
 bpy.context.scene.world=world
 area_light("KEY | tall softbox",center+Vector((-span*1.8,-span*1.7,span*2.1)),center,max(100,span*900),span*.85,span*1.8)
 area_light("FILL | front strip",center+Vector((span*1.6,-span*1.1,span*.9)),center,max(12,span*100),span*.35,span*1.4)
 area_light("RIM | rear contour",center+Vector(( -span*.2,span*1.7,span*1.8)),center,max(80,span*700),span*.28,span*1.5)
 cd=bpy.data.cameras.new("CAMERA | "+product_id); cam=bpy.data.objects.new("CAMERA | "+product_id,cd)
 bpy.context.collection.objects.link(cam); cam.location=center+Vector((span*2,-span*3,span*2)); aim(cam,center)
 cd.type="ORTHO"; cd.ortho_scale=span*2.05; bpy.context.scene.camera=cam
 scene=bpy.context.scene; scene.render.engine="CYCLES"; scene.cycles.samples=max(16,samples); scene.cycles.use_denoising=True
 scene.render.resolution_x=resolution; scene.render.resolution_y=resolution; scene.render.resolution_percentage=100
 scene.render.image_settings.file_format="PNG"; scene.render.image_settings.color_mode="RGB"; scene.render.image_settings.color_depth="8"
 scene.view_settings.view_transform="AgX"
 try: scene.view_settings.look="AgX - Medium High Contrast"
 except Exception: pass
 scene.render.threads_mode="FIXED"; scene.render.threads=2
 scene.render.filepath=str(folder/(product_id+"_studio.png"))
 scene["product_id"]=product_id; scene["qa_status"]="generated; visual approval pending"
 blend=folder/(product_id+".blend"); bpy.ops.wm.save_as_mainfile(filepath=str(blend)); bpy.ops.render.render(write_still=True)
 return {"product_id":product_id,"blend":blend.name,"render":Path(scene.render.filepath).name,"samples":scene.cycles.samples,"resolution":[resolution,resolution],"bounds_m":[list(lo),list(hi)]}

def main():
 a=arguments(); root=Path(a.input).resolve(); reports=[]
 for folder in sorted(p for p in root.iterdir() if p.is_dir()):
  glb=folder/(folder.name+".glb")
  if not glb.is_file(): continue
  clear_scene(); bpy.ops.import_scene.gltf(filepath=str(glb))
  meshes=[o for o in bpy.context.scene.objects if o.type=="MESH"]
  reports.append(render_one(meshes,folder.name,folder,a.samples,a.resolution))
 manifest={"blender_version":bpy.app.version_string,"rendered_products":reports,"count":len(reports)}
 (root/"blender_render_manifest.json").write_text(json.dumps(manifest,indent=2),encoding="utf-8")
 print(json.dumps(manifest,indent=2))

if __name__=="__main__": main()
