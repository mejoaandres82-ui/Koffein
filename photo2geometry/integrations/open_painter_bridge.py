"""Export PHOTO2GEOMETRY ceramic PBR variants as Open Painter smart materials.

Open Painter's .openpaintmaterial JSON/ZIP format is versioned and data-only.
This bridge writes the portable JSON form, with one fill layer and scalar
surface settings. It does not import Open Painter source code or assets.
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Any

OPEN_PAINTER_VERSION = "0.15.1"
OPEN_PAINTER_COMMIT = "c7780250bc24b0046b4247e3e26a6550cc71c7b0"
OPEN_PAINTER_FORMAT_VERSION = 1


class OpenPainterBridgeError(ValueError):
    """Invalid PBR profile or unsupported Open Painter surface setting."""


def srgb_channel_to_linear(value: float) -> float:
    value = float(value)
    if not math.isfinite(value) or value < 0.0 or value > 1.0:
        raise OpenPainterBridgeError("sRGB channel values must be finite and in [0, 1]")
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


def srgb_to_linear(rgb: list[float] | tuple[float, ...]) -> list[float]:
    if len(rgb) != 3:
        raise OpenPainterBridgeError("base colour must have three sRGB channels")
    return [srgb_channel_to_linear(channel) for channel in rgb]


def _variant_by_id(profile: dict[str, Any], variant_id: str) -> dict[str, Any]:
    for variant in profile.get("variants", []):
        if variant.get("variant_id") == variant_id:
            return variant
    raise OpenPainterBridgeError(f"Material variant not found: {variant_id}")


def create_open_painter_document(
    profile: dict[str, Any],
    variant_id: str,
    *,
    name: str | None = None,
) -> dict[str, Any]:
    variant = _variant_by_id(profile, variant_id)
    if variant.get("inherit_current_pbr_recipe"):
        raise OpenPainterBridgeError(
            "Resolve control_existing from the current pbr_shader_recipe.json before exporting; this bridge exports explicit material variants only."
        )

    color = variant.get("base_color_srgb", profile.get("base_color_srgb"))
    linear = srgb_to_linear(color)
    roughness = float(variant.get("base_roughness", 0.5))
    metallic = float(variant.get("metallic", 0.0))
    ior = float(variant.get("ior", 1.5))
    coat_weight = float(variant.get("coat_weight", 0.0))
    coat_roughness = float(variant.get("coat_roughness", 0.03))
    transmission = float(variant.get("transmission", 0.0))
    for label, value in (
        ("roughness", roughness), ("metallic", metallic), ("coat_weight", coat_weight),
        ("coat_roughness", coat_roughness), ("transmission", transmission),
    ):
        if not math.isfinite(value) or not 0.0 <= value <= 1.0:
            raise OpenPainterBridgeError(f"{label} must be finite and in [0, 1]")
    if not 1.0 <= ior <= 4.0 or not math.isfinite(ior):
        raise OpenPainterBridgeError("IOR must be finite and in [1, 4]")
    if metallic != 0.0:
        raise OpenPainterBridgeError("Ceramic material variants must remain non-metallic")

    material_name = name or str(variant.get("display_name", variant_id))
    channels = [
        {"channel": "BASE_COLOR", "enabled": True, "value": 0.5, "color": [*linear, 1.0]},
        {"channel": "ROUGHNESS", "enabled": True, "value": roughness},
        {"channel": "METALLIC", "enabled": True, "value": metallic},
        {"channel": "NORMAL", "enabled": False, "value": 0.5},
        {"channel": "HEIGHT", "enabled": False, "value": 0.5},
        {"channel": "AO", "enabled": False, "value": 1.0},
    ]
    return {
        "format_version": OPEN_PAINTER_FORMAT_VERSION,
        "name": material_name,
        "layers": [{
            "id": "photo2geometry_ceramic_base",
            "type": "FILL",
            "name": "Ceramic body and glaze base",
            "channels": channels,
        }],
        "surface": {
            "ior": ior,
            "coat_weight": coat_weight,
            "coat_roughness": coat_roughness,
            "transmission_weight": transmission,
            "subsurface_weight": 0.0,
            "subsurface_scale": 0.001,
            "sheen_weight": 0.0,
            "sheen_roughness": 0.5,
            "anisotropy": 0.0,
        },
        "photo2geometry_provenance": {
            "adapter": "PHOTO2GEOMETRY Open Painter Bridge",
            "adapter_version": "0.1.0",
            "target_application": "Open Painter",
            "target_version": OPEN_PAINTER_VERSION,
            "target_commit": OPEN_PAINTER_COMMIT,
            "source_profile_id": profile.get("profile_id"),
            "source_profile_version": profile.get("profile_version", profile.get("schema_version")),
            "variant_id": variant_id,
            "source_type": variant.get("source_type"),
            "calibration_status": "not_calibrated_to_physical_specimen",
            "maps_embedded": False,
        },
    }


def export_open_painter_material(
    profile_path: str | Path,
    variant_id: str,
    output_path: str | Path,
) -> Path:
    source = Path(profile_path)
    destination = Path(output_path)
    profile = json.loads(source.read_text(encoding="utf-8"))
    document = create_open_painter_document(profile, variant_id)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(
        json.dumps(document, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    return destination


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", required=True, help="ceramic_finish_variants JSON profile")
    parser.add_argument("--variant", required=True, choices=("glossy", "satin", "matte"))
    parser.add_argument("--output", required=True, help="Destination .openpaintmaterial path")
    args = parser.parse_args()
    try:
        path = export_open_painter_material(args.profile, args.variant, args.output)
    except (OSError, json.JSONDecodeError, OpenPainterBridgeError) as exc:
        parser.exit(2, f"ERROR: {exc}\n")
    print(path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
