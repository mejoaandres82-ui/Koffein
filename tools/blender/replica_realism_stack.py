"""Non-destructive realism refinement for published base models.

The downloaded source object is never edited. The helper creates a duplicate mesh
and duplicate materials in a dedicated refinement collection, then layers low-
amplitude detail while preserving original image-map connections.
"""
from __future__ import annotations

from typing import Any, Dict, Optional

try:
    import bpy  # type: ignore
except ImportError:  # Allows static import outside Blender for diagnostics.
    bpy = None


def require_blender() -> None:
    if bpy is None:
        raise RuntimeError("Run this helper from Blender's Python runtime.")


def ensure_collection(name: str, parent=None):
    require_blender()
    collection = bpy.data.collections.get(name)
    if collection is None:
        collection = bpy.data.collections.new(name)
    if parent is None:
        parent = bpy.context.scene.collection
    if collection.name not in [child.name for child in parent.children]:
        parent.children.link(collection)
    return collection


def _move_to_collection(obj: Any, collection: Any) -> None:
    for current in list(obj.users_collection):
        current.objects.unlink(obj)
    collection.objects.link(obj)


def make_refinement_copy(source_obj: Any, product_id: str, collection_name: str = "KOFFEIN__REFINEMENT") -> Any:
    """Copy source mesh/data/materials, preserving the original object and datablocks."""
    require_blender()
    if not product_id or not isinstance(product_id, str):
        raise ValueError("product_id must be a non-empty string")
    collection = ensure_collection(collection_name)
    refined = source_obj.copy()
    if getattr(source_obj, "data", None) is not None:
        refined.data = source_obj.data.copy()
    refined.name = product_id.upper() + "__REFINED__" + source_obj.name
    collection.objects.link(refined)
    if hasattr(refined.data, "materials"):
        for index, material in enumerate(list(refined.data.materials)):
            if material is not None:
                refined.data.materials[index] = material.copy()
                refined.data.materials[index].name = product_id.upper() + "__" + material.name + "__REFINED"
    refined["replica_source_object"] = source_obj.name
    refined["replica_source_mesh"] = source_obj.data.name if getattr(source_obj, "data", None) else ""
    refined["replica_product_id"] = product_id
    refined["source_immutable"] = True
    refined["refinement_mode"] = "non_destructive_duplicate"
    return refined


def _find_principled(material: Any) -> Any:
    if not material.use_nodes:
        material.use_nodes = True
    for node in material.node_tree.nodes:
        if node.type == "BSDF_PRINCIPLED":
            return node
    raise ValueError("No Principled BSDF found in material: " + material.name)


def _socket_link(material: Any, socket: Any):
    return next((link for link in material.node_tree.links if link.to_socket == socket), None)


