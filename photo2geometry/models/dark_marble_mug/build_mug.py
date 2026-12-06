"""
PHOTO2GEOMETRY — Dark Marble Mug generator
Run:
  blender -b --python photo2geometry/models/dark_marble_mug/build_mug.py -- --output-dir build/dark_marble_mug
Outputs: .blend, .glb (when glTF exporter is available), and a studio preview PNG.
"""
import argparse
import math
import os
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

SPEC = {
    "name": "Obsidian / dark marble ceramic mug",
    "units": "m",
    "body": {"height": 0.092, "outer_diameter_top": 0.086, "outer_diameter_base": 0.064,
             "wall_thickness": 0.004, "base_thickness": 0.006, "radial_segments": 192},
    "handle": {"outer_reach_from_axis": 0.094, "tube_diameter": 0.013,
               "plane": "XZ", "embedded_ends": True},
    "finish": {"type": "glazed ceramic", "base_color_srgb": "#111315",
               "vein_color_srgb": "#777B80", "roughness": 0.19,
               "roughness_variation": 0.075, "metallic": 0.0},
}

def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.materials, bpy.data.curves, bpy.data.meshes, bpy.data.cameras, bpy.data.lights):
        pass

def make_body():
    # Closed lathed cross-section: underside -> exterior -> rolled lip -> interior -> inner floor.
    profile = [
        (0.0270, 0.0045), (0.0305, 0.0045), (0.0318, 0.0052),
        (0.0322, 0.0075), (0.0332, 0.0140), (0.0350, 0.0320),
        (0.0385, 0.0600), (0.0420, 0.0850), (0.0430, 0.0900),
        (0.0428, 0.0914), (0.0418, 0.0920), (0.0397, 0.0918),
        (0.0388, 0.0908), (0.0385, 0.0880), (0.0370, 0.0750),
        (0.0345, 0.0550), (0.0320, 0.0320), (0.0295, 0.0145),
        (0.0285, 0.0110), (0.0270, 0.0105)
    ]
    n = SPEC["body"]["radial_segments"]
    verts = []
    for radius, z in profile:
        for i in range(n):
            a = 2.0 * math.pi * i / n
            verts.append((radius * math.cos(a), radius * math.sin(a), z))
    faces = []
    for j in range(len(profile)):
        j2 = (j + 1) % len(profile)
        for i in range(n):
            i2 = (i + 1) % n
            faces.append((j*n+i, j*n+i2, j2*n+i2, j2*n+i))
    # Close the underside and inner floor: a hollow cup must still be watertight.
    faces.append(tuple(range(n)))
    faces.append(tuple((len(profile)-1)*n+i for i in range(n)))
    mesh = bpy.data.meshes.new("MugBody_precision_revolved_mesh")
    mesh.from_pydata(verts, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj = bpy.data.objects.new("MUG_BODY | hollow ceramic vessel", mesh)
    bpy.context.collection.objects.link(obj)
    for p in mesh.polygons:
        p.use_smooth = True
    obj["design_role"] = "Hollow vessel with real wall thickness and rolled rim"
    obj["wall_thickness_mm_nominal"] = 4.0
    return obj

def make_handle():
    curve = bpy.data.curves.new("Handle_swept_round_section", "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 32
    curve.bevel_depth = 0.0065
    curve.bevel_resolution = 6
    spline = curve.splines.new("BEZIER")
    coords = [
        (0.0370, 0.0, 0.0730),
        (0.0640, 0.0, 0.0740),
        (0.0870, 0.0, 0.0610),
        (0.0940, 0.0, 0.0440),
        (0.0900, 0.0, 0.0260),
        (0.0730, 0.0, 0.0120),
        (0.0350, 0.0, 0.0105),
    ]
    spline.bezier_points.add(len(coords)-1)
    for bp, co in zip(spline.bezier_points, coords):
        bp.co = co
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
    handle = bpy.data.objects.new("MUG_HANDLE | continuous ceramic loop", curve)
    bpy.context.collection.objects.link(handle)
    handle["design_role"] = "Swept ceramic loop; ends overlap vessel for a joined appearance"
    return handle

def make_marble_material():
    mat = bpy.data.materials.new("MAT | Obsidian black marble glaze")
    mat.diffuse_color = (0.035, 0.039, 0.044, 1.0)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (900, 100)
    bs = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bs.location = (650, 100)
    bs.inputs["Metallic"].default_value = 0.0
    bs.inputs["Roughness"].default_value = 0.19
    bs.inputs["Coat Weight"].default_value = 0.32
    bs.inputs["Coat Roughness"].default_value = 0.12
    bs.inputs["IOR"].default_value = 1.48
    tex = nt.nodes.new("ShaderNodeTexCoord")
    tex.location = (-900, 100)
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.location = (-650, 220)
    noise.inputs["Scale"].default_value = 3.2
    noise.inputs["Detail"].default_value = 8.0
    noise.inputs["Roughness"].default_value = 0.72
    noise.inputs["Distortion"].default_value = 2.4
    nt.links.new(tex.outputs["Generated"], noise.inputs["Vector"])
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.location = (-400, -40)
    vor.distance = "EUCLIDEAN"
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 5.8
    nt.links.new(noise.outputs["Color"], vor.inputs["Vector"])
    vein = nt.nodes.new("ShaderNodeValToRGB")
    vein.location = (-150, -20)
    vein.color_ramp.elements[0].position = 0.012
    vein.color_ramp.elements[0].color = (0.38, 0.40, 0.43, 1)
    vein.color_ramp.elements[1].position = 0.043
    vein.color_ramp.elements[1].color = (0.012, 0.014, 0.017, 1)
    nt.links.new(vor.outputs["Distance"], vein.inputs["Fac"])
    base = nt.nodes.new("ShaderNodeValToRGB")
    base.location = (-150, 250)
    base.color_ramp.elements[0].position = 0.20
    base.color_ramp.elements[0].color = (0.008, 0.010, 0.013, 1)
    base.color_ramp.elements[1].position = 0.82
    base.color_ramp.elements[1].color = (0.055, 0.060, 0.067, 1)
    nt.links.new(noise.outputs["Fac"], base.inputs["Fac"])
    mix = nt.nodes.new("ShaderNodeMixRGB")
    mix.location = (180, 160)
    mix.blend_type = "MIX"
    mix.inputs["Fac"].default_value = 0.72
    nt.links.new(base.outputs["Color"], mix.inputs[1])
    nt.links.new(vein.outputs["Color"], mix.inputs[2])
    nt.links.new(mix.outputs["Color"], bs.inputs["Base Color"])
    rough = nt.nodes.new("ShaderNodeMapRange")
    rough.location = (160, -160)
    rough.inputs["From Min"].default_value = 0.0
    rough.inputs["From Max"].default_value = 1.0
    rough.inputs["To Min"].default_value = 0.145
    rough.inputs["To Max"].default_value = 0.265
    nt.links.new(noise.outputs["Fac"], rough.inputs["Value"])
    nt.links.new(rough.outputs["Result"], bs.inputs["Roughness"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.location = (420, -80)
    bump.inputs["Strength"].default_value = 0.075
    bump.inputs["Distance"].default_value = 0.00018
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bs.inputs["Normal"])
    nt.links.new(bs.outputs["BSDF"], out.inputs["Surface"])
    mat["material_intent"] = "Black stone-like ceramic glaze with restrained grey mineral veining"
    mat["roughness_target"] = 0.19
    mat["coat_weight"] = 0.32
    return mat

def make_studio(output_dir):
    floor_mat = bpy.data.materials.new("MAT | graphite studio")
    floor_mat.diffuse_color = (0.018, 0.021, 0.026, 1)
    floor_mat.use_nodes = True
    floor_mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.018, 0.021, 0.026, 1)
    floor_mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.72
    bpy.ops.mesh.primitive_plane_add(size=2.0, location=(0, 0, 0.003))
    floor = bpy.context.object
    floor.name = "STUDIO | matte graphite ground"
    floor.data.materials.append(floor_mat)

    bpy.ops.object.camera_add(location=(0.205, -0.285, 0.185))
    cam = bpy.context.object
    cam.name = "CAMERA | hero three-quarter"
    target = Vector((0.0, 0.0, 0.048))
    direction = target - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 0.245
    bpy.context.scene.camera = cam
    cam.data.lens = 55

    def area(name, loc, power, size, color, target_point=(0,0,0.05), shape="DISK", size_y=None):
        bpy.ops.object.light_add(type="AREA", location=loc)
        light = bpy.context.object
        light.name = name
        light.data.energy = power
        light.data.shape = shape
        light.data.size = size
        if shape == "RECTANGLE" and size_y:
            light.data.size_y = size_y
        light.data.color = color
        light.rotation_euler = (Vector(target_point)-light.location).to_track_quat("-Z","Y").to_euler()
    area("LIGHT | tall softbox left", (-0.12,-0.12,0.18), 22, 0.11, (0.78,0.86,1.0), shape="RECTANGLE", size_y=0.20)
    area("LIGHT | warm rim right", (0.12,0.04,0.15), 30, 0.08, (1.0,0.78,0.58), shape="RECTANGLE", size_y=0.18)
    area("LIGHT | overhead strip", (0.0,0.02,0.23), 18, 0.12, (0.88,0.92,1.0), shape="RECTANGLE", size_y=0.045)
    world = bpy.data.worlds.new("WORLD | deep charcoal") if not bpy.data.worlds else bpy.data.worlds[0]
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.012,0.015,0.021,1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.22

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output-dir", default="build/dark_marble_mug")
    args, _ = parser.parse_known_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    out = Path(args.output_dir).resolve()
    out.mkdir(parents=True, exist_ok=True)
    clear_scene()
    body = make_body()
    handle = make_handle()
    mat = make_marble_material()
    body.data.materials.append(mat)
    handle.data.materials.append(mat)
    export_objects = [body, handle]
    # Convert the swept handle and union it into the vessel so the exported
    # product is one connected ceramic shell rather than intersecting parts.
    bpy.context.view_layer.objects.active = handle
    handle.select_set(True)
    body.select_set(False)
    bpy.ops.object.convert(target="MESH")
    handle_mesh = bpy.context.object
    body.select_set(True)
    handle_mesh.select_set(False)
    bpy.context.view_layer.objects.active = body
    boolean = body.modifiers.new("JOIN | handle-to-vessel ceramic union", "BOOLEAN")
    boolean.operation = "UNION"
    boolean.solver = "EXACT"
    boolean.object = handle_mesh
    try:
        bpy.ops.object.modifier_apply(modifier=boolean.name)
        bpy.data.objects.remove(handle_mesh, do_unlink=True)
        export_objects = [body]
        for poly in body.data.polygons:
            poly.use_smooth = True
        print("Handle boolean union: applied")
    except Exception as exc:
        print("WARNING: handle union failed; exporting overlapping handle component:", exc)
        if boolean.name in body.modifiers:
            body.modifiers.remove(boolean)
        handle_mesh.name = "MUG_HANDLE | fallback separate mesh"
        handle_mesh.data.materials.clear()
        handle_mesh.data.materials.append(mat)
        handle = handle_mesh
        export_objects = [body, handle_mesh]
    make_studio(out)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.eevee.taa_render_samples = 96
    scene.render.resolution_x = 1400
    scene.render.resolution_y = 1400
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = str(out / "dark_marble_mug_preview.png")
    # Select product only for export; keep studio objects out of the GLB.
    bpy.ops.object.select_all(action="DESELECT")
    for product_obj in export_objects:
        product_obj.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "dark_marble_mug.blend"))
    try:
        bpy.ops.export_scene.gltf(filepath=str(out / "dark_marble_mug.glb"), export_format="GLB", use_selection=True)
    except Exception as exc:
        print("GLB export skipped:", exc)
    bpy.ops.render.render(write_still=True)
    print("PHOTO2GEOMETRY_MUG_OUTPUT", str(out))

if __name__ == "__main__":
    main()
