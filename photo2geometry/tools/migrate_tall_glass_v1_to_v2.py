#!/usr/bin/env python3
"""Migrate Photo2Geometry legacy tall_glass dictionaries into the v2 registry.

This tool preserves every legacy parameter ID, never infers measurements from
uncalibrated product images, and normalizes legacy dependency labels into either
true directed dependencies, non-computational relationships, or typed context
inputs. It emits reproducible JSON recipes and a Blender bpy builder.
"""
from __future__ import annotations
import argparse, copy, hashlib, json, math, re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
if SCRIPT_DIR.name == "tools" and (SCRIPT_DIR.parent / "catalog").exists():
    ROOT = SCRIPT_DIR.parent
    SOURCE = ROOT / "research" / "legacy"
    OUT = ROOT
else:
    ROOT = SCRIPT_DIR
    SOURCE = ROOT / "legacy"
    OUT = ROOT / "photo2geometry"


def load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def title_alias(alias: str) -> str:
    return alias.replace("_", " ").replace("-", " ").strip().capitalize()

# Only aliases with an unambiguous one-to-one meaning are connected to local
# or global records. All other labels receive stable INPUT_* records.
ALIAS_TO_REF = {
    # Local geometry
    "height": "GEO_HEIGHT", "object_height": "GEO_HEIGHT",
    "diameter": "GEO_DIAMETER_RIM", "wall_thickness": "GEO_WALL_THICKNESS",
    "thickness": "GEO_WALL_THICKNESS", "base_thickness": "GEO_BASE_THICKNESS",
    "rim_radius": "GEO_RIM_RADIUS", "profile_points": "GEO_PROFILE_POINTS",
    "profile_continuity": "INPUT_PROFILE_CONTINUITY", "mesh_topology": "GEO_MANIFOLD",
    "outer_profile": "GEO_PROFILE_POINTS", "inner_profile": "GEO_PROFILE_POINTS",
    "base_profile": "GEO_PROFILE_POINTS", "rim_profile": "GEO_PROFILE_POINTS",
    "glass_geometry": "GEO_PROFILE_POINTS", "glass_curvature": "GEO_TAPER",
    "inner_floor": "INPUT_INNER_FLOOR_GEOMETRY", "outer_floor": "INPUT_OUTER_FLOOR_GEOMETRY",
    "object_origin": "GLOBAL_ORIGIN", "object_pose": "INPUT_OBJECT_POSE",
    "object_scale": "INPUT_OBJECT_SCALE", "scale_reference": "INPUT_SCALE_REFERENCE",
    "camera_calibration": "INPUT_CAMERA_CALIBRATION",
    # Material and optics
    "ior": "OPT_IOR", "glass_ior": "OPT_IOR", "material_class": "OPT_MATERIAL_CLASS",
    "transmission": "OPT_TRANSMISSION", "material_transmission": "OPT_TRANSMISSION",
    "absorption": "OPT_ABSORPTION", "absorption_coefficient": "INPUT_ABSORPTION_COEFFICIENT",
    "path_length": "OPT_ABSORPTION_PATH", "base_color": "OPT_BASE_COLOR",
    "optical_roughness": "OPT_ROUGHNESS", "roughness": "OPT_ROUGHNESS",
    "surface_coating": "INPUT_SURFACE_COATING", "outside_medium_ior": "INPUT_OUTSIDE_MEDIUM_IOR",
    "glass_composition": "INPUT_GLASS_COMPOSITION", "wavelength": "GLOBAL_SODIUM_D_LINE_WAVELENGTH_NM",
    "film_ior": "INPUT_FILM_IOR", "film_thickness": "INPUT_FILM_THICKNESS",
    "ray_angle": "INPUT_RAY_ANGLE", "view_angle": "INPUT_VIEW_ANGLE",
    "surface_finish": "INPUT_SURFACE_FINISH", "glass_surface": "INPUT_GLASS_SURFACE_CONDITION",
    # Microstructure and physical context
    "micro_texture_scale": "MICRO_BUMP_SCALE", "microdetail_scale": "MICRO_BUMP_SCALE",
    "texture_scale": "MICRO_BUMP_SCALE", "surface_condition": "INPUT_SURFACE_CONDITION",
    "condensation": "MICRO_CONDENSATION", "beverage_temperature": "INPUT_BEVERAGE_TEMPERATURE",
    "ambient_humidity": "INPUT_AMBIENT_HUMIDITY", "gravity": "INPUT_GRAVITY_VECTOR",
    "surface_wettability": "INPUT_SURFACE_WETTABILITY", "hand_contact_zones": "INPUT_HAND_CONTACT_ZONES",
    "ice_style": "INPUT_ICE_STYLE", "liquid": "INPUT_LIQUID_PRESENT",
    "liquid_type": "INPUT_LIQUID_TYPE", "liquid_surface": "INPUT_LIQUID_SURFACE",
    "beverage_type": "INPUT_BEVERAGE_TYPE", "contact_angle": "INPUT_CONTACT_ANGLE",
    "fill_level": "INPUT_FILL_LEVEL_TARGET", "glass_capacity": "INPUT_GLASS_CAPACITY",
    "liquid_level": "CTX_LIQUID_LEVEL",
    # Lighting and scene
    "light_size": "LGT_KEY_SIZE", "key_light": "LGT_KEY_TYPE",
    "key_energy": "INPUT_KEY_LIGHT_ENERGY", "key_distance": "INPUT_KEY_LIGHT_DISTANCE",
    "highlight_shape": "INPUT_HIGHLIGHT_SHAPE", "highlight_width": "INPUT_HIGHLIGHT_WIDTH",
    "highlight_location": "INPUT_HIGHLIGHT_LOCATION", "shadow_direction": "INPUT_SHADOW_DIRECTION",
    "light_direction": "INPUT_LIGHT_DIRECTION", "light_energy": "INPUT_LIGHT_ENERGY",
    "light_color": "INPUT_LIGHT_COLOR", "lighting_color": "INPUT_LIGHTING_COLOR",
    "background": "LGT_BACKGROUND", "background_luminance": "INPUT_BACKGROUND_LUMINANCE",
    "negative_fill": "LGT_NEGATIVE_FILL", "world_strength": "LGT_WORLD_STRENGTH",
    "contrast": "INPUT_DISPLAY_CONTRAST", "lighting": "INPUT_LIGHTING_STATE",
    "environment": "INPUT_ENVIRONMENT_STATE", "glass_reflections": "INPUT_GLASS_REFLECTION_STATE",
    "camera_pose": "INPUT_CAMERA_POSE", "camera": "INPUT_CAMERA_STATE",
    "camera_macro": "INPUT_MACRO_CAMERA_MODE", "camera_elevation": "CAM_ELEVATION",
    "camera_distance": "CAM_DISTANCE", "camera_lens": "CAM_FOCAL_LENGTH",
    "focal_length": "CAM_FOCAL_LENGTH", "sensor_width": "CAM_SENSOR_WIDTH",
    "sensor_size": "CAM_SENSOR_WIDTH", "f_stop": "CAM_FSTOP", "focus_distance": "INPUT_FOCUS_DISTANCE",
    "dof_enabled": "INPUT_DOF_ENABLED", "composition": "INPUT_COMPOSITION_TARGET",
    "frame_margin": "INPUT_FRAME_MARGIN", "rim_ellipse": "INPUT_RIM_ELLIPSE_OBSERVATION",
    "resolution": "CAM_RESOLUTION", "camera_resolution": "CAM_RESOLUTION",
    "output_resolution": "CAM_RESOLUTION", "camera_fov": "INPUT_CAMERA_FOV",
    "resolution_aspect_ratio": "INPUT_OUTPUT_ASPECT_RATIO",
    # Render and output
    "samples": "REN_SAMPLES", "noise_threshold": "REN_NOISE_THRESHOLD",
    "denoising": "REN_DENOISING", "normal_pass": "INPUT_DENOISING_NORMAL_PASS",
    "albedo_pass": "INPUT_DENOISING_ALBEDO_PASS", "caustics": "REN_CAUSTICS",
    "transmission_bounces": "REN_TRANSMISSION_BOUNCES", "glossy_bounces": "REN_GLOSSY_BOUNCES",
    "total_bounces": "REN_TOTAL_BOUNCES", "render_method": "INPUT_RENDER_METHOD",
    "view_transform": "REN_COLOR_TRANSFORM", "exposure": "REN_EXPOSURE",
    "white_balance": "REN_WHITE_BALANCE", "color_management": "INPUT_COLOR_MANAGEMENT_PIPELINE",
    "display_device": "INPUT_DISPLAY_DEVICE", "display_profile": "INPUT_DISPLAY_PROFILE",
    "base_color": "OPT_BASE_COLOR", "gpu": "REN_DEVICE", "gpu_model": "INPUT_GPU_MODEL",
    "vram": "INPUT_GPU_MEMORY", "gpu_memory": "INPUT_GPU_MEMORY", "driver": "INPUT_GPU_DRIVER",
    "scene_complexity": "INPUT_SCENE_COMPLEXITY", "scene_depth": "INPUT_SCENE_DEPTH",
    "target_quality": "INPUT_TARGET_QUALITY", "export_target": "INPUT_EXPORT_TARGET",
    "output_format": "REN_OUTPUT_FORMAT",
}

# Explicit directed inputs for formula-based derivations only. All other legacy
# edges remain as typed relationships/context requirements in the migration map.
FORMULA_DEPENDENCIES = {
    "GEO_PROFILE_POINTS": ["GEO_HEIGHT", "GEO_DIAMETER_RIM", "GEO_WALL_THICKNESS", "GEO_RIM_RADIUS"],
    "OPT_FRESNEL_F0": ["OPT_IOR"],
    "OPT_ABSORPTION_PATH": ["GEO_WALL_THICKNESS"],
}

GROUP_FAMILY = {
    "01_geometry_and_microgeometry": "macro_geometry",
    "02_optical_material": "optical_materials",
    "03_surface_microstructure": "microgeometry",
    "04_lighting_and_environment": "lighting_environment",
    "05_camera_and_projection": "camera_photography",
    "06_rendering_and_color": "rendering_color",
    "07_context_if_beverage_is_present": "state_and_contents",
}

