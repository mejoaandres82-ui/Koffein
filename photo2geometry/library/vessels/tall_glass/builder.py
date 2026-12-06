#!/usr/bin/env python3
"""Procedural Blender builder for Photo2Geometry tall_glass.

Run:
  blender -b --python builder.py -- --preset preview_fast
  blender -b --python builder.py -- --preset product_final --render

This file is intentionally Blender-only at runtime. Python syntax can be checked
outside Blender, but no Blender execution/render is claimed until it is run.
"""
from __future__ import annotations
import argparse
import json
import math
import os
import sys
from pathlib import Path

import bpy
import bmesh

HERE = Path(__file__).resolve().parent
PROJECT_ROOT = HERE.parents[3]
OUT_ROOT = HERE / "renders"
MODEL_ROOT = HERE / "model"

def load_json(name: str):
    path = HERE / name
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)

def mm(value: float) -> float:
    return float(value) * 0.001

def look_at(obj, target):
    direction = target - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

def set_socket(node, names, value):
    for name in names:
        socket = node.inputs.get(name)
        if socket is not None:
            socket.default_value = value
            return True
    return False

def reset_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.materials, bpy.data.cameras, bpy.data.lights, bpy.data.meshes):
        # Keep datablock cleanup scoped to unused datablocks.
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)

