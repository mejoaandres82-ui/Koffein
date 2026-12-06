#!/usr/bin/env python3
"""Photo2Geometry low_tumbler builder — Blender background executable.

No network access or runtime downloads. Reads adjacent JSON recipes and builds
one closed lathed glass shell plus a simple studio rig. It does not invent a
beverage, ice or garnish. Blender must be installed to execute this script.
"""
from __future__ import annotations
import argparse, json, math, pathlib, sys, hashlib, platform

try:
    import bpy
    import bmesh
    from mathutils import Vector
except Exception as exc:  # normal Python is allowed for static syntax checks only
    raise SystemExit("Run this script with Blender's Python: blender -b --python builder.py -- --preset preview_fast") from exc

HERE = pathlib.Path(__file__).resolve().parent

def read_json(name):
    with (HERE / name).open('r', encoding='utf-8') as f:
        return json.load(f)

def mm_to_m(v): return float(v) * 0.001

def clean_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for block in list(datablocks):
            if block.users == 0: datablocks.remove(block)

def make_lathe(profile, segments, object_name):
    if len(profile) < 8 or segments < 24:
        raise ValueError('Profile or radial resolution too low')
    verts, faces = [], []
    rings = []
    for r_mm, z_mm in profile:
        r, z = mm_to_m(r_mm), mm_to_m(z_mm)
        if r < 0 or z < 0: raise ValueError('Negative radius/height in lathe profile')
        if r_mm <= 1e-9:
            idx = len(verts); verts.append((0.0, 0.0, z)); rings.append([idx])
        else:
            ids=[]
            for i in range(segments):
                a=2.0*math.pi*i/segments
                ids.append(len(verts)); verts.append((r*math.cos(a), r*math.sin(a), z))
            rings.append(ids)
    for a,b in zip(rings[:-1],rings[1:]):
        if len(a)==1 and len(b)>1:
            for j in range(segments): faces.append((a[0], b[(j+1)%segments], b[j]))
        elif len(a)>1 and len(b)==1:
            for j in range(segments): faces.append((a[j], a[(j+1)%segments], b[0]))
        elif len(a)>1 and len(b)>1:
            for j in range(segments):
                j2=(j+1)%segments
                faces.append((a[j],a[j2],b[j2],b[j]))
        else:
            raise ValueError('Consecutive axis points are invalid')
    mesh=bpy.data.meshes.new(object_name+'_Mesh')
    mesh.from_pydata(verts,[],faces); mesh.validate(verbose=True); mesh.update()
    obj=bpy.data.objects.new(object_name,mesh); bpy.context.collection.objects.link(obj)
    bm=bmesh.new(); bm.from_mesh(mesh); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(mesh); bm.free(); mesh.update()
    for poly in mesh.polygons: poly.use_smooth=True
    return obj

def make_glass_material(physical, pbr, name='P2G_Clear_Glass'):
    mat=bpy.data.materials.new(name); mat.diffuse_color=(0.92,0.97,1.0,1.0); mat.use_nodes=True
    nodes=mat.node_tree.nodes; links=mat.node_tree.links
    nodes.clear(); out=nodes.new('ShaderNodeOutputMaterial'); out.location=(420,0)
    bs=nodes.new('ShaderNodeBsdfPrincipled'); bs.location=(0,0)
    props=pbr['materials'][0]['principled']
    bs.inputs['Base Color'].default_value=(1.0,1.0,1.0,1.0)
    bs.inputs['Metallic'].default_value=float(props['metallic'])
    bs.inputs['Roughness'].default_value=float(props['roughness'])
    bs.inputs['IOR'].default_value=float(physical['materials'][0]['properties']['refractive_index_nd']['value'])
    if 'Transmission Weight' in bs.inputs: bs.inputs['Transmission Weight'].default_value=float(props['transmission_weight'])
    elif 'Transmission' in bs.inputs: bs.inputs['Transmission'].default_value=float(props['transmission_weight'])
    bs.inputs['Alpha'].default_value=float(props['alpha'])
    if 'Coat Weight' in bs.inputs: bs.inputs['Coat Weight'].default_value=float(props['coat_weight'])
    if 'Subsurface Weight' in bs.inputs: bs.inputs['Subsurface Weight'].default_value=float(props['subsurface_weight'])
    links.new(bs.outputs['BSDF'],out.inputs['Surface'])
    # Version compatibility for Eevee/Blender 4.x; Cycles remains the final material path.
    if hasattr(mat,'surface_render_method'):
        try: mat.surface_render_method='DITHERED'
        except Exception: pass
    return mat

def make_floor():
    bpy.ops.mesh.primitive_plane_add(size=2.0, location=(0,0,-0.0002))
    obj=bpy.context.object; obj.name='Studio_Ground'
    mat=bpy.data.materials.new('Studio_Ground_Matte'); mat.diffuse_color=(0.045,0.05,0.06,1); mat.use_nodes=True
    bs=mat.node_tree.nodes.get('Principled BSDF')
    if bs: bs.inputs['Base Color'].default_value=(0.045,0.05,0.06,1); bs.inputs['Roughness'].default_value=0.82
    obj.data.materials.append(mat); return obj

