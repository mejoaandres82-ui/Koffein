#!/usr/bin/env python3
"""Build a generic ceramic mug with a loop handle from Photo2Geometry recipes.

Run inside Blender:
  blender -b --python builder.py -- --preset preview_fast
  blender -b --python builder.py -- --preset product_final --render

No web access, external APIs, images, or third-party Python packages are required.
"""
from __future__ import annotations
import argparse
import json
import math
import os
import sys
import traceback
from pathlib import Path
from typing import Any

import bpy
import bmesh
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
OUT_MODEL = ROOT / "model"
OUT_RENDER = ROOT / "renders"
REPORT_PATH = ROOT / "execution_report.json"


def load_json(name: str) -> dict[str, Any]:
    path = ROOT / name
    if not path.is_file():
        raise FileNotFoundError(f"Required recipe not found: {path}")
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def arg_after_double_dash() -> list[str]:
    return sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preset", choices=("preview_fast", "product_final", "hero_quality"), default="preview_fast")
    parser.add_argument("--render", action="store_true", help="Render each configured inspection view")
    parser.add_argument("--device", choices=("CPU", "GPU"), default="CPU")
    parser.add_argument("--no-save", action="store_true", help="Do not save the .blend file")
    return parser.parse_args(arg_after_double_dash())


def clear_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.materials, bpy.data.cameras, bpy.data.lights, bpy.data.curves, bpy.data.meshes):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)


def value_by_id(registry: dict[str, Any], parameter_id: str, default: Any = None) -> Any:
    for parameter in registry.get("parameters", []):
        if parameter.get("parameter_id") == parameter_id:
            value = parameter.get("value")
            return default if value is None else value
    return default