def add_multiscale_surface_detail(material: Any, profile: Dict[str, Any], label: Optional[str] = None) -> Any:
    """Add macro/micro bump and subtle roughness modulation to a copied material.

    Existing base color, roughness, normal-map and other image links are retained
    and routed through the new detail nodes rather than replaced.
    """
    require_blender()
    result = material
    if not result.use_nodes:
        result.use_nodes = True
    nodes = result.node_tree.nodes
    links = result.node_tree.links
    principled = _find_principled(result)
    name = label or result.name + "__REALISM"

    coord = nodes.new("ShaderNodeTexCoord")
    coord.name = name + "__COORD"
    noise = nodes.new("ShaderNodeTexNoise")
    noise.name = name + "__MACRO_NOISE"
    noise.inputs["Scale"].default_value = float(profile.get("macro_scale", 36.0))
    noise.inputs["Detail"].default_value = float(profile.get("macro_detail", 4.0))
    noise.inputs["Roughness"].default_value = float(profile.get("macro_roughness", 0.65))
    links.new(coord.outputs["Generated"], noise.inputs["Vector"])

    current_normal = principled.inputs.get("Normal")
    prior_normal_link = _socket_link(result, current_normal) if current_normal else None
    prior_normal_from = (prior_normal_link.from_socket if prior_normal_link else None)
    if prior_normal_link:
        links.remove(prior_normal_link)

    macro_bump = nodes.new("ShaderNodeBump")
    macro_bump.name = name + "__MACRO_BUMP"
    macro_bump.inputs["Strength"].default_value = min(0.18, max(0.0, float(profile.get("macro_strength", 0.06))))
    macro_bump.inputs["Distance"].default_value = max(0.00001, float(profile.get("macro_distance", 0.0015)))
    links.new(noise.outputs["Fac"], macro_bump.inputs["Height"])
    if prior_normal_from is not None:
        links.new(prior_normal_from, macro_bump.inputs["Normal"])

    last_normal = macro_bump.outputs["Normal"]
    if profile.get("micro_enabled", True):
        voronoi = nodes.new("ShaderNodeTexVoronoi")
        voronoi.name = name + "__MICRO_VORONOI"
        voronoi.distance = "EUCLIDEAN"
        voronoi.inputs["Scale"].default_value = float(profile.get("micro_scale", 120.0))
        links.new(coord.outputs["Generated"], voronoi.inputs["Vector"])
        micro_bump = nodes.new("ShaderNodeBump")
        micro_bump.name = name + "__MICRO_BUMP"
        micro_bump.inputs["Strength"].default_value = min(0.18, max(0.0, float(profile.get("micro_strength", 0.035))))
        micro_bump.inputs["Distance"].default_value = max(0.00001, float(profile.get("micro_distance", 0.00035)))
        links.new(voronoi.outputs["Distance"], micro_bump.inputs["Height"])
        links.new(last_normal, micro_bump.inputs["Normal"])
        last_normal = micro_bump.outputs["Normal"]
    links.new(last_normal, principled.inputs["Normal"])

    roughness_input = principled.inputs.get("Roughness")
    if roughness_input is not None:
        previous = _socket_link(result, roughness_input)
        original_link = previous.from_socket if previous else None
        original_value = float(roughness_input.default_value)
        if previous:
            links.remove(previous)
        variation = nodes.new("ShaderNodeMapRange")
        variation.name = name + "__ROUGHNESS_VARIATION"
        variation.inputs["From Min"].default_value = 0.0
        variation.inputs["From Max"].default_value = 1.0
        variation.inputs["To Min"].default_value = float(profile.get("roughness_min", 0.92))
        variation.inputs["To Max"].default_value = float(profile.get("roughness_max", 1.08))
        links.new(noise.outputs["Fac"], variation.inputs["Value"])
        multiply = nodes.new("ShaderNodeMath")
        multiply.name = name + "__ROUGHNESS_MULTIPLY"
        multiply.operation = "MULTIPLY"
        if original_link is not None:
            links.new(original_link, multiply.inputs[0])
        else:
            multiply.inputs[0].default_value = original_value
        links.new(variation.outputs["Result"], multiply.inputs[1])
        links.new(multiply.outputs[0], roughness_input)

    result["realism_layer"] = "macro_micro_surface_v1"
    result["realism_source_maps_preserved"] = True
    result["realism_profile"] = str(profile.get("profile_id", name))
    return result


def add_non_destructive_edge_refinement(obj: Any, bevel_ratio: float = 0.0015, segments: int = 3,
                                        weighted_normals: bool = True) -> list:
    """Add non-applied bevel/weighted normal modifiers to the refinement copy only."""
    require_blender()
    if obj.type != "MESH":
        return []
    if not 0 < float(bevel_ratio) <= 0.02:
        raise ValueError("bevel_ratio must be in (0, 0.02]")
    bounds = [float(value) for value in obj.dimensions]
    shortest = min((value for value in bounds if value > 1e-7), default=0.0)
    if shortest <= 0:
        raise ValueError("Cannot measure object dimensions for edge refinement")
    width = shortest * float(bevel_ratio)
    created = []
    bevel = obj.modifiers.new("KOFFEIN__NON_DESTRUCTIVE_MICRO_BEVEL", "BEVEL")
    bevel.width = width
    bevel.segments = max(1, min(6, int(segments)))
    bevel.limit_method = "ANGLE"
    created.append(bevel)
    if weighted_normals:
        modifier = obj.modifiers.new("KOFFEIN__WEIGHTED_NORMAL", "WEIGHTED_NORMAL")
        created.append(modifier)
    obj["realism_edge_bevel_width"] = width
    obj["realism_modifiers_not_applied"] = True
    return created


def refine_published_object(source_obj: Any, product_id: str, profile: Dict[str, Any],
                            bevel_ratio: float = 0.0015) -> Any:
    """Create a reversible product-specific copy and apply the selected realism layers."""
    refined = make_refinement_copy(source_obj, product_id)
    if refined.type == "MESH":
        for slot in refined.material_slots:
            if slot.material is not None:
                add_multiscale_surface_detail(slot.material, profile, product_id.upper() + "__" + slot.material.name)
        add_non_destructive_edge_refinement(refined, bevel_ratio=bevel_ratio)
    refined["realism_stack_version"] = "1.0.0"
    refined["realism_profile_id"] = str(profile.get("profile_id", "unassigned"))
    return refined
