# PHOTO2GEOMETRY — External Tool Integrations 0.1.0

This layer connects independent open-source applications and Blender add-ons to PHOTO2GEOMETRY through small adapters and stable file contracts. External source code is not copied into this repository. Each upstream project keeps its own licence, release cycle and installation.

## Connected tools

| Tool | Pinned release / commit | Role | Adapter | Licence |
|---|---|---|---|---|
| [Open Painter](https://github.com/caspianmoon/open_painter) | 0.15.1 / c7780250bc24b0046b4247e3e26a6550cc71c7b0 | Layered PBR, masks, mesh-map baking, smart materials and physical-scale texturing in Blender 5.2+ | open_painter_bridge.py | GPL-3.0-or-later |
| [MaterialCreator](https://github.com/Calla-Ji/materialcreator) | v0.2.0 / aeeb8c7497f5df1dc054dc13f7b7247984692845 | Procedural seamless PBR graphs and headless map export | materialcreator_bridge.py | MIT OR Apache-2.0 |
| [Auto Bake](https://github.com/Sketch494/Auto-Bake) | v1.0.0 / f6964cd98080ff038ff28fb995958610e64bcbf0 | Headless Blender baking, atlas creation and PBR map export | autobake_bridge.py | GPL-3.0-or-later |
| [UV Toolkit](https://github.com/pedcorr/uv-toolkit) | v1.0.0 / 3eba2c837f1c0e318b6ff1c311d0164d51fb595a | Seam-aware unwrap, MaxRects packing and texel-density utilities | uv_pipeline.py | GPL-3.0-or-later |
| [COLMAP](https://github.com/colmap/colmap) | 4.2.1 / bd1fcf654d2dd8fefa1466999c190a246f83f4b9 | Multi-view camera and dense 3D reconstruction from photographs | colmap_bridge.py | BSD-3-Clause |

See tool_registry.v0.1.0.json for exact pins, releases and installation links.

## 1. MaterialCreator → PHOTO2GEOMETRY

MaterialCreator exports a saved .mcgraph through its headless CLI. Its Blender preset uses these files when the graph contains the matching output nodes:

- GRAPH_BaseColor.png — sRGB
- GRAPH_Normal_GL.png — Non-Color, OpenGL/Y+
- GRAPH_Roughness.png — Non-Color
- GRAPH_Metallic.png — Non-Color
- GRAPH_Height.png — Non-Color
- GRAPH_AO.png — Non-Color

CLI command:

    mc_cli render path/to/ceramic_glaze.mcgraph --preset blender --res 4096 --out build/materialcreator/ceramic_glaze

Bridge invocation:

    python photo2geometry/integrations/materialcreator_bridge.py --graph path/to/ceramic_glaze.mcgraph --executable path/to/mc_cli --resolution 4096 --output-dir build/materialcreator/ceramic_glaze

The adapter validates Base Color, checks optional maps, records hashes, colour spaces and normal convention, and writes a PHOTO2GEOMETRY map manifest. Physical tile size is not guessed from pixels.

The v0.2.0 release offers desktop application archives. When a separate mc_cli binary is not present in the installed package, build the pinned source with cargo build --release -p mc_cli and supply that executable path.

## 2. PHOTO2GEOMETRY → Open Painter

Open Painter reads portable .openpaintmaterial files (JSON or ZIP). The bridge writes a one-layer Fill material using its documented portable format and scalar surface settings. It does not bundle Open Painter's application or source.

Generate a material:

    python photo2geometry/integrations/open_painter_bridge.py --profile photo2geometry/materials/ceramic_finish_variants.v0.1.0.json --variant glossy --output build/open_painter/ceramic_glossy.openpaintmaterial

Ready-to-import starter materials are included:

- [Glossy ceramic](examples/open_painter/ceramic_glossy.openpaintmaterial)
- [Satin ceramic](examples/open_painter/ceramic_satin.openpaintmaterial)
- [Matte ceramic](examples/open_painter/ceramic_matte.openpaintmaterial)

Install Open Painter 0.15.1 in Blender 5.2+ and import the material through its asset/material interface. The documents contain editable scalar channels and IOR/coat parameters; they do not contain baked image textures. Glossy is a Matter Library-inspired candidate; satin and matte are look-development experiments.

## 3. UV Toolkit → Blender material lab

uv_pipeline.ensure_uv() preserves an existing UV map by default. When UV Toolkit is installed and registered, it uses uvtk.smart_unwrap and uvtk.pack. Otherwise, it falls back to Blender's native Smart UV Project.

Call inside Blender after final geometry creation and before baking:

    from photo2geometry.integrations.uv_pipeline import ensure_uv
    uv_report = ensure_uv(mug_object, margin=0.005)

Force unwrap only when intentionally requested:

    uv_report = ensure_uv(mug_object, margin=0.005, force_reunwrap=True)

A generated UV map is not automatically physically calibrated. Texel-density review and a documented metres-per-tile scale remain separate acceptance steps.

## 4. Auto Bake → PBR texture atlas

Install Auto Bake v1.0.0 as a separate Blender extension. With an active mesh, an inspected UV map and Principled material, call:

    from photo2geometry.integrations.autobake_bridge import run_autobake
    bake_report = run_autobake(
        mug_object,
        "build/baked/ceramic_mug",
        resolution=4096,
        maps=("basecolor", "normal", "roughness", "metallic", "ao", "height"),
    )

The adapter calls bpy.ops.autobake.bake(sync=True), sets material_action to NONE, disables model export, verifies requested maps exist, and restores previous Auto Bake settings and object selection. It does not replace the source material.

## 5. COLMAP → Geometry Engine

COLMAP is for multiple overlapping photographs, not a single image. Two overlapping photos are the coarse minimum; for robust ceramic product reconstruction, use a well-overlapped turntable set (often 20–60 views).

    python photo2geometry/integrations/colmap_bridge.py --images path/to/capture/images --workspace build/colmap/mug_001 --quality HIGH

The bridge invokes colmap automatic_reconstructor, locates PLY outputs and writes a reconstruction report. COLMAP output is not a finished mug: scale calibration, mesh cleanup, segmentation, UVs and material rebuilding remain PHOTO2GEOMETRY responsibilities.

## Pipeline contract

1. Reference and capture: single image → silhouette/parametric estimation; multi-view set → COLMAP.
2. Geometry: clean, scale and segment a candidate mesh in Geometry Engine.
3. UVs: preserve or create/pack an inspected UV layout.
4. Material: author procedural maps with MaterialCreator and/or layers in Open Painter.
5. Bake: Auto Bake creates map atlases after UV and material QA.
6. Validate: compare render, silhouette, dimensions, texture scale, colour space, normal convention and provenance.

No step silently treats an unknown scale as measured. Every adapter writes or returns a report with source/version and pending-QA state.

## Tests

From repository root:

    python -m unittest discover -s photo2geometry/integrations/tests -v
    python -m py_compile photo2geometry/integrations/*.py

These tests validate data contracts and preflight logic without requiring Blender or external executables. Blender execution and texture-generation tests must run in their target applications.

## License separation

The adapters in this directory are PHOTO2GEOMETRY project code. Open Painter, Auto Bake and UV Toolkit remain independently licensed GPL-3.0-or-later applications/extensions; MaterialCreator is MIT OR Apache-2.0; COLMAP is BSD-3-Clause. No external source, binaries, textures or proprietary assets are vendored here. Before distributing an integrated installer, ship each GPL extension separately and review the legal implications of the exact packaging model.

## Status

adapter_implemented_installation_optional means connector code and file contract are present; it does not mean the external application/add-on has been installed on a user's workstation or has been executed in the current Blender session.