def build_glass_mesh(geometry, segments: int):
    profile = geometry["profile"]["points"]
    verts = []
    rings = []
    for point in profile:
        radius = mm(point["radius_mm"])
        z = mm(point["height_mm"])
        if radius <= 1e-9:
            rings.append([len(verts)])
            verts.append((0.0, 0.0, z))
        else:
            ring = []
            for k in range(segments):
                angle = (2.0 * math.pi * k) / segments
                ring.append(len(verts))
                verts.append((radius * math.cos(angle), radius * math.sin(angle), z))
            rings.append(ring)

    faces = []
    for idx in range(len(rings) - 1):
        a, b = rings[idx], rings[idx + 1]
        if len(a) > 1 and len(b) > 1:
            for k in range(segments):
                kn = (k + 1) % segments
                faces.append((a[k], a[kn], b[kn], b[k]))
        elif len(a) == 1 and len(b) > 1:
            center = a[0]
            for k in range(segments):
                kn = (k + 1) % segments
                faces.append((center, b[kn], b[k]))
        elif len(a) > 1 and len(b) == 1:
            center = b[0]
            for k in range(segments):
                kn = (k + 1) % segments
                faces.append((a[k], a[kn], center))
        # A pair of axis vertices is a zero-area segment; no polygon is created.

    mesh = bpy.data.meshes.new("TG_GlassShell_Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.validate(verbose=True, clean_customdata=True)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    non_manifold_edges = sum(1 for edge in bm.edges if not edge.is_manifold)
    signed_volume_m3 = bm.calc_volume(signed=True)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    if non_manifold_edges:
        raise RuntimeError(f"Glass shell contains {non_manifold_edges} non-manifold edges")
    if abs(signed_volume_m3) <= 0:
        raise RuntimeError("Glass shell volume must be positive and finite")

    obj = bpy.data.objects.new("TG_GlassShell", mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = (0.0, 0.0, 0.0)
    for poly in mesh.polygons:
        poly.use_smooth = True
    return obj

def make_glass_material(pbr):
    mat = bpy.data.materials.new("M_Glass_Clear_Dielectric")
    mat.diffuse_color = (0.94, 0.97, 1.0, 1.0)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    shader = nodes.new("ShaderNodeBsdfPrincipled")
    shader.location = (0, 0)
    output = nodes.new("ShaderNodeOutputMaterial")
    output.location = (300, 0)
    controls = pbr["controls"]
    set_socket(shader, ["Base Color"], tuple(controls["base_color_linear"]))
    set_socket(shader, ["Metallic"], float(controls["metallic"]))
    set_socket(shader, ["Roughness"], float(controls["roughness"]))
    set_socket(shader, ["IOR"], float(controls["ior"]))
    set_socket(shader, ["Transmission Weight", "Transmission"], float(controls["transmission_weight"]))
    set_socket(shader, ["Coat Weight", "Clearcoat"], float(controls["coat_weight"]))
    set_socket(shader, ["Alpha"], float(controls["alpha"]))
    links.new(shader.outputs.get("BSDF"), output.inputs.get("Surface"))
    return mat

def make_ground():
    bpy.ops.mesh.primitive_plane_add(size=2.0, location=(0.0, 0.0, -0.0008))
    ground = bpy.context.object
    ground.name = "STUDIO_Ground"
    mat = bpy.data.materials.new("M_Studio_Neutral_Ground")
    mat.diffuse_color = (0.32, 0.34, 0.38, 1.0)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    set_socket(bsdf, ["Base Color"], (0.32, 0.34, 0.38, 1.0))
    set_socket(bsdf, ["Roughness"], 0.42)
    ground.data.materials.append(mat)
    return ground

def add_area(name, location, target, power, size_x, size_y, color=(1.0, 1.0, 1.0)):
    data = bpy.data.lights.new(name=name, type="AREA")
    data.energy = float(power)
    data.shape = "RECTANGLE"
    data.size = size_x
    data.size_y = size_y
    data.color = color
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    look_at(obj, target)
    return obj

def build_lighting():
    target = (0.0, 0.0, mm(82.0))
    add_area("LGT_Key_Softbox", (mm(-260), mm(-240), mm(230)), target, 420.0, mm(260), mm(520))
    add_area("LGT_Fill_Strip", (mm(240), mm(-180), mm(150)), target, 120.0, mm(90), mm(420))
    add_area("LGT_Rim_Strip", (mm(60), mm(180), mm(210)), target, 310.0, mm(100), mm(520))
    world = bpy.data.worlds.new("W_Studio_Neutral") if bpy.data.worlds.get("W_Studio_Neutral") is None else bpy.data.worlds["W_Studio_Neutral"]
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.56, 0.58, 0.62, 1.0)
    bg.inputs["Strength"].default_value = 0.15

def make_camera(name, location, target, focal_mm=85.0, sensor_mm=36.0):
    data = bpy.data.cameras.new(name)
    data.lens = focal_mm
    data.sensor_width = sensor_mm
    data.dof.use_dof = False
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    look_at(obj, target)
    return obj

def build_cameras():
    center = (0.0, 0.0, mm(80.0))
    views = {
        "front": make_camera("CAM_Front", (0.0, mm(-560), mm(129)), center),
        "three_quarter": make_camera("CAM_ThreeQuarter", (mm(220), mm(-540), mm(150)), center),
        "top": make_camera("CAM_Top", (0.0, 0.0, mm(650)), (0.0, 0.0, 0.0), focal_mm=70.0),
        "macro_rim": make_camera("CAM_MacroRim", (mm(100), mm(-180), mm(188)), (0.0, 0.0, mm(157)), focal_mm=100.0),
    }
    views["top"].rotation_euler = (0.0, 0.0, 0.0)
    return views

def configure_render(preset, render_settings):
    scene = bpy.context.scene
    if preset == "preview_fast":
        scene.render.engine = "BLENDER_EEVEE_NEXT"
        scene.render.resolution_x = 800
        scene.render.resolution_y = 1000
    else:
        scene.render.engine = "CYCLES"
        scene.cycles.samples = 128 if preset == "product_final" else 256
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.adaptive_threshold = 0.01 if preset == "product_final" else 0.005
        scene.cycles.use_denoising = True
        scene.cycles.max_bounces = 12
        scene.cycles.transmission_bounces = 8
        scene.cycles.glossy_bounces = 4
        scene.render.resolution_x = 1600
        scene.render.resolution_y = 2000
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "16"
    scene.view_settings.view_transform = "AgX"
    scene.render.film_transparent = False
    scene.render.image_settings.compression = 15

def execute(preset: str, do_render: bool):
    OUT_ROOT.mkdir(parents=True, exist_ok=True)
    MODEL_ROOT.mkdir(parents=True, exist_ok=True)
    reset_scene()
    geometry = load_json("geometry_recipe.json")
    pbr = load_json("pbr_shader_recipe.json")
    render_settings = load_json("render_recipe.json")
    radial_segments = 64 if preset == "preview_fast" else 128
    glass = build_glass_mesh(geometry, radial_segments)
    glass.data.materials.append(make_glass_material(pbr))
    build_lighting()
    make_ground()
    cameras = build_cameras()
    configure_render(preset, render_settings)
    report = {
        "archetype_id": "tall_glass", "preset": preset,
        "blender_version": bpy.app.version_string,
        "blender_executed": True, "blend_saved": False,
        "render_created": False, "render_inspected": False,
        "visual_qa_passed": False, "radial_segments": radial_segments,
        "views": {}, "mesh_topology": "manifold_edge_count_checked_during_build", "signed_volume_m3": None,
        "warnings": ["Generic archetype dimensions remain art-direction defaults, not object measurements.", "Self-intersection tests and visual inspection remain separate QA steps."]
    }
    blend_path = MODEL_ROOT / "tall_glass.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    report["blend_saved"] = blend_path.exists()
    if do_render:
        for view_name, camera in cameras.items():
            bpy.context.scene.camera = camera
            path = OUT_ROOT / f"tall_glass_{preset}_{view_name}.png"
            bpy.context.scene.render.filepath = str(path)
            bpy.ops.render.render(write_still=True)
            report["views"][view_name] = {"path": str(path.relative_to(HERE)), "created": path.exists()}
        report["render_created"] = bool(report["views"]) and all(v["created"] for v in report["views"].values())
    report_path = HERE / "execution_report.json"
    with report_path.open("w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(json.dumps(report, ensure_ascii=False, indent=2))

def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--preset", choices=["preview_fast", "product_final", "hero_quality"], default="preview_fast")
    parser.add_argument("--render", action="store_true")
    return parser.parse_args(argv)

if __name__ == "__main__":
    args = parse_args()
    execute(args.preset, args.render)