def aim(obj, target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()

def make_area(name, location, target, energy, size_x, size_y, color=(1,1,1)):
    data=bpy.data.lights.new(name,'AREA'); data.energy=float(energy); data.shape='RECTANGLE'; data.size=float(size_x); data.size_y=float(size_y); data.color=color
    obj=bpy.data.objects.new(name,data); bpy.context.collection.objects.link(obj); obj.location=location; aim(obj,target); return obj

def setup_camera(camera_recipe):
    c=camera_recipe['camera']; focal=float(c['focal_length_mm']); az=math.radians(float(c['azimuth_deg'])); el=math.radians(float(c['elevation_deg']))
    dist=0.34
    target=Vector((0,0,mm_to_m(41.2)))
    direction=Vector((math.sin(az)*math.cos(el),-math.cos(az)*math.cos(el),math.sin(el)))
    data=bpy.data.cameras.new('P2G_Hero_Camera'); cam=bpy.data.objects.new('P2G_Hero_Camera',data); bpy.context.collection.objects.link(cam)
    cam.location=target+direction*dist; aim(cam,target); data.lens=focal; data.sensor_width=float(c['sensor_width_mm']); data.dof.use_dof=bool(c['depth_of_field']['enabled'])
    bpy.context.scene.camera=cam; return cam

def check_mesh(obj):
    bm=bmesh.new(); bm.from_mesh(obj.data)
    boundary=sum(1 for e in bm.edges if e.is_boundary)
    nonmanifold=sum(1 for e in bm.edges if not e.is_manifold)
    bm.free()
    return {'vertices':len(obj.data.vertices),'edges':len(obj.data.edges),'faces':len(obj.data.polygons),'boundary_edges':boundary,'nonmanifold_edges':nonmanifold,'manifold_pass':boundary==0 and nonmanifold==0}

def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--preset',choices=['preview_fast','product_final','hero_quality'],default='preview_fast'); ap.add_argument('--output-dir',default=str(HERE/'model')); ap.add_argument('--render',action='store_true'); ap.add_argument('--qa-views',action='store_true')
    args=ap.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    geometry=read_json('geometry_recipe.json'); physical=read_json('physical_materials_recipe.json'); pbr=read_json('pbr_shader_recipe.json'); lighting=read_json('lighting_recipe.json'); camera=read_json('camera_recipe.json'); render=read_json('render_recipe.json')
    clean_scene(); profile=geometry['profile_coordinates_rz_mm']; segments=geometry['lod'][args.preset] if 'lod' in geometry else render['profiles'][args.preset].get('radial_segments',192)
    # The recipe radial segment value is the final baseline; preview LOD is conservative.
    if args.preset=='preview_fast': segments=96
    elif args.preset=='product_final': segments=192
    else: segments=256
    glass=make_lathe(profile,segments,'Low_Tumbler_Glass_Shell'); glass.data.materials.append(make_glass_material(physical,pbr))
    glass['asset_id']='low_tumbler'; glass['reference_variant']='Libbey_916CD_generic_archetype'; glass['geometry_status']='provisional_profile_not_manufacturer_section'
    floor=make_floor()
    # Stage rig; object size ~0.08m. Intensities are art-direction controls.
    make_area('Key_Strip_Left',(-0.12,-0.10,0.12),(0,0,0.04),450,0.018,0.16)
    make_area('Fill_Card_Right',(0.13,-0.04,0.08),(0,0,0.04),90,0.035,0.14)
    make_area('Rim_Strip_Back',(0.03,0.12,0.12),(0,0,0.045),260,0.022,0.16)
    make_area('Top_Softbox',(0.0,0.0,0.22),(0,0,0.04),180,0.08,0.08)
    world=bpy.data.worlds.new('Studio_World') if not bpy.data.worlds else bpy.data.worlds[0]
    bpy.context.scene.world=world; world.use_nodes=True; world.node_tree.nodes['Background'].inputs['Color'].default_value=(0.2,0.22,0.25,1); world.node_tree.nodes['Background'].inputs['Strength'].default_value=0.15
    cam=setup_camera(camera)
    scene=bpy.context.scene; scene.render.engine='CYCLES'
    cfg=render['profiles'][args.preset]; scene.cycles.samples=int(cfg['samples']); scene.cycles.use_adaptive_sampling=bool(cfg['adaptive_sampling']); scene.cycles.adaptive_threshold=float(cfg['noise_threshold'])
    scene.cycles.max_bounces=int(cfg['total_bounces']); scene.cycles.diffuse_bounces=int(cfg['diffuse_bounces']); scene.cycles.glossy_bounces=int(cfg['glossy_bounces']); scene.cycles.transmission_bounces=int(cfg['transmission_bounces']); scene.cycles.transparent_max_bounces=int(cfg['transparent_bounces'])
    scene.cycles.use_denoising=True; scene.render.resolution_x=int(cfg['resolution_px'][0]); scene.render.resolution_y=int(cfg['resolution_px'][1]); scene.render.resolution_percentage=int(cfg['resolution_percentage'])
    scene.view_settings.view_transform=render['color_management']['view_transform']
    scene.render.image_settings.file_format='PNG'; scene.render.image_settings.color_mode='RGBA'; scene.render.image_settings.color_depth='16'
    scene.camera.data.lens=float(camera['camera']['focal_length_mm'])
    out=pathlib.Path(args.output_dir).resolve(); out.mkdir(parents=True,exist_ok=True)
    blend_path=out/f'low_tumbler_{args.preset}.blend'; bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    result={'asset_id':'low_tumbler','builder_executed':True,'blender_version':bpy.app.version_string,'python_version':platform.python_version(),'preset':args.preset,'blend_path':str(blend_path),'mesh_validation':check_mesh(glass),'render_created':False,'render_path':None,'limits':['Procedural archetype, not a measured reconstruction of a specific customer glass.','Wall and floor thickness are art-direction estimates.']}
    if args.render:
        render_path=out/f'low_tumbler_{args.preset}.png'; scene.render.filepath=str(render_path); bpy.ops.render.render(write_still=True); result['render_created']=render_path.exists(); result['render_path']=str(render_path) if render_path.exists() else None
    (out/'execution_report.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
    print(json.dumps(result,indent=2))

if __name__=='__main__': main()