"""Optional adapters for external PHOTO2GEOMETRY tools.

Pure-Python bridges can be imported outside Blender. Blender-only adapters
explicitly import bpy inside the function that uses it.
"""

__all__ = [
    "autobake_bridge",
    "colmap_bridge",
    "materialcreator_bridge",
    "open_painter_bridge",
    "uv_pipeline",
]