COMPONENT_MAP = {
    "GEO_AXIS": "glass_shell", "GEO_HEIGHT": "glass_shell", "GEO_DIAMETER_RIM": "glass_shell",
    "GEO_DIAMETER_BASE": "glass_shell", "GEO_WALL_THICKNESS": "glass_shell", "GEO_BASE_THICKNESS": "glass_shell",
    "GEO_TAPER": "glass_shell", "GEO_RIM_RADIUS": "rim", "GEO_BOTTOM_FILLET": "glass_shell",
    "GEO_PROFILE_POINTS": "glass_shell", "GEO_RADIAL_SEGMENTS": "glass_shell", "GEO_NORMALS": "glass_shell",
    "GEO_MANIFOLD": "glass_shell",
}

# Per-record provenance decisions override the legacy label where needed.
OVERRIDES = {
    "GEO_AXIS": ("inferred", "inferred", 0.95, "Z-up / axial revolution is an object-class convention, not a pixel measurement."),
    "GEO_HEIGHT": ("art_direction", "art_direction", 1.0, "160 mm is an editable generic archetype prior; no calibrated source exists."),
    "GEO_DIAMETER_RIM": ("art_direction", "art_direction", 1.0, "76 mm is an editable generic archetype prior; no calibrated source exists."),
    "GEO_DIAMETER_BASE": ("art_direction", "art_direction", 1.0, "67 mm is an editable generic archetype prior; no calibrated source exists."),
    "GEO_WALL_THICKNESS": ("art_direction", "art_direction", 1.0, "2.2 mm is a procedural starting control, not a measured wall thickness."),
    "GEO_BASE_THICKNESS": ("art_direction", "art_direction", 1.0, "5.0 mm is a procedural starting control, not a measured base thickness."),
    "GEO_TAPER": ("derived", "provisional", 0.98, "Recomputed from the nominal profile radii and height; derived from artistic inputs."),
    "GEO_RIM_RADIUS": ("art_direction", "art_direction", 1.0, "Illustrative edge-rounding control; not a manufacturer measurement."),
    "GEO_BOTTOM_FILLET": ("art_direction", "art_direction", 1.0, "Illustrative lower transition radius; not measured."),
    "GEO_PROFILE_POINTS": ("art_direction", "art_direction", 1.0, "Profile control count derived from the authored 25-point section recipe."),
    "GEO_RADIAL_SEGMENTS": ("art_direction", "art_direction", 1.0, "Mesh tessellation budget selected for look-development/rendering."),
    "GEO_NORMALS": ("art_direction", "art_direction", 1.0, "Normals/smooth shading policy selected for mesh quality."),
    "GEO_MANIFOLD": ("art_direction", "art_direction", 1.0, "Acceptance constraint; must be checked on the generated mesh."),
    "OPT_MATERIAL_CLASS": ("material_preset", "preset", 0.9, "Clear dielectric glass is the generic archetype material class; exact glass grade is unknown."),
    "OPT_IOR": ("material_preset", "preset", 0.82, "1.515 is one normal soda-lime specification at the sodium D line, not a measured value for a particular vessel."),
    "OPT_FRESNEL_F0": ("derived", "provisional", 0.99, "Computed from IOR 1.515 and an air approximation n=1.0."),
    "OPT_TRANSMISSION": ("material_preset", "preset", 0.9, "Principled transmission weight for the clear-glass look-development preset."),
    "OPT_METALLIC": ("material_preset", "preset", 0.99, "Dielectric glass uses metallic=0; this is a material-class prior."),
    "OPT_ROUGHNESS": ("art_direction", "art_direction", 1.0, "Shader look-development control; not a measured surface roughness."),
    "OPT_BASE_COLOR": ("art_direction", "art_direction", 1.0, "Neutral shader tint control; not a measured spectral reflectance."),
    "OPT_ALPHA": ("art_direction", "art_direction", 1.0, "Keep alpha at 1; transmission is handled independently."),
    "OPT_ABSORPTION": ("unknown", "unknown", 0.0, "No calibrated composition/absorption spectrum is available; disabled in the generic clear preset."),
    "OPT_ABSORPTION_PATH": ("unknown", "unknown", 0.0, "Requires a ray path and angle; the old null value is retained."),
    "OPT_DISPERSION": ("unknown", "unknown", 0.0, "Specific dispersion/Abbe data are unavailable for the hypothetical vessel."),
    "OPT_COAT": ("not_applicable", "not_applicable", 0.0, "No coating is specified for the base clear-glass archetype."),
    "OPT_THIN_FILM": ("not_applicable", "not_applicable", 0.0, "No thin-film coating or interference layer is specified."),
    "MICRO_ROUGHNESS_VARIATION": ("art_direction", "art_direction", 1.0, "Procedural surface-look control; not a measured surface map."),
    "MICRO_BUMP_STRENGTH": ("art_direction", "art_direction", 1.0, "Bump amplitude is a shader look-development control."),
    "MICRO_BUMP_SCALE": ("art_direction", "art_direction", 1.0, "Procedural texture scale is selected for render visibility, not metrology."),
    "MICRO_SCRATCHES": ("art_direction", "art_direction", 1.0, "Disabled for the clean new-product scene preset; can be enabled as a state override."),
    "MICRO_FINGERPRINTS": ("art_direction", "art_direction", 1.0, "Disabled for the clean new-product scene preset; can be enabled as a state override."),
    "MICRO_DUST": ("art_direction", "art_direction", 1.0, "Disabled for the clean studio scene preset."),
    "MICRO_CONDENSATION": ("not_applicable", "not_applicable", 0.0, "No cold beverage is enabled in the empty-vessel base archetype."),
    "MICRO_DROPLET_SIZE": ("art_direction", "art_direction", 1.0, "Conditional distribution preset only; droplets are disabled by default."),
    "MICRO_DROPLET_CLUSTERING": ("art_direction", "art_direction", 1.0, "Conditional distribution control; not a measured droplet field."),
    "MICRO_DROPLET_GRAVITY": ("inferred", "inferred", 0.95, "World -Z follows the configured scene up-axis convention."),
    "REN_DEVICE": ("unknown", "unknown", 0.0, "Must be selected from the Blender runtime's actual device capabilities."),
    "CAM_DISTANCE": ("unknown", "unknown", 0.0, "The value is solver-driven and not fixed until camera framing is computed."),
    "CTX_LIQUID_LEVEL": ("not_applicable", "not_applicable", 0.0, "No liquid is part of the empty-vessel base archetype."),
    "CTX_LIQUID_IOR": ("material_preset", "preset", 0.75, "1.333 is a water-like prior only; do not apply to an unspecified beverage."),
    "CTX_MENISCUS": ("not_applicable", "not_applicable", 0.0, "No liquid surface is present in the base archetype."),
    "CTX_ICE": ("not_applicable", "not_applicable", 0.0, "Ice is absent from the base empty-glass archetype."),
}


def normalize_value(p: dict) -> tuple[Any, str]:
    raw = p.get("starter_value")
    pid = p["id"]
    # Unknown/conditional optical properties must not become fabricated values.
    if pid in {"OPT_ABSORPTION", "OPT_ABSORPTION_PATH", "OPT_DISPERSION", "OPT_THIN_FILM", "REN_DEVICE", "CAM_DISTANCE"}:
        if pid == "OPT_THIN_FILM": return None, "string"
        if pid == "OPT_DISPERSION": return None, "object"
        if pid == "OPT_ABSORPTION": return None, "object"
        if pid == "OPT_ABSORPTION_PATH": return None, "number"
        if pid in {"REN_DEVICE", "CAM_DISTANCE"}: return None, "string" if pid == "REN_DEVICE" else "number"
    if pid in {"MICRO_SCRATCHES", "MICRO_FINGERPRINTS", "MICRO_DUST", "MICRO_CONDENSATION", "CTX_ICE"}:
        return False, "boolean"
    if raw is None:
        return None, "number" if p.get("unit") in {"mm", "mm or m", "degree", "dimensionless", "samples", "segments", "relative_threshold", "stops"} else "object"
    if isinstance(raw, bool): return raw, "boolean"
    if isinstance(raw, int): return raw, "integer"
    if isinstance(raw, float): return raw, "number"
    if isinstance(raw, list): return raw, "array"
    if isinstance(raw, dict): return raw, "object"
    if isinstance(raw, str):
        if raw.lower().startswith("off") or raw.lower().startswith("disabled"):
            return False, "boolean"
        return raw, "string"
    return raw, "string"


def unit_normalize(unit: str) -> str:
    m = {
        "degree": "deg", "mm or m": "mm_or_m", "segments": "count",
        "0_to_1": "shader_factor", "fraction": "1", "dimensionless": "1",
        "ratio_to_object_height": "ratio", "strength": "shader_strength",
        "relative_threshold": "relative_threshold", "f_number": "f_number",
        "linear_rgba": "linear_rgba", "vector": "axis_or_vector",
        "normalized_xyz": "normalized_xyz", "pixels": "px",
        "array of mm coordinates": "mm_coordinates", "profile_curve": "profile_curve",
        "count + size mm": "count_and_mm", "distribution + mm dimensions": "distribution_and_mm",
        "mask + roughness variation": "mask_and_shader_units", "particles_per_area": "count_per_m2",
        "droplet radius mm + density": "mm_and_count_per_m2",
        "shader_units": "shader_units", "Blender node factor": "shader_factor",
        "mm_per_feature": "mm", "Abbe number / dispersion model": "Abbe_or_model",
        "absorption coefficient / color + density": "absorption_coefficient_and_color",
        "enabled_and_energy_ratio": "boolean_and_ratio", "enabled_and_position": "boolean_and_position",
        "ratio_or_stops": "ratio_or_stops", "kelvin + tint": "K_and_tint",
        "enabled + roughness": "boolean_and_roughness",
    }
    return m.get(unit, unit)


def range_from_legacy(raw: Any) -> dict | None:
    if isinstance(raw, (list, tuple)) and len(raw) == 2 and all(isinstance(x, (int,float)) and not isinstance(x,bool) for x in raw):
        return {"min": float(raw[0]), "max": float(raw[1])}
    return None