def make_body_mesh(profile: list[list[float]], segments: int) -> bpy.types.Object:
    """Revolve a closed radial section; axis points become single vertices."""
    verts: list[tuple[float, float, float]] = []
    rings: list[list[int] | int] = []
    for radius_mm, z_mm in profile:
        r, z = float(radius_mm) / 1000.0, float(z_mm) / 1000.0
        if r <= 1e-9:
            idx = len(verts)
            verts.append((0.0, 0.0, z))
            rings.append(idx)
        else:
            ring = []
            for j in range(segments):
                a = 2.0 * math.pi * j / segments
                ring.append(len(verts))
                verts.append((r * math.cos(a), r * math.sin(a), z))
            rings.append(ring)

    faces: list[tuple[int, ...]] = []
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        if isinstance(a, int) and isinstance(b, list):
            for j in range(segments):
                faces.append((a, b[(j + 1) % segments], b[j]))
        elif isinstance(a, list) and isinstance(b, int):
            for j in range(segments):
                faces.append((a[j], a[(j + 1) % segments], b))
        elif isinstance(a, list) and isinstance(b, list):
            for j in range(segments):
                jn = (j + 1) % segments
                faces.append((a[j], a[jn], b[jn], b[j]))

    mesh = bpy.data.meshes.new("mug_body_profile_mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.validate(verbose=True)
    mesh.update()
    obj = bpy.data.objects.new("MUG_CERAMIC_BODY", mesh)
    bpy.context.collection.objects.link(obj)
    obj["photo2geometry_component"] = "ceramic_body"
    return obj


def cubic_bezier(p0: Vector, p1: Vector, p2: Vector, p3: Vector, t: float) -> Vector:
    u = 1.0 - t
    return (u ** 3) * p0 + (3 * u * u * t) * p1 + (3 * u * t * t) * p2 + (t ** 3) * p3


def cubic_tangent(p0: Vector, p1: Vector, p2: Vector, p3: Vector, t: float) -> Vector:
    u = 1.0 - t
    d = (3 * u * u) * (p1 - p0) + (6 * u * t) * (p2 - p1) + (3 * t * t) * (p3 - p2)
    if d.length < 1e-10:
        return Vector((1.0, 0.0, 0.0))
    return d.normalized()


def make_handle_mesh(handle: dict[str, Any], path_segments: int, section_segments: int) -> bpy.types.Object:
    """Sweep an elliptical cross-section around an open cubic handle path.

    Ends intentionally overlap the body by a few millimetres. A voxel remesh
    unions the components and removes the construction seam.
    """
    p0 = Vector(handle["start_mm"]) / 1000.0
    p1 = Vector(handle["control_1_mm"]) / 1000.0
    p2 = Vector(handle["control_2_mm"]) / 1000.0
    p3 = Vector(handle["end_mm"]) / 1000.0
    major = float(handle["section_major_mm"]) / 2000.0
    minor = float(handle["section_minor_mm"]) / 2000.0
    verts: list[tuple[float, float, float]] = []
    faces: list[tuple[int, ...]] = []
    centers: list[Vector] = []

    for i in range(path_segments + 1):
        t = i / path_segments
        center = cubic_bezier(p0, p1, p2, p3, t)
        tangent = cubic_tangent(p0, p1, p2, p3, t)
        # A stable in-plane normal for a path constrained to XZ.
        normal = Vector((-tangent.z, 0.0, tangent.x)).normalized()
        depth_axis = Vector((0.0, 1.0, 0.0))
        centers.append(center)
        for j in range(section_segments):
            a = 2.0 * math.pi * j / section_segments
            v = center + normal * (math.cos(a) * major) + depth_axis * (math.sin(a) * minor)
            verts.append(tuple(v))

    for i in range(path_segments):
        for j in range(section_segments):
            jn = (j + 1) % section_segments
            a = i * section_segments + j
            b = i * section_segments + jn
            c = (i + 1) * section_segments + jn
            d = (i + 1) * section_segments + j
            faces.append((a, b, c, d))

    # End caps close the swept tube before union with the vessel wall.
    start_idx = len(verts)
    verts.append(tuple(centers[0]))
    end_idx = len(verts)
    verts.append(tuple(centers[-1]))
    last_ring = path_segments * section_segments
    for j in range(section_segments):
        jn = (j + 1) % section_segments
        faces.append((start_idx, jn, j))
        faces.append((end_idx, last_ring + j, last_ring + jn))

    mesh = bpy.data.meshes.new("mug_handle_sweep_mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.validate(verbose=True)
    mesh.update()
    obj = bpy.data.objects.new("MUG_LOOP_HANDLE", mesh)
    bpy.context.collection.objects.link(obj)
    obj["photo2geometry_component"] = "handle"
    return obj


def srgb_channel_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def make_glaze_material(pbr: dict[str, Any]) -> bpy.types.Material:
    mats = pbr.get("materials", [])
    spec = next((x for x in mats if x.get("material_id") == "glazed_porcelain_neutral"), {})
    srgb = spec.get("base_color_srgb", [0.82, 0.82, 0.79])
    linear = tuple(srgb_channel_to_linear(float(v)) for v in srgb)
    mat = bpy.data.materials.new("MAT_GLAZED_PORCELAIN_NEUTRAL")
    mat.diffuse_color = (*linear, 1.0)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        bsdf = nodes.new("ShaderNodeBsdfPrincipled")
        output = next((n for n in nodes if n.type == "OUTPUT_MATERIAL"), None)
        if output is None:
            output = nodes.new("ShaderNodeOutputMaterial")
        mat.node_tree.links.new(bsdf.outputs["BSDF"], output.inputs["Surface"])
    bsdf.inputs["Base Color"].default_value = (*linear, 1.0)
    bsdf.inputs["Metallic"].default_value = float(spec.get("metallic", 0.0))
    bsdf.inputs["Roughness"].default_value = float(spec.get("roughness", 0.22))
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = float(spec.get("ior", 1.5))
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = float(spec.get("transmission", 0.0))
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = float(spec.get("coat_weight", 0.12))
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = float(spec.get("coat_roughness", 0.18))
    return mat


def apply_material(obj: bpy.types.Object, mat: bpy.types.Material) -> None:
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def fuse_body_and_handle(body: bpy.types.Object, handle: bpy.types.Object, voxel_size_mm: float) -> bpy.types.Object:
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    handle.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    body.name = "MUG_ASSEMBLY_UNION"
    remesh = body.modifiers.new("MUG_HANDLE_BODY_VOXEL_UNION", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = float(voxel_size_mm) / 1000.0
    remesh.use_smooth_shade = True
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.modifier_apply(modifier=remesh.name)
    smooth = body.modifiers.new("MUG_UNION_SMOOTH", "SMOOTH")
    smooth.factor = 0.55
    smooth.iterations = 3
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    for polygon in body.data.polygons:
        polygon.use_smooth = True
    body["photo2geometry_component"] = "fused_ceramic_body_and_handle"
    return body


def make_floor() -> bpy.types.Object:
    bpy.ops.mesh.primitive_plane_add(size=2.0, location=(0, 0, -0.0005))
    obj = bpy.context.object
    obj.name = "STUDIO_GROUND"
    mat = bpy.data.materials.new("MAT_STUDIO_GROUND")
    mat.diffuse_color = (0.28, 0.29, 0.30, 1.0)
    mat.use_nodes = True
    bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.28, 0.29, 0.30, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.78
    obj.data.materials.append(mat)
    return obj


def look_at(obj: bpy.types.Object, target: tuple[float, float, float]) -> None:
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_area_light(name: str, location: tuple[float, float, float], target: tuple[float, float, float], power: float, size: tuple[float, float], color: tuple[float, float, float] = (1, 1, 1)) -> bpy.types.Object:
    data = bpy.data.lights.new(name, "AREA")
    data.energy = power
    data.shape = "RECTANGLE"
    data.size = size[0]
    data.size_y = size[1]
    data.color = color
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    look_at(obj, target)
    return obj


def setup_scene(lighting: dict[str, Any], camera_recipe: dict[str, Any]) -> dict[str, bpy.types.Object]:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.world.color = (0.18, 0.18, 0.18)
    scene.world.use_nodes = True
    background = scene.world.node_tree.nodes.get("Background")
    if background:
        background.inputs["Color"].default_value = (0.18, 0.18, 0.18, 1.0)
        background.inputs["Strength"].default_value = float(lighting.get("world_strength", 0.18))
    lights = lighting.get("lights", [])
    for spec in lights:
        loc = spec.get("position_m", [0, 0, 0.5])
        target = spec.get("target_m", [0, 0, 0.04])
        size = spec.get("size_mm", [500, 500])
        add_area_light(spec.get("id", "AREA"), tuple(loc), tuple(target), float(spec.get("power_w", 400)), (float(size[0]) / 1000.0, float(size[1]) / 1000.0))

    cameras: dict[str, bpy.types.Object] = {}
    by_id = {x["id"]: x for x in camera_recipe.get("cameras", [])}
    for cid in ("hero_three_quarter", "front", "side_handle", "top", "handle_macro"):
        spec = by_id.get(cid)
        if not spec:
            continue
        cam_data = bpy.data.cameras.new("CAM_" + cid.upper())
        cam = bpy.data.objects.new("CAM_" + cid.upper(), cam_data)
        bpy.context.collection.objects.link(cam)
        if spec.get("projection") == "orthographic":
            cam_data.type = "ORTHO"
            cam_data.ortho_scale = float(spec.get("scale_mm", 160)) / 1000.0
        else:
            cam_data.type = "PERSP"
            cam_data.lens = float(spec.get("focal_length_mm", 70))
            cam_data.sensor_width = float(spec.get("sensor_width_mm", 36))
        if cid == "hero_three_quarter":
            cam.location = (0.20, -0.30, 0.17)
            target = (0.015, 0.0, 0.045)
        elif cid == "front":
            cam.location = (0.0, -0.34, 0.045)
            target = (0.0, 0.0, 0.045)
        elif cid == "side_handle":
            cam.location = (0.34, 0.0, 0.045)
            target = (0.025, 0.0, 0.045)
        elif cid == "top":
            cam.location = (0.0, 0.0, 0.35)
            target = (0.0, 0.0, 0.0)
        else:
            cam.location = (0.095, -0.17, 0.09)
            target = (0.060, 0.0, 0.047)
        look_at(cam, target)
        cameras[cid] = cam
    scene.camera = cameras.get("hero_three_quarter")
    return cameras


def configure_render(preset: dict[str, Any], device: str) -> None:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = device
    scene.cycles.samples = int(preset.get("samples", 32))
    scene.cycles.use_adaptive_sampling = bool(preset.get("adaptive_sampling", True))
    if hasattr(scene.cycles, "adaptive_threshold"):
        scene.cycles.adaptive_threshold = float(preset.get("noise_threshold", 0.03))
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.render.resolution_x = int(preset.get("resolution", [900, 900])[0])
    scene.render.resolution_y = int(preset.get("resolution", [900, 900])[1])
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.render.film_transparent = False


def inspect_mesh(obj: bpy.types.Object) -> dict[str, Any]:
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    non_manifold = sum(1 for e in bm.edges if not e.is_manifold)
    boundary = sum(1 for e in bm.edges if e.is_boundary)
    inverted = sum(1 for f in bm.faces if not f.normal.length)
    stats = {
        "vertices": len(bm.verts),
        "edges": len(bm.edges),
        "faces": len(bm.faces),
        "non_manifold_edges": non_manifold,
        "boundary_edges": boundary,
        "zero_normal_faces": inverted,
        "dimensions_m": [round(float(v), 6) for v in obj.dimensions],
        "bounds_m": [[round(float(c), 6) for c in v] for v in obj.bound_box],
    }
    bm.free()
    return stats


def build(args: argparse.Namespace) -> dict[str, Any]:
    geometry = load_json("geometry_recipe.json")
    registry = load_json("parameter_registry.json")
    pbr = load_json("pbr_shader_recipe.json")
    lighting = load_json("lighting_recipe.json")
    cameras_recipe = load_json("camera_recipe.json")
    render_recipe = load_json("render_recipe.json")

    clear_scene()
    segments = int(value_by_id(registry, "GEO_REVOLUTION_SEGMENTS", geometry["topology"]["radial_segments"]))
    handle_segments = int(value_by_id(registry, "GEO_HANDLE_PATH_SEGMENTS", geometry["topology"]["handle_path_segments"]))
    section_segments = int(value_by_id(registry, "GEO_HANDLE_SECTION_SEGMENTS", geometry["topology"]["handle_section_segments"]))
    voxel = float(value_by_id(registry, "GEO_VOXEL_REMESH_SIZE_MM", geometry["topology"]["voxel_remesh_mm"]))

    body = make_body_mesh(geometry["body_profile_mm"], segments)
    handle = dict(geometry["handle"])
    # Keep the centreline inside the published overall width anchor. The handle
    # is a generic art-direction shape, not a copied brand-specific handle.
    handle["section_major_mm"] = float(value_by_id(registry, "GEO_HANDLE_SECTION_MAJOR_MM", handle["section_major_mm"]))
    handle["section_minor_mm"] = float(value_by_id(registry, "GEO_HANDLE_SECTION_MINOR_MM", handle["section_minor_mm"]))
    handle_obj = make_handle_mesh(handle, handle_segments, section_segments)
    mug = fuse_body_and_handle(body, handle_obj, voxel)
    material = make_glaze_material(pbr)
    apply_material(mug, material)
    make_floor()
    cameras = setup_scene(lighting, cameras_recipe)

    scene = bpy.context.scene
    scene.render.filepath = str(OUT_RENDER / "hero.png")
    chosen = render_recipe["profiles"][args.preset]
    configure_render(chosen, args.device)
    OUT_MODEL.mkdir(parents=True, exist_ok=True)
    OUT_RENDER.mkdir(parents=True, exist_ok=True)
    stats = inspect_mesh(mug)

    report: dict[str, Any] = {
        "archetype_id": "mug_with_handle",
        "builder_version": "0.1.0",
        "blender_version": bpy.app.version_string,
        "preset": args.preset,
        "device": args.device,
        "blender_executed": True,
        "mesh_created": True,
        "blend_saved": False,
        "render_created": False,
        "render_inspected": False,
        "visual_qa_passed": False,
        "mesh_qa": stats,
        "checks": {
            "non_manifold_zero": stats["non_manifold_edges"] == 0,
            "boundary_zero": stats["boundary_edges"] == 0,
            "body_height_anchor_m": stats["dimensions_m"][2],
        },
        "notes": [
            "Builder executed inside Blender; render/visual QA flags remain false until images are inspected.",
            "The parameterized body profile includes art-direction dimensions; only published specimen dimensions are measurement anchors.",
            "The mug is empty by default; no coffee or garnish was created."
        ]
    }
    if not args.no_save:
        blend_path = OUT_MODEL / "mug_with_handle.blend"
        bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
        report["blend_saved"] = blend_path.exists()
        report["blend_path"] = str(blend_path)
    if args.render:
        rendered: list[str] = []
        for cid, cam in cameras.items():
            scene.camera = cam
            scene.render.filepath = str(OUT_RENDER / f"{cid}.png")
            bpy.ops.render.render(write_still=True)
            image_path = OUT_RENDER / f"{cid}.png"
            if image_path.exists():
                rendered.append(str(image_path))
        report["render_created"] = bool(rendered)
        report["render_files"] = rendered
        report["render_inspected"] = False
        report["visual_qa_passed"] = False
    REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return report


def main() -> int:
    args = parse_args()
    try:
        report = build(args)
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0
    except Exception as exc:
        failed = {
            "archetype_id": "mug_with_handle",
            "blender_executed": True,
            "build_failed": True,
            "error": str(exc),
            "traceback": traceback.format_exc(),
            "blend_saved": False,
            "render_created": False,
            "render_inspected": False,
            "visual_qa_passed": False,
        }
        REPORT_PATH.write_text(json.dumps(failed, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(failed, ensure_ascii=False, indent=2), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())