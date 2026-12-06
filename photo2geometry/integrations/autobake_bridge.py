"""Invoke the optional Auto Bake Blender extension in synchronous mode."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any


class AutoBakeBridgeError(RuntimeError):
    """Auto Bake add-on is missing, misconfigured or produced no output."""


def run_autobake(
    obj: Any,
    output_dir: str | Path,
    *,
    resolution: int = 4096,
    maps: tuple[str, ...] = ("basecolor", "normal", "roughness", "metallic", "ao", "height"),
    samples: int = 32,
) -> dict[str, Any]:
    """Bake PBR maps for one object through Sketch494/Auto-Bake.

    Auto Bake is optional and is not imported or vendored by PHOTO2GEOMETRY.
    The object must already have a valid UV map and Principled BSDF material.
    """
    import bpy

    if obj is None or obj.type != "MESH":
        raise AutoBakeBridgeError("Auto Bake requires a mesh object")
    if not obj.data.uv_layers:
        raise AutoBakeBridgeError("Create and inspect UVs before starting texture baking")
    if not hasattr(bpy.context.scene, "auto_bake") or not hasattr(bpy.ops, "autobake"):
        raise AutoBakeBridgeError(
            "Auto Bake extension is not installed/enabled. Install Sketch494/Auto-Bake v1.0.0 in Blender 5.2+."
        )
    allowed = {"basecolor", "normal", "roughness", "metallic", "ao", "height"}
    selected = set(maps)
    unknown = selected - allowed
    if unknown or not selected:
        raise AutoBakeBridgeError(f"Unsupported or empty map selection: {sorted(unknown)}")
    if resolution not in {512, 1024, 2048, 4096, 8192}:
        raise AutoBakeBridgeError("resolution must be one of 512, 1024, 2048, 4096 or 8192")

    target_dir = Path(output_dir).resolve()
    target_dir.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    settings = scene.auto_bake
    export_name = "p2g_" + obj.name.replace(" ", "_")
    configured_fields = (
        "bake_scope", "export_folder", "file_name", "resolution", "image_format",
        "color_depth", "overwrite_mode", "use_subfolders", "uv_create_missing",
        "uv_preserve_density", "uv_island_margin", "samples", "bake_margin",
        "device", "use_denoising", "material_action", "ao_multiply", "export_textures",
        "export_blend", "export_fbx", "export_obj", "export_gltf", "make_zip",
        "open_folder_after", "use_basecolor", "use_normal", "use_roughness",
        "use_metallic", "use_ao", "use_height",
    )
    previous_settings = {field: getattr(settings, field) for field in configured_fields}

    settings.bake_scope = "SELECTED"
    settings.export_folder = target_dir.as_posix() + "/"
    settings.file_name = export_name
    settings.resolution = str(resolution)
    settings.image_format = "PNG"
    settings.color_depth = "16"
    settings.overwrite_mode = "OVERWRITE"
    settings.use_subfolders = False
    settings.uv_create_missing = False
    settings.uv_preserve_density = True
    settings.uv_island_margin = 0.015
    settings.samples = int(samples)
    settings.bake_margin = 16
    settings.device = "AUTO"
    settings.use_denoising = True
    settings.material_action = "NONE"
    settings.ao_multiply = False
    settings.export_textures = True
    settings.export_blend = False
    settings.export_fbx = False
    settings.export_obj = False
    settings.export_gltf = False
    settings.make_zip = False
    settings.open_folder_after = False

    mapping = {
        "basecolor": "use_basecolor",
        "normal": "use_normal",
        "roughness": "use_roughness",
        "metallic": "use_metallic",
        "ao": "use_ao",
        "height": "use_height",
    }
    for map_id, property_name in mapping.items():
        setattr(settings, property_name, map_id in selected)

    previous_active = bpy.context.view_layer.objects.active
    previous_selected = list(bpy.context.selected_objects)
    try:
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        result = bpy.ops.autobake.bake(sync=True)
        if "FINISHED" not in result:
            runtime = bpy.context.window_manager.auto_bake_runtime
            raise AutoBakeBridgeError(
                f"Auto Bake did not finish: {runtime.last_result} {runtime.last_message}"
            )
    finally:
        for field, value in previous_settings.items():
            setattr(settings, field, value)
        bpy.ops.object.select_all(action="DESELECT")
        for item in previous_selected:
            if item.name in bpy.data.objects:
                item.select_set(True)
        if previous_active and previous_active.name in bpy.data.objects:
            bpy.context.view_layer.objects.active = previous_active

    suffixes = {
        "basecolor": "BaseColor",
        "normal": "Normal",
        "roughness": "Roughness",
        "metallic": "Metallic",
        "ao": "AO",
        "height": "Height",
    }
    maps_out = {}
    for map_id in selected:
        expected = target_dir / f"{export_name}_{suffixes[map_id]}.png"
        if expected.is_file():
            maps_out[map_id] = {
                "path": expected.as_posix(),
                "size_bytes": expected.stat().st_size,
                "color_space": "sRGB" if map_id == "basecolor" else "Non-Color",
            }

    missing = selected - set(maps_out)
    if missing:
        raise AutoBakeBridgeError(
            "Auto Bake completed but expected map files are missing: " + ", ".join(sorted(missing))
        )
    report = {
        "schema_version": "0.1.0",
        "engine": "Sketch494/Auto-Bake",
        "engine_version": "1.0.0",
        "object": obj.name,
        "resolution": resolution,
        "maps": maps_out,
        "status": "maps_baked_pending_visual_review",
        "notes": [
            "Auto Bake writes raw material passes and atlases; the bake is not proof that the UV layout has suitable physical texel density.",
            "Material replacement is disabled; original Principled materials are preserved.",
            "AO is an optional sampled pass and can be more expensive than channel captures.",
            "Auto Bake scene settings are restored after the job.",
        ],
    }
    report_path = target_dir / "photo2geometry_autobake_report.json"
    report_path.write_text(
        json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    report["report_path"] = report_path.as_posix()
    return report
