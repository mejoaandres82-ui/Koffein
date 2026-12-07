#!/usr/bin/env python3
"""Import the generated OBSIDIAN GLB, author its editable ceramic shader and render a two-cup Cycles scene."""
from __future__ import annotations
import argparse
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector


def arguments():
    p = argparse.ArgumentParser()
    p.add_argument("--input-dir", required=True)
    p.add_argument("--output-dir", required=True)
    p.add_argument("--samples", type=int, default=64)
    p.add_argument("--resolution", type=int, default=1500)
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    return p.parse_args(argv)


def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def load_map(path: Path, space: str):
    if not path.is_file():
        raise FileNotFoundError(path)
    image = bpy.data.images.load(str(path), check_existing=True)
    image.colorspace_settings.name = space
    image.pack()
    return image


def set_socket(node, names, value):
    for name in names:
        socket = node.inputs.get(name)
        if socket is not None:
            socket.default_value = value
            return
    raise RuntimeError(f"Missing compatible Principled BSDF socket: {names}")


def ceramic_material(root: Path):
    mat = bpy.data.materials.new("OBSIDIAN | satin black glazed ceramic")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (760, 100)
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (500, 100)
    bsdf.label = "Non-metallic ceramic glaze"
    set_socket(bsdf, ["Base Color"], (0.003, 0.0032, 0.0038, 1.0))
    set_socket(bsdf, ["Metallic"], 0.0)
    set_socket(bsdf, ["IOR"], 1.48)
    set_socket(bsdf, ["Roughness"], 0.255)
    set_socket(bsdf, ["Coat Weight", "Clearcoat"], 0.14)
    set_socket(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.22)
    set_socket(bsdf, ["Coat IOR", "Clearcoat IOR"], 1.48)
    set_socket(bsdf, ["Transmission Weight", "Transmission"], 0.0)
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    base = nodes.new("ShaderNodeTexImage")
    base.location = (-900, 340)
    base.label = "Base color | sRGB"
    base.image = load_map(root / "reference_black_basecolor.png", "sRGB")
    links.new(base.outputs["Color"], bsdf.inputs["Base Color"])

    orm = nodes.new("ShaderNodeTexImage")
    orm.location = (-900, 40)
    orm.label = "ORM | Non-Color: AO / roughness / metallic"
    orm.image = load_map(root / "reference_orm.png", "Non-Color")
    split = nodes.new("ShaderNodeSeparateColor")
    split.location = (-630, 40)
    split.mode = "RGB"
    links.new(orm.outputs["Color"], split.inputs["Color"])
    links.new(split.outputs["Green"], bsdf.inputs["Roughness"])

    normal = nodes.new("ShaderNodeTexImage")
    normal.location = (-900, -250)
    normal.label = "Tangent normal | Non-Color"
    normal.image = load_map(root / "reference_normal.png", "Non-Color")
    normal_node = nodes.new("ShaderNodeNormalMap")
    normal_node.location = (-350, -210)
    normal_node.inputs["Strength"].default_value = 0.82
    links.new(normal.outputs["Color"], normal_node.inputs["Color"])

    height = nodes.new("ShaderNodeTexImage")
    height.location = (-900, -550)
    height.label = "Microheight | 16-bit Non-Color"
    height.image = load_map(root / "reference_microheight_16bit.png", "Non-Color")
    bump = nodes.new("ShaderNodeBump")
    bump.location = (0, -200)
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.000006
    links.new(height.outputs["Color"], bump.inputs["Height"])
    links.new(normal_node.outputs["Normal"], bump.inputs["Normal"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    mat["material_class"] = "glazed ceramic / dielectric"
    mat["metallic"] = 0.0
    mat["roughness_source"] = "ORM green"
    mat["normal_source"] = "microheight-derived tangent normal map"
    mat["microheight_bump_distance_m"] = 0.000006
    mat["physical_glaze_calibration"] = "pending"
    return mat


def area_light(name, location, target, power, width, height=None):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = power
    data.shape = "RECTANGLE" if height else "DISK"
    data.size = width
    if height is not None:
        data.size_y = height
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    aim(obj, target)
    return obj


def studio_floor():
    bpy.ops.mesh.primitive_plane_add(size=2.0, location=(0, 0, -0.00004))
    floor = bpy.context.object
    floor.name = "STUDIO | charcoal textured ground"
    mat = bpy.data.materials.new("STUDIO | charcoal matte")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (0.008, 0.0085, 0.010, 1)
    shader.inputs["Roughness"].default_value = 0.88
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 1250
    noise.inputs["Detail"].default_value = 2
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.10
    bump.inputs["Distance"].default_value = 0.000012
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    floor.data.materials.append(mat)


def build(root: Path, output: Path, samples: int, resolution: int):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for collection in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights, bpy.data.images):
        for block in list(collection):
            if block.users == 0:
                collection.remove(block)

    source = root / "obsidian_reference_cup.glb"
    if not source.is_file():
        raise FileNotFoundError(source)
    bpy.ops.import_scene.gltf(filepath=str(source))
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if len(meshes) != 1:
        raise RuntimeError(f"Expected exactly one cup mesh, found {len(meshes)}")

    front = meshes[0]
    front.name = "OBSIDIAN | foreground cup"
    mat = ceramic_material(root)
    front.data.materials.clear()
    front.data.materials.append(mat)
    for polygon in front.data.polygons:
        polygon.use_smooth = True

    rear = front.copy()
    rear.data = front.data
    bpy.context.collection.objects.link(rear)
    rear.name = "OBSIDIAN | rear cup"
    rear.location = (-0.105, 0.090, 0)
    rear.scale = (0.84, 0.84, 0.84)

    studio_floor()
    world = bpy.data.worlds.new("OBSIDIAN | near-black world")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.004, 0.0045, 0.006, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.055
    bpy.context.scene.world = world

    area_light("KEY | diagonal narrow softbox", (-0.22, -0.13, 0.30), (-0.02, 0.015, 0.015), 360, 0.30, 0.055)
    area_light("FILL | restrained front lift", (0.16, -0.25, 0.15), (0, 0, 0.025), 22, 0.24)
    area_light("RIM | rear contour strip", (-0.035, 0.22, 0.24), (-0.015, 0.045, 0.035), 180, 0.24, 0.045)

    camera_data = bpy.data.cameras.new("Camera | paired vessels")
    camera = bpy.data.objects.new("Camera | paired vessels", camera_data)
    bpy.context.collection.objects.link(camera)
    camera.location = (0.205, -0.345, 0.245)
    aim(camera, (-0.035, 0.028, 0.030))
    camera_data.lens = 58
    camera_data.dof.use_dof = True
    camera_data.dof.focus_object = front
    camera_data.dof.aperture_fstop = 9
    bpy.context.scene.camera = camera

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = max(64, samples)
    scene.cycles.use_denoising = True
    scene.render.resolution_x = resolution
    scene.render.resolution_y = int(resolution * 0.8)
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 2

    output.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(output / "obsidian_reference_cup_studio.png")
    scene["asset_name"] = "OBSIDIAN Reference Cup / realism pass 3"
    scene["qa_boundary"] = "Procedural visual model; human render review remains required."
    front["role"] = "primary cup mesh"
    rear["role"] = "scaled presentation instance"

    blend = output / "obsidian_reference_cup_studio.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend))
    bpy.ops.render.render(write_still=True)
    report = {
        "asset": "OBSIDIAN Reference Cup / realism pass 3",
        "blender_version": bpy.app.version_string,
        "blend_saved": blend.is_file(),
        "render_created": (output / "obsidian_reference_cup_studio.png").is_file(),
        "render_engine": scene.render.engine,
        "samples": scene.cycles.samples,
        "resolution": [scene.render.resolution_x, scene.render.resolution_y],
        "material": {"metallic": 0.0, "ior": 1.48, "clearcoat": 0.14, "clearcoat_roughness": 0.22, "roughness_source": "ORM.g", "normal_map": True, "microheight_bump_distance_m": 0.000006},
        "visual_qa_passed": False,
        "notes": ["Render is produced from the actual imported GLB mesh.", "Human visual review remains required.", "Dimensions are inferred from a photograph, not a measured physical sample."]
    }
    (output / "blender_build_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    args = arguments()
    build(Path(args.input_dir).resolve(), Path(args.output_dir).resolve(), args.samples, args.resolution)
