"""Create reproducible Blender PBR ceramic materials for PHOTO2GEOMETRY.

Run with:
  blender -b --python photo2geometry/materials/material_lab.py -- \
    --preset preview_fast --device CPU

The script imports the existing mug_with_handle builder, constructs geometry
once, then swaps four materials (existing control + glossy/satin/matte) while
keeping mesh, lights, cameras, render settings and colour management fixed.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import bpy

PHOTO2GEOMETRY_ROOT = Path(__file__).resolve().parents[1]
MUG_ROOT = PHOTO2GEOMETRY_ROOT / "library" / "vessels" / "mug_with_handle"
PROFILE_PATH = PHOTO2GEOMETRY_ROOT / "materials" / "ceramic_finish_variants.v0.1.0.json"
OUTPUT_ROOT = MUG_ROOT / "renders" / "material_lab"
REPORT_PATH = MUG_ROOT / "material_lab_report.json"

sys.path.insert(0, str(MUG_ROOT))
sys.path.insert(0, str(PHOTO2GEOMETRY_ROOT))

import builder as mug_builder  # noqa: E402
from materials.material_profiles import load_variant_profile  # noqa: E402
from materials.blender_pbr import create_ceramic_material  # noqa: E402


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preset", choices=("preview_fast", "product_final", "hero_quality"), default="preview_fast")
    parser.add_argument("--device", choices=("CPU", "GPU"), default="CPU")
    parser.add_argument(
        "--variants",
        default="control_existing,glossy,satin,matte",
        help="Comma-separated IDs: control_existing,glossy,satin,matte",
    )
    parser.add_argument(
        "--views",
        default="hero_three_quarter,front,top,handle_macro",
        help="Comma-separated camera IDs already defined in camera_recipe.json",
    )
    parser.add_argument("--build-only", action="store_true", help="Build materials and .blend without rendering")
    parser.add_argument("--no-save-blend", action="store_true")
    parser.add_argument("--no-microtexture", action="store_true")
    parser.add_argument("--output-dir", default=str(OUTPUT_ROOT))
    return parser.parse_args(mug_builder.arg_after_double_dash())


def stable_hash(value: Any) -> str:
    encoded = json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def mesh_fingerprint(obj: bpy.types.Object) -> str:
    digest = hashlib.sha256()
    for vertex in obj.data.vertices:
        digest.update(json.dumps([round(float(v), 9) for v in vertex.co]).encode("ascii"))
    for polygon in obj.data.polygons:
        digest.update(json.dumps(list(polygon.vertices)).encode("ascii"))
    return digest.hexdigest()


def write_comparison_gallery(
    output_dir: Path,
    variants: list[dict[str, Any]],
    material_reports: dict[str, Any],
    render_files: list[str],
    view_ids: list[str],
) -> Path | None:
    """Create a dependency-free HTML gallery for side-by-side render review."""
    from html import escape
    from urllib.parse import quote

    available = {
        (Path(file_path).parent.name, Path(file_path).stem): Path(file_path)
        for file_path in render_files
    }
    sections: list[str] = []
    for view_id in view_ids:
        cards: list[str] = []
        for variant in variants:
            variant_id = variant["variant_id"]
            image_path = available.get((variant_id, view_id))
            if image_path is None or not image_path.is_file():
                continue
            relative = image_path.resolve().relative_to(output_dir.resolve())
            src = quote(relative.as_posix())
            report = material_reports[variant_id]
            params = report["parameters"]
            cards.append(
                '<article class="card">'
                f'<h2>{escape(str(variant.get("display_name", variant_id)))}</h2>'
                f'<p class="id">{escape(variant_id)}</p>'
                f'<img src="{src}" alt="{escape(variant_id)} {escape(view_id)}">'
                '<dl>'
                f'<dt>Base roughness</dt><dd>{params["base_roughness"]:.3f}</dd>'
                f'<dt>Coat weight</dt><dd>{params["coat_weight"]:.3f}</dd>'
                f'<dt>Coat roughness</dt><dd>{params["coat_roughness"]:.3f}</dd>'
                f'<dt>IOR</dt><dd>{params["ior"]:.3f}</dd>'
                '</dl>'
                '</article>'
            )
        if cards:
            sections.append(
                f'<section><h1>{escape(view_id.replace("_", " ").title())}</h1>'
                f'<div class="grid">{"".join(cards)}</div></section>'
            )

    if not sections:
        return None

    page = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PHOTO2GEOMETRY — Ceramic Finish Comparison</title>
<style>
:root{color-scheme:dark;--bg:#0b1220;--panel:#151f30;--text:#f3f4f6;--muted:#a5b0c2;--line:#334155}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 Inter,Arial,sans-serif}
header{padding:28px 4vw;border-bottom:1px solid var(--line);background:#111c2d}
header h1{margin:0 0 6px;font-size:24px;letter-spacing:.04em}
header p{margin:0;color:var(--muted)}main{padding:24px 4vw 48px}
section{margin:0 0 34px}section>h1{font-size:17px;text-transform:uppercase;letter-spacing:.12em;color:#cbd5e1}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:16px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;overflow:hidden;padding:14px}
.card h2{font-size:16px;margin:0}.id{font:12px ui-monospace,monospace;color:var(--muted);margin:2px 0 10px}
img{display:block;width:100%;height:auto;aspect-ratio:1/1;object-fit:contain;background:#202a39;border-radius:6px}
dl{display:grid;grid-template-columns:1fr auto;gap:3px 12px;margin:12px 0 0;font-size:12px}
dt{color:var(--muted)}dd{margin:0;font-variant-numeric:tabular-nums}
footer{color:var(--muted);border-top:1px solid var(--line);padding:20px 4vw;font-size:12px}
</style>
</head>
<body>
<header>
<h1>PHOTO2GEOMETRY / MATERIAL LAB</h1>
<p>Same mug mesh · same camera and softbox rig · same exposure and Cycles settings</p>
</header>
<main>
__SECTIONS__
</main>
<footer>Look-development comparison only. The glossy profile is based on a draft library recipe; satin and matte are art-direction experiments. Human review and physical reference calibration are required before promotion.</footer>
</body>
</html>
"""
    html_path = output_dir / "index.html"
    html_path.write_text(page.replace("__SECTIONS__", "\n".join(sections)), encoding="utf-8")
    return html_path


