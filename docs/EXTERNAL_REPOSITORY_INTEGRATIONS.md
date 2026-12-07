# External repository integrations — Koffein image and 3D pipeline

This file explains which upstream repositories are connected, which are only references, and which should not be installed yet. The canonical machine-readable registry is `catalog/3d-scenes/external-tool-integrations.v1.json`.

## Core pipeline — audited 2026-12-07

| Stage | Tool / repository | Koffein role | Verified state |
|---|---|---|---|
| Reference discovery | [Openverse API](https://api.openverse.org/v1/) | Search image metadata with creator/license provenance | Connected in `tools/reference-research/search-references.mjs`; metadata only, no bulk downloads |
| Reference discovery | [Wikimedia Commons API](https://commons.wikimedia.org/w/api.php) | Additional open media metadata and source pages | Connected in the same searcher; each file's license still needs source-page review |
| Local visual analysis | [Ollama](https://github.com/ollama/ollama) + [Moondream](https://ollama.com/library/moondream) | Advisory constrained-JSON analysis of a selected local reference | Client exists; runtime/model are not configured or verified in this environment |
| Parametric scene | [Blender](https://github.com/blender/blender) | Procedural geometry, PBR materials, lighting, cameras and renders | GitHub Actions concept build; final adapter currently supports `espresso_beverage` only |
| Web viewer | [Three.js](https://github.com/mrdoob/three.js) | Shared lazy-loaded GLB viewer, GLTFLoader and OrbitControls | Implemented in `assets/js/koffein-product-3d-viewer.v13.js`; V13 import-map version is pinned |
| GLB optimization | [glTF Transform](https://github.com/donmccurdy/glTF-Transform) | Inspect, optimize and compress a copy of an export | CLI dependency and smoke-check exist; no approved public asset has completed an audited optimization comparison yet |
| GLB validation | [Khronos glTF-Validator](https://github.com/KhronosGroup/glTF-Validator) | Structural validation before an asset can pass production gates | Integrated in the concept/asset workflows; zero-error concept report is not a visual-identity or human-approval pass |
| Mesh/report QA | Koffein builder + Blender `bmesh` | Count mesh geometry, degenerate faces, normals and non-manifold edges where measurable | Added to the build report; self-intersections are explicitly marked not evaluated and require separate validation |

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
4. From the repository root, install the local Node tools:
   ```powershell
   npm install
   npx gltf-transform --help
   npm run glb:validate -- --help
   ```
5. Optimize and validate using the scripts in tools/glb/README.md.
6. Integrate the optimized GLB into the shared Three.js viewer.

The npm packages above are local CLI tools, not cloud services. The first installation requires internet access; subsequent optimization/validation can run locally.

## License and provenance rules

- Review the exact repository license at the commit/tag being used.
- Review model-weight licenses separately from code licenses.
- Review each image's license on its original landing page.
- Record version/commit, license, source URL and local changes for any vendored code.
- Never assume model output, textures or downloaded assets inherit the code repository's license.
- No third-party repository is copied into the Koffein source tree by this registry.


## Release and reproducibility notes — 2026-12-07

- The V13 HTML references GSAP `3.15.1`, Lenis `1.3.30` and Three.js `0.187.0` with explicit CDN version URLs. GSAP uses the GreenSock Standard License; do not label it MIT or silently redistribute it as an open-source dependency.
- `package.json` currently uses semver ranges for glTF Transform/Khronos Validator. No root lockfile was present during this audit, so `npm install` is not yet byte-for-byte reproducible. Add and review a lockfile before release.
- The current workflows install Blender from the runner's apt repository rather than a version-pinned image. Record the actual Blender version in build metadata and pin the environment before a production release.
- Major-tag GitHub Actions references are convenient but not immutable. Harden release workflows by pinning third-party actions to reviewed full commit SHAs.
- Mesh metric reporting does not replace visual QA, GLB Khronos validation, geometric self-intersection checks, product-identity review or explicit human approval.
- See [Repository Research Register V13](REPOSITORY_RESEARCH_REGISTER_V13.md) for the scored candidate matrix, license notes, exclusions and next gates.
