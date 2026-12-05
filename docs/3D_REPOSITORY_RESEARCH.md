# Koffein — Curated 3D Tooling Research

This is a fit-for-purpose shortlist, not a claim that every 3D repository on GitHub has been exhaustively reviewed. Use the tools by role; do not install every repository into the customer-facing menu.

| Repository | Role in Koffein | Recommendation | License / deployment notes |
|---|---|---|---|
| [Blender](https://github.com/blender/blender) | Editable source modeling, materials, lighting, Geometry Nodes, animation, rendering | Core authoring tool | Blender is GPL software; the exported model assets are separate deliverables. Install Blender desktop locally; a GitHub repository cannot install it on the user's PC. |
| [Three.js](https://github.com/mrdoob/three.js) | Interactive browser viewer, rotation, lights, camera, custom particles and motion | Core runtime | MIT. Use a single shared viewer; lazy-load models. |
| [Google model-viewer](https://github.com/google/model-viewer) | Lightweight embedding of existing GLB models and optional AR | Optional alternative for simple embeds | Apache-2.0 project. Less flexible than Three.js for custom coffee stream/bean particle scenes. |
| [glTF Transform](https://github.com/donmccurdy/glTF-Transform) | Validate, optimize, compress and prepare GLB files | Core export pipeline | MIT. Use Meshopt by default; preserve named meshes/materials when interactive parts need names. |
| [Three.js Product Skills](https://github.com/ahmettasdemirusa/threejs-product-skills) | Tested viewer, configurator and 360 spin patterns; auto-framing, environment lighting, mobile budgets | Adopt as implementation reference, not as a runtime dependency | MIT. Templates target modern Three.js and include practical performance guidance. |
| [Stable Fast 3D](https://github.com/Stability-AI/stable-fast-3d) | Single-image mesh reconstruction with UV/material prediction | Candidate for fast first-pass shape | Model access is gated; Windows support is experimental in its README. Review model/code license and access terms before commercial use. |
| [TRELLIS.2](https://github.com/microsoft/TRELLIS.2) | High-fidelity single-image 3D asset generation and PBR materials | High-quality research candidate | GitHub code repo indicates MIT, but model weights/hosted model terms must be reviewed separately. README states Linux and NVIDIA GPU with at least 24 GB memory for tested setup. |
| [Hunyuan3D-2](https://github.com/Tencent-Hunyuan/Hunyuan3D-2) | Image-to-3D generation | Candidate only after license review | Not MIT. Community License includes territory, distribution, disclosure and commercial-usage conditions. Do not put it in a commercial pipeline without reviewing the exact current license. |
| [Meshroom / AliceVision](https://github.com/alicevision/Meshroom) | Multi-view photogrammetry from overlapping photographs | Use only when source photos are suitable | Useful for rigid, textured objects; transparent/reflective glass and liquid surfaces are difficult to reconstruct reliably. Check project/dependency licenses. |
| [COLMAP](https://github.com/colmap/colmap) | Camera calibration, structure-from-motion and multi-view stereo | Supporting tool for photogrammetry | Pair with suitable multi-view images and a mesh/texturing stage; not a product viewer. Check bundled dependency notices. |
| [Nerfstudio](https://github.com/nerfstudio-project/nerfstudio) | NeRF / Gaussian-splat / radiance-field research workflows | Experimental reference, not default GLB pipeline | Excellent for view synthesis, but converting results into clean editable product meshes needs additional steps. Check model and output requirements. |

## Selected architecture

1. Blender is the source of truth for manually authored product models and motion.
2. Image-to-3D can accelerate initial geometry, never auto-approve the result.
3. Use photogrammetry only for matte, textured, opaque components; hand-model transparent glass and liquids where needed.
4. Export GLB from Blender.
5. Validate/optimize GLB with glTF Transform.
6. Display with one shared Three.js viewer and a still-image fallback.
7. Keep product asset files separated by product ID and retain the original `.blend`.

## Why this hybrid approach

No single image-to-3D repository can guarantee a faithful, production-ready reconstruction of a transparent glass, beverage surface, foam, crema, moving liquid and individual garnish from a single photograph. Unique modeling and material work are still necessary. The aim is product-level realism, not generic meshes recolored per SKU.

## Repository references

- https://github.com/blender/blender
- https://github.com/mrdoob/three.js
- https://github.com/google/model-viewer
- https://github.com/donmccurdy/glTF-Transform
- https://github.com/ahmettasdemirusa/threejs-product-skills
- https://github.com/Stability-AI/stable-fast-3d
- https://github.com/microsoft/TRELLIS.2
- https://github.com/Tencent-Hunyuan/Hunyuan3D-2
- https://github.com/alicevision/Meshroom
- https://github.com/colmap/colmap
- https://github.com/nerfstudio-project/nerfstudio


## Additional pipeline repositories evaluated (2026-12-05)

- [DLR-RM/BlenderProc](https://github.com/DLR-RM/BlenderProc): synthetic camera sampling and RGB/depth/segmentation output. GPL-3.0. Optional future QA dataset tool, not required because the current bpy builder already renders product views.
- [donmccurdy/glTF-Transform](https://github.com/donmccurdy/glTF-Transform): MIT CLI for GLB inspection, optimization, Meshopt and texture compression. Selected as required next local export integration.
- [KhronosGroup/glTF-Validator](https://github.com/KhronosGroup/glTF-Validator): validates glTF 2.0 structure, buffers, images and extensions and returns JSON reports. Selected as required publication gate.
- [ahujasid/mcp-for-blender](https://github.com/ahujasid/mcp-for-blender): optional live Blender control/inspection bridge. It can execute arbitrary Python in Blender; security and telemetry review required.
- [nortikin/sverchok](https://github.com/nortikin/sverchok): GPL-3.0 node-based parametric geometry authoring. Optional for visual exploration; JSON-to-bpy remains canonical.
- [facebookresearch/map-anything](https://github.com/facebookresearch/map-anything): metric multi-view reconstruction research. Not selected for the current 6 GB laptop workflow.
- [gaoypeng/opentopos](https://github.com/gaoypeng/opentopos): experimental agentic procedural modeling; reference only until maturity and licensing are verified.

The complete machine-readable status is maintained in catalog/3d-scenes/external-tool-integrations.v1.json. A registry entry is not a clone, installed dependency, or license approval.