def scene_rig_snapshot(cameras: dict[str, bpy.types.Object]) -> dict[str, Any]:
    lights = []
    for obj in sorted((x for x in bpy.context.scene.objects if x.type == "LIGHT"), key=lambda x: x.name):
        data = obj.data
        lights.append({
            "name": obj.name,
            "type": data.type,
            "shape": getattr(data, "shape", None),
            "energy": round(float(getattr(data, "energy", 0.0)), 8),
            "size": round(float(getattr(data, "size", 0.0)), 8),
            "size_y": round(float(getattr(data, "size_y", 0.0)), 8),
            "color": [round(float(c), 8) for c in data.color],
            "location": [round(float(v), 8) for v in obj.location],
            "rotation": [round(float(v), 8) for v in obj.rotation_euler],
        })
    camera_values = {}
    for camera_id, obj in sorted(cameras.items()):
        camera_values[camera_id] = {
            "location": [round(float(v), 8) for v in obj.location],
            "rotation": [round(float(v), 8) for v in obj.rotation_euler],
            "type": obj.data.type,
            "lens_mm": round(float(obj.data.lens), 6) if obj.data.type == "PERSP" else None,
            "ortho_scale_m": round(float(obj.data.ortho_scale), 8) if obj.data.type == "ORTHO" else None,
            "sensor_width_mm": round(float(obj.data.sensor_width), 6),
        }
    scene = bpy.context.scene
    return {
        "lights": lights,
        "cameras": camera_values,
        "world_color": [round(float(c), 8) for c in scene.world.color],
        "render": {
            "engine": scene.render.engine,
            "cycles_device": scene.cycles.device,
            "samples": scene.cycles.samples,
            "adaptive_sampling": scene.cycles.use_adaptive_sampling,
            "adaptive_threshold": round(float(scene.cycles.adaptive_threshold), 8)
            if hasattr(scene.cycles, "adaptive_threshold") else None,
            "resolution": [scene.render.resolution_x, scene.render.resolution_y],
            "resolution_percentage": scene.render.resolution_percentage,
            "view_transform": scene.view_settings.view_transform,
            "look": scene.view_settings.look,
            "exposure": scene.view_settings.exposure,
            "gamma": scene.view_settings.gamma,
            "denoising": scene.cycles.use_denoising,
        },
    }