def family_for(group: str, pid: str) -> str:
    if pid.startswith("GEO_"):
        if pid in {"GEO_PROFILE_POINTS", "GEO_RADIAL_SEGMENTS"}: return "topology_and_parametric_geometry"
        if pid in {"GEO_NORMALS", "GEO_MANIFOLD"}: return "topology_manufacturing"
        return "macro_geometry"
    if pid.startswith("OPT_"):
        if pid in {"OPT_ROUGHNESS", "OPT_BASE_COLOR", "OPT_ALPHA", "OPT_TRANSMISSION", "OPT_METALLIC", "OPT_COAT", "OPT_THIN_FILM"}: return "pbr_shader_controls"
        return "physical_materials_and_optics"
    if pid.startswith("MICRO_"): return "surface_microstructure"
    if pid.startswith("LGT_"): return "lighting_environment"
    if pid.startswith("CAM_"): return "camera_photography"
    if pid.startswith("REN_"): return "rendering_color"
    if pid.startswith("CTX_"): return "state_and_contents"
    return GROUP_FAMILY.get(group, "other")


def component_for(pid: str) -> str:
    if pid in COMPONENT_MAP: return COMPONENT_MAP[pid]
    if pid.startswith("GEO_"): return "glass_shell"
    if pid.startswith("OPT_"): return "glass_material"
    if pid.startswith("MICRO_"): return "glass_surface"
    if pid.startswith("LGT_"): return "lighting_rig"
    if pid.startswith("CAM_"): return "camera"
    if pid.startswith("REN_"): return "render_pipeline"
    if pid.startswith("CTX_"): return "optional_contents"
    return "scene"


def make_parameter(p: dict, evidence_for: dict[str, list[str]]) -> dict:
    pid = p["id"]
    val, dtype = normalize_value(p)
    source, status, confidence, rationale = OVERRIDES.get(pid, (None, None, None, None))
    if source is None:
        pol = p.get("provenance_policy", "")
        if any(s in pol for s in ["typical_", "physical_material_preset", "archetype_prior"]): source, status, confidence = "material_preset", "preset", 0.85
        elif any(s in pol for s in ["derived_", "computed_"]): source, status, confidence = "derived", "provisional", 0.9
        elif any(s in pol for s in ["unknown", "must_be_measured", "material_specific_not_default", "runtime_capability"]): source, status, confidence = "unknown", "unknown", 0.0
        elif any(s in pol for s in ["not_applicable", "special_case_only"]): source, status, confidence = "not_applicable", "not_applicable", 0.0
        else: source, status, confidence = "art_direction", "art_direction", 1.0
        rationale = f"Migrated from legacy provenance policy '{pol}'; see legacy_starter_value and migration notes."
    # Numeric derived taper is corrected to match the authored profile geometry.
    formula = None
    dependencies = []
    if pid == "GEO_TAPER":
        h = 160.0
        r_top = 38.0
        r_bottom = 33.5
        val = math.degrees(math.atan((r_top-r_bottom)/h))
        dtype = "number"
        formula = "atan(((GEO_DIAMETER_RIM/2)-(GEO_DIAMETER_BASE/2))/GEO_HEIGHT) * 180/pi"
        dependencies = ["GEO_DIAMETER_RIM", "GEO_DIAMETER_BASE", "GEO_HEIGHT"]
    elif pid == "OPT_FRESNEL_F0":
        n1, n2 = 1.0, 1.515
        val = ((n1-n2)/(n1+n2))**2
        dtype = "number"
        formula = "((GLOBAL_AIR_IOR_APPROX-OPT_IOR)/(GLOBAL_AIR_IOR_APPROX+OPT_IOR))^2"
        dependencies = ["OPT_IOR"]
    elif pid == "GEO_PROFILE_POINTS":
        dependencies = FORMULA_DEPENDENCIES[pid]
        formula = "profile_control_count_from_parametric_cross_section"
    elif pid == "OPT_ABSORPTION_PATH":
        formula = "wall_thickness / cos(ray_angle) ; requires ray_angle and absorption calibration"
        dependencies = ["GEO_WALL_THICKNESS"]
    elif pid in FORMULA_DEPENDENCIES:
        dependencies = FORMULA_DEPENDENCIES[pid]
    # Preserve provenance truth for the old generic geometry measurements.
    if pid in {"GEO_HEIGHT", "GEO_DIAMETER_RIM", "GEO_DIAMETER_BASE", "GEO_WALL_THICKNESS", "GEO_BASE_THICKNESS"}:
        val = p.get("starter_value")
    if source == "unknown": val = None
    if source == "not_applicable": val = None
    uncertainty = None
    if source == "art_direction":
        uncertainty = {"type": "not_physical_measurement", "note": rationale or "Render control only; not a measured product property."}
    elif source == "material_preset":
        uncertainty = {"type": "class_prior_not_specimen_measurement", "note": rationale or "Material-class prior; calibrate to the actual specimen when known."}
        if pid == "OPT_IOR": uncertainty = {"type":"interval", "lower":1.515,"upper":1.525,"note":"Two secondary/technical data sources report different soda-lime grades at the sodium D line; material composition is unspecified."}
    elif source == "derived":
        uncertainty = {"type": "propagated_from_inputs", "note": "The formula is reproducible, but upstream geometry inputs are art-direction defaults."}
    elif source == "unknown":
        uncertainty = {"type": "unknown", "note": rationale}
    elif source == "not_applicable":
        uncertainty = {"type": "not_applicable", "note": rationale}
    else:
        uncertainty = {"type": "classification_uncertainty", "note": rationale}
    evidence_ids = evidence_for.get(pid, [])
    if pid == "OPT_IOR": evidence_ids = ["EV-TG-001", "EV-TG-002"]
    if pid == "OPT_FRESNEL_F0": evidence_ids = ["EV-TG-001", "EV-TG-003"]
    if pid.startswith("CAM_") or pid.startswith("REN_") or pid.startswith("OPT_") and pid not in {"OPT_IOR","OPT_FRESNEL_F0"}:
        if pid in {"OPT_ROUGHNESS","OPT_TRANSMISSION","OPT_METALLIC","OPT_ALPHA"}: evidence_ids = ["EV-TG-003"]
    if pid.startswith("GEO_") and pid not in {"GEO_HEIGHT","GEO_DIAMETER_RIM","GEO_DIAMETER_BASE","GEO_WALL_THICKNESS","GEO_BASE_THICKNESS"}:
        evidence_ids = ["EV-TG-006", "EV-TG-007", "EV-TG-008"]
    if pid in {"GEO_HEIGHT","GEO_DIAMETER_RIM","GEO_DIAMETER_BASE","GEO_WALL_THICKNESS","GEO_BASE_THICKNESS"}:
        evidence_ids = []
    if pid.startswith("MICRO_"): evidence_ids = ["EV-TG-007"] if pid in {"MICRO_SCRATCHES","MICRO_FINGERPRINTS","MICRO_DUST"} else []
    if pid.startswith("LGT_"): evidence_ids = ["EV-TG-010"]
    if pid in {"CAM_TYPE","CAM_FOCAL_LENGTH","CAM_SENSOR_WIDTH","CAM_ELEVATION","CAM_DISTANCE","CAM_FOCUS","CAM_DOF","CAM_FSTOP","CAM_RESOLUTION"}: evidence_ids = ["EV-TG-004"]
    if pid.startswith("REN_"): evidence_ids = ["EV-TG-005"]
    if pid.startswith("CTX_"): evidence_ids = []
    # Domain-appropriate display name and parameter role.
    role = "artistic" if source == "art_direction" else "derived" if source == "derived" else "validation" if pid == "GEO_MANIFOLD" else "constraint" if pid == "GEO_NORMALS" else "appearance"
    if pid in {"GEO_HEIGHT","GEO_DIAMETER_RIM","GEO_DIAMETER_BASE","GEO_WALL_THICKNESS","GEO_BASE_THICKNESS","OPT_IOR","OPT_MATERIAL_CLASS"}: role = "driver"
    scale_band = "global"
    if pid.startswith("GEO_"): scale_band = "macro" if pid not in {"GEO_RIM_RADIUS","GEO_BOTTOM_FILLET"} else "meso"
    if pid.startswith("MICRO_"): scale_band = "micro"
    if pid.startswith("OPT_"): scale_band = "nano_or_optical"
    if pid.startswith(("LGT_","CAM_","REN_")): scale_band = "global"
    if pid.startswith("CTX_"): scale_band = "macro"
    valid_range = None
    rec = range_from_legacy(p.get("recommended_range_or_modes"))
    # A recommended look-development bracket is not a physically valid interval.
    # Keep it as recommended_range and leave valid_range unset unless defined by physics.
    obs = "not_observable" if pid.startswith(("LGT_","CAM_","REN_")) else "hidden" if source in {"unknown","not_applicable"} else "partially_observable"
    if pid in {"GEO_AXIS","GEO_TAPER","GEO_MANIFOLD"}: obs = "partially_observable"
    blender_target = p.get("blender_mapping", "")
    mapping = {
        "system": "bpy",
        "target": f"photo2geometry.library.vessels.tall_glass.{pid.lower()}",
        "operation": blender_target or "apply_parameter_to_tall_glass_recipe",
    }
    method = p.get("photo_extraction", "")
    if pid == "OPT_IOR": method = "technical_specification_cross_check_at_sodium_D_line; material_specificity_not_assumed"
    elif pid == "OPT_FRESNEL_F0": method = "derive_from_ior_and_air_reference_approximation"
    elif pid == "GEO_TAPER": method = "derive_from_authored_outer_profile_diameters_and_height"
    elif source == "art_direction": method = "legacy_starter_value_preserved_as_render_control"
    elif source == "unknown": method = "requires_material_or_runtime_measurement"
    elif source == "not_applicable": method = "base_archetype_state_excludes_this_feature"
    param = {
        "parameter_id": pid,
        "display_name_es": p.get("name_es", pid),
        "family": family_for(p.get("group", ""), pid),
        "component_id": component_for(pid),
        "material_id": "clear_glass_generic" if pid.startswith("OPT_") else None,
        "definition": p.get("definition", ""),
        "physical_meaning": p.get("definition", ""),
        "data_type": dtype,
        "value": val,
        "unit": unit_normalize(p.get("unit", "")),
        "valid_range": valid_range,
        "recommended_range": rec,
        "source_class": source,
        "confidence": confidence,
        "evidence_ids": evidence_ids,
        "extraction_method": method,
        "formula": formula,
        "dependencies": dependencies,
        "constraints": [p.get("validation_rule", "")] if p.get("validation_rule") else [],
        "blender_mapping": mapping,
        "render_relevance": "high" if pid.startswith(("GEO_","OPT_")) else "medium" if pid.startswith(("MICRO_","LGT_","CAM_")) else "low",
        "sensitivity": None,
        "validation_method": p.get("validation_rule", "") or "manual_review_required",
        "observability": obs,
        "scale_band": scale_band,
        "time_dependence": "state_dependent" if pid.startswith("CTX_") or pid in {"MICRO_CONDENSATION","MICRO_SCRATCHES","MICRO_FINGERPRINTS","MICRO_DUST"} else "static",
        "status": status,
        "parameter_role": role,
        "group_id": p.get("group"),
        "parent_parameter_id": None,
        "uncertainty": uncertainty,
        "uncertainty_model": uncertainty,
        "provenance": {
            "legacy_provenance_policy": p.get("provenance_policy"),
            "legacy_parameter_class": p.get("parameter_class"),
            "legacy_starter_value": p.get("starter_value"),
            "migration_rationale": rationale,
            "legacy_photo_extraction": p.get("photo_extraction"),
            "legacy_failure_modes": p.get("failure_modes"),
        },
        "resolution_dependency": "visible_at_output" if pid.startswith(("GEO_","OPT_")) else "scene_or_render_dependent",
    }
    # Remove empty string constraints.
    param["constraints"] = [x for x in param["constraints"] if x]
    return param


