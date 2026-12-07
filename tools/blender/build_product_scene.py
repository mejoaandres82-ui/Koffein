#!/usr/bin/env python3
"""Koffein JSON -> Blender scene builder.

Portable validation:
  python tools/blender/build_product_scene.py --spec catalog/3d-scenes/espresso_doble.scene.json --mode validate

Blender preview:
  blender -b --python tools/blender/build_product_scene.py -- --spec catalog/3d-scenes/espresso_doble.scene.json --mode preview --output-root . --render-lookbook

Blender final:
  blender -b --python tools/blender/build_product_scene.py -- --spec catalog/3d-scenes/espresso_doble.scene.json --mode final --output-root . --render-lookbook

Preview geometry is a wireframe placeholder, never a representation of Koffein's real serving.
Final mode requires approved reference photos, a measured vessel profile, fill information,
and a confirmed vessel material.
"""
from __future__ import annotations

import argparse
from array import array
import json
import math
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

try:
    import bpy  # type: ignore
    from mathutils import Vector  # type: ignore
except ImportError:
    bpy = None
    Vector = None

BUILDER_VERSION = "1.2.0"
SCENE_SYSTEM_PATH = "catalog/3d-scenes/koffein_3d_scene_system_v1.json"


def blender_arguments(argv: Sequence[str]) -> List[str]:
    if "--" in argv:
        return list(argv[argv.index("--") + 1:])
    return list(argv)