def resolve_variants(
    variant_profile: dict[str, Any],
    current_pbr_recipe: dict[str, Any],
    selected_ids: list[str],
) -> list[dict[str, Any]]:
    """Resolve the existing control from its canonical recipe, not a copy."""
    requested = set(selected_ids)
    available = {item["variant_id"]: item for item in variant_profile["variants"]}
    missing = requested - set(available)
    if missing:
        raise ValueError(f"Unknown material variant IDs: {sorted(missing)}")

    resolved: list[dict[str, Any]] = []
    for variant_id in selected_ids:
        item = dict(available[variant_id])
        if item.get("inherit_current_pbr_recipe"):
            materials = current_pbr_recipe.get("materials", [])
            source = next(
                (m for m in materials if m.get("material_id") == item.get("material_id")),
                None,
            )
            if source is None:
                raise ValueError(
                    f"Control material {item.get('material_id')!r} was not found "
                    "in the current pbr_shader_recipe.json"
                )
            item.update({
                "base_color_srgb": source.get("base_color_srgb", variant_profile["base_color_srgb"]),
                "base_roughness": float(source.get("roughness", 0.22)),
                "metallic": float(source.get("metallic", 0.0)),
                "ior": float(source.get("ior", 1.5)),
                "transmission": float(source.get("transmission", 0.0)),
                "coat_weight": float(source.get("coat_weight", 0.0)),
                "coat_roughness": float(source.get("coat_roughness", 0.03)),
                "coat_ior": float(source.get("coat_ior", 1.5)),
                "source_type": "existing_recipe",
                "source_recipe": "pbr_shader_recipe.json",
            })
        else:
            item["base_color_srgb"] = variant_profile["base_color_srgb"]
        resolved.append(item)
    return resolved


def build_mug_geometry(geometry: dict[str, Any], registry: dict[str, Any]) -> bpy.types.Object:
    segments = int(mug_builder.value_by_id(
        registry, "GEO_REVOLUTION_SEGMENTS", geometry["topology"]["radial_segments"]
    ))
    handle_segments = int(mug_builder.value_by_id(
        registry, "GEO_HANDLE_PATH_SEGMENTS", geometry["topology"]["handle_path_segments"]
    ))
    section_segments = int(mug_builder.value_by_id(
        registry, "GEO_HANDLE_SECTION_SEGMENTS", geometry["topology"]["handle_section_segments"]
    ))
    voxel = float(mug_builder.value_by_id(
        registry, "GEO_VOXEL_REMESH_SIZE_MM", geometry["topology"]["voxel_remesh_mm"]
    ))

    body = mug_builder.make_body_mesh(geometry["body_profile_mm"], segments)
    handle = dict(geometry["handle"])
    handle["section_major_mm"] = float(mug_builder.value_by_id(
        registry, "GEO_HANDLE_SECTION_MAJOR_MM", handle["section_major_mm"]
    ))
    handle["section_minor_mm"] = float(mug_builder.value_by_id(
        registry, "GEO_HANDLE_SECTION_MINOR_MM", handle["section_minor_mm"]
    ))
    handle_object = mug_builder.make_handle_mesh(handle, handle_segments, section_segments)
    mug = mug_builder.fuse_body_and_handle(body, handle_object, voxel)
    mug.name = "MUG_MATERIAL_LAB_SHARED_GEOMETRY"
    mug["photo2geometry_material_lab"] = True
    return mug


