#!/usr/bin/env python3
"""Assemble the OBSIDIAN cup and espresso liquid into one editable Blender scene."""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import sys

import bpy
import bmesh
from mathutils import Vector

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from liquid_geometry import build_liquid_volume, load_profile_from_builder


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument("--vessel-dir", required=True)
    parser.add_argument("--output-dir", required=True)
    parser.add_argument("--spec", default=str(HERE / "liquid_profile.v1.json"))
    parser.add_argument("--samples", type=int, default=96)
    parser.add_argument("--resolution", type=int, default=1500)
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    return parser.parse_args(argv)


def srgb_to_linear(value: str):
    raw = value.strip().lstrip("#")
    if len(raw) != 6:
        raise ValueError("Expected a six-digit sRGB hex colour")
    rgb = [int(raw[index:index + 2], 16) / 255.0 for index in (0, 2, 4)]
    linear = [channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4 for channel in rgb]
    return (*linear, 1.0)


def set_socket(node, names, value):
    for name in names:
        socket = node.inputs.get(name)
        if socket is not None:
            socket.default_value = value
            return
    raise RuntimeError("Missing compatible Principled BSDF socket: {}".format(names))


def create_espresso_material(settings):
    material = bpy.data.materials.new("MAT_OBSIDIAN_ESPRESSO | dark roasted liquid")
    material.use_nodes = True
    material.diffuse_color = srgb_to_linear(settings["base_color_srgb"])
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    nodes.clear()

    output = nodes.new("ShaderNodeOutputMaterial")
    output.location = (650, 80)
    shader = nodes.new("ShaderNodeBsdfPrincipled")
    shader.location = (380, 80)
    shader.label = "Opaque espresso liquid / dielectric"
    set_socket(shader, ("Base Color",), srgb_to_linear(settings["base_color_srgb"]))
    set_socket(shader, ("Metallic",), float(settings.get("metallic", 0.0)))
    set_socket(shader, ("Roughness",), float(settings.get("roughness", 0.2)))
    set_socket(shader, ("IOR",), float(settings.get("ior", 1.333)))
    set_socket(shader, ("Transmission Weight", "Transmission"), float(settings.get("transmission", 0.0)))
    set_socket(shader, ("Coat Weight", "Clearcoat"), float(settings.get("coat", 0.08)))
    set_socket(shader, ("Coat Roughness", "Clearcoat Roughness"), float(settings.get("coat_roughness", 0.2)))
    links.new(shader.outputs["BSDF"], output.inputs["Surface"])

    detail = settings.get("procedural_microdetail", {})
    if detail.get("enabled"):
        noise = nodes.new("ShaderNodeTexNoise")
        noise.location = (-620, 40)
        noise.inputs["Scale"].default_value = float(detail.get("noise_scale", 185.0))
        noise.inputs["Detail"].default_value = float(detail.get("noise_detail", 2.0))
        mapping = nodes.new("ShaderNodeMapRange")
        mapping.location = (-350, 140)
        base_roughness = float(settings.get("roughness", 0.2))
        spread = float(settings.get("roughness_variation", 0.018))
        mapping.inputs["From Min"].default_value = 0.0
        mapping.inputs["From Max"].default_value = 1.0
        mapping.inputs["To Min"].default_value = max(0.02, base_roughness - spread)
        mapping.inputs["To Max"].default_value = min(1.0, base_roughness + spread)
        links.new(noise.outputs["Fac"], mapping.inputs["Value"])
        links.new(mapping.outputs["Result"], shader.inputs["Roughness"])

        bump = nodes.new("ShaderNodeBump")
        bump.location = (90, -180)
        bump.inputs["Strength"].default_value = float(detail.get("bump_strength", 0.08))
        bump.inputs["Distance"].default_value = float(detail.get("bump_distance_m", 0.000018))
        links.new(noise.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], shader.inputs["Normal"])

    material["material_class"] = "espresso beverage / opaque dielectric look-development"
    material["metallic"] = float(settings.get("metallic", 0.0))
    material["physical_calibration"] = "pending_real_serving_reference"
    material["roughness_status"] = "lookdev_estimate"
    return material


def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def area_light(name, location, target, power, width, height, color):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = power
    data.shape = "RECTANGLE"
    data.size = width
    data.size_y = height
    data.color = color
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    aim(obj, target)
    return obj