def parse_args(argv: Sequence[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--spec", required=True, help="Product scene JSON path")
    parser.add_argument("--mode", choices=("validate", "validate-concept", "validate-final", "validate-demo", "preview", "concept", "demo", "final"), default="validate")
    parser.add_argument("--output-root", default=".", help="Repository root for generated artifacts")
    parser.add_argument("--render-lookbook", action="store_true", help="Render hero, QA views and 3-zone lookbook")
    parser.add_argument("--no-save-blend", action="store_true")
    parser.add_argument("--no-export-glb", action="store_true")
    return parser.parse_args(blender_arguments(argv))


def load_json(path: Path) -> Dict[str, Any]:
    if not path.is_file():
        raise FileNotFoundError("JSON file not found: {}".format(path))
    with path.open("r", encoding="utf-8") as stream:
        data = json.load(stream)
    if not isinstance(data, dict):
        raise ValueError("JSON root must be an object")
    return data


def validate_spec(spec: Dict[str, Any], mode: str = "validate", root: Optional[Path] = None) -> List[str]:
    errors: List[str] = []
    required = (
        "schema_version", "asset_id", "product_id", "product",
        "reference_contract", "geometry", "materials", "scene",
        "image_deliverables", "quality_assurance"
    )
    for key in required:
        if key not in spec:
            errors.append("Missing required top-level key: {}".format(key))
    if errors:
        return errors

    if not isinstance(spec.get("product_id"), str) or not spec["product_id"].strip():
        errors.append("product_id must be a non-empty string")
    if spec.get("product", {}).get("id") != spec.get("product_id"):
        errors.append("product.id must equal product_id")

    parts = spec.get("geometry", {}).get("parts", {})
    vessel = parts.get("vessel", {})
    profile = vessel.get("profile_curve")
    if profile is not None:
        if not isinstance(profile, list) or len(profile) < 5:
            errors.append("vessel.profile_curve must contain at least five [radius_mm, z_mm] points")
        else:
            for index, point in enumerate(profile):
                valid = (
                    isinstance(point, (list, tuple)) and len(point) == 2
                    and all(isinstance(value, (int, float)) and not isinstance(value, bool) for value in point)
                    and point[0] >= 0 and point[1] >= 0
                )
                if not valid:
                    errors.append("Invalid vessel profile point {}: expected [radius_mm, z_mm] >= 0".format(index))
                    break

    liquid = parts.get("espresso_liquid", {})
    fill = liquid.get("fill_height_ratio")
    if fill is not None and (not isinstance(fill, (int, float)) or not 0.0 < float(fill) < 1.0):
        errors.append("espresso_liquid.fill_height_ratio must be between 0 and 1")
    if fill is not None and liquid.get("interior_floor_z_mm") is None:
        errors.append("espresso_liquid.interior_floor_z_mm is required when fill_height_ratio is set")

    deliverables = spec.get("image_deliverables", {})
    hero = deliverables.get("editorial_hero", {})
    lookbook = deliverables.get("three_zone_lookbook", {})
    if not hero.get("file"):
        errors.append("image_deliverables.editorial_hero.file is required")
    if lookbook.get("exact_zone_count") != 3:
        errors.append("three_zone_lookbook.exact_zone_count must equal 3")

    if mode == "concept":
        archetype_id = spec.get("product_archetype")
        if archetype_id != "espresso_beverage":
            errors.append("Concept mode blocked: only the espresso_beverage builder is implemented.")
        if vessel.get("geometry_type") != "parametric_reference_profile":
            errors.append("Concept mode requires an explicit parametric_reference_profile; no generic proxy is allowed.")
        if vessel.get("status") != "provisional_design_profile_not_actual_koffein_vessel":
            errors.append("Concept mode requires an explicit non-identity design-profile status.")
        dimensions = vessel.get("dimensions_mm") or {}
        for key in ("height_mm", "max_diameter_mm", "inner_diameter_mm", "wall_thickness_mm", "base_diameter_mm"):
            value = dimensions.get(key)
            if not isinstance(value, (int, float)) or isinstance(value, bool) or value <= 0:
                errors.append("Concept mode requires positive provisional vessel dimension {}".format(key))
        if not profile:
            errors.append("Concept mode requires a closed parametric vessel profile.")
        if fill is None or liquid.get("interior_floor_z_mm") is None:
            errors.append("Concept mode requires an explicit look-development fill profile.")
        vessel_material = spec.get("materials", {}).get("vessel", {})
        if vessel_material.get("material_type") != "ceramic":
            errors.append("Concept mode requires the selected opaque ceramic design material.")
        if not vessel_material.get("base_color_srgb") or vessel_material.get("roughness") is None:
            errors.append("Concept mode requires a base color and roughness for ceramic look-development.")
        if spec.get("reference_contract", {}).get("reference_images"):
            errors.append("Concept mode must not attach external photographs as Koffein product identity.")

    if mode == "demo":
        archetype_id = spec.get("product_archetype")
        supported_demo_archetypes = {
            "espresso_beverage", "espresso_milk_beverage", "cold_beverage",
            "tea_infusion", "matcha_beverage", "cacao_beverage",
            "food_side", "coffee_bag"
        }
        if spec.get("demo_only") is not True or spec.get("simulation_only") is not True:
            errors.append("Demo mode requires demo_only=true and simulation_only=true.")
        if archetype_id not in supported_demo_archetypes:
            errors.append("Demo mode does not support product_archetype={!r}.".format(archetype_id))
        if spec.get("web_export", {}).get("public_viewer_registration") is not False:
            errors.append("Demo assets must not be registered in the public viewer.")
        if spec.get("reference_contract", {}).get("reference_images"):
            errors.append("Demo mode must not attach photographs as product identity.")
        packaging = vessel.get("geometry_type") == "soft_pouch_blockout"
        if not packaging and (not profile or len(profile) < 5):
            errors.append("Demo vessel archetype requires an individual synthetic profile_curve.")
        if packaging and archetype_id != "coffee_bag":
            errors.append("Soft-pouch geometry is only valid for coffee_bag demo scenes.")
        dimensions = vessel.get("dimensions_mm") or {}
        expected_dimensions = ("height_mm", "width_mm", "depth_mm") if packaging else ("height_mm", "max_diameter_mm")
        for key in expected_dimensions:
            value = dimensions.get(key)
            if not isinstance(value, (int, float)) or isinstance(value, bool) or value <= 0:
                errors.append("Demo scene requires positive synthetic dimension {}.".format(key))
        evidence = spec.get("materials", {}).get("vessel", {}).get("evidence_status", "")
        if not isinstance(evidence, str) or not evidence.startswith("synthetic_demo"):
            errors.append("Demo material must carry synthetic_demo evidence status.")
        if spec.get("quality_assurance", {}).get("simulation_only") is not True:
            errors.append("Demo QA report must keep simulation_only=true.")
        components = parts.get("demo_components", {})
        for key in ("top_style", "garnish_style", "accent_color", "secondary_color"):
            if not isinstance(components.get(key), str) or not components[key].strip():
                errors.append("Demo product-specific lookdev requires demo_components.{}.".format(key))
        supported_top_styles = {
            "crema", "thin_crema", "latte_rosetta", "latte_heart", "latte_leaf",
            "cocoa_dust", "gelato_scoop", "citrus_wheel", "sparkling_bubbles",
            "silk_foam", "botanical_petals", "jasmine_petals", "bergamot_twist",
            "mint_leaves", "spice_blossom", "matcha_whisk", "ice_window",
            "cardamom_pods", "packaging_label"
        }
        if components.get("top_style") not in supported_top_styles:
            errors.append("Unsupported DEMO top_style={!r}.".format(components.get("top_style")))
        for key in ("accent_color", "secondary_color", "foam_color", "label_color"):
            color = components.get(key)
            if color is not None and (not isinstance(color, str) or len(color) != 7 or not color.startswith("#")):
                errors.append("Demo art-direction color {} must be a #RRGGBB value.".format(key))
        for key in ("ice_count", "bubble_count"):
            value = components.get(key, 0)
            if not isinstance(value, (int, float)) or isinstance(value, bool) or value < 0:
                errors.append("Demo component {} must be non-negative.".format(key))
        if spec.get("quality_assurance", {}).get("individual_hero_render_required") is not True:
            errors.append("Demo scene must require an individual editorial hero render.")

    if mode == "final":
        archetype_id = spec.get("product_archetype")
        if archetype_id != "espresso_beverage":
            errors.append("Final mode blocked: no Blender builder adapter is implemented for product_archetype={!r}; only espresso_beverage is supported by this first builder".format(archetype_id))
        if not profile:
            errors.append("Final mode blocked: vessel profile_curve is unresolved")
        if not vessel.get("dimensions_mm"):
            errors.append("Final mode blocked: vessel dimensions_mm are unresolved")
        if fill is None or liquid.get("interior_floor_z_mm") is None:
            errors.append("Final mode blocked: confirmed liquid fill and interior_floor_z_mm are required")
        refs = spec.get("reference_contract", {}).get("reference_images", [])
        approved = [ref for ref in refs if isinstance(ref, dict) and ref.get("approval_status") == "approved" and ref.get("path")]
        if not approved:
            errors.append("Final mode blocked: at least one approved reference image is required")
        elif root:
            missing = [str(root / ref["path"]) for ref in approved if not (root / ref["path"]).is_file()]
            if missing:
                errors.append("Approved reference image file(s) not found: {}".format(", ".join(missing)))

        vessel_material = spec.get("materials", {}).get("vessel", {})
        if vessel_material.get("material_type") not in ("ceramic", "glass", "metal", "other_confirmed"):
            errors.append("Final mode blocked: materials.vessel.material_type must be confirmed")
        if not vessel_material.get("base_color_srgb") or vessel_material.get("roughness") is None:
            errors.append("Final mode blocked: vessel base_color_srgb and roughness are required")
        if vessel_material.get("material_type") == "glass":
            if vessel_material.get("transmission") is None or vessel_material.get("ior") is None:
                errors.append("Final mode blocked: confirmed glass transmission and IOR are required")
        crema = parts.get("crema", {})
        if crema.get("visibility") == "confirmed_visible_in_approved_photos" and crema.get("thickness_mm") is None:
            errors.append("Final mode blocked: confirmed crema requires thickness_mm or an explicit surface-layer method")

    return errors


def require_blender() -> None:
    if bpy is None:
        raise RuntimeError("Blender API unavailable. Run with blender -b --python tools/blender/build_product_scene.py -- ...")


def hex_to_linear_rgba(value: str, alpha: float = 1.0) -> Tuple[float, float, float, float]:
    raw = value.strip().lstrip("#")
    if len(raw) != 6:
        raise ValueError("Expected six-digit RGB hex, got {!r}".format(value))
    rgb = [int(raw[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    return linear[0], linear[1], linear[2], alpha


def assign_socket(node: Any, names: Sequence[str], value: Any) -> None:
    for name in names:
        socket = node.inputs.get(name)
        if socket is not None:
            socket.default_value = value
            return


def make_material(name: str, params: Dict[str, Any], fallback: str) -> Any:
    """Create a Principled PBR material with procedural microtexture for Blender renders."""
    material = bpy.data.materials.new(name=name)
    color = hex_to_linear_rgba(params.get("base_color_srgb") or fallback)
    material.diffuse_color = color
    material.use_nodes = True
    principled = material.node_tree.nodes.get("Principled BSDF")
    if principled is None:
        principled = material.node_tree.nodes.new("ShaderNodeBsdfPrincipled")

    assign_socket(principled, ("Base Color",), color)
    assign_socket(principled, ("Metallic",), float(params.get("metallic", 0.0)))
    assign_socket(principled, ("Roughness",), float(params.get("roughness", 0.35)))
    if params.get("ior") is not None:
        assign_socket(principled, ("IOR",), float(params["ior"]))
    if params.get("transmission") is not None:
        assign_socket(principled, ("Transmission Weight", "Transmission"), float(params["transmission"]))
    coat_weight = params.get("coat_weight", params.get("coat"))
    if coat_weight is not None:
        assign_socket(principled, ("Coat Weight", "Clearcoat"), float(coat_weight))
    if params.get("coat_roughness") is not None:
        assign_socket(principled, ("Coat Roughness", "Clearcoat Roughness"), float(params["coat_roughness"]))
    if params.get("subsurface") is not None:
        assign_socket(principled, ("Subsurface Weight", "Subsurface"), float(params["subsurface"]))
    if params.get("sheen_weight") is not None:
        assign_socket(principled, ("Sheen Weight", "Sheen"), float(params["sheen_weight"]))
    if params.get("alpha") is not None:
        assign_socket(principled, ("Alpha",), float(params["alpha"]))

    texture = params.get("surface_texture")
    if isinstance(texture, dict):
        nodes = material.node_tree.nodes
        links = material.node_tree.links
        tex_coord = nodes.new("ShaderNodeTexCoord")
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = float(texture.get("noise_scale", 180.0))
        noise.inputs["Detail"].default_value = float(texture.get("detail", 2.0))
        noise.inputs["Roughness"].default_value = float(texture.get("noise_roughness", 0.62))
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = float(texture.get("bump_strength", 0.035))
        bump.inputs["Distance"].default_value = float(texture.get("bump_distance_m", 0.00008))
        links.new(tex_coord.outputs["Generated"], noise.inputs["Vector"])
        links.new(noise.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], principled.inputs["Normal"])
    return material


def ensure_collection(name: str) -> Any:
    collection = bpy.data.collections.get(name)
    if collection is None:
        collection = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(collection)
    return collection


def move_object_to_collection(obj: Any, collection_name: str) -> None:
    target = ensure_collection(collection_name)
    for collection in list(obj.users_collection):
        collection.objects.unlink(obj)
    target.objects.link(obj)


def clear_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for collection in list(bpy.data.collections):
        if collection.name != bpy.context.scene.collection.name:
            bpy.data.collections.remove(collection)


def recalculate_normals(mesh: Any) -> None:
    try:
        import bmesh  # type: ignore
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
    except Exception:
        mesh.update()


def create_lathe_vessel(profile: Sequence[Sequence[float]], material: Any, segments: int = 128) -> Any:
    """Revolve a closed radial cross-section [radius_mm, z_mm] about the Z axis."""
    points = [(float(pair[0]) / 1000.0, float(pair[1]) / 1000.0) for pair in profile]
    vertices: List[Tuple[float, float, float]] = []
    faces: List[Tuple[int, ...]] = []
    for radius, z_value in points:
        for index in range(segments):
            angle = math.tau * index / segments
            vertices.append((radius * math.cos(angle), radius * math.sin(angle), z_value))
    for ring in range(len(points)):
        following = (ring + 1) % len(points)
        for index in range(segments):
            nxt = (index + 1) % segments
            a = ring * segments + index
            b = ring * segments + nxt
            c = following * segments + nxt
            d = following * segments + index
            faces.append((a, b, c, d))
    mesh = bpy.data.meshes.new("ESPRESSO_VESSEL__MESH")
    mesh.from_pydata(vertices, [], faces)
    mesh.validate(verbose=True)
    recalculate_normals(mesh)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    obj = bpy.data.objects.new("ESPRESSO_VESSEL", mesh)
    ensure_collection("VESSEL").objects.link(obj)
    mesh.materials.append(material)
    return obj


def inner_radius_at_height(profile: Sequence[Sequence[float]], z_mm: float) -> float:
    intersections: List[float] = []
    points = list(profile)
    for first, second in zip(points, points[1:] + [points[0]]):
        r1, z1 = float(first[0]), float(first[1])
        r2, z2 = float(second[0]), float(second[1])
        if abs(z2 - z1) < 1e-9:
            continue
        if min(z1, z2) <= z_mm <= max(z1, z2):
            ratio = (z_mm - z1) / (z2 - z1)
            radius = r1 + ratio * (r2 - r1)
            if radius > 0:
                intersections.append(radius)
    if not intersections:
        raise ValueError("No vessel-wall intersection at z={} mm".format(z_mm))
    return min(intersections)


def create_liquid_mesh(profile: Sequence[Sequence[float]], floor_z_mm: float, fill_ratio: float,
                       material: Any, segments: int = 128) -> Any:
    """Create a static liquid volume constrained to a measured vessel inner profile."""
    max_z = max(float(point[1]) for point in profile)
    top_z = floor_z_mm + (max_z - floor_z_mm) * fill_ratio
    if top_z <= floor_z_mm:
        raise ValueError("Liquid fill must be above the interior floor")

    rings = 32
    ring_data: List[Tuple[float, float]] = []
    for index in range(rings + 1):
        z_mm = floor_z_mm + (top_z - floor_z_mm) * index / rings
        radius_mm = inner_radius_at_height(profile, z_mm)
        ring_data.append((radius_mm / 1000.0, z_mm / 1000.0))

    vertices: List[Tuple[float, float, float]] = [(0.0, 0.0, floor_z_mm / 1000.0)]
    for radius, z_value in ring_data:
        for index in range(segments):
            angle = math.tau * index / segments
            vertices.append((radius * math.cos(angle), radius * math.sin(angle), z_value))
    top_center = len(vertices)
    vertices.append((0.0, 0.0, top_z / 1000.0))

    faces: List[Tuple[int, ...]] = []
    first_ring = 1
    for index in range(segments):
        nxt = (index + 1) % segments
        faces.append((0, first_ring + nxt, first_ring + index))
    for ring in range(rings):
        lower = first_ring + ring * segments
        upper = lower + segments
        for index in range(segments):
            nxt = (index + 1) % segments
            faces.append((lower + index, lower + nxt, upper + nxt, upper + index))
    last_ring = first_ring + rings * segments
    for index in range(segments):
        nxt = (index + 1) % segments
        faces.append((top_center, last_ring + index, last_ring + nxt))

    mesh = bpy.data.meshes.new("ESPRESSO_LIQUID__MESH")
    mesh.from_pydata(vertices, [], faces)
    mesh.validate(verbose=True)
    recalculate_normals(mesh)
    obj = bpy.data.objects.new("ESPRESSO_LIQUID", mesh)
    ensure_collection("LIQUID_AND_CREMA").objects.link(obj)
    mesh.materials.append(material)
    return obj


def create_crema_disc(radius_m: float, top_z_m: float, thickness_m: float, material: Any, segments: int = 128) -> Any:
    bpy.ops.mesh.primitive_cylinder_add(vertices=segments, radius=radius_m, depth=thickness_m,
                                        location=(0.0, 0.0, top_z_m - thickness_m * 0.5))
    obj = bpy.context.object
    obj.name = "ESPRESSO_CREMA"
    move_object_to_collection(obj, "LIQUID_AND_CREMA")
    obj.data.materials.append(material)
    bevel = obj.modifiers.new("Crema edge softness", "BEVEL")
    bevel.width = min(thickness_m * 0.18, 0.00025)
    bevel.segments = 2
    obj.modifiers.new("Crema weighted normals", "WEIGHTED_NORMAL")
    return obj


def create_preview_proxy() -> List[Any]:
    """A wireframe envelope for camera/layout checks; not a cup, vessel or scale claim."""
    collection = ensure_collection("BLOCKOUT_ONLY")
    half_x, half_y, height = 0.032, 0.032, 0.085  # arbitrary visualization envelope only
    corners = [
        (-half_x, -half_y, 0), (half_x, -half_y, 0), (half_x, half_y, 0), (-half_x, half_y, 0),
        (-half_x, -half_y, height), (half_x, -half_y, height),
        (half_x, half_y, height), (-half_x, half_y, height)
    ]
    edges = [(0,1),(1,2),(2,3),(3,0),(4,5),(5,6),(6,7),(7,4),(0,4),(1,5),(2,6),(3,7)]
    curve = bpy.data.curves.new("UNRESOLVED_PRODUCT_ENVELOPE", type="CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = 0.0007
    curve.bevel_resolution = 2
    for start, end in edges:
        spline = curve.splines.new("POLY")
        spline.points.add(1)
        spline.points[0].co = (*corners[start], 1)
        spline.points[1].co = (*corners[end], 1)
    obj = bpy.data.objects.new("BLOCKOUT_ONLY__NOT_A_PRODUCT", curve)
    collection.objects.link(obj)
    obj["status"] = "BLOCKOUT_ONLY_NOT_REAL_GEOMETRY"
    obj["scale_is_physical"] = False
    curve.materials.append(create_simple_material("MAT_BLOCKOUT_WARNING", "#D17A35", 0.4))
    return [obj]


def create_simple_material(name: str, color: str, roughness: float = 0.5) -> Any:
    return make_material(name, {"base_color_srgb": color, "roughness": roughness, "metallic": 0.0}, color)



def create_demo_ellipsoid(name: str, location: Tuple[float, float, float],
                           scale: Tuple[float, float, float], material: Any,
                           collection_name: str = "GARNISH") -> Any:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=18, radius=1.0, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    obj.data.materials.append(material)
    move_object_to_collection(obj, collection_name)
    obj["simulation_only"] = True
    return obj


def create_demo_curve(name: str, points: Sequence[Tuple[float, float, float]],
                      material: Any, bevel_depth: float,
                      collection_name: str = "GARNISH") -> Any:
    if len(points) < 2:
        raise ValueError("A demo detail curve requires at least two points.")
    curve_data = bpy.data.curves.new(name + "__CURVE", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.resolution_u = 12
    spline = curve_data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for point, coordinate in zip(spline.points, points):
        point.co = (float(coordinate[0]), float(coordinate[1]), float(coordinate[2]), 1.0)
    curve_data.bevel_depth = float(bevel_depth)
    curve_data.bevel_resolution = 3
    obj = bpy.data.objects.new(name, curve_data)
    ensure_collection(collection_name).objects.link(obj)
    obj.data.materials.append(material)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.object
    obj.name = name
    move_object_to_collection(obj, collection_name)
    obj["simulation_only"] = True
    return obj


def create_demo_torus(name: str, location: Tuple[float, float, float],
                      major_radius: float, minor_radius: float,
                      material: Any, collection_name: str = "VESSEL") -> Any:
    bpy.ops.mesh.primitive_torus_add(
        major_segments=64, minor_segments=12,
        location=location, major_radius=max(major_radius, 0.0001),
        minor_radius=max(minor_radius, 0.0001)
    )
    obj = bpy.context.object
    obj.name = name
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    obj.data.materials.append(material)
    move_object_to_collection(obj, collection_name)
    obj["simulation_only"] = True
    return obj


def create_demo_rounded_cube(name: str, location: Tuple[float, float, float],
                             dimensions: Tuple[float, float, float], material: Any,
                             collection_name: str = "GARNISH",
                             bevel_width: float = 0.0012) -> Any:
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bevel = obj.modifiers.new("Premium softened edges", "BEVEL")
    bevel.width = min(bevel_width, min(dimensions) * 0.22)
    bevel.segments = 4
    obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
    obj.data.materials.append(material)
    move_object_to_collection(obj, collection_name)
    obj["simulation_only"] = True
    return obj


def create_demo_text(name: str, body: str, location: Tuple[float, float, float],
                     size: float, material: Any, collection_name: str = "PACKAGING") -> Any:
    bpy.ops.object.text_add(location=location, rotation=(math.pi / 2.0, 0.0, 0.0))
    obj = bpy.context.object
    obj.name = name
    obj.data.body = body
    obj.data.align_x = "CENTER"
    obj.data.align_y = "CENTER"
    obj.data.size = size
    obj.data.extrude = 0.00012
    obj.data.bevel_depth = 0.000025
    obj.data.bevel_resolution = 2
    obj.data.materials.append(material)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.object
    obj.name = name
    move_object_to_collection(obj, collection_name)
    obj["simulation_only"] = True
    return obj


def create_demo_coffee_bean_cluster(center: Tuple[float, float, float],
                                    material: Any, count: int = 3,
                                    scale: float = 1.0,
                                    collection_name: str = "GARNISH") -> List[Any]:
    beans = []
    for index in range(count):
        angle = index * 2.15
        x = center[0] + math.cos(angle) * 0.0065 * scale
        y = center[1] + math.sin(angle) * 0.0055 * scale
        z = center[2] + index * 0.00035
        bean = create_demo_ellipsoid(
            "DEMO_COFFEE_BEAN_" + str(index + 1),
            (x, y, z),
            (0.0047 * scale, 0.0031 * scale, 0.00165 * scale),
            material, collection_name
        )
        bean.rotation_euler[2] = angle
        groove = create_demo_curve(
            "DEMO_COFFEE_BEAN_GROOVE_" + str(index + 1),
            [(x - 0.0032 * scale, y, z + 0.0015 * scale),
             (x - 0.0012 * scale, y - 0.0005 * scale, z + 0.00175 * scale),
             (x + 0.0011 * scale, y + 0.0005 * scale, z + 0.00175 * scale),
             (x + 0.0032 * scale, y, z + 0.0015 * scale)],
            material, 0.00014 * scale, collection_name
        )
        beans.extend([bean, groove])
    return beans


def create_demo_flower(center: Tuple[float, float, float],
                       petal_material: Any, core_material: Any,
                       petal_count: int = 5, radius: float = 0.006,
                       collection_name: str = "GARNISH") -> List[Any]:
    objects = []
    for index in range(petal_count):
        angle = math.tau * index / petal_count
        distance = radius * 0.42
        petal = create_demo_ellipsoid(
            "DEMO_BOTANICAL_PETAL_" + str(index + 1),
            (center[0] + math.cos(angle) * distance,
             center[1] + math.sin(angle) * distance,
             center[2]),
            (radius * 0.36, radius * 0.19, 0.00055),
            petal_material, collection_name
        )
        petal.rotation_euler[2] = angle
        objects.append(petal)
    objects.append(create_demo_ellipsoid(
        "DEMO_BOTANICAL_FLOWER_CORE", center,
        (radius * 0.20, radius * 0.20, 0.0008),
        core_material, collection_name
    ))
    return objects


def create_demo_leaf(center: Tuple[float, float, float], material: Any,
                     angle: float, scale: float = 1.0,
                     collection_name: str = "GARNISH") -> List[Any]:
    leaf = create_demo_ellipsoid(
        "DEMO_MINT_LEAF", center,
        (0.009 * scale, 0.0038 * scale, 0.00065 * scale),
        material, collection_name
    )
    leaf.rotation_euler[2] = angle
    stem = create_demo_curve(
        "DEMO_MINT_LEAF_VEIN",
        [(center[0] - math.cos(angle) * 0.008 * scale,
          center[1] - math.sin(angle) * 0.008 * scale, center[2] + 0.0007 * scale),
         (center[0], center[1], center[2] + 0.00075 * scale),
         (center[0] + math.cos(angle) * 0.008 * scale,
          center[1] + math.sin(angle) * 0.008 * scale, center[2] + 0.0007 * scale)],
        material, 0.0001 * scale, collection_name
    )
    return [leaf, stem]


def create_demo_bubbles(profile: Sequence[Sequence[float]], floor_z_mm: float,
                        top_z_mm: float, bubble_count: int, material: Any) -> List[Any]:
    objects = []
    count = max(0, min(int(bubble_count), 36))
    for index in range(count):
        fraction = 0.18 + ((index * 7) % 19) / 24.0
        z_mm = floor_z_mm + (top_z_mm - floor_z_mm) * fraction
        inner_radius_m = inner_radius_at_height(profile, z_mm) / 1000.0
        angle = index * 2.399963229728653
        radial = inner_radius_m * (0.28 + ((index * 3) % 6) * 0.075)
        size = 0.0004 + (index % 4) * 0.00018
        objects.append(create_demo_ellipsoid(
            "DEMO_CARBONATION_BUBBLE_" + str(index + 1),
            (math.cos(angle) * radial, math.sin(angle) * radial, z_mm / 1000.0),
            (size, size, size), material, "GARNISH"
        ))
    return objects


def add_demo_top_details(spec: Dict[str, Any], top_z_mm: float,
                         inner_radius_mm: float) -> List[Any]:
    """Build restrained product-specific topping and ingredient geometry."""
    component = spec.get("geometry", {}).get("parts", {}).get("demo_components", {})
    top_style = str(component.get("top_style", "crema"))
    garnish_style = str(component.get("garnish_style", "none"))
    materials = spec.get("materials", {})
    accent = make_material("MAT_DEMO_GARNISH_PRIMARY", materials.get("garnish", {}), "#B9794F")
    secondary = make_material("MAT_DEMO_GARNISH_SECONDARY", materials.get("garnish_secondary", {}), "#E8DCCB")
    cocoa = make_material("MAT_DEMO_COCOA_DUST", {"base_color_srgb": "#5C3828", "roughness": 0.86}, "#5C3828")
    coffee = make_material("MAT_DEMO_ROASTED_COFFEE", {"base_color_srgb": "#3C2118", "roughness": 0.68}, "#3C2118")
    foam = make_material("MAT_DEMO_FINISH_FOAM", materials.get("foam", {}), "#F1E7D8")
    radius = max(0.008, inner_radius_mm / 1000.0)
    z = top_z_mm / 1000.0 + 0.00065
    objects: List[Any] = []

    if top_style in ("latte_heart", "latte_rosetta", "latte_leaf"):
        scale = min(radius * 0.54, 0.019)
        if top_style == "latte_heart":
            points = []
            for step in range(49):
                t = math.tau * step / 48.0
                x = 16.0 * math.sin(t) ** 3 / 17.0 * scale
                y = (13.0 * math.cos(t) - 5.0 * math.cos(2.0 * t) - 2.0 * math.cos(3.0 * t) - math.cos(4.0 * t)) / 17.0 * scale
                points.append((x, y, z))
            objects.append(create_demo_curve("DEMO_LATTE_ART_HEART", points, foam, 0.00035))
        else:
            points = [(0.0, -scale * 0.72 + i * scale * 1.44 / 24.0, z) for i in range(25)]
            objects.append(create_demo_curve("DEMO_LATTE_ART_SPINE", points, foam, 0.00031))
            for index in range(7):
                y = -scale * 0.56 + index * scale * 0.18
                width = scale * (0.22 + index * 0.025)
                side = -1.0 if index % 2 == 0 else 1.0
                objects.append(create_demo_curve(
                    "DEMO_LATTE_ART_LEAF_" + str(index + 1),
                    [(0.0, y, z), (side * width * 0.42, y + scale * 0.055, z + 0.00003),
                     (side * width, y + scale * 0.12, z)],
                    foam, 0.00027
                ))
        return objects

    if top_style == "matcha_whisk":
        scale = min(radius * 0.62, 0.021)
        spiral = []
        for step in range(100):
            t = step / 99.0
            angle = t * math.tau * 2.35
            radial = scale * (0.04 + 0.44 * t)
            spiral.append((math.cos(angle) * radial, math.sin(angle) * radial, z))
        objects.append(create_demo_curve("DEMO_MATCHA_WHISK_SPIRAL", spiral, secondary, 0.00031))
        for index in range(9):
            angle = index * math.tau / 9.0
            objects.append(create_demo_ellipsoid(
                "DEMO_MATCHA_MICROFOAM_" + str(index + 1),
                (math.cos(angle) * scale * 0.47, math.sin(angle) * scale * 0.47, z + 0.00018),
                (0.00065, 0.00065, 0.00032), foam, "GARNISH"
            ))
        return objects

    if top_style in ("crema", "thin_crema", "cocoa_dust", "silk_foam", "ice_window", "sparkling_bubbles"):
        if top_style in ("cocoa_dust", "silk_foam"):
            cap = create_crema_disc(radius * 0.76, z, 0.00065, foam)
            cap.name = "DEMO_FINISH_SURFACE"
            objects.append(cap)
        if top_style == "cocoa_dust":
            for index in range(28):
                angle = index * 2.399963229728653
                radial = radius * (0.08 + ((index * 5) % 9) * 0.085)
                size = 0.00028 + (index % 3) * 0.0001
                objects.append(create_demo_ellipsoid(
                    "DEMO_COCOA_DUST_" + str(index + 1),
                    (math.cos(angle) * radial, math.sin(angle) * radial, z + 0.00085),
                    (size, size, size * 0.4), cocoa, "GARNISH"
                ))
        if top_style in ("crema", "thin_crema"):
            objects.append(create_crema_disc(radius * 0.90, z, 0.00058, accent))
        return objects

    if top_style == "gelato_scoop":
        scoop_radius = min(radius * 0.56, 0.018)
        objects.append(create_demo_ellipsoid(
            "DEMO_GELATO_SCOOP", (0.0, 0.0, z + scoop_radius * 0.64),
            (scoop_radius, scoop_radius * 0.95, scoop_radius * 0.78), foam, "GARNISH"
        ))
        return objects

    if top_style == "citrus_wheel" or garnish_style == "citrus_and_bubbles":
        wheel_radius = min(radius * 0.30, 0.0105)
        center_x = radius * 0.48
        wheel_z = z + 0.0010
        objects.append(create_demo_torus("DEMO_CITRUS_RIND", (center_x, 0.0, wheel_z), wheel_radius * 0.78, 0.0011, accent, "GARNISH"))
        objects.append(create_demo_ellipsoid(
            "DEMO_CITRUS_PULP", (center_x, 0.0, wheel_z),
            (wheel_radius * 0.69, wheel_radius * 0.69, 0.0006), secondary, "GARNISH"
        ))
        for index in range(6):
            angle = index * math.tau / 6.0
            objects.append(create_demo_curve(
                "DEMO_CITRUS_SEGMENT_" + str(index + 1),
                [(center_x, 0.0, wheel_z + 0.0007),
                 (center_x + math.cos(angle) * wheel_radius * 0.58,
                  math.sin(angle) * wheel_radius * 0.58, wheel_z + 0.0007)],
                accent, 0.00013
            ))
        return objects

    if top_style in ("jasmine_petals", "botanical_petals"):
        flower_count = 2 if garnish_style != "mexican_flower_mix" else 3
        for index in range(flower_count):
            angle = index * math.tau / flower_count
            center = (math.cos(angle) * radius * 0.28, math.sin(angle) * radius * 0.28, z + 0.0008)
            objects.extend(create_demo_flower(center, accent, secondary, 5, 0.0048 + index * 0.00035))
        if garnish_style == "berry_rose_petals":
            for index in range(4):
                angle = index * math.tau / 4.0
                objects.append(create_demo_ellipsoid(
                    "DEMO_BERRY_" + str(index + 1),
                    (math.cos(angle) * radius * 0.12, math.sin(angle) * radius * 0.12, z + 0.0012),
                    (0.0022, 0.0022, 0.0021), accent, "GARNISH"
                ))
        return objects

    if top_style == "mint_leaves":
        for index, angle in enumerate((0.1, 2.2, 4.25)):
            center = (math.cos(angle) * radius * 0.20, math.sin(angle) * radius * 0.20, z + 0.0008)
            objects.extend(create_demo_leaf(center, accent, angle, 0.72 + index * 0.1))
        return objects

    if top_style == "bergamot_twist":
        points = []
        for index in range(36):
            t = index / 35.0
            angle = t * math.tau * 1.35
            points.append((math.cos(angle) * (0.002 + t * 0.006),
                           math.sin(angle) * (0.002 + t * 0.006), z + 0.0008 + t * 0.0008))
        objects.append(create_demo_curve("DEMO_BERGAMOT_PEEL_TWIST", points, accent, 0.00052))
        return objects

    if top_style == "spice_blossom":
        for index in range(2):
            angle = index * 1.05
            stick = create_demo_rounded_cube(
                "DEMO_CINNAMON_STICK_" + str(index + 1),
                (math.cos(angle) * radius * 0.25, math.sin(angle) * radius * 0.18, z + 0.0012),
                (0.016, 0.0028, 0.0028), accent, "GARNISH", 0.0008
            )
            stick.rotation_euler[2] = angle
            objects.append(stick)
        for index in range(6):
            angle = index * math.tau / 6.0
            objects.append(create_demo_ellipsoid(
                "DEMO_SPICE_POD_" + str(index + 1),
                (math.cos(angle) * radius * 0.20, math.sin(angle) * radius * 0.20, z + 0.0014),
                (0.0022, 0.0014, 0.0011), secondary, "GARNISH"
            ))
        return objects

    if top_style == "cardamom_pods" or garnish_style == "cardamom_and_cacao":
        for index in range(3):
            angle = index * math.tau / 3.0
            center = (math.cos(angle) * radius * 0.22, math.sin(angle) * radius * 0.22, z + 0.001)
            pod = create_demo_ellipsoid("DEMO_CARDAMOM_POD_" + str(index + 1), center,
                                        (0.0042, 0.0018, 0.0013), accent, "GARNISH")
            pod.rotation_euler[2] = angle
            objects.append(pod)
        for index in range(14):
            angle = index * 2.399963229728653
            radial = radius * (0.08 + ((index * 2) % 7) * 0.09)
            size = 0.00028 + (index % 3) * 0.0001
            objects.append(create_demo_ellipsoid(
                "DEMO_CACAO_FLAKE_" + str(index + 1),
                (math.cos(angle) * radial, math.sin(angle) * radial, z + 0.0009),
                (size, size, size * 0.5), cocoa, "GARNISH"
            ))
        return objects

    if garnish_style in ("coffee_beans", "ice_and_coffee_beans"):
        return create_demo_coffee_bean_cluster((radius * 0.68, -radius * 0.78, 0.0011), coffee, 3, 0.68)
    return objects


def create_floor() -> Any:
    bpy.ops.mesh.primitive_plane_add(size=2.0, location=(0.0, 0.0, -0.001))
    floor = bpy.context.object
    floor.name = "STUDIO_FLOOR"
    move_object_to_collection(floor, "STAGE")
    floor.data.materials.append(create_simple_material("MAT_DARK_STONE_STAGE", "#292321", 0.72))
    return floor


def look_at(obj: Any, target: Tuple[float, float, float]) -> None:
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def create_camera(name: str, location: Tuple[float, float, float], target: Tuple[float, float, float],
                  focal_length: float = 70.0, orthographic: bool = False, ortho_scale: float = 0.16) -> Any:
    data = bpy.data.cameras.new(name + "__DATA")
    camera = bpy.data.objects.new(name, data)
    ensure_collection("LIGHTS_CAMERAS").objects.link(camera)
    camera.location = location
    data.lens = focal_length
    if orthographic:
        data.type = "ORTHO"
        data.ortho_scale = ortho_scale
    else:
        data.type = "PERSP"
    look_at(camera, target)
    return camera


def create_area_light(name: str, location: Tuple[float, float, float], target: Tuple[float, float, float],
                      color: Tuple[float, float, float], power: float, size: float) -> Any:
    data = bpy.data.lights.new(name + "__DATA", type="AREA")
    data.energy = power
    data.shape = "DISK"
    data.size = size
    data.color = color
    obj = bpy.data.objects.new(name, data)
    ensure_collection("LIGHTS_CAMERAS").objects.link(obj)
    obj.location = location
    look_at(obj, target)
    return obj


def configure_render(scene: Any, spec: Dict[str, Any], mode: str) -> str:
    settings = spec.get("scene", {}).get("blender", {}).get("render_settings", {})
    if mode in ("preview", "concept", "demo"):
        # Use Eevee Next for fast layout/lookdev checks on modest GPUs.
        try:
            scene.render.engine = "BLENDER_EEVEE_NEXT"
            try:
                scene.eevee.taa_render_samples = 48
            except Exception:
                pass
            engine_label = "BLENDER_EEVEE_NEXT"
        except Exception:
            # Compatibility fallback for older Blender builds.
            scene.render.engine = "CYCLES"
            scene.cycles.samples = 32
            scene.cycles.use_denoising = True
            engine_label = "CYCLES_PREVIEW_16_SAMPLES"
    else:
        scene.render.engine = "CYCLES"
        scene.cycles.samples = int(settings.get("samples", 96))
        scene.cycles.use_denoising = bool(settings.get("denoise", True))
        engine_label = "CYCLES_FINAL"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.resolution_percentage = 100
    try:
        scene.view_settings.view_transform = settings.get("color_management", {}).get("view_transform", "AgX")
    except Exception:
        pass
    scene.render.film_transparent = False
    scene.render.image_settings.color_depth = "8"
    world = bpy.data.worlds.new("KOFFEIN_WORLD") if bpy.data.worlds.get("KOFFEIN_WORLD") is None else bpy.data.worlds["KOFFEIN_WORLD"]
    scene.world = world
    world.use_nodes = True
    background = world.node_tree.nodes.get("Background")
    if background:
        background.inputs["Color"].default_value = hex_to_linear_rgba("#51443B")
        background.inputs["Strength"].default_value = 0.22


def setup_lighting(spec: Dict[str, Any], target: Tuple[float, float, float], distance: float) -> None:
    rig = spec.get("scene", {}).get("lighting_rig", {})
    key = rig.get("key", {})
    fill = rig.get("fill", {})
    rim = rig.get("rim", {})
    create_area_light("LIGHT_KEY_AMBER", (-distance * 0.8, -distance * 0.6, distance * 0.9),
                      target, (1.0, 0.70, 0.47), 420.0, max(distance * 0.85, 0.25))
    create_area_light("LIGHT_FILL_SOFT", (distance * 0.8, -distance * 0.15, distance * 0.45),
                      target, (0.78, 0.84, 1.0), 95.0, max(distance * 1.0, 0.3))
    create_area_light("LIGHT_RIM_COPPER", (distance * 0.2, distance * 0.8, distance * 0.7),
                      target, (1.0, 0.48, 0.24), 260.0, max(distance * 0.6, 0.2))


def create_demo_pouch(spec: Dict[str, Any]) -> Tuple[List[Any], float, float]:
    """Build a synthetic premium coffee pouch; no real Koffein packaging identity."""
    dims = spec.get("geometry", {}).get("parts", {}).get("vessel", {}).get("dimensions_mm", {})
    materials = spec.get("materials", {})
    components = spec.get("geometry", {}).get("parts", {}).get("demo_components", {})
    height = float(dims.get("height_mm", 210)) / 1000.0
    width = float(dims.get("width_mm", 135)) / 1000.0
    depth = float(dims.get("depth_mm", 62)) / 1000.0
    pouch_material = make_material("MAT_DEMO_PACKAGING", materials.get("vessel", {}), "#181614")
    label_material = make_material("MAT_DEMO_LABEL_STOCK", materials.get("packaging_label", {}), "#E7D8C2")
    ink_material = make_material("MAT_DEMO_LABEL_INK", materials.get("packaging_ink", {}), "#6A4431")
    accent_material = make_material("MAT_DEMO_PACKAGE_ACCENT", materials.get("garnish", {}), "#B9794F")
    objects: List[Any] = []
    ensure_collection("PACKAGING")

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, height * 0.49))
    pouch = bpy.context.object
    pouch.name = "DEMO_COFFEE_BAG_POUCH"
    pouch.dimensions = (width, depth, height * 0.90)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    move_object_to_collection(pouch, "PACKAGING")
    pouch.data.materials.append(pouch_material)
    bevel = pouch.modifiers.new("Flexible pouch perimeter", "BEVEL")
    bevel.width = min(depth * 0.14, 0.007)
    bevel.segments = 8
    pouch.modifiers.new("Pouch weighted normals", "WEIGHTED_NORMAL")
    pouch["simulation_only"] = True
    pouch["product_identity"] = "synthetic_demo_packaging"
    objects.append(pouch)

    seam_height = float(dims.get("seal_height_mm", 17)) / 1000.0
    seam = create_demo_rounded_cube(
        "DEMO_COFFEE_BAG_TOP_SEAL",
        (0.0, 0.0, height * 0.49 + height * 0.45 - seam_height * 0.5),
        (width * 0.96, depth * 0.98, seam_height), pouch_material, "PACKAGING", 0.0015
    )
    objects.append(seam)
    zipper = create_demo_rounded_cube(
        "DEMO_RESEALABLE_ZIPPER",
        (0.0, -depth * 0.5 - 0.0009, height * 0.49 + height * 0.45 - seam_height * 1.1),
        (width * 0.82, 0.0015, 0.0012), accent_material, "PACKAGING", 0.00035
    )
    objects.append(zipper)

    label_width = width * 0.75
    label_height = height * 0.43
    label_depth = max(0.0014, depth * 0.035)
    label_center_z = height * 0.48
    label_y = -depth * 0.5 - label_depth * 0.48
    label = create_demo_rounded_cube(
        "DEMO_ORIGIN_LABEL_PANEL",
        (0.0, label_y, label_center_z),
        (label_width, label_depth, label_height), label_material, "PACKAGING", 0.002
    )
    objects.append(label)

    title = str(components.get("product_label") or spec.get("product", {}).get("name") or "COFFEE")
    title = title.replace(" · DEMO", "").upper()[:24]
    text_y = label_y - label_depth * 0.55 - 0.00008
    objects.append(create_demo_text("DEMO_PACKAGE_PRODUCT_TITLE", title,
                     (0.0, text_y, label_center_z + label_height * 0.16),
                     min(height * 0.064, label_width * 0.09),
                     ink_material, "PACKAGING"))
    edition = str(components.get("label_edition") or "ORIGIN SERIES").upper()[:28]
    objects.append(create_demo_text("DEMO_PACKAGE_EDITION", edition,
                     (0.0, text_y, label_center_z - label_height * 0.04),
                     max(height * 0.026, 0.0034), accent_material, "PACKAGING"))
    objects.append(create_demo_text("DEMO_PACKAGE_DISCLOSURE", "CONCEPT / DEMO ONLY",
                     (0.0, text_y, label_center_z - label_height * 0.23),
                     max(height * 0.019, 0.0027), ink_material, "PACKAGING"))
    rule = create_demo_rounded_cube(
        "DEMO_PACKAGE_LABEL_RULE",
        (0.0, text_y + 0.00002, label_center_z - label_height * 0.13),
        (label_width * 0.52, 0.00055, 0.00055),
        accent_material, "PACKAGING", 0.00016
    )
    objects.append(rule)

    bean_material = make_material(
        "MAT_DEMO_PACKAGE_COFFEE_BEANS",
        {"base_color_srgb": "#4A2A1E", "roughness": 0.62}, "#4A2A1E"
    )
    for index in range(3):
        x = (index - 1) * width * 0.075
        bean = create_demo_ellipsoid(
            "DEMO_PACKAGE_COFFEE_BEAN_" + str(index + 1),
            (x, text_y - 0.0007, label_center_z - label_height * 0.39),
            (width * 0.034, 0.00065, height * 0.026),
            bean_material, "PACKAGING"
        )
        bean.rotation_euler[1] = (index - 1) * 0.19
        objects.append(bean)
        objects.append(create_demo_curve(
            "DEMO_PACKAGE_COFFEE_BEAN_GROOVE_" + str(index + 1),
            [(x - width * 0.02, text_y - 0.0014, label_center_z - label_height * 0.39),
             (x, text_y - 0.00145, label_center_z - label_height * 0.39 + height * 0.004),
             (x + width * 0.02, text_y - 0.0014, label_center_z - label_height * 0.39)],
            accent_material, 0.00012, "PACKAGING"
        ))

    return objects, height, max(width, depth)


def build_demo_model(spec: Dict[str, Any]) -> Tuple[List[Any], float, float]:
    """Build premium, product-specific geometry from synthetic profiles and visual direction."""
    archetype = spec.get("product_archetype")
    parts = spec.get("geometry", {}).get("parts", {})
    vessel = parts.get("vessel", {})
    components = parts.get("demo_components", {})
    if archetype == "coffee_bag":
        return create_demo_pouch(spec)

    profile = vessel.get("profile_curve")
    if not profile:
        raise ValueError("Demo vessel is missing its individual parametric profile.")

    model_objects: List[Any] = []
    vessel_params = spec.get("materials", {}).get("vessel", {})
    vessel_material = make_material("MAT_DEMO_VESSEL", vessel_params, "#C8BCAF")
    vessel_obj = create_lathe_vessel(profile, vessel_material, int(vessel.get("radial_segments", 192)))
    vessel_obj.name = "DEMO_" + ("PLATE" if archetype == "food_side" else ("MATCHA_BOWL" if archetype == "matcha_beverage" else "VESSEL"))
    vessel_obj["simulation_only"] = True
    vessel_obj["geometry_archetype"] = archetype
    model_objects.append(vessel_obj)

    dimensions = vessel.get("dimensions_mm", {})
    max_z = max(float(point[1]) for point in profile)
    top_outer_radius = max(float(point[0]) for point in profile if float(point[1]) >= max_z - 0.01) / 1000.0
    base_radius = float(profile[1][0]) / 1000.0 if len(profile) > 1 else top_outer_radius * 0.7
    if vessel_params.get("material_type") == "glass":
        rim_material = make_material(
            "MAT_DEMO_GLASS_RIM",
            {"base_color_srgb": "#DDEBE8", "roughness": 0.09, "transmission": 0.62, "ior": 1.46, "coat_weight": 0.18},
            "#DDEBE8"
        )
    else:
        rim_material = vessel_material
    model_objects.append(create_demo_torus(
        "DEMO_VESSEL_RIM_DETAIL",
        (0.0, 0.0, max_z / 1000.0 - 0.00045),
        top_outer_radius * 0.985, 0.00072, rim_material, "VESSEL"
    ))
    model_objects.append(create_demo_torus(
        "DEMO_VESSEL_FOOT_RING", (0.0, 0.0, 0.0025),
        max(base_radius * 0.84, 0.008), 0.00082, vessel_material, "VESSEL"
    ))

    liquid = parts.get("espresso_liquid", {})
    top_z_mm = 0.0
    inner_radius_mm = max(3.0, top_outer_radius * 1000.0 * 0.78)
    floor_z = float(liquid.get("interior_floor_z_mm", 5))
    if archetype != "food_side" and liquid.get("fill_height_ratio") is not None:
        fill_ratio = float(liquid["fill_height_ratio"])
        top_z_mm = floor_z + (max_z - floor_z) * fill_ratio
        inner_radius_mm = inner_radius_at_height(profile, top_z_mm)
        liquid_material = make_material(
            "MAT_DEMO_LIQUID", spec.get("materials", {}).get("espresso_liquid", {}), "#2B160F"
        )
        base_liquid = create_liquid_mesh(profile, floor_z, fill_ratio, liquid_material)
        base_liquid.name = "DEMO_PRIMARY_LIQUID"
        base_liquid["simulation_only"] = True
        model_objects.append(base_liquid)

        if archetype == "espresso_milk_beverage":
            lower_z = top_z_mm - max(2.0, (max_z - floor_z) * 0.16)
            upper_z = min(max_z - 2.0, top_z_mm + max(2.0, (max_z - floor_z) * 0.08))
            if upper_z > lower_z + 1.0:
                layer_ratio = (upper_z - lower_z) / (max_z - lower_z)
                milk_material = make_material("MAT_DEMO_MILK_LAYER", spec.get("materials", {}).get("milk", {}), "#E8DCCB")
                milk_layer = create_liquid_mesh(profile, lower_z, layer_ratio, milk_material)
                milk_layer.name = "DEMO_MILK_LAYER"
                milk_layer["simulation_only"] = True
                model_objects.append(milk_layer)
                top_z_mm = upper_z
                inner_radius_mm = inner_radius_at_height(profile, top_z_mm)
                foam_material = make_material("MAT_DEMO_MICROFOAM", spec.get("materials", {}).get("foam", {}), "#F1E7D8")
                foam = create_crema_disc(inner_radius_mm / 1000.0 * 0.94, top_z_mm / 1000.0, 0.00115, foam_material)
                foam.name = "DEMO_MICROFOAM_SURFACE"
                foam["simulation_only"] = True
                model_objects.append(foam)

        elif components.get("top_style") in ("cocoa_dust", "silk_foam", "matcha_whisk"):
            foam_material = make_material("MAT_DEMO_FINISH_FOAM", spec.get("materials", {}).get("foam", {}), "#F1E7D8")
            foam = create_crema_disc(inner_radius_mm / 1000.0 * 0.92, top_z_mm / 1000.0, 0.00085, foam_material)
            foam.name = "DEMO_FINISH_FOAM_SURFACE"
            foam["simulation_only"] = True
            model_objects.append(foam)

        elif components.get("top_style") in ("crema", "thin_crema"):
            crema_material = make_material(
                "MAT_DEMO_CREMA", {"base_color_srgb": "#B97543", "roughness": 0.48, "subsurface": 0.025}, "#B97543"
            )
            crema = create_crema_disc(
                inner_radius_mm / 1000.0 * (0.90 if components.get("top_style") == "crema" else 0.84),
                top_z_mm / 1000.0, 0.00062, crema_material
            )
            crema.name = "DEMO_CREMA_SURFACE"
            crema["simulation_only"] = True
            model_objects.append(crema)

        ice_count = max(0, min(int(components.get("ice_count", 0)), 5))
        if ice_count:
            ice_material = make_material("MAT_DEMO_ICE", spec.get("materials", {}).get("ice", {}), "#D5E7EA")
            for index in range(ice_count):
                angle = index * 2.399963229728653
                z_mm = floor_z + (top_z_mm - floor_z) * (0.55 + (index % 3) * 0.12)
                inner_at_z = max(4.0, inner_radius_at_height(profile, z_mm))
                cube_width = max(0.006, min(0.011, inner_at_z / 1000.0 * 0.34))
                radial = inner_at_z / 1000.0 * (0.28 + (index % 2) * 0.16)
                cube = create_demo_rounded_cube(
                    "DEMO_ICE_CUBE_" + str(index + 1),
                    (math.cos(angle) * radial, math.sin(angle) * radial, z_mm / 1000.0),
                    (cube_width, cube_width * 0.88, cube_width * 1.18),
                    ice_material, "GARNISH", cube_width * 0.18
                )
                cube.rotation_euler[2] = angle * 0.4
                model_objects.append(cube)

        bubble_count = max(0, min(int(components.get("bubble_count", 0)), 36))
        if bubble_count:
            bubble_material = make_material(
                "MAT_DEMO_CARBONATION",
                {"base_color_srgb": "#E8F0E9", "roughness": 0.24, "metallic": 0.0, "coat_weight": 0.3},
                "#E8F0E9"
            )
            model_objects.extend(create_demo_bubbles(profile, floor_z, top_z_mm, bubble_count, bubble_material))

        model_objects.extend(add_demo_top_details(spec, top_z_mm, inner_radius_mm))

        if components.get("garnish_style") in ("coffee_beans", "ice_and_coffee_beans"):
            coffee_material = make_material(
                "MAT_DEMO_COFFEE_BEANS",
                {"base_color_srgb": "#3C2118", "roughness": 0.68},
                "#3C2118"
            )
            model_objects.extend(create_demo_coffee_bean_cluster(
                (top_outer_radius + 0.012, -top_outer_radius * 0.42, 0.0012),
                coffee_material, 3, 0.58
            ))

    if archetype == "food_side":
        food_material = make_material(
            "MAT_DEMO_FOOD",
            {"base_color_srgb": "#B87845", "roughness": 0.72, "subsurface": 0.06},
            "#B87845"
        )
        plate_height = float(dimensions.get("height_mm", 12))
        food_radius = float(dimensions.get("max_diameter_mm", 180)) * 0.19 / 1000.0
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=96, radius=food_radius, depth=0.018,
            location=(0.0, 0.0, (plate_height + 13) / 1000.0)
        )
        food = bpy.context.object
        food.name = "DEMO_FOOD_SAMPLE_BLOCK"
        move_object_to_collection(food, "FOOD")
        food.data.materials.append(food_material)
        bevel = food.modifiers.new("Soft sample food edge", "BEVEL")
        bevel.width = 0.003
        bevel.segments = 6
        food.modifiers.new("Food weighted normals", "WEIGHTED_NORMAL")
        food["simulation_only"] = True
        model_objects.append(food)

    height = float(dimensions.get("height_mm", max(float(point[1]) for point in profile))) / 1000.0
    diameter = float(dimensions.get("max_diameter_mm", max(float(point[0]) for point in profile) * 2)) / 1000.0
    return model_objects, height, diameter

def build_model(spec: Dict[str, Any], mode: str) -> Tuple[List[Any], float, float]:
    if mode == "demo":
        return build_demo_model(spec)


    parts = spec.get("geometry", {}).get("parts", {})
    vessel = parts.get("vessel", {})
    profile = vessel.get("profile_curve")
    model_objects: List[Any] = []
    if mode == "preview" and not profile:
        model_objects.extend(create_preview_proxy())
        return model_objects, 0.085, 0.064

    if not profile:
        raise ValueError("No vessel profile is available for final modeling")

    vessel_params = spec["materials"].get("vessel", {})
    vessel_mat = make_material("MAT_VESSEL", vessel_params, "#C8BCAF")
    vessel_obj = create_lathe_vessel(profile, vessel_mat, int(vessel.get("radial_segments", 192)))
    model_objects.append(vessel_obj)

    espresso_mat = make_material("MAT_ESPRESSO_LIQUID",
                                 spec["materials"].get("espresso_liquid", {}),
                                 "#2B160F")
    liquid = parts.get("espresso_liquid", {})
    if liquid.get("fill_height_ratio") is not None and liquid.get("interior_floor_z_mm") is not None:
        liquid_obj = create_liquid_mesh(profile, float(liquid["interior_floor_z_mm"]),
                                        float(liquid["fill_height_ratio"]), espresso_mat)
        model_objects.append(liquid_obj)

    crema = parts.get("crema", {})
    if crema.get("visibility") == "confirmed_visible_in_approved_photos":
        crema_material = make_material("MAT_ESPRESSO_CREMA",
                                       spec["materials"].get("crema", {}),
                                       "#A85F32")
        fill_ratio = float(liquid["fill_height_ratio"])
        z_max = max(float(point[1]) for point in profile)
        top_z = float(liquid["interior_floor_z_mm"]) + (z_max - float(liquid["interior_floor_z_mm"])) * fill_ratio
        radius = inner_radius_at_height(profile, top_z) / 1000.0
        thickness = float(crema["thickness_mm"]) / 1000.0
        model_objects.append(create_crema_disc(radius, top_z, thickness, crema_material))

    height = float(vessel.get("dimensions_mm", {}).get("height_mm", max(p[1] for p in profile))) / 1000.0
    diameter = float(vessel.get("dimensions_mm", {}).get("max_diameter_mm", max(p[0] for p in profile) * 2)) / 1000.0
    return model_objects, height, diameter


def setup_cameras(height: float, diameter: float) -> Dict[str, Any]:
    target = (0.0, 0.0, height * 0.50)
    extent = max(height, diameter, 0.04)
    distance = extent * 3.5
    cameras = {}
    cameras["hero_three_quarter"] = create_camera(
        "CAM_HERO_THREE_QUARTER",
        (distance * 0.82, -distance * 1.35, target[2] + distance * 0.48),
        target, focal_length=70.0
    )
    cameras["front_inspection"] = create_camera(
        "CAM_FRONT_INSPECTION", (0.0, -distance * 2.0, target[2]), target,
        orthographic=True, ortho_scale=extent * 1.55
    )
    cameras["side_inspection"] = create_camera(
        "CAM_SIDE_INSPECTION", (distance * 2.0, 0.0, target[2]), target,
        orthographic=True, ortho_scale=extent * 1.55
    )
    top_data = bpy.data.cameras.new("CAM_TOP_INSPECTION__DATA")
    top_data.type = "ORTHO"
    top_data.ortho_scale = max(diameter * 1.55, extent * 1.15)
    top = bpy.data.objects.new("CAM_TOP_INSPECTION", top_data)
    ensure_collection("LIGHTS_CAMERAS").objects.link(top)
    top.location = (0.0, 0.0, distance * 2.0)
    top.rotation_euler = (0.0, 0.0, 0.0)
    cameras["top_inspection"] = top
    macro = create_camera(
        "CAM_MACRO_SURFACE", (diameter * 0.75, -distance * 0.72, height * 1.45),
        (0.0, 0.0, height * 0.82), focal_length=100.0
    )
    cameras["macro_surface"] = macro
    return cameras


def output_path(root: Path, product_id: str, folder: str, filename: str) -> Path:
    path = root / "assets" / "products" / product_id / folder / filename
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def render_camera(scene: Any, camera: Any, resolution: Tuple[int, int], path: Path) -> Path:
    scene.camera = camera
    scene.render.resolution_x = int(resolution[0])
    scene.render.resolution_y = int(resolution[1])
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    return path


def render_demo_hero(spec: Dict[str, Any], root: Path, camera: Any) -> Path:
    """Render one portrait editorial hero per synthetic demo product."""
    product_id = spec["product_id"]
    deliverable = spec.get("image_deliverables", {}).get("editorial_hero", {})
    relative_path = deliverable.get("file") or (
        "assets/products/{}/renders/{}__DEMO__editorial-hero.png".format(product_id, product_id)
    )
    path = root / relative_path
    path.parent.mkdir(parents=True, exist_ok=True)
    render_camera(bpy.context.scene, camera, (1200, 1500), path)
    return path


def image_pixels(image: Any) -> array:
    width, height = int(image.size[0]), int(image.size[1])
    data = array("f", [0.0]) * (width * height * 4)
    image.pixels.foreach_get(data)
    return data


def compose_three_zone_lookbook(left_path: Path, top_right_path: Path, bottom_right_path: Path,
                                output: Path, width: int = 2400, height: int = 1600, gutter: int = 10) -> None:
    """Compose three rendered views into one image, using Blender's image buffers only."""
    left_w = (width - gutter) // 2
    right_w = width - left_w - gutter
    right_h = (height - gutter) // 2
    canvas = bpy.data.images.new("KOFFEIN_THREE_ZONE_LOOKBOOK", width=width, height=height, alpha=True, float_buffer=True)
    bg = array("f", [0.025, 0.018, 0.015, 1.0]) * (width * height)
    canvas.pixels.foreach_set(bg)

    placements = [
        (left_path, 0, 0, left_w, height),
        (bottom_right_path, left_w + gutter, 0, right_w, right_h),
        (top_right_path, left_w + gutter, right_h + gutter, right_w, height - right_h - gutter)
    ]
    loaded = []
    try:
        for file_path, x, y, dest_w, dest_h in placements:
            image = bpy.data.images.load(str(file_path), check_existing=False)
            loaded.append(image)
            src_w, src_h = int(image.size[0]), int(image.size[1])
            src = image_pixels(image)
            # Builder renders exact target dimensions. Keep a guarded nearest-neighbour fallback.
            if (src_w, src_h) == (dest_w, dest_h):
                for row in range(dest_h):
                    source_start = row * src_w * 4
                    dest_start = ((y + row) * width + x) * 4
                    bg[dest_start:dest_start + dest_w * 4] = src[source_start:source_start + dest_w * 4]
            else:
                for row in range(dest_h):
                    source_row = min(src_h - 1, int(row * src_h / dest_h))
                    for column in range(dest_w):
                        source_column = min(src_w - 1, int(column * src_w / dest_w))
                        source_offset = (source_row * src_w + source_column) * 4
                        dest_offset = ((y + row) * width + x + column) * 4
                        bg[dest_offset:dest_offset + 4] = src[source_offset:source_offset + 4]
        canvas.pixels.foreach_set(bg)
        canvas.filepath_raw = str(output)
        canvas.file_format = "PNG"
        canvas.save()
    finally:
        for image in loaded:
            bpy.data.images.remove(image)
        bpy.data.images.remove(canvas)


def render_all_views(spec: Dict[str, Any], root: Path, cameras: Dict[str, Any], suffix: str = "") -> Dict[str, str]:
    product_id = spec["product_id"]
    render_folder = root / "assets" / "products" / product_id / "renders"
    render_folder.mkdir(parents=True, exist_ok=True)

    hero_path = output_path(root, product_id, "renders", product_id + suffix + "__editorial-hero.png")
    render_camera(bpy.context.scene, cameras["hero_three_quarter"], (2048, 2560), hero_path)

    qa_paths = {}
    for view, resolution in (
        ("front_inspection", (1024, 1024)),
        ("side_inspection", (1024, 1024)),
        ("top_inspection", (1024, 1024)),
        ("macro_surface", (1200, 800))
    ):
        file_path = output_path(root, product_id, "qa", product_id + suffix + "__" + view + ".png")
        render_camera(bpy.context.scene, cameras[view], resolution, file_path)
        qa_paths[view] = str(file_path)

    lookbook_spec = spec["image_deliverables"]["three_zone_lookbook"]
    width, height = 2400, 1600
    gutter = int(lookbook_spec.get("gutters", {}).get("width_px_at_2400", 10))
    left_w = (width - gutter) // 2
    right_w = width - left_w - gutter
    right_h = (height - gutter) // 2

    left = output_path(root, product_id, "renders", product_id + suffix + "__panel-left.png")
    top_right = output_path(root, product_id, "renders", product_id + suffix + "__panel-top-right.png")
    bottom_right = output_path(root, product_id, "renders", product_id + suffix + "__panel-bottom-right.png")
    render_camera(bpy.context.scene, cameras["hero_three_quarter"], (left_w, height), left)
    render_camera(bpy.context.scene, cameras["top_inspection"], (right_w, height - right_h - gutter), top_right)
    render_camera(bpy.context.scene, cameras["macro_surface"], (right_w, right_h), bottom_right)

    lookbook_path = output_path(root, product_id, "renders", product_id + suffix + "__three-zone-lookbook.png")
    compose_three_zone_lookbook(left, top_right, bottom_right, lookbook_path, width, height, gutter)
    return {
        "editorial_hero": str(hero_path),
        "three_zone_lookbook": str(lookbook_path),
        "qa_views": qa_paths,
        "lookbook_panels": {"left": str(left), "top_right": str(top_right), "bottom_right": str(bottom_right)}
    }


def save_blend(root: Path, product_id: str, mode: str) -> Path:
    folder = root / "assets" / "products" / product_id / "model"
    folder.mkdir(parents=True, exist_ok=True)
    suffix = "__BLOCKOUT" if mode == "preview" else ("__CONCEPT" if mode == "concept" else ("__DEMO" if mode == "demo" else ""))
    path = folder / (product_id + suffix + ".blend")
    bpy.ops.wm.save_as_mainfile(filepath=str(path))
    return path


def export_glb(root: Path, product_id: str, mode: str = "final") -> Path:
    folder = root / "assets" / "products" / product_id / "exports"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / (product_id + ("__CONCEPT" if mode == "concept" else ("__DEMO" if mode == "demo" else "")) + ".glb")
    bpy.ops.object.select_all(action="DESELECT")
    export_names = {"VESSEL", "LIQUID_AND_CREMA", "PACKAGING", "FOOD", "GARNISH"}
    for obj in bpy.context.scene.objects:
        if obj.users_collection and any(collection.name in export_names for collection in obj.users_collection):
            obj.select_set(True)
    try:
        bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True,
                                  export_apply=True, export_materials="EXPORT")
    except Exception as exc:
        raise RuntimeError("GLB export failed. Confirm Blender's glTF 2.0 exporter is enabled: {}".format(exc))
    return path




def collect_geometry_metrics(model_objects: Sequence[Any]) -> Dict[str, Any]:
    """Collect Blender mesh metrics without claiming checks we do not perform."""
    mesh_objects = [
        obj for obj in model_objects
        if getattr(obj, "type", "MESH") == "MESH"
        and getattr(obj, "data", None) is not None
        and hasattr(obj.data, "polygons")
    ]
    vertex_count = 0
    polygon_count = 0
    triangle_count = 0
    material_slot_count = 0
    uv_layer_count = 0
    degenerate_face_count = 0
    normals_checked = 0
    normals_valid = True
    estimated_draw_calls = 0
    bounds_by_object: List[Dict[str, Any]] = []

    for obj in mesh_objects:
        mesh = obj.data
        vertices = getattr(mesh, "vertices", [])
        polygons = list(getattr(mesh, "polygons", []))
        materials = getattr(mesh, "materials", [])
        uv_layers = getattr(mesh, "uv_layers", [])
        vertex_count += len(vertices)
        polygon_count += len(polygons)
        material_slot_count += len(materials)
        uv_layer_count += len(uv_layers)
        triangle_count += sum(max(len(getattr(poly, "vertices", [])) - 2, 0) for poly in polygons)
        used_materials = {
            int(getattr(poly, "material_index", 0))
            for poly in polygons
        }
        if polygons:
            estimated_draw_calls += max(1, len(used_materials))

        for polygon in polygons:
            area = getattr(polygon, "area", None)
            if area is not None and (not math.isfinite(float(area)) or float(area) <= 1e-12):
                degenerate_face_count += 1
            normal = getattr(polygon, "normal", None)
            if normal is not None:
                normals_checked += 1
                try:
                    components = [float(component) for component in normal]
                    valid = (
                        len(components) == 3
                        and all(math.isfinite(component) for component in components)
                        and sum(component * component for component in components) > 1e-12
                    )
                except (TypeError, ValueError):
                    valid = False
                normals_valid = normals_valid and valid

        dimensions = getattr(obj, "dimensions", None)
        if dimensions is not None:
            try:
                bounds_by_object.append({
                    "object": str(getattr(obj, "name", "unnamed_mesh")),
                    "dimensions_m": [round(float(value), 6) for value in dimensions]
                })
            except (TypeError, ValueError):
                bounds_by_object.append({
                    "object": str(getattr(obj, "name", "unnamed_mesh")),
                    "dimensions_m": None
                })

    non_manifold_edge_count: Optional[int] = None
    non_manifold_status = "not_available_without_blender"
    if bpy is not None and mesh_objects:
        try:
            import bmesh  # type: ignore
            count = 0
            for obj in mesh_objects:
                bm = bmesh.new()
                try:
                    bm.from_mesh(obj.data)
                    count += sum(1 for edge in bm.edges if not edge.is_manifold)
                finally:
                    bm.free()
            non_manifold_edge_count = count
            non_manifold_status = "measured"
        except Exception:
            non_manifold_status = "measurement_failed"

    return {
        "status": "measured" if mesh_objects else "no_mesh_objects",
        "mesh_object_count": len(mesh_objects),
        "vertex_count": vertex_count,
        "polygon_count": polygon_count,
        "triangle_count_estimate": triangle_count,
        "material_slot_count": material_slot_count,
        "estimated_draw_calls": estimated_draw_calls,
        "uv_layer_count": uv_layer_count,
        "uv_requirement": "procedural_materials_do_not_require_uvs" if uv_layer_count == 0 else "uv_layers_present",
        "degenerate_face_count": degenerate_face_count,
        "normal_vectors_checked": normals_checked,
        "normal_vectors_finite_and_nonzero": normals_valid if normals_checked else None,
        "non_manifold_edge_count": non_manifold_edge_count,
        "non_manifold_measurement": non_manifold_status,
        "bounds_by_object": bounds_by_object,
        "self_intersections": "not_evaluated_requires_dedicated_collision_or_mesh_intersection_test"
    }


def inspect_glb_container(path: Path) -> Dict[str, Any]:
    """Check the GLB v2 container header and declared byte length."""
    if not path.is_file():
        return {"status": "missing", "file_size_bytes": 0}
    size = path.stat().st_size
    if size < 12:
        return {"status": "invalid_header", "file_size_bytes": size}
    with path.open("rb") as stream:
        header = stream.read(12)
    magic = header[:4]
    version = int.from_bytes(header[4:8], "little")
    declared_length = int.from_bytes(header[8:12], "little")
    valid = magic == b"glTF" and version == 2 and declared_length == size
    return {
        "status": "valid_container_header" if valid else "invalid_container_header",
        "magic": magic.decode("ascii", errors="replace"),
        "version": version,
        "declared_length_bytes": declared_length,
        "file_size_bytes": size,
        "length_matches_file": declared_length == size
    }



def write_report(root: Path, spec: Dict[str, Any], mode: str,
                 outputs: Dict[str, Any], warnings: List[str],
                 geometry_metrics: Optional[Dict[str, Any]] = None) -> Path:
    product_id = spec["product_id"]
    folder = root / "assets" / "products" / product_id / "qa"
    folder.mkdir(parents=True, exist_ok=True)
    report = {
        "builder_version": BUILDER_VERSION,
        "product_id": product_id,
        "mode": mode,
        "build_result": "blockout_only" if mode == "preview" else ("concept_preview_not_approved" if mode == "concept" else ("demo_built_not_approved" if mode == "demo" else "built_pending_human_qa")),
        "demo_only": mode == "demo" or spec.get("demo_only", False),
        "simulation_only": mode == "demo" or spec.get("simulation_only", False),
        "final_approval": False,
        "source_spec": spec.get("asset_id"),
        "generated_outputs": outputs,
        "warnings": warnings,
        "geometry_metrics": geometry_metrics or {"status": "not_collected"},
        "unresolved_fields": spec.get("unresolved_fields", []),
        "human_review_required": True
    }
    path = folder / (product_id + ("__CONCEPT" if mode == "concept" else ("__DEMO" if mode == "demo" else "")) + "__build-report.json")
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return path


def build(spec: Dict[str, Any], mode: str, root: Path, render_lookbook: bool,
          save_project: bool, do_export: bool, render_hero: bool = False) -> Dict[str, Any]:
    require_blender()
    errors = validate_spec(spec, mode, root)
    if errors:
        raise ValueError("Scene specification rejected:\n- " + "\n- ".join(errors))

    clear_scene()
    scene = bpy.context.scene
    configure_render(scene, spec, mode)

    model_objects, height, diameter = build_model(spec, mode)
    geometry_metrics = collect_geometry_metrics(model_objects)
    create_floor()
    cameras = setup_cameras(height, diameter)
    setup_lighting(spec, (0.0, 0.0, height * 0.5), max(height, diameter) * 3.5)
    scene.camera = cameras["hero_three_quarter"]

    product_id = spec["product_id"]
    outputs: Dict[str, Any] = {}
    if save_project:
        outputs["blend"] = str(save_blend(root, product_id, mode))
    if render_lookbook:
        suffix = "__CONCEPT" if mode == "concept" else ("__DEMO" if mode == "demo" else "")
        outputs.update(render_all_views(spec, root, cameras, suffix))
    if render_hero:
        if mode != "demo":
            raise ValueError("The individual editorial hero render is available only in DEMO mode.")
        outputs["editorial_hero"] = str(render_demo_hero(spec, root, cameras["hero_three_quarter"]).relative_to(root))
    if mode in ("concept", "final", "demo") and do_export:
        glb_path = export_glb(root, product_id, mode)
        outputs["glb"] = str(glb_path)
        geometry_metrics["glb_container"] = inspect_glb_container(glb_path)
        if geometry_metrics["glb_container"]["status"] != "valid_container_header":
            raise RuntimeError("Exported GLB has an invalid container header or declared byte length.")
    else:
        geometry_metrics["glb_container"] = {"status": "not_exported"}

    warnings = []
    if mode == "preview":
        warnings.append("BLOCKOUT ONLY: wireframe envelope has arbitrary visualization scale and is not the real Koffein vessel.")
    if mode == "concept":
        warnings.extend([
            "CONCEPT ONLY: dimensions are provisional Japanese small-cup design estimates, not physical measurements of Koffein equipment.",
            "The concept GLB is deliberately suffixed __CONCEPT and is not eligible for public viewer registration.",
            "The look-development fill and matte-black ceramic finish are not confirmed service facts."
        ])
    if mode == "demo":
        warnings.extend(["DEMO ONLY: geometry, dimensions, fills, recipes and packaging are synthetic sample values.", "The __DEMO GLB is not eligible for public viewer registration or real product claims."])
    if mode == "final":
        warnings.append("Final approval remains false until a reviewer compares all outputs with approved product photographs.")
    report_path = write_report(root, spec, mode, outputs, warnings, geometry_metrics)
    outputs["qa_report"] = str(report_path)
    return outputs


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = parse_args(argv if argv is not None else sys.argv[1:])
    spec_path = Path(args.spec).resolve()
    root = Path(args.output_root).resolve()
    spec = load_json(spec_path)

    if args.mode in ("validate", "validate-concept", "validate-final", "validate-demo"):
        validation_mode = "final" if args.mode == "validate-final" else ("concept" if args.mode == "validate-concept" else ("demo" if args.mode == "validate-demo" else "validate"))
        errors = validate_spec(spec, validation_mode, root)
        if errors:
            print("Koffein scene spec rejected:")
            for error in errors:
                print(" - " + error)
            return 2
        label = "final production contract valid" if validation_mode == "final" else ("parametric cup concept contract valid" if validation_mode == "concept" else ("demo scene contract valid" if validation_mode == "demo" else "scene spec valid"))
        print("Koffein {}: {}".format(label, spec["product_id"]))
        return 0

    errors = validate_spec(spec, args.mode, root)
    if errors:
        print("Koffein scene spec rejected:")
        for error in errors:
            print(" - " + error)
        return 2

    outputs = build(spec, args.mode, root, args.render_lookbook,
                    not args.no_save_blend, not args.no_export_glb)
    print(json.dumps(outputs, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