def configure_material_lab_rig() -> dict[str, Any]:
    """Calibrate a neutral studio evaluation rig to avoid clipped white-on-white renders.

    The existing archetype lighting recipe is preserved and used as a source,
    then scaled only in this material-lab scene. These values remain a lookdev
    starting point and must be checked against the generated render.
    """
    scene = bpy.context.scene

    # The previous light recipe produced clipped highlights and a clipped
    # floor/background with white porcelain. Reduce total energy while keeping
    # relative key/fill/rim ratios intact for the material comparison.
    energy_scale = 0.08
    for obj in scene.objects:
        if obj.type == "LIGHT" and obj.data.type == "AREA":
            obj.data.energy = float(obj.data.energy) * energy_scale

    # Neutral dark warm-grey world and a matte darker ground establish a
    # readable silhouette around a white ceramic object.
    if scene.world is None:
        scene.world = bpy.data.worlds.new("P2G_MATERIAL_LAB_WORLD")
    scene.world.use_nodes = True
    background = scene.world.node_tree.nodes.get("Background")
    if background is not None:
        background.inputs["Color"].default_value = (0.16, 0.16, 0.17, 1.0)
        background.inputs["Strength"].default_value = 0.12

    floor = bpy.data.objects.get("STUDIO_GROUND")
    if floor is not None and floor.type == "MESH" and floor.data.materials:
        floor_material = floor.data.materials[0]
        floor_material.use_nodes = True
        floor_bsdf = next(
            (node for node in floor_material.node_tree.nodes if node.type == "BSDF_PRINCIPLED"),
            None,
        )
        if floor_bsdf is not None:
            floor_bsdf.inputs["Base Color"].default_value = (0.075, 0.082, 0.09, 1.0)
            floor_bsdf.inputs["Roughness"].default_value = 0.82

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0

    return {
        "energy_scale_applied_to_area_lights": energy_scale,
        "world_color_linear": [0.16, 0.16, 0.17],
        "world_strength": 0.12,
        "floor_base_color_linear": [0.075, 0.082, 0.09],
        "floor_roughness": 0.82,
        "view_transform": scene.view_settings.view_transform,
        "look": scene.view_settings.look,
        "exposure": scene.view_settings.exposure,
        "gamma": scene.view_settings.gamma,
        "note": "Neutral comparison rig tuned to avoid white-on-white clipping; calibrate against physical reference photography."
    }