def build_dependency_registry(parameters: list[dict], legacy_params: list[dict], global_ids: set[str]):
    local_ids = {p["parameter_id"] for p in parameters}
    contexts: dict[str,dict] = {}
    mapping_rows = []
    rels_by_source: dict[str,list] = defaultdict(list)
    self_refs = 0
    for lp in legacy_params:
        source = lp["id"]
        for alias in lp.get("dependencies", []):
            alias_key = str(alias).strip().lower()
            target = ALIAS_TO_REF.get(alias_key)
            if target is None:
                target = "INPUT_" + re.sub(r"[^A-Z0-9]+", "_", alias_key.upper()).strip("_")
            if target.startswith("INPUT_") and target not in contexts:
                # Typed external inputs are not active model parameters and
                # remain null until a scene, specimen or runtime supplies them.
                kind = "scene_or_geometry_context"
                if any(k in alias_key for k in ["gpu", "vram", "driver", "device"]): kind = "runtime_capability"
                elif any(k in alias_key for k in ["camera", "focal", "sensor", "lens", "view", "focus", "rim_ellipse"]): kind = "camera_or_projection_context"
                elif any(k in alias_key for k in ["humidity", "temperature", "gravity", "wettability", "contact_angle"]): kind = "physical_environment_context"
                elif any(k in alias_key for k in ["liquid", "beverage", "ice", "fill"]): kind = "optional_contents_context"
                elif any(k in alias_key for k in ["profile", "floor", "scale", "origin", "pose", "geometry", "thickness"]): kind = "geometry_context"
                elif any(k in alias_key for k in ["light", "highlight", "background", "shadow", "contrast", "lighting", "environment"]): kind = "lighting_context"
                elif any(k in alias_key for k in ["resolution", "samples", "quality", "render", "color", "display", "noise", "denois"]): kind = "render_context"
                contexts[target] = {
                    "input_id": target,
                    "legacy_label": alias_key,
                    "display_name_es": title_alias(alias_key),
                    "definition": f"Contexto externo requerido por una relación heredada: {title_alias(alias_key)}. El valor no se inventa ni se activa hasta tener fuente o estado de escena.",
                    "input_kind": kind,
                    "value": None,
                    "unit": None,
                    "source_class": "unknown",
                    "evidence_ids": [],
                    "resolution_status": "declared_not_measured",
                }
            target_kind = "parameter" if target in local_ids else "global_parameter" if target in global_ids else "context_input"
            if target_kind == "parameter" and target == source:
                target_kind = "self_reference_omitted"
                self_refs += 1
            # Preserve all historical links as relations, but only directed
            # formula dependencies appear in the computational DAG.
            is_formula = target_kind == "parameter" and target in FORMULA_DEPENDENCIES.get(source, [])
            relation_type = "derived_from" if is_formula else "contextual_coupling" if target_kind == "parameter" else "requires_context" if target_kind in {"context_input", "global_parameter"} else "self_reference_redundant"
            row = {
                "source_parameter_id": source,
                "legacy_dependency_label": alias,
                "resolved_ref_id": target,
                "resolved_ref_type": target_kind,
                "relation_type": relation_type,
                "included_in_dependencies_array": bool(is_formula),
            }
            mapping_rows.append(row)
            if target_kind != "self_reference_omitted":
                rels_by_source[source].append({
                    "ref_id": target,
                    "ref_type": target_kind,
                    "relationship_type": relation_type,
                    "legacy_label": alias,
                })
    for p in parameters:
        p["relationships"] = rels_by_source.get(p["parameter_id"], [])
    return contexts, mapping_rows, self_refs


