"""Pure-Python validation helpers for PHOTO2GEOMETRY material profiles.

This module deliberately has no bpy dependency, so profile contracts can be
validated by ordinary Python tests outside Blender.
"""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any


class MaterialProfileError(ValueError):
    """Invalid or internally inconsistent material profile."""


def srgb_channel_to_linear(value: float) -> float:
    value = float(value)
    if not math.isfinite(value) or value < 0.0 or value > 1.0:
        raise MaterialProfileError("sRGB channel must be finite and in [0, 1]")
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


def srgb_to_linear(rgb: list[float] | tuple[float, float, float]) -> tuple[float, float, float]:
    if len(rgb) != 3:
        raise MaterialProfileError("RGB colour must contain exactly three channels")
    return tuple(srgb_channel_to_linear(value) for value in rgb)


def load_variant_profile(path: str | Path) -> dict[str, Any]:
    source = Path(path)
    if not source.is_file():
        raise MaterialProfileError(f"Material profile not found: {source}")
    try:
        profile = json.loads(source.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise MaterialProfileError(f"Invalid JSON in {source}: {exc}") from exc
    validate_variant_profile(profile)
    return profile


def validate_variant_profile(profile: dict[str, Any]) -> None:
    if profile.get("schema_version") != "0.1.0":
        raise MaterialProfileError("Unsupported ceramic variant schema_version")

    base_color = profile.get("base_color_srgb")
    if not isinstance(base_color, list) or len(base_color) != 3:
        raise MaterialProfileError("base_color_srgb must be a three-channel list")
    srgb_to_linear(base_color)

    variants = profile.get("variants")
    if not isinstance(variants, list):
        raise MaterialProfileError("variants must be a list")

    by_id: dict[str, dict[str, Any]] = {}
    for variant in variants:
        variant_id = variant.get("variant_id")
        if not variant_id or variant_id in by_id:
            raise MaterialProfileError(f"Missing or duplicate variant_id: {variant_id!r}")
        by_id[variant_id] = variant

        if variant.get("inherit_current_pbr_recipe"):
            if variant_id != "control_existing":
                raise MaterialProfileError("Only control_existing may inherit the current PBR recipe")
            continue

        for key in ("base_roughness", "metallic", "ior", "transmission", "coat_weight", "coat_roughness", "coat_ior"):
            if key not in variant:
                raise MaterialProfileError(f"{variant_id} is missing {key}")
            value = float(variant[key])
            if not math.isfinite(value):
                raise MaterialProfileError(f"{variant_id}.{key} must be finite")

        for key in ("base_roughness", "metallic", "transmission", "coat_weight", "coat_roughness"):
            if not 0.0 <= float(variant[key]) <= 1.0:
                raise MaterialProfileError(f"{variant_id}.{key} must be in [0, 1]")
        if not 1.0 <= float(variant["ior"]) <= 4.0:
            raise MaterialProfileError(f"{variant_id}.ior must be in [1, 4]")
        if not 1.0 <= float(variant["coat_ior"]) <= 4.0:
            raise MaterialProfileError(f"{variant_id}.coat_ior must be in [1, 4]")
        if float(variant["metallic"]) != 0.0:
            raise MaterialProfileError(f"{variant_id}: glazed ceramic must remain non-metallic")

    required = {"control_existing", "glossy", "satin", "matte"}
    missing = required - set(by_id)
    if missing:
        raise MaterialProfileError(f"Missing required variants: {sorted(missing)}")

    micro = profile.get("microtexture", {})
    if micro.get("enabled") is True:
        for key in ("physical_feature_scale_m", "noise_scale_per_meter", "bump_distance_m", "bump_strength"):
            if key not in micro or not math.isfinite(float(micro[key])):
                raise MaterialProfileError(f"microtexture.{key} must be a finite number")
        if float(micro["physical_feature_scale_m"]) <= 0:
            raise MaterialProfileError("microtexture physical_feature_scale_m must be positive")
        if float(micro["noise_scale_per_meter"]) <= 0:
            raise MaterialProfileError("microtexture noise_scale_per_meter must be positive")
        if float(micro["bump_distance_m"]) < 0:
            raise MaterialProfileError("microtexture bump_distance_m cannot be negative")
        if not 0.0 <= float(micro["bump_strength"]) <= 1.0:
            raise MaterialProfileError("microtexture bump_strength must be in [0, 1]")

    comparison = profile.get("comparison", {})
    if comparison.get("required_control_variant") != "control_existing":
        raise MaterialProfileError("The existing recipe must remain the control")
    expected = set(comparison.get("required_finish_variants", []))
    if expected != {"glossy", "satin", "matte"}:
        raise MaterialProfileError("Comparison must include glossy, satin and matte variants")