def build(args: argparse.Namespace) -> dict[str, Any]:
    profile = load_variant_profile(PROFILE_PATH)
    geometry = mug_builder.load_json("geometry_recipe.json")
    registry = mug_builder.load_json("parameter_registry.json")
    pbr_recipe = mug_builder.load_json("pbr_shader_recipe.json")
    lighting = mug_builder.load_json("lighting_recipe.json")
    camera_recipe = mug_builder.load_json("camera_recipe.json")
    render_recipe = mug_builder.load_json("render_recipe.json")

    selected_ids = [x.strip() for x in args.variants.split(",") if x.strip()]
    selected_views = [x.strip() for x in args.views.split(",") if x.strip()]
    variants = resolve_variants(profile, pbr_recipe, selected_ids)

    mug_builder.clear_scene()
    mug = build_mug_geometry(geometry, registry)
    mug_builder.make_floor()
    cameras = mug_builder.setup_scene(lighting, camera_recipe)
    rig_calibration = configure_material_lab_rig()
    unknown_views = set(selected_views) - set(cameras)
    if unknown_views:
        raise ValueError(f"Unknown or unavailable camera IDs: {sorted(unknown_views)}")

    # Every finish shares this one mesh and this one scene/rigger.
    geometry_sha256 = mesh_fingerprint(mug)
    microtexture = dict(profile.get("microtexture", {}))
    if args.no_microtexture:
        microtexture["enabled"] = False

    materials: dict[str, bpy.types.Material] = {}
    material_reports: dict[str, Any] = {}
    for variant in variants:
        material, material_report = create_ceramic_material(
            variant=variant,
            microtexture=microtexture,
            material_name=f"MAT_MUG_{variant['variant_id'].upper()}",
            target_object=mug,
        )
        materials[variant["variant_id"]] = material
        material_reports[variant["variant_id"]] = material_report

    # Use exactly the existing recipe as the saved file's initial state.
    control_id = "control_existing" if "control_existing" in materials else selected_ids[0]
    mug_builder.apply_material(mug, materials[control_id])
    scene = bpy.context.scene
    chosen_render = render_recipe["profiles"][args.preset]
    mug_builder.configure_render(chosen_render, args.device)

    output_dir = Path(args.output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    (MUG_ROOT / "model").mkdir(parents=True, exist_ok=True)

    rig_snapshot = scene_rig_snapshot(cameras)
    rig_sha256 = stable_hash(rig_snapshot)
    mesh_stats = mug_builder.inspect_mesh(mug)

    blend_path = MUG_ROOT / "model" / "mug_material_finish_lab.blend"
    if not args.no_save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    render_files: list[str] = []
    render_errors: list[dict[str, str]] = []
    if not args.build_only:
        for variant in variants:
            variant_id = variant["variant_id"]
            mug_builder.apply_material(mug, materials[variant_id])
            variant_dir = output_dir / variant_id
            variant_dir.mkdir(parents=True, exist_ok=True)

            for view_id in selected_views:
                try:
                    scene.camera = cameras[view_id]
                    scene.render.filepath = str(variant_dir / f"{view_id}.png")
                    bpy.ops.render.render(write_still=True)
                    output_path = variant_dir / f"{view_id}.png"
                    if output_path.is_file():
                        render_files.append(str(output_path))
                    else:
                        render_errors.append({
                            "variant": variant_id,
                            "view": view_id,
                            "error": "Blender render returned without creating the expected PNG.",
                        })
                except Exception as exc:
                    render_errors.append({
                        "variant": variant_id,
                        "view": view_id,
                        "error": str(exc),
                    })

    # Restore the control material before saving the reusable comparison scene.
    mug_builder.apply_material(mug, materials[control_id])
    scene.camera = cameras[selected_views[0]] if selected_views else scene.camera
    if not args.no_save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    expected_render_count = 0 if args.build_only else len(variants) * len(selected_views)
    render_complete = (
        not args.build_only
        and expected_render_count > 0
        and len(render_files) == expected_render_count
        and not render_errors
    )
    gallery_path = write_comparison_gallery(
        output_dir,
        variants,
        material_reports,
        render_files,
        selected_views,
    ) if render_files else None

    report = {
        "report_schema_version": "0.1.0",
        "module": "photo2geometry_ceramic_material_lab",
        "module_version": "0.1.0",
        "status": "materials_built_render_pending" if args.build_only else (
            "rendered_pending_visual_review" if render_complete else "partial_or_failed_render"
        ),
        "created_at": datetime.now(timezone.utc).isoformat(),
        "blender_version": bpy.app.version_string,
        "archetype_id": "mug_with_handle",
        "preset": args.preset,
        "device": args.device,
        "comparison_contract": {
            "one_geometry_instance": True,
            "geometry_sha256": geometry_sha256,
            "one_lighting_and_camera_rig": True,
            "rig_sha256": rig_sha256,
            "shared_camera_ids": selected_views,
            "shared_microtexture": bool(microtexture.get("enabled", False)),
            "shared_render_settings": True,
            "lighting_calibration": rig_calibration,
            "existing_recipe_preserved_as_control": True,
            "automatic_material_promotion": False,
        },
        "mesh_qa": mesh_stats,
        "materials": material_reports,
        "render": {
            "expected_images": expected_render_count,
            "created_images": len(render_files),
            "files": render_files,
            "comparison_gallery_html": str(gallery_path) if gallery_path else None,
            "errors": render_errors,
            "render_created": render_complete,
            "render_inspected": False,
            "visual_qa_passed": False,
        },
        "blend": {
            "saved": bool(not args.no_save_blend and blend_path.is_file()),
            "path": str(blend_path) if not args.no_save_blend else None,
        },
        "limitations": [
            "The comparison uses the generic mug_with_handle archetype and its current art-direction geometry, not a scanned Koffein specimen.",
            "The glossy profile is adapted from an upstream Matter Library recipe marked draft.",
            "Satin and matte values are controlled look-development experiments, not measured universal ceramic constants.",
            "No real-world material calibration is claimed.",
            "The script does not decide which finish is physically correct; human visual review is required.",
        ],
    }
    REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return report


def main() -> int:
    args = parse_args()
    try:
        report = build(args)
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0 if report["status"] != "partial_or_failed_render" else 2
    except Exception as exc:
        failure = {
            "module": "photo2geometry_ceramic_material_lab",
            "status": "failed",
            "blender_version": bpy.app.version_string,
            "error": str(exc),
        }
        REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
        REPORT_PATH.write_text(json.dumps(failure, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(failure, ensure_ascii=False, indent=2), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