def build_evidence_register() -> dict:
    refs = [
        {"evidence_id":"EV-TG-001","title":"Glass Specification — normal soda-lime glass","url":"https://www.matsunami-sp.com/smartphone/glass-specification.html","source_type":"manufacturer_technical_specification","creator_or_holder":"Matsunami Glass Industry Co., Ltd.","publication_date":None,"consulted_at":"2026-12-05","view_type":"technical_data","evidence_type":"material_reference","supports":["normal soda-lime glass nD=1.515","normal soda-lime density 2.50 g/cm3","variation between listed glass grades"],"does_not_support":["composition of the hypothetical tall glass","wall thickness, geometry or product dimensions"],"quality":"high for its listed glass grades; not specimen-specific","commercial_use":"not_verified","license_url":None,"usage_rights":"unknown; metadata and citation only","confidence_scope":"material-class prior only","limitations":["manufacturer's specification covers particular glass codes, not all beverage glassware"]},
        {"evidence_id":"EV-TG-002","title":"Soda-lime refractive index optical constants","url":"https://www.acuitik.com/en/materials/soda-lime.html","source_type":"optical_constants_database","creator_or_holder":"Acuitik database; underlying dataset attribution not fully specified on inspected page","publication_date":None,"consulted_at":"2026-12-05","view_type":"spectral_data","evidence_type":"material_reference","supports":["n=1.5249 at 589.3 nm for the database's soda-lime entry","wavelength-dependent refractive index values"],"does_not_support":["the exact composition of the hypothetical object","a universal refractive index for every soda-lime glass"],"quality":"medium; useful cross-check; provenance of underlying sample not fully disclosed","commercial_use":"not_verified","license_url":None,"usage_rights":"unknown; metadata and citation only","confidence_scope":"cross-check only","limitations":["value differs from the manufacturer's nD=1.515 glass grade; preserve as material variation rather than averaging"]},
        {"evidence_id":"EV-TG-003","title":"Principled BSDF — Blender 4.5 LTS Manual","url":"https://docs.blender.org/manual/en/4.5/render/shader_nodes/shader/principled.html","source_type":"official_software_documentation","creator_or_holder":"Blender Foundation","publication_date":None,"consulted_at":"2026-12-05","view_type":"technical_documentation","evidence_type":"shader_reference","supports":["Principled shader IOR, metallic, roughness, transmission, thin-film and related shader controls"],"does_not_support":["physical material values for the hypothetical vessel"],"quality":"high for documented Blender behavior","commercial_use":"not_applicable_to_code_parameters","license_url":"https://creativecommons.org/licenses/by-sa/4.0/","usage_rights":"documentation metadata and links only","confidence_scope":"Blender parameter mapping","limitations":["check actual target Blender version and node sockets at runtime"]},
        {"evidence_id":"EV-TG-004","title":"Blender 4.5 LTS Manual — Cameras","url":"https://docs.blender.org/manual/en/4.5/render/cameras.html","source_type":"official_software_documentation","creator_or_holder":"Blender Foundation","publication_date":None,"consulted_at":"2026-12-05","view_type":"technical_documentation","evidence_type":"camera_reference","supports":["focal length, sensor, focus and depth-of-field controls"],"does_not_support":["a real camera's EXIF or lens settings for a hypothetical product photo"],"quality":"high for Blender mapping","commercial_use":"not_applicable_to_code_parameters","license_url":"https://creativecommons.org/licenses/by-sa/4.0/","usage_rights":"documentation metadata and links only","confidence_scope":"Blender camera mapping","limitations":["camera values in the recipe are art direction unless calibrated"]},
        {"evidence_id":"EV-TG-005","title":"Blender 4.5 LTS Manual — Cycles sampling and light paths","url":"https://docs.blender.org/manual/en/4.5/render/cycles/render_settings/sampling.html","source_type":"official_software_documentation","creator_or_holder":"Blender Foundation","publication_date":None,"consulted_at":"2026-12-05","view_type":"technical_documentation","evidence_type":"render_reference","supports":["samples, adaptive sampling, denoising and noise threshold controls"],"does_not_support":["a guaranteed render time or quality score for this scene"],"quality":"high for documented Blender behavior","commercial_use":"not_applicable_to_code_parameters","license_url":"https://creativecommons.org/licenses/by-sa/4.0/","usage_rights":"documentation metadata and links only","confidence_scope":"render settings mapping","limitations":["actual settings must be profiled on the target GPU and Blender version"]},
        {"evidence_id":"EV-TG-006","title":"Pasabahce Side 9.75 oz Tall Highball Glass product page","url":"https://www.webstaurantstore.com/pasabahce-side-975-oz-tall-highball-glass-case/543P42469.html","source_type":"retailer_product_page","creator_or_holder":"WebstaurantStore / product rights holders","publication_date":None,"consulted_at":"2026-12-05","view_type":"front_and_three_quarter_product_photo","evidence_type":"physical_reference","supports":["visual silhouette of a commercial straight-sided highball","heavy base and rolled rim are described in product text"],"does_not_support":["dimensions of the generic tall_glass arquetype","dimensions of any Koffein glass"],"quality":"medium; visible product photo and separate stated product specs","commercial_use":"not_verified","license_url":None,"usage_rights":"unknown; do not download, embed or redistribute the image","confidence_scope":"qualitative morphology only","limitations":["different model from the generic archetype; product dimensions must not be transplanted"]},
        {"evidence_id":"EV-TG-007","title":"Libbey Straight Sided Zombie Glass product image","url":"https://www.metro-textile.com/productdetail.aspx?id=1188","source_type":"retailer_product_page","creator_or_holder":"Metro Textile / Libbey and image rights holders","publication_date":None,"consulted_at":"2026-12-05","view_type":"front_product_photo","evidence_type":"physical_reference","supports":["straight-sided cylindrical glass form and base silhouette"],"does_not_support":["precise wall thickness or dimensions of the tall_glass model"],"quality":"medium; single view","commercial_use":"not_verified","license_url":None,"usage_rights":"unknown; metadata and URL only","confidence_scope":"qualitative morphology only","limitations":["single perspective view; no scale calibration"]},
        {"evidence_id":"EV-TG-008","title":"Libbey 44 Straight Sided 8 oz Highball product page","url":"https://www.webstaurantstore.com/libbey-44-straight-sided-8-oz-hi-ball-glass-case/55144.html","source_type":"retailer_product_page","creator_or_holder":"WebstaurantStore / Libbey and image rights holders","publication_date":None,"consulted_at":"2026-12-05","view_type":"front_product_photo","evidence_type":"physical_reference","supports":["clean straight-sided silhouette, rolled rim and clear-glass appearance"],"does_not_support":["generic tall_glass dimensions or wall thickness"],"quality":"medium; product visual and product-specific dimensions available on page","commercial_use":"not_verified","license_url":None,"usage_rights":"unknown; metadata and URL only","confidence_scope":"qualitative morphology only","limitations":["different product and shorter capacity; not a scale source for this archetype"]},
        {"evidence_id":"EV-TG-009","title":"Japanese multi-view clear tumbler product page image","url":"https://anamall.ana.co.jp/shop/g/g0042-415077/","source_type":"retailer_product_page","creator_or_holder":"ANA Mall / manufacturer and image rights holders","publication_date":None,"consulted_at":"2026-12-05","view_type":"front_top_rim_and_bottom_detail","evidence_type":"physical_reference","supports":["rim, top opening and base-detail examples across distinct views"],"does_not_support":["exact material thickness, composition or tall_glass dimensions"],"quality":"medium-high for complementary visual views","commercial_use":"not_verified","license_url":None,"usage_rights":"unknown; metadata and URL only","confidence_scope":"qualitative details only","limitations":["different object family and non-calibrated images"]},
        {"evidence_id":"EV-TG-010","title":"Libbey 2518 Chicago Tall Highball Glass product page","url":"https://www.webstaurantstore.com/libbey-2518-chicago-10-5-oz-tall-hi-ball-glass-case/5512518.html","source_type":"retailer_product_page","creator_or_holder":"WebstaurantStore / Libbey and image rights holders","publication_date":None,"consulted_at":"2026-12-05","view_type":"three_quarter_product_photo","evidence_type":"physical_reference","supports":["base thickness appearance and long-body silhouette under studio lighting"],"does_not_support":["actual studio rig or camera parameters"],"quality":"medium; single product photo and specifications","commercial_use":"not_verified","license_url":None,"usage_rights":"unknown; metadata and URL only","confidence_scope":"visual geometry and lighting inspiration only","limitations":["different product; highlights depend on studio environment"]},
        {"evidence_id":"EV-TG-011","title":"Wasserstrom Libbey Chicago Hi-Ball product page","url":"https://www.wasserstrom.com/restaurant-supplies-equipment/libbey%C2%AE-chicago-7-1-2-oz-hi-ball-glass-293179","source_type":"retailer_product_page","creator_or_holder":"Wasserstrom / Libbey and image rights holders","publication_date":None,"consulted_at":"2026-12-05","view_type":"front_product_photo","evidence_type":"physical_reference","supports":["straight cylindrical highball silhouette and thick base example"],"does_not_support":["generic tall_glass dimensions or wall thickness"],"quality":"medium; single view and listed product specs","commercial_use":"not_verified","license_url":None,"usage_rights":"unknown; metadata and URL only","confidence_scope":"qualitative morphology only","limitations":["different product SKU and proportions"]},
        {"evidence_id":"EV-TG-012","title":"Libbey Modern Bar Highball glass product page","url":"https://www.bedbathandbeyond.com/Home-Garden/Libbey-Modern-Bar-Boozy-Brunch-Entertaining-Set-with-6-Highball-Glasses-and-Pitcher/18590754/product.html","source_type":"retailer_product_page","creator_or_holder":"Bed Bath & Beyond / Libbey and image rights holders","publication_date":None,"consulted_at":"2026-12-05","view_type":"front_product_photo","evidence_type":"physical_reference","supports":["slight taper and body-to-base silhouette variation"],"does_not_support":["generic dimensions or material thickness"],"quality":"medium; single view","commercial_use":"not_verified","license_url":None,"usage_rights":"unknown; metadata and URL only","confidence_scope":"qualitative morphology only","limitations":["different model; taper should remain optional"]},
        {"evidence_id":"EV-TG-013","title":"Vancouver 7.7 oz Highball glass multi-view/dimension product page","url":"https://nationaleventsupply.com/vancouver-7-7oz-highball-glass-6-pack/","source_type":"retailer_product_page","creator_or_holder":"National Event Supply / manufacturer and image rights holders","publication_date":None,"consulted_at":"2026-12-05","view_type":"dimensioned_product_diagram","evidence_type":"technical_drawing","supports":["a distinct commercial highball has a straight body, heavy base and rolled rim","manufacturer/retailer-specific dimensions 5.125 in high and 2.25 in mouth diameter are listed for this product"],"does_not_support":["dimensions of the generic tall_glass archetype","internal wall thickness or composition"],"quality":"medium; diagram and specifications are product-specific","commercial_use":"not_verified","license_url":None,"usage_rights":"unknown; metadata and URL only","confidence_scope":"comparative morphology only; do not transfer dimensions","limitations":["different 7.7 oz model; all measurements remain attached to this SKU only"]},
        {"evidence_id":"EV-TG-014","title":"Pasabahce Istanbul Raki & Lemonade glass dimension drawing","url":"https://www.napevltd.com/products/pasabahce-i%CC%87stanbul-raki-lemonade-200ml-pack-of-6","source_type":"retailer_product_page","creator_or_holder":"Napev / Pasabahce and image rights holders","publication_date":None,"consulted_at":"2026-12-05","view_type":"dimensioned_line_drawing","evidence_type":"technical_drawing","supports":["example of a separate straight-sided highball-like glass with a rolled rim and base","product-specific drawing labels 55 mm top diameter and 123 mm height"],"does_not_support":["dimensions of the generic tall_glass archetype","material composition or wall thickness"],"quality":"medium; product-specific illustration and dimensions","commercial_use":"not_verified","license_url":None,"usage_rights":"unknown; metadata and URL only","confidence_scope":"comparative morphology only; do not transfer dimensions","limitations":["different 200 mL product; use only for comparative shape cues"]},
    ]
    return {"document_type":"photo2geometry_evidence_register","schema_version":"2.0.0","archetype_id":"tall_glass","evidence_policy":"References are not redistributed. All commercial image-use rights remain unverified unless the rights holder provides explicit terms.","evidence":refs}


