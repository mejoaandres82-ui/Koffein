"""Create a UV map with optional UV Toolkit integration in Blender.

The native Blender Smart UV Project path remains available when UV Toolkit is
not installed. UV Toolkit is used as an optional seam-aware unwrap + MaxRects
packing backend when its operators and scene properties are registered.
"""
from __future__ import annotations

from typing import Any


def _operator_exists(namespace: str, operator: str) -> bool:
    import bpy
    try:
        getattr(getattr(bpy.ops, namespace), operator).get_rna_type()
        return True
    except Exception:
        return False


def ensure_uv(
    obj: Any,
    *,
    margin: float = 0.005,
    force_reunwrap: bool = False,
    prefer_uv_toolkit: bool = True,
) -> dict[str, Any]:
    import bpy

    if obj is None or obj.type != "MESH":
        raise ValueError("ensure_uv requires an active mesh object")
    if not 0.0 <= margin <= 0.1:
        raise ValueError("margin must be between 0 and 0.1 UV units")

    mesh = obj.data
    existing = bool(mesh.uv_layers)
    if existing and not force_reunwrap:
        return {
            "status": "preserved_existing_uv",
            "uv_layer": mesh.uv_layers.active.name if mesh.uv_layers.active else mesh.uv_layers[0].name,
            "backend": "existing",
            "uv_layer_count": len(mesh.uv_layers),
        }

    previous_active = bpy.context.view_layer.objects.active
    previous_selected = list(bpy.context.selected_objects)
    previous_object = bpy.context.object
    previous_mode = previous_object.mode if previous_object else "OBJECT"
    try:
        if previous_object and previous_object.mode != "OBJECT":
            bpy.ops.object.mode_set(mode="OBJECT")
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        if not mesh.uv_layers:
            mesh.uv_layers.new(name="P2G_UV0")
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")

        scene = bpy.context.scene
        uv_toolkit_ready = (
            prefer_uv_toolkit
            and hasattr(scene, "uvtk")
            and _operator_exists("uvtk", "smart_unwrap")
            and _operator_exists("uvtk", "pack")
        )
        if uv_toolkit_ready:
            props = scene.uvtk
            props.unwrap_method = "ANGLE_BASED"
            props.fill_holes = False
            props.correct_aspect = True
            props.pack_margin = margin
            props.pack_rotate = True
            props.pack_rotate_step = 90
            props.pack_udim = False
            bpy.ops.uvtk.smart_unwrap()
            bpy.ops.uvtk.pack()
            backend = "uv_toolkit"
        else:
            bpy.ops.uv.smart_project(
                angle_limit=1.1519173063162575,
                island_margin=margin,
                area_weight=0.0,
                correct_aspect=True,
                scale_to_bounds=False,
            )
            backend = "blender_smart_project"

        bpy.ops.object.mode_set(mode="OBJECT")
        active = mesh.uv_layers.active
        if active is None:
            raise RuntimeError("UV operation completed without creating an active UV layer")
        uvs = [loop.uv[:] for loop in active.data]
        if not uvs:
            raise RuntimeError("UV map is empty")
        min_u = min(float(value[0]) for value in uvs)
        min_v = min(float(value[1]) for value in uvs)
        max_u = max(float(value[0]) for value in uvs)
        max_v = max(float(value[1]) for value in uvs)
        out_of_tile = any(
            value[0] < -1e-5 or value[0] > 1.00001 or value[1] < -1e-5 or value[1] > 1.00001
            for value in uvs
        )
        return {
            "status": "uv_created",
            "uv_layer": active.name,
            "uv_layer_count": len(mesh.uv_layers),
            "backend": backend,
            "loop_count": len(uvs),
            "bounds": [min_u, min_v, max_u, max_v],
            "outside_0_1_tile": out_of_tile,
            "margin_uv": margin,
        }
    finally:
        current = bpy.context.object
        if current and current.mode != "OBJECT":
            try:
                bpy.ops.object.mode_set(mode="OBJECT")
            except Exception:
                pass
        bpy.ops.object.select_all(action="DESELECT")
        for item in previous_selected:
            if item.name in bpy.data.objects:
                item.select_set(True)
        if previous_active and previous_active.name in bpy.data.objects:
            bpy.context.view_layer.objects.active = previous_active
        if previous_object and previous_object.name in bpy.data.objects and previous_mode == "EDIT":
            previous_object.select_set(True)
            bpy.context.view_layer.objects.active = previous_object
            bpy.ops.object.mode_set(mode="EDIT")
