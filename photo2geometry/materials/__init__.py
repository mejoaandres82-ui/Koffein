"""PHOTO2GEOMETRY material profile and Blender shader utilities.

Import material_profiles outside Blender. Import blender_pbr only from Blender's
Python runtime because it depends on bpy.
"""
from .material_profiles import (
    MaterialProfileError,
    load_variant_profile,
    srgb_to_linear,
    validate_variant_profile,
)

__all__ = [
    "MaterialProfileError",
    "load_variant_profile",
    "srgb_to_linear",
    "validate_variant_profile",
]