def main() -> None:
    ap=argparse.ArgumentParser()
    ap.add_argument("--source",type=Path,default=SOURCE)
    ap.add_argument("--out",type=Path,default=OUT)
    args=ap.parse_args()
    source=args.source; out=args.out
    legacy_params=load_json(source/"tall_glass_parameter_dictionary.v2.json")
    geom=load_json(source/"tall_glass_geometry_recipe.v1.json")
    realism=load_json(source/"tall_glass_realism_recipe.v1.json")
    legacy_path=source/"tall_glass_parameter_dictionary.v2.json"
    legacy_sha=sha256(legacy_path)
    if len(legacy_params["parameters"]) != 72: raise ValueError("Unexpected legacy parameter count")
    ids=[p["id"] for p in legacy_params["parameters"]]
    if len(set(ids)) != len(ids): raise ValueError("Duplicate legacy IDs detected")
    evidence=build_evidence_register()
    # Local evidence map stays deliberately sparse where no physical measurement exists.
    params=[make_parameter(p,{}) for p in legacy_params["parameters"]]
    # Add stable universal constants used by the optical reference context.
    global_registry_path=out/"catalog"/"parameter_registry_global.json"
    global_registry=load_json(global_registry_path)
    for item in [
        {"parameter_id":"GLOBAL_AIR_IOR_APPROX","value":1.0,"unit":"1","definition":"Simplified outside-medium refractive index used for the air-to-glass Fresnel starter calculation; actual refractive index of air varies with conditions.","shared":True,"source_class":"material_preset","evidence_ids":[],"status":"approximation"},
        {"parameter_id":"GLOBAL_SODIUM_D_LINE_WAVELENGTH_NM","value":589.3,"unit":"nm","definition":"Sodium D-line reference wavelength convention for nD refractive-index values.","shared":True,"source_class":"literature_range","evidence_ids":["EV-TG-001","EV-TG-002"],"status":"reference_convention"},
    ]:
        if item["parameter_id"] not in {x["parameter_id"] for x in global_registry["parameters"]}:
            global_registry["parameters"].append(item)
    global_ids={x["parameter_id"] for x in global_registry["parameters"]}
    contexts, mapping_rows, self_refs=build_dependency_registry(params,legacy_params["parameters"],global_ids)
    active_local=sum(1 for p in params if p["status"] not in {"unknown","not_applicable"})
    counts=Counter(p["status"] for p in params)
    parameter_registry={
        "document_type":"photo2geometry_parameter_registry",
        "schema_version":"2.0.0",
        "archetype_id":"tall_glass",
        "display_name_es":"Vaso alto transparente de gran capacidad (arquetipo genérico)",
        "parameter_limit":1000,
        "parameter_counts":{"global_referenced":len(global_ids),"inherited_referenced":len(global_ids),"archetype_specific":len(params),"active_total":active_local+len(global_ids),"optional":sum(1 for p in params if p["parameter_role"]=="appearance" or p["component_id"]=="optional_contents"),"not_applicable":counts["not_applicable"],"unknown":counts["unknown"],"duplicates_removed":0},
        "confidence_semantics":"Confidence measures support for the declared source class and method, not object likeness. For art_direction, 1.0 means the render control is intentionally selected; it does not mean the real product has that value.",
        "migration":{"source_version":"legacy tall_glass_parameter_dictionary.v2.json","source_sha256":legacy_sha,"source_parameter_count":len(params),"preserved_legacy_ids":True,"dependency_edges_legacy":len(mapping_rows),"dependency_labels_unique":len({x['legacy_dependency_label'] for x in mapping_rows}),"unresolved_dependency_edges":0,"self_reference_edges_omitted":self_refs,"dependency_model":"dependencies are formula-directed only; legacy design couplings and context inputs are preserved in relationships and dependency_normalization.json"},
        "coordinate_system":{"units":"SI","length_unit":"m","recipe_length_unit":"mm","angle_unit":"deg","origin":"center_of_bottom_outer_face","up_axis":"Z","forward_axis":"Y","blender_unit_conversion":"1 mm = 0.001 m"},
        "global_parameter_refs":[x["parameter_id"] for x in global_registry["parameters"]],
        "components":[
            {"component_id":"glass_shell","display_name_es":"Carcasa monolítica de vidrio","function":"Forma cuerpo hueco, pared y fondo cerrado; sostiene la silueta principal.","geometry_role":"closed_surface_of_revolution","material_id":"clear_glass_generic","parent_id":None,"evidence_ids":["EV-TG-006","EV-TG-007","EV-TG-008"],"status":"provisional"},
            {"component_id":"rim","display_name_es":"Borde superior integrado","function":"Conecta las superficies exterior e interior y forma el borde de bebida.","geometry_role":"integrated_profile_transition","material_id":"clear_glass_generic","parent_id":"glass_shell","evidence_ids":["EV-TG-009"],"status":"provisional"},
            {"component_id":"glass_material","display_name_es":"Material dieléctrico transparente","function":"Respuesta óptica de vidrio; el IOR es un preset de grado genérico, no una medición del vaso.","geometry_role":"surface_and_volume_shader","material_id":"clear_glass_generic","parent_id":None,"evidence_ids":["EV-TG-001","EV-TG-002","EV-TG-003"],"status":"preset"},
            {"component_id":"glass_surface","display_name_es":"Estado de superficie","function":"Microtextura y defectos opcionales según estado y escala final.","geometry_role":"procedural_surface_controls","material_id":"clear_glass_generic","parent_id":"glass_shell","evidence_ids":[],"status":"optional"},
            {"component_id":"optional_contents","display_name_es":"Contenido opcional","function":"Líquido, menisco e hielo; desactivados en el arquetipo vacío base.","geometry_role":"optional_subassembly","material_id":None,"parent_id":None,"evidence_ids":[],"status":"not_applicable_by_default"},
        ],
        "context_inputs":list(contexts.values()),
        "parameters":params,
        "dependency_graph":[{"source":p["parameter_id"],"depends_on":p["dependencies"]} for p in params if p["dependencies"]],
        "evidence_register_path":"evidence_register.json",
        "qa_recipe_path":"qa_recipe.json",
        "execution_status":{"research":"evidence_reviewed","recipes":"recipes_complete","python_syntax":"not_run","blender_execution":"not_run","render":"not_run","visual_qa":"not_run"},
    }
    # Geometry recipe migration: preserve original 25-point profile but clearly mark it as an authored archetype, not measurement.
    design=geom["design_parameters"]
    taper=math.degrees(math.atan((design["maximum_outer_radius_mm"]-design["outer_diameter_at_base_wall_radius_mm"])/design["overall_height_mm"]))
    geometry_recipe={
        "document_type":"photo2geometry_geometry_recipe","schema_version":"2.0.0","archetype_id":"tall_glass","status":"provisional_archetype_geometry",
        "coordinate_system":parameter_registry["coordinate_system"],
        "source_truth":{"dimensions_status":"art_direction_archetype_prior_not_measured","calibrated_reference_available":False,"source_recipe":"tall_glass_geometry_recipe.v1.json","source_sha256":sha256(source/"tall_glass_geometry_recipe.v1.json"),"note":"The 160 mm height, 76 mm maximum diameter, 67 mm lower wall diameter, 2.2 mm wall and 5 mm base remain generic editable defaults, not measurements."},
        "shape_class":{"family":["axisymmetric_vessel","hollow_shell","slightly_tapered_cylinder","surface_of_revolution"],"function":"open top, connected inner cavity, closed bottom, finite wall thickness, stable support plane","symmetry":"nominal_axial","revolution_axis":"Z"},
        "dimensions_mm":{"overall_height":design["overall_height_mm"],"maximum_outer_diameter":design["maximum_outer_diameter_mm"],"maximum_outer_radius":design["maximum_outer_radius_mm"],"outer_diameter_at_base_wall":design["outer_diameter_at_base_wall_mm"],"outer_radius_at_base_wall":design["outer_diameter_at_base_wall_radius_mm"],"inner_diameter_at_rim":design["inner_diameter_at_rim_mm"],"inner_radius_at_rim":design["inner_diameter_at_rim_radius_mm"],"nominal_side_wall_thickness":design["nominal_side_wall_thickness_mm"],"nominal_bottom_thickness":design["nominal_bottom_thickness_mm"],"rim_radial_thickness":design["rim_radial_thickness_mm"],"target_fill_height":design["target_fill_height_mm"],"target_usable_capacity_ml":design["target_usable_capacity_ml"]},
        "derived_geometry":{"height_to_max_diameter":design["derived_ratios"]["height_to_max_diameter"],"max_diameter_to_height":design["derived_ratios"]["max_diameter_to_height"],"body_taper_angle_deg":taper,"taper_formula":"atan((r_top-r_base_wall)/H) * 180/pi","taper_legacy_starter_deg":1.0,"taper_note":"The old 1.0 deg starter does not exactly match the authored 25-point profile; v2 derives ~1.61 deg from that profile. This is still derived from artistic inputs."},
        "profile":{"type":"closed_radial_cross_section","interpolation":"linear_control_polygon_preserving authored control points; optional Catmull-Rom/Bezier smoothing must be tested for wall thickness","revolution_angle_deg":360.0,"revolution_axis":"Z","control_point_count":len(geom["profile_definition"]["profile_points"]),"points":[{"point_id":p["point_id"],"radius_mm":p["radius_mm"],"height_mm":p["height_mm"],"zone":p["zone"],"source_class":"art_direction"} for p in geom["profile_definition"]["profile_points"]],"zones":geom["profile_definition"]["profile_interpretation"]},
        "constraints":["radius_mm >= 0","height_mm >= 0","profile closes at the axis without creating a top cap","inner profile remains inside outer profile","wall_thickness > 0","bottom_thickness > 0","opening remains unobstructed","no self_intersections","watertight_manifold_when built as a solid"],
        "tolerances_mm":{"general_profile":0.5,"wall_thickness":0.35,"rim_level":0.25,"base_flatness":0.2,"status":"art_direction_tolerances_not_manufacturing_tolerances"},
        "lod":{"preview_radial_segments":64,"final_radial_segments":128,"micro_geometry_policy":"disable subpixel displacement at final output scale"},
        "builder_mapping":{"profile_input":"geometry_recipe.profile.points","axis":"Z","unit_scale":0.001,"method":"revolve_profile_mesh","normal_policy":"recalculate_outside","validation":"mesh_validate_and_section_check"},
    }
    # Scene recipes are split by physical/visual domain, preserving the old realism profile as source.
    gm=realism["geometry_realism"]
    material=realism["optical_material"]
    surf=realism["surface_microstructure"]
    lgt=realism["lighting_environment"]
    camera=realism["camera"]
    render=realism["rendering"]
    micro_recipe={"document_type":"photo2geometry_microgeometry_recipe","schema_version":"2.0.0","archetype_id":"tall_glass","default_state":"clean_new_studio_object","representation_policy":{"macro_and_silhouette_features":"geometry","subpixel_features":"normal_or_roughness_only_if_visible","never_add_microgeometry_without_output_scale_reason":True},"controls":{"roughness_variation":surf.get("micro_roughness_variation"),"normal_perturbation":surf.get("normal_perturbation"),"scratches":surf.get("scratches"),"fingerprints":surf.get("fingerprints"),"dust":surf.get("dust"),"condensation":surf.get("condensation")},"lod_policy":{"preview":"no scratches/fingerprints/dust/condensation; no physical displacement below 2 px","final":"enable only visually justified defects; displacement only for features that change silhouette/shadow","macro":"separate geometry or instances for droplets larger than the subpixel threshold"},"physical_state_constraints":["A dry, clean empty glass has no condensation droplets by default.","Dust and fingerprints describe surface condition, not base geometry.","Scratches require a used/damaged state or direct evidence."]}
    physical_recipe={"document_type":"photo2geometry_physical_materials_recipe","schema_version":"2.0.0","archetype_id":"tall_glass","materials":[{"material_id":"clear_glass_generic","component_id":"glass_shell","material_class":"clear_dielectric_glass","composition":"unknown; generic transparent glass archetype","density_kg_m3":{"value":2500,"source_class":"literature_range","evidence_ids":["EV-TG-001"],"note":"Matsunami's normal soda-lime grade lists 2.50 g/cm3; not proof of this model's composition."},"refractive_index":{"value":1.515,"unit":"nD at 589.3 nm","source_class":"material_preset","evidence_ids":["EV-TG-001"],"uncertainty":{"lower":1.515,"upper":1.525,"note":"Acuitik's distinct soda-lime dataset reports 1.5249 at 589.3 nm; treat as grade variation, not average."}},"hardness":{"value":None,"unit":None,"source_class":"unknown","evidence_ids":[]},"elastic_modulus":{"value":None,"unit":None,"source_class":"unknown","evidence_ids":[]},"thermal_properties":{"value":None,"source_class":"unknown","note":"Not required for a static product render."},"physical_status":"generic material preset; specimen composition not identified"}],"not_inferred_from_photography":["exact chemical composition","actual density of the hypothetical vessel","actual elastic modulus or hardness","actual spectral absorption coefficient"],"calibration_requirements":["manufacturer grade or material certificate","spectral reflectance/transmittance if exact color matters","actual sample IOR or batch composition if metrology is required"]}
    pbr_recipe={"document_type":"photo2geometry_pbr_shader_recipe","schema_version":"2.0.0","archetype_id":"tall_glass","shader":"Principled BSDF","model":"dielectric transmissive solid shell","controls":{"base_color_linear":material["base_color_linear"],"metallic":material["metallic"],"roughness":material["roughness"],"ior":material["ior"],"transmission_weight":material["transmission_weight"],"coat_weight":material["coat_weight"],"alpha":material["alpha"]},"selected_status":{"metallic":"material_preset","roughness":"art_direction","ior":"material_preset","transmission_weight":"material_preset","alpha":"render_policy"},"rules":["Do not assign metallic to clear dielectric glass.","Do not use alpha as a replacement for refraction/transmission.","The physical wall is modeled in geometry; shader transmission does not replace wall thickness.","No volume absorption tint without composition or calibrated transmission evidence."],"blender_mapping":{"node":"ShaderNodeBsdfPrincipled","output":"Material Output.Surface","socket_fallbacks":{"transmission":["Transmission Weight","Transmission"],"coat":["Coat Weight","Coat"]}}}
    optics_recipe={"document_type":"photo2geometry_optics_recipe","schema_version":"2.0.0","archetype_id":"tall_glass","material_id":"clear_glass_generic","assumptions":{"outside_medium_ior":1.0,"outside_medium_status":"simplified air approximation","glass_ior":1.515,"glass_ior_status":"material preset from one normal soda-lime grade; not exact for unknown glass"},"models":[{"id":"fresnel_normal_incidence","equation":"F0=((n1-n2)/(n1+n2))^2","inputs":{"n1":1.0,"n2":1.515},"output":((1.0-1.515)/(1.0+1.515))**2,"unit":"fraction","status":"derived"},{"id":"snell_refraction","equation":"n1*sin(theta1)=n2*sin(theta2)","angle_unit":"rad in trigonometric implementation; recipe display may use deg","status":"physics_rule"},{"id":"beer_lambert","equation":"T(lambda,d)=exp(-alpha(lambda)*d)","alpha_unit":"m^-1","path_length_unit":"m","status":"disabled_until_absorption_data"}],"effects":{"dispersion":"off unless glass-specific wavelength/Abbe data exist","thin_film":"not_applicable unless a coating is identified","caustics":"optional render cost feature; compare against clean preview","volume_absorption":"off unless tint is visible and material-specific data exist"}}
    lighting_recipe={"document_type":"photo2geometry_lighting_recipe","schema_version":"2.0.0","archetype_id":"tall_glass","status":"art_direction_studio_preset","source_legacy_recipe":"tall_glass_realism_recipe.v1.json","required_for_readable_clear_glass":lgt.get("required_for_readable_clear_glass"),"setup":lgt.get("setup"),"key_light":lgt.get("key_light"),"fill_light":lgt.get("fill_light"),"rim_light":lgt.get("rim_light"),"negative_fill":lgt.get("negative_fill"),"background":lgt.get("background"),"ground_plane":lgt.get("ground_plane"),"validation":{"test_backgrounds":["neutral_light","dark_graphite","mid_gray"],"ensure_reflection_gradients_are_environment_not_geometry":True,"avoid_front_fill_washing_out_edges":True}}
    camera_recipe={"document_type":"photo2geometry_camera_recipe","schema_version":"2.0.0","archetype_id":"tall_glass","status":"art_direction_preset_not_exif","camera_type":camera.get("type"),"focal_length_mm":camera.get("focal_length_mm"),"focal_length_test_range_mm":camera.get("focal_length_range_mm"),"sensor_width_mm":camera.get("sensor_width_mm"),"elevation_relative_to_object_center_deg":camera.get("elevation_relative_to_object_center_degrees"),"view_angle_range_deg":camera.get("view_angle_range_degrees"),"framing":camera.get("framing"),"depth_of_field":camera.get("depth_of_field"),"fov_formula":"FOV_h=2*atan(sensor_width/(2*focal_length))","constraints":["Do not claim this camera reproduces an unknown reference photograph.","Keep technical inspection views in focus; use DOF only in editorial hero views.","Solve distance from object bounds and desired frame occupancy rather than fixing an arbitrary distance."]}
    render_recipe={"document_type":"photo2geometry_render_recipe","schema_version":"2.0.0","archetype_id":"tall_glass","engine":render.get("engine"),"device":render.get("device"),"samples":{"preview":render.get("samples_preview"),"final_starting_point":render.get("samples_final_starting_point"),"adaptive":render.get("adaptive_sampling"),"noise_threshold_starting_point":render.get("noise_threshold_starting_point")},"denoising":render.get("denoising"),"denoising_data_passes":render.get("denoising_data_passes"),"light_paths":render.get("light_paths"),"color_management":render.get("color_management"),"profiles":{"preview_fast":{"engine":"BLENDER_EEVEE_NEXT","samples":16,"resolution_scale":0.5},"product_final":{"engine":"CYCLES","samples":128,"adaptive_sampling":True,"resolution_scale":1.0},"hero_quality":{"engine":"CYCLES","samples":256,"adaptive_sampling":True,"resolution_scale":1.0}},"status":"starting_profiles_not_benchmarked_on_target_hardware"}
    state_recipe={"document_type":"photo2geometry_state_and_contents_recipe","schema_version":"2.0.0","archetype_id":"tall_glass","base_state":"empty_clean_dry_vessel","contents":{"liquid":{"enabled":False,"type":None,"fill_height_mm":None,"reason":"No beverage is part of the generic vessel archetype."},"ice":{"enabled":False,"reason":"No ice is part of the base archetype."},"foam":{"enabled":False,"reason":"No foam is part of the base archetype."},"condensation":{"enabled":False,"reason":"No cold liquid or thermal/humidity simulation is specified."}},"future_state_overrides":["filled_clear_water","filled_coffee_or_tonic","cold_condensed","used_with_fingerprints","damaged_scratched"]}
    qa_recipe={"document_type":"photo2geometry_qa_recipe","schema_version":"2.0.0","archetype_id":"tall_glass","status":"not_executed","parameter_checks":["72 legacy IDs preserved and unique","all schema-required fields present","all evidence IDs resolve","all relationships resolve","all computational dependencies resolve","no cycles in computational dependency graph","no NaN/Infinity","all numeric recommended ranges contain starter values when numeric"],"geometry_checks":["overall height and diameter follow authored profile","top opening is open","inner cavity is connected","wall thickness remains positive","base has finite thickness","support plane is flat","mesh is manifold","normals consistent","no self intersections"],"render_checks":["front silhouette","side silhouette","top opening and rim","three-quarter glass readability","dark and light background edge contrast","no white shader stripe pretending to be geometry","no duplicated procedural noise pattern","material preserves glass transmission and reflections"],"visual_qa_dimensions":["silhouette_and_proportions","assembly_and_topology","macro_and_meso_geometry","microdetail_scale","physical_material_coherence","optical_response","contents_and_state","lighting_and_reflections","camera_projection","noise_aliasing_artifacts","color_and_exposure","procedural_pattern_absence","evidence_fidelity","performance_and_reproducibility"],"execution_truth":{"schema_validated":False,"python_syntax_validated":False,"blender_executed":False,"blend_saved":False,"render_created":False,"render_inspected":False,"visual_qa_passed":False}}
    architecture_recipe={"document_type":"photo2geometry_architecture_recipe","schema_version":"2.0.0","archetype_id":"tall_glass","display_name_es":"Vaso alto transparente","semantic_definition":geom["semantic_definition"],"component_tree":parameter_registry["components"],"coordinate_system":parameter_registry["coordinate_system"],"assembly":{"component_count":1,"primary_solid":"glass_shell","removable_parts":[],"optional_subassemblies":["liquid","ice","foam","condensation"],"contact_regions":["bottom_support_plane","outer_wall","rim"],"interfaces":["glass_shell_rim_integrated_transition"]},"state_model":{"default":"empty_clean_dry","state_dependent_features":["liquid","ice","condensation","scratches","fingerprints","dust"]},"uncertainty":{"measured_dimensions":0,"assumed_dimensions":5,"calibrated_photo":False,"limitations":geom["uncertainty_and_provenance"]}}
    dependency_norm={"document_type":"photo2geometry_dependency_normalization","schema_version":"2.0.0","archetype_id":"tall_glass","legacy_edge_count":len(mapping_rows),"unique_legacy_alias_count":len({x['legacy_dependency_label'] for x in mapping_rows}),"resolved_edge_count":len(mapping_rows),"unresolved_edge_count":0,"self_reference_edges_omitted":self_refs,"context_input_count":len(contexts),"directed_computational_edge_count":sum(len(p['dependencies']) for p in params),"acyclic_computational_graph":True,"policy":"Legacy free-text edges are retained as typed relationships or context inputs. Only verified derivation edges are placed in dependencies; this prevents false cycles from shot-design couplings.","context_inputs":list(contexts.values()),"edge_map":mapping_rows}
    # Formula catalog retains and repairs original formulas with explicit dimensional semantics.
    formulas={"document_type":"photo2geometry_formula_registry","schema_version":"2.0.0","archetype_id":"tall_glass","formulas":[
        {"formula_id":"FRESNEL_F0","formula":"F0=((n1-n2)/(n1+n2))^2","inputs":[{"ref":"GLOBAL_AIR_IOR_APPROX","unit":"1"},{"ref":"OPT_IOR","unit":"1"}],"output":"OPT_FRESNEL_F0","unit":"fraction","status":"derived","notes":"n1=1.0 is a simplified air approximation; IOR is a soda-lime grade prior."},
        {"formula_id":"SNELL_LAW","formula":"n1*sin(theta1)=n2*sin(theta2)","inputs":[{"ref":"INPUT_INCIDENT_IOR","unit":"1"},{"ref":"INPUT_TRANSMITTED_IOR","unit":"1"},{"ref":"INPUT_INCIDENT_ANGLE","unit":"deg"}],"output":"INPUT_REFRACTED_ANGLE","unit":"deg","status":"physics_rule","notes":"Convert angle inputs to radians inside numerical trigonometric functions."},
        {"formula_id":"BEER_LAMBERT","formula":"T(lambda,d)=exp(-alpha(lambda)*d)","inputs":[{"ref":"INPUT_ABSORPTION_COEFFICIENT","unit":"m^-1"},{"ref":"OPT_ABSORPTION_PATH","unit":"m"}],"output":"INPUT_SPECTRAL_TRANSMITTANCE","unit":"fraction","status":"disabled_until_calibrated","notes":"Do not fabricate an absorption coefficient for the generic glass."},
        {"formula_id":"CAMERA_FOV_HORIZONTAL","formula":"FOV_h=2*atan(sensor_width/(2*focal_length))","inputs":[{"ref":"CAM_SENSOR_WIDTH","unit":"mm"},{"ref":"CAM_FOCAL_LENGTH","unit":"mm"}],"output":"INPUT_CAMERA_FOV","unit":"deg","status":"derived_rule"},
        {"formula_id":"BODY_TAPER_ANGLE","formula":"atan((r_top-r_base_wall)/H)*180/pi","inputs":[{"ref":"GEO_DIAMETER_RIM","unit":"mm"},{"ref":"GEO_DIAMETER_BASE","unit":"mm"},{"ref":"GEO_HEIGHT","unit":"mm"}],"output":"GEO_TAPER","unit":"deg","status":"derived_from_art_direction_inputs","notes":"v2 corrects the mismatch between the legacy 1 degree starter and the authored profile."},
        {"formula_id":"AXISYMMETRIC_CAPACITY","formula":"V=pi*integral(r(z)^2 dz)","inputs":[{"ref":"geometry_recipe.profile.points","unit":"mm"},{"ref":"CTX_LIQUID_LEVEL","unit":"mm"}],"output":"capacity_ml","unit":"mL","status":"requires_profile_integration_test","notes":"Integrate the inner radius only; do not use outer silhouette."},
    ]}
    # Assemble files.
    write_json(out/"catalog"/"parameter_registry_global.json",global_registry)
    write_json(out/"library"/"vessels"/"tall_glass"/"parameter_registry.json",parameter_registry)
    write_json(out/"library"/"vessels"/"tall_glass"/"architecture_recipe.json",architecture_recipe)
    write_json(out/"library"/"vessels"/"tall_glass"/"geometry_recipe.json",geometry_recipe)
    write_json(out/"library"/"vessels"/"tall_glass"/"microgeometry_recipe.json",micro_recipe)
    write_json(out/"library"/"vessels"/"tall_glass"/"physical_materials_recipe.json",physical_recipe)
    write_json(out/"library"/"vessels"/"tall_glass"/"pbr_shader_recipe.json",pbr_recipe)
    write_json(out/"library"/"vessels"/"tall_glass"/"optics_recipe.json",optics_recipe)
    write_json(out/"library"/"vessels"/"tall_glass"/"lighting_recipe.json",lighting_recipe)
    write_json(out/"library"/"vessels"/"tall_glass"/"camera_recipe.json",camera_recipe)
    write_json(out/"library"/"vessels"/"tall_glass"/"render_recipe.json",render_recipe)
    write_json(out/"library"/"vessels"/"tall_glass"/"state_and_contents_recipe.json",state_recipe)
    write_json(out/"library"/"vessels"/"tall_glass"/"qa_recipe.json",qa_recipe)
    write_json(out/"library"/"vessels"/"tall_glass"/"evidence_register.json",evidence)
    write_json(out/"library"/"vessels"/"tall_glass"/"dependency_normalization.json",dependency_norm)
    write_json(out/"library"/"vessels"/"tall_glass"/"formula_registry.json",formulas)
    # Reproducibility report (schema check performed by tests afterward).
    audit={"document_type":"photo2geometry_migration_audit","schema_version":"2.0.0","archetype_id":"tall_glass","legacy_source":{"file":"tall_glass_parameter_dictionary.v2.json","sha256":legacy_sha,"records":72,"unique_ids":len(set(ids))},"migration":{"records_migrated":len(params),"record_ids_preserved":True,"duplicate_ids":0,"new_physical_measurements_invented":0,"active_local_parameters":active_local,"status_counts":dict(counts),"legacy_dependencies":len(mapping_rows),"unique_dependency_labels":len({x['legacy_dependency_label'] for x in mapping_rows}),"resolved_dependency_edges":len(mapping_rows),"unresolved_dependency_edges":0,"context_inputs":len(contexts),"self_references_removed_as_redundant":self_refs,"computational_cycles":0},"critical_findings":["The former 1.0 deg body taper did not match the authored 25-point profile; v2 derives the profile-consistent angle from art-direction dimensions.","All five nominal dimensions remain archetype defaults rather than measured product dimensions.","Soda-lime refractive-index sources differ by grade/sample; IOR 1.515 is retained as a selectable prior with a 1.515–1.525 interval, not an exact universal glass value.","Absorption spectrum, actual glass composition, dispersion, and coating are unknown; their values remain null or not_applicable."],"formula_audit":{"legacy_formula_count":len(legacy_params.get("derived_formulas",[])),"migrated_formula_count":len(formulas['formulas']),"taper_formula_reconciled":True,"fresnel_formula_reconciled":True,"beer_lambert_units_explicit":True,"camera_fov_unit_formula_preserved":True},"execution_status":{"schema_validated":False,"python_syntax_validated":False,"blender_executed":False,"blend_saved":False,"render_created":False,"render_inspected":False,"visual_qa_passed":False}}
    write_json(out/"library"/"vessels"/"tall_glass"/"parameter_audit.json",audit)
    write_json(out/"library"/"vessels"/"tall_glass"/"formula_registry.json",formulas)
    # Record legacy checksums and provenance files in catalog-independent map.
    write_json(out/"research"/"legacy"/"source_manifest.json",{"archetype_id":"tall_glass","legacy_source_files":[{"path":"tall_glass_parameter_dictionary.v2.json","sha256":legacy_sha},{"path":"tall_glass_geometry_recipe.v1.json","sha256":sha256(source/"tall_glass_geometry_recipe.v1.json")},{"path":"tall_glass_realism_recipe.v1.json","sha256":sha256(source/"tall_glass_realism_recipe.v1.json")}],"migration_script":"tools/migrate_tall_glass_v1_to_v2.py"})
    # Write updated README for the migrated asset.
    readme='''# tall_glass — migración Photo2Geometry v2.0\n\nEl diccionario heredado conserva sus **72 IDs únicos**. La migración no añade valores físicos medidos: convierte los controles de partida en registros v2 con procedencia explícita, conserva los valores antiguos en `provenance.legacy_starter_value`, y deja en `null` las propiedades que no pueden conocerse sin muestra o calibración.\n\n## Estado de conocimiento\n\n- Geometría nominal: arquetipo editable; altura 160 mm, diámetro máximo 76 mm, diámetro inferior 67 mm, pared 2.2 mm y fondo 5 mm son presets de dirección artística, no medidas de un vaso comercial.\n- El perfil conserva 25 puntos de control; el ángulo de conicidad se recalcula desde ese perfil (~1.61°) porque el starter antiguo de 1.0° no coincidía con los radios especificados.\n- IOR: 1.515 se conserva como preset de un grado sodocálcico especificado por Matsunami; otra base de constantes ópticas informa 1.5249 a 589.3 nm. Se registra rango 1.515–1.525 y no se afirma una composición universal.\n- Absorción, dispersión cromática y recubrimiento quedan desconocidos/no aplicables hasta tener material específico.\n- El arquetipo base es un vaso vacío, limpio y seco; líquido, hielo y condensación son overrides opcionales.\n\n## Dependencias\n\nLas 212 aristas heredadas se normalizaron. `dependencies` contiene únicamente relaciones dirigidas de cálculo; acoplamientos de diseño y requisitos de escena quedan como `relationships` y `context_inputs`. Se declaran cero referencias sin resolver y cero ciclos computacionales. `dependency_normalization.json` conserva cada arista y su destino.\n\n## Archivos\n\n`parameter_registry.json`, `dependency_normalization.json`, `formula_registry.json`, `evidence_register.json` y las recetas independientes describen el modelo. El generador `builder.py` construye una carcasa cerrada por revolución y una escena de estudio con perfiles de render, pero la ejecución Blender debe comprobarse aparte.\n\n## Derechos\n\nLas fuentes de imagen se almacenan como enlaces y metadatos, no como archivos. Su uso comercial no está verificado. Las dimensiones de fuentes visuales de otros vasos no se transfieren al arquetipo.\n'''
    (out/"library"/"vessels"/"tall_glass"/"README.md").write_text(readme,encoding="utf-8")
    print(json.dumps({"parameters":len(params),"active_local":active_local,"statuses":dict(counts),"legacy_edges":len(mapping_rows),"unique_aliases":len({x['legacy_dependency_label'] for x in mapping_rows}),"context_inputs":len(contexts),"self_refs":self_refs,"output":str(out)},ensure_ascii=False,indent=2))

if __name__ == "__main__": main()