def create_studio():
    bpy.ops.mesh.primitive_plane_add(size=2.0, location=(0.0, 0.0, -0.00008))
    floor = bpy.context.object
    floor.name = "STUDIO | charcoal ground"
    floor_material = bpy.data.materials.new("STUDIO | charcoal matte")
    floor_material.diffuse_color = (0.008, 0.0085, 0.010, 1.0)
    floor_material.use_nodes = True
    floor_shader = floor_material.node_tree.nodes.get("Principled BSDF")
    floor_shader.inputs["Base Color"].default_value = (0.008, 0.0085, 0.010, 1.0)
    floor_shader.inputs["Roughness"].default_value = 0.88
    floor.data.materials.append(floor_material)

    world = bpy.data.worlds.new("OBSIDIAN | dark editorial world")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.004, 0.0045, 0.006, 1.0)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.07
    bpy.context.scene.world = world

    target = (0.0, 0.0, 0.030)
    area_light("KEY | warm narrow softbox", (-0.22, -0.14, 0.28), target, 360.0, 0.30, 0.055, (1.0, 0.72, 0.52))
    area_light("FILL | controlled front lift", (0.18, -0.23, 0.16), target, 30.0, 0.22, 0.15, (0.80, 0.86, 1.0))
    area_light("RIM | copper rear strip", (-0.04, 0.23, 0.24), target, 180.0, 0.24, 0.045, (1.0, 0.52, 0.30))


def create_camera(name, location, target, lens=65.0, orthographic=False, ortho_scale=0.14):
    data = bpy.data.cameras.new(name + "__DATA")
    data.lens = lens
    data.type = "ORTHO" if orthographic else "PERSP"
    if orthographic:
        data.ortho_scale = ortho_scale
    camera = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(camera)
    camera.location = location
    aim(camera, target)
    return camera


def add_liquid_mesh(profile, spec):
    geometry = spec["geometry"]
    fill = geometry["fill"]
    surface = geometry.get("surface", {})
    result = build_liquid_volume(
        profile,
        float(fill["interior_floor_z_mm"]),
        float(fill["fill_height_ratio"]),
        radial_clearance_mm=float(fill.get("radial_clearance_mm", 0.04)),
        meniscus_rise_mm=float(surface.get("meniscus_rise_mm", 0.0)),
    )
    mesh = bpy.data.meshes.new("OBSIDIAN_ESPRESSO_LIQUID__MESH")
    mesh.from_pydata(result["vertices"], [], result["faces"])
    mesh.validate(verbose=True)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()

    obj = bpy.data.objects.new("OBSIDIAN_ESPRESSO_LIQUID", mesh)
    bpy.context.collection.objects.link(obj)
    material = create_espresso_material(spec["material"])
    mesh.materials.append(material)
    for polygon in mesh.polygons:
        polygon.use_smooth = True

    obj["role"] = "independent contained espresso liquid volume"
    obj["fill_ratio"] = float(fill["fill_height_ratio"])
    obj["fill_status"] = fill["status"]
    obj["estimated_geometric_volume_ml"] = float(result["estimated_volume_ml"])
    obj["recipe_volume_is_confirmed"] = False
    return obj, result


def render_to(scene, camera, path, width, height):
    scene.camera = camera
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    return path


def build(args):
    vessel_dir = Path(args.vessel_dir).resolve()
    output_dir = Path(args.output_dir).resolve()
    spec_path = Path(args.spec).resolve()
    spec = json.loads(spec_path.read_text(encoding="utf-8"))

    cup_glb = vessel_dir / "obsidian_reference_cup.glb"
    cup_builder = vessel_dir / "build_reference_cup_realism_v2.py"
    if not cup_glb.is_file():
        raise FileNotFoundError("Cup GLB is missing. Run the OBSIDIAN cup source builder first: {}".format(cup_glb))
    if not cup_builder.is_file():
        raise FileNotFoundError("Shared cup profile source is missing: {}".format(cup_builder))

    profile = load_profile_from_builder(cup_builder)

    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.gltf(filepath=str(cup_glb))
    cup_meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if len(cup_meshes) != 1:
        raise RuntimeError("Expected one OBSIDIAN cup mesh, found {}".format(len(cup_meshes)))
    cup = cup_meshes[0]
    cup.name = "OBSIDIAN_CUP"
    cup["role"] = "primary black glazed ceramic vessel"
    cup["geometry_source"] = "shared OBSIDIAN cup builder PROFILE"

    liquid, liquid_data = add_liquid_mesh(profile, spec)
    create_studio()

    max_z_m = max(point[1] for point in profile) / 1000.0
    top_z_m = float(liquid_data["top_height_mm"]) / 1000.0
    target = (0.0, 0.0, max_z_m * 0.48)
    focus = bpy.data.objects.new("FOCUS | cup and espresso", None)
    bpy.context.collection.objects.link(focus)
    focus.location = (0.0, 0.0, top_z_m)

    hero = create_camera("CAM_HERO_THREE_QUARTER", (0.19, -0.29, 0.175), target, lens=68.0)
    hero.data.dof.use_dof = True
    hero.data.dof.focus_object = focus
    hero.data.dof.aperture_fstop = 8.0

    top = create_camera("CAM_TOP_SURFACE", (0.0, 0.0, 0.36), (0.0, 0.0, top_z_m), lens=70.0, orthographic=True, ortho_scale=0.112)
    front = create_camera("CAM_FRONT_INSPECTION", (0.0, -0.34, 0.035), (0.0, 0.0, 0.035), orthographic=True, ortho_scale=0.105)
    macro = create_camera("CAM_SURFACE_MACRO", (0.033, -0.077, 0.094), (0.0, 0.0, top_z_m), lens=105.0)
    macro.data.dof.use_dof = True
    macro.data.dof.focus_object = focus
    macro.data.dof.aperture_fstop = 5.6

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = max(64, int(args.samples))
    scene.cycles.use_denoising = True
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 2
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.film_transparent = False
    scene["asset_name"] = spec["display_name"]
    scene["product_approval"] = "pending_real_serving_reference"

    render_dir = output_dir / "renders"
    model_dir = output_dir / "model"
    export_dir = output_dir / "exports"
    qa_dir = output_dir / "qa"
    for folder in (render_dir, model_dir, export_dir, qa_dir):
        folder.mkdir(parents=True, exist_ok=True)

    resolution = max(900, int(args.resolution))
    hero_path = render_dir / "obsidian_espresso__hero.png"
    top_path = qa_dir / "obsidian_espresso__top.png"
    front_path = qa_dir / "obsidian_espresso__front.png"
    macro_path = qa_dir / "obsidian_espresso__surface-macro.png"

    render_to(scene, hero, hero_path, resolution, int(resolution * 1.25))
    render_to(scene, top, top_path, 1000, 1000)
    render_to(scene, front, front_path, 1000, 1000)
    render_to(scene, macro, macro_path, 1200, 900)

    blend_path = model_dir / "obsidian_espresso.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    bpy.ops.object.select_all(action="DESELECT")
    cup.select_set(True)
    liquid.select_set(True)
    bpy.context.view_layer.objects.active = cup
    glb_path = export_dir / "obsidian_espresso.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_materials="EXPORT",
    )

    report = {
        "asset": spec["asset_id"],
        "status": "built_pending_human_visual_qa",
        "final_approval": False,
        "human_review_required": True,
        "source_cup": str(cup_glb),
        "source_profile": str(cup_builder) + "#PROFILE",
        "cup_object": cup.name,
        "liquid_object": liquid.name,
        "mesh_contract": {
            "liquid_vertices": len(liquid_data["vertices"]),
            "liquid_faces": len(liquid_data["faces"]),
            "liquid_watertight": liquid_data["watertight"],
            "fill_height_ratio": spec["geometry"]["fill"]["fill_height_ratio"],
            "fill_status": spec["geometry"]["fill"]["status"],
            "estimated_geometric_volume_ml": liquid_data["estimated_volume_ml"],
            "recipe_volume_confirmed": False,
        },
        "conditional_layers": spec.get("conditional_layers", {}),
        "outputs": {
            "blend": str(blend_path),
            "glb": str(glb_path),
            "hero": str(hero_path),
            "top_inspection": str(top_path),
            "front_inspection": str(front_path),
            "surface_macro": str(macro_path),
        },
        "render": {
            "engine": "Cycles",
            "samples": scene.cycles.samples,
            "hero_resolution": [resolution, int(resolution * 1.25)],
            "view_transform": scene.view_settings.view_transform,
            "look": getattr(scene.view_settings, "look", None),
        },
        "unresolved_fields": spec["quality_assurance"]["checks"],
    }
    (qa_dir / "obsidian_espresso__build-report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    build(arguments())
