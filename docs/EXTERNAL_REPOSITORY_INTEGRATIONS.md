# External repository integrations — Koffein image and 3D pipeline

This file explains which upstream repositories are connected, which are only references, and which should not be installed yet. The canonical machine-readable registry is `catalog/3d-scenes/external-tool-integrations.v1.json`.

## Core pipeline

| Stage | Tool / repository | Koffein role | Current state |
|---|---|---|---|
| Reference discovery | [Openverse API](https://api.openverse.org/v1/) | Search images with license and creator metadata | Connected in `search-references.mjs` |
| Reference discovery | [Wikimedia Commons API](https://commons.wikimedia.org/w/api.php) | Additional open media and file metadata | Connected in `search-references.mjs` |
| Local visual analysis | [Ollama](https://github.com/ollama/ollama) + [Moondream](https://ollama.com/library/moondream) | Analyze selected local images and return constrained JSON | Client implemented; local install/test pending |
| Parametric scene | [Blender](https://github.com/blender/blender) | Build measured geometry, PBR materials, cameras and renders | Builder exists; first adapter is espresso only |
| Web viewer | [Three.js](https://github.com/mrdoob/three.js) | Shared browser GLB viewer | Architectural target; verify actual frontend integration |
| GLB optimization | [glTF Transform](https://github.com/donmccurdy/glTF-Transform) | Inspect, optimize and compress exports | Next required integration |
| GLB validation | [Khronos glTF-Validator](https://github.com/KhronosGroup/glTF-Validator) | Reject invalid glTF/GLB before publication | Next required integration |

## Optional tools — do not install by default

- [BlenderProc](https://github.com/DLR-RM/BlenderProc): excellent for synthetic multi-view RGB/depth/segmentation datasets and automated camera sampling. It is GPL-3.0 and adds a substantial dependency; Koffein's current Blender builder already renders product views, so this is for future automated QA datasets, not the first production release.
- [MCP for Blender](https://github.com/ahujasid/mcp-for-blender): interactive live Blender inspection/control from an agent. Its execution tool can run arbitrary Python inside Blender. Keep it optional, use only trusted clients, and review telemetry and license settings before connecting.
- [Sverchok](https://github.com/nortikin/sverchok): visual node-based parametric modeling. Useful for human exploration, but the deterministic JSON-to-bpy builder remains the canonical reproducible source. GPL-3.0.
- [MapAnything](https://github.com/facebookresearch/map-anything): research candidate for metric multi-view reconstruction. Not part of the current RTX 3050 6 GB laptop workflow; revisit only if calibrated multi-view capture becomes a project requirement.
- [OpenTopos](https://github.com/gaoypeng/opentopos): experimental agentic procedural modeling. Interesting research, but not a stable dependency for product identity or exact dimensions.
- [Three.js Product Skills](https://github.com/ahmettasdemirusa/threejs-product-skills): implementation patterns for product viewers, framing, environment lighting and mobile performance; reference only.

## Why we are not cloning every repository

A GitHub URL is not a dependency. Cloning large or experimental repositories increases setup time, attack surface, version conflicts, storage and GPU requirements. We integrate a project only when a concrete stage requires it, its license is reviewed, and an automated test proves the connection works.

## Installation sequence

1. Install Blender locally; confirm `blender --version`.
2. Install Ollama and pull Moondream; confirm local image analysis.
3. Generate the first approved Espresso GLB.
4. Install glTF Transform and Khronos Validator globally with Node.js:
   ```powershell
   npm install --global @gltf-transform/cli gltf-validator
   gltf-transform --help
   gltf_validator --help
   ```
5. Run optimize + validate scripts after they are added to the project.
6. Integrate the optimized GLB into the shared Three.js viewer.

The npm packages above are local CLI tools, not cloud services. The first installation requires internet access; subsequent optimization/validation can run locally.

## License and provenance rules

- Review the exact repository license at the commit/tag being used.
- Review model-weight licenses separately from code licenses.
- Review each image's license on its original landing page.
- Record version/commit, license, source URL and local changes for any vendored code.
- Never assume model output, textures or downloaded assets inherit the code repository's license.
- No third-party repository is copied into the Koffein source tree by this registry.
