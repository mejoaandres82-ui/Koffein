"""Blender Principled BSDF authoring for PHOTO2GEOMETRY.

This file must be imported from Blender's bundled Python runtime (bpy).
Material profile validation lives in material_profiles.py and is pure Python.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any

import bpy


class BlenderMaterialBuildError(RuntimeError):
    """Raised when a Blender material cannot be constructed safely."""


def _set_input(node: bpy.types.Node, socket_name: str, value: Any, *, required: bool = False) -> bool:
    socket = node.inputs.get(socket_name)
    if socket is None:
        if required:
            raise BlenderMaterialBuildError(
                f"Principled BSDF socket {socket_name!r} is unavailable in Blender {bpy.app.version_string}"
            )
        return False
    socket.default_value = value
    return True


def _load_map(
    path_value: str | None,
    *,
    color_space: str,
    texture_root: str | Path | None,
    label: str,
) -> bpy.types.Image | None:
    if not path_value:
        return None
    source = Path(path_value)
    if not source.is_absolute():
        if texture_root is None:
            raise BlenderMaterialBuildError(
                f"{label} is relative but texture_root was not supplied: {path_value}"
            )
        source = Path(texture_root) / source
    if not source.is_file():
        raise BlenderMaterialBuildError(f"{label} texture does not exist: {source}")
    image = bpy.data.images.load(str(source), check_existing=True)
    try:
        image.colorspace_settings.name = color_space
    except Exception as exc:
        raise BlenderMaterialBuildError(
            f"Could not set {label} image colour space to {color_space!r}: {exc}"
        ) from exc
    return image


def create_ceramic_material(
    *,
    variant: dict[str, Any],
    microtexture: dict[str, Any],
    material_name: str,
    texture_root: str | Path | None = None,
    target_object: bpy.types.Object | None = None,
) -> tuple[bpy.types.Material, dict[str, Any]]:
    """Create an editable Principled BSDF ceramic material and report provenance.

    All scalar parameters are sourced from a versioned material variant JSON.
    Optional image maps are separate and have their colour-space declarations.
    Procedural microtexture is applied identically to all variants in a comparison.
    """
    from materials.material_profiles import srgb_to_linear

    base_color_srgb = variant.get("base_color_srgb")
    if base_color_srgb is None:
        raise BlenderMaterialBuildError(f"{variant.get('variant_id')} has no base_color_srgb")
    base_color_linear = srgb_to_linear(base_color_srgb)

    existing = bpy.data.materials.get(material_name)
    if existing is not None:
        if existing.users > 0:
            raise BlenderMaterialBuildError(
                f"Material {material_name!r} already exists and is in use; use a unique name"
            )
        bpy.data.materials.remove(existing)

    material = bpy.data.materials.new(material_name)
    material.use_nodes = True
    material.diffuse_color = (*base_color_linear, 1.0)
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    nodes.clear()

    output = nodes.new("ShaderNodeOutputMaterial")
    output.name = "P2G_MATERIAL_OUTPUT"
    output.location = (620, 80)

    shader = nodes.new("ShaderNodeBsdfPrincipled")
    shader.name = "P2G_PRINCIPLED_OPENPBR"
    shader.label = f"{variant.get('display_name', variant.get('variant_id'))}"
    shader.location = (300, 80)

    _set_input(shader, "Base Color", (*base_color_linear, 1.0), required=True)
    _set_input(shader, "Metallic", float(variant.get("metallic", 0.0)), required=True)
    _set_input(shader, "Roughness", float(variant["base_roughness"]), required=True)
    _set_input(shader, "IOR", float(variant.get("ior", 1.5)))
    _set_input(shader, "Transmission Weight", float(variant.get("transmission", 0.0)))
    _set_input(shader, "Coat Weight", float(variant.get("coat_weight", 0.0)))
    _set_input(shader, "Coat Roughness", float(variant.get("coat_roughness", 0.03)))
    _set_input(shader, "Coat IOR", float(variant.get("coat_ior", 1.5)))
    _set_input(shader, "Subsurface Weight", 0.0)
    _set_input(shader, "Sheen Weight", 0.0)
    if hasattr(shader, "distribution"):
        try:
            shader.distribution = "MULTI_GGX"
        except Exception:
            pass

    links.new(shader.outputs["BSDF"], output.inputs["Surface"])
    warnings: list[str] = []
    map_reports: dict[str, Any] = {}
    maps = variant.get("maps", {})
    image_nodes: list[bpy.types.Node] = []

    # UV is preferred for authored PBR textures. Generated coordinates are a
    # fallback only; they are not a guarantee of physically uniform texture scale.
    map_target = target_object or bpy.context.object
    has_uv = (
        bool(getattr(map_target.data, "uv_layers", None))
        if map_target is not None and map_target.type == "MESH"
        else False
    )
    texcoord = nodes.new("ShaderNodeTexCoord")
    texcoord.location = (-900, 80)
    texcoord_output = texcoord.outputs.get("UV") if has_uv else texcoord.outputs.get("Generated")
    if texcoord_output is None:
        texcoord_output = texcoord.outputs.get("Object")
    if not has_uv:
        warnings.append(
            "Target mesh has no UV layer; optional image maps use Generated/Object coordinates, not a calibrated physical UV layout."
        )

    def image_node_for(map_id: str, *, color_space: str, y: float) -> bpy.types.Node | None:
        spec = maps.get(map_id, {})
        image = _load_map(
            spec.get("path"),
            color_space=spec.get("color_space", color_space),
            texture_root=texture_root,
            label=map_id,
        )
        if image is None:
            map_reports[map_id] = {"loaded": False, "reason": "no_path_supplied"}
            return None
        tex = nodes.new("ShaderNodeTexImage")
        tex.name = f"P2G_TEX_{map_id.upper()}"
        tex.label = f"{map_id} ({image.name})"
        tex.image = image
        tex.interpolation = "Linear"
        tex.extension = "REPEAT"
        tex.location = (-620, y)
        if texcoord_output is not None:
            links.new(texcoord_output, tex.inputs["Vector"])
        image_nodes.append(tex)
        map_reports[map_id] = {
            "loaded": True,
            "image": image.name,
            "color_space": image.colorspace_settings.name,
            "path": spec.get("path"),
        }
        return tex

    base_tex = image_node_for("base_color", color_space="sRGB", y=430)
    if base_tex is not None:
        links.new(base_tex.outputs["Color"], shader.inputs["Base Color"])

    rough_tex = image_node_for("roughness", color_space="Non-Color", y=180)
    if rough_tex is not None:
        links.new(rough_tex.outputs["Color"], shader.inputs["Roughness"])

    normal_tex = image_node_for("normal", color_space="Non-Color", y=-100)
    previous_normal = None
    if normal_tex is not None:
        normal_node = nodes.new("ShaderNodeNormalMap")
        normal_node.name = "P2G_NORMAL_MAP"
        normal_node.location = (-100, -100)
        normal_node.space = "TANGENT"
        links.new(normal_tex.outputs["Color"], normal_node.inputs["Color"])
        previous_normal = normal_node.outputs["Normal"]

    height_tex = image_node_for("height", color_space="Non-Color", y=-380)
    if height_tex is not None:
        height_bump = nodes.new("ShaderNodeBump")
        height_bump.name = "P2G_HEIGHT_BUMP"
        height_bump.location = (100, -180)
        height_bump.inputs["Strength"].default_value = float(maps["height"].get("bump_strength", 0.12))
        height_bump.inputs["Distance"].default_value = float(maps["height"].get("bump_distance_m", 0.00005))
        links.new(height_tex.outputs["Color"], height_bump.inputs["Height"])
        if previous_normal is not None:
            links.new(previous_normal, height_bump.inputs["Normal"])
        previous_normal = height_bump.outputs["Normal"]

    micro_report: dict[str, Any] = {"enabled": False}
    if microtexture.get("enabled", False):
        geometry = nodes.new("ShaderNodeNewGeometry")
        geometry.name = "P2G_MICRO_GEOMETRY_POSITION"
        geometry.location = (-900, -650)

        noise = nodes.new("ShaderNodeTexNoise")
        noise.name = "P2G_CERAMIC_MICRO_NOISE"
        noise.location = (-620, -650)
        # Scale metric position coordinates before Noise Texture so the
        # physical feature scale is not limited by the Noise Scale UI range.
        vector_scale = nodes.new("ShaderNodeVectorMath")
        vector_scale.name = "P2G_MICRO_COORDINATE_SCALE"
        vector_scale.operation = "SCALE"
        vector_scale.location = (-760, -650)
        vector_scale.inputs["Scale"].default_value = float(microtexture["noise_scale_per_meter"])
        links.new(geometry.outputs["Position"], vector_scale.inputs["Vector"])

        noise.noise_dimensions = "3D"
        noise.inputs["Scale"].default_value = 1.0
        noise.inputs["Detail"].default_value = float(microtexture.get("detail", 2.0))
        noise.inputs["Roughness"].default_value = float(microtexture.get("roughness", 0.55))
        links.new(vector_scale.outputs["Vector"], noise.inputs["Vector"])

        # Roughness modulation is intentionally low amplitude and uses the
        # same noise field for every finish. An authored roughness map takes
        # precedence when one is supplied.
        roughness_variation = float(microtexture.get("roughness_variation_amplitude", 0.0))
        if rough_tex is None and roughness_variation > 0.0:
            base_roughness = float(variant["base_roughness"])
            roughness_range = nodes.new("ShaderNodeMapRange")
            roughness_range.name = "P2G_CERAMIC_MICRO_ROUGHNESS"
            roughness_range.location = (-80, 180)
            roughness_range.clamp = True
            roughness_range.inputs["From Min"].default_value = 0.0
            roughness_range.inputs["From Max"].default_value = 1.0
            roughness_range.inputs["To Min"].default_value = max(0.0, base_roughness - roughness_variation)
            roughness_range.inputs["To Max"].default_value = min(1.0, base_roughness + roughness_variation)
            links.new(noise.outputs["Fac"], roughness_range.inputs["Value"])
            links.new(roughness_range.outputs["Result"], shader.inputs["Roughness"])

        bump = nodes.new("ShaderNodeBump")
        bump.name = "P2G_CERAMIC_MICRO_BUMP"
        bump.location = (80, -520)
        bump.inputs["Strength"].default_value = float(microtexture["bump_strength"])
        bump.inputs["Distance"].default_value = float(microtexture["bump_distance_m"])
        links.new(noise.outputs["Fac"], bump.inputs["Height"])
        if previous_normal is not None:
            links.new(previous_normal, bump.inputs["Normal"])
        previous_normal = bump.outputs["Normal"]

        micro_report = {
            "enabled": True,
            "source_type": microtexture.get("source_type", "procedural"),
            "physical_feature_scale_m": float(microtexture["physical_feature_scale_m"]),
            "noise_scale_per_meter": float(microtexture["noise_scale_per_meter"]),
            "bump_distance_m": float(microtexture["bump_distance_m"]),
            "bump_strength": float(microtexture["bump_strength"]),
            "roughness_variation_amplitude": float(microtexture.get("roughness_variation_amplitude", 0.0)),
            "note": microtexture.get("note"),
        }
    if previous_normal is not None:
        links.new(previous_normal, shader.inputs["Normal"])

    material["photo2geometry_variant_id"] = str(variant.get("variant_id", "unknown"))
    material["photo2geometry_source_type"] = str(variant.get("source_type", "unspecified"))
    material["photo2geometry_status"] = (
        str(variant.get("expected_finish", "lookdev_experiment"))
    )
    material["photo2geometry_base_roughness"] = float(variant["base_roughness"])
    material["photo2geometry_coat_weight"] = float(variant.get("coat_weight", 0.0))
    material["photo2geometry_microtexture_enabled"] = bool(microtexture.get("enabled", False))

    report = {
        "material_name": material.name,
        "variant_id": variant.get("variant_id"),
        "display_name": variant.get("display_name"),
        "source_type": variant.get("source_type"),
        "source_reference": variant.get("source_reference", variant.get("source_recipe")),
        "parameters": {
            "base_color_srgb": [float(v) for v in base_color_srgb],
            "base_color_linear": list(base_color_linear),
            "metallic": float(variant.get("metallic", 0.0)),
            "base_roughness": float(variant["base_roughness"]),
            "ior": float(variant.get("ior", 1.5)),
            "transmission": float(variant.get("transmission", 0.0)),
            "coat_weight": float(variant.get("coat_weight", 0.0)),
            "coat_roughness": float(variant.get("coat_roughness", 0.03)),
            "coat_ior": float(variant.get("coat_ior", 1.5)),
        },
        "microtexture": micro_report,
        "maps": map_reports,
        "warnings": warnings,
    }
    return material, report
