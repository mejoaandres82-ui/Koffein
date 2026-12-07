# Koffein — agent operating instructions

These rules apply whenever an agent creates, modifies, reviews, renders, or exports any Blender scene, mesh, material, texture, animation, poster, GLB/GLTF, or serviceware asset in this repository.

## Required toolchain
- Blender **5.2 LTS or newer**. The repository's CI asset pipeline has its own pinned Blender version; do not silently change it.
- Install the upstream Blender Agent Skills package (28 skills) using the version-pinned command in `docs/BLENDER_AGENTIC_WORKFLOW.md`.
- Use `MCP for Blender` only when a local Blender session is actually connected. Otherwise use the repository's existing headless Blender pipeline. Never claim a local MCP connection based only on GitHub edits.
- MCP for Blender is an optional local execution/inspection bridge, not a replacement for scripts, CI, or asset manifests.

## Mandatory skill routing
1. Start every Blender task with `blender-core`.
2. Use `blender-workflow-recipes` to select a stage-by-stage playbook.
3. Use `blender-scene-setup` for scale, collections, naming, origins and path hygiene.
4. Route modeling to the relevant modeling/geometry/retopology skill.
5. Use `blender-pbr-materials` and `blender-texturing` / `blender-texture-baking` when materials or textures are involved.
6. Use `blender-lighting-lookdev` for product lighting, camera and turntables; add `blender-time-of-day` when an environment/time-of-day look is requested.
7. Use `blender-rendering` for Cycles/EEVEE/compositor/render settings.
8. Run `blender-asset-qa` before delivery or declaring a 3D asset complete.
9. Use `blender-export-pipelines` for GLB/glTF export and `blender-pipeline-automation` for batch/CI workflows.

## Required asset loop — do not skip gates
Reference/evidence → scene audit and scale → blockout → geometry refinement → materials/PBR → lighting/look-dev → camera/render → automated QA → live visual inspection (multi-angle, material/solid and wireframe) → corrections → QA again → GLB export → independent glTF validation → manifest/checksum update → human approval.

Do not proceed to the next asset or batch after a failed gate. Inspect the actual render/viewport output; a successful Python call, GLB export or CI job is not visual approval.

## Koffein-specific truth and approvals
- A model is a visual concept unless supported by authorized references and dimensions.
- Do not invent recipe components, ingredients, portion sizes, allergens, origins, sensory notes, serving vessels or physical dimensions.
- Never infer product truth from a generated mesh. The menu/catalog remains authoritative for product identity; commerce systems remain authoritative for price and availability.
- Keep every generated menu/serviceware asset marked as concept/prototype until a human reviewer approves it.
- Preserve provenance, source/license, source reference, author, Blender version, asset version, checksum, dimensions, render evidence, QA result and approval record.
- Keep the 2D poster/fallback available where applicable; do not make WebGL mandatory.

## Live Blender safety
- Treat an open user's .blend as valuable source data. Save a copy before modifying; never reset factory settings, delete unknown objects, or overwrite source files.
- MCP can execute Python inside Blender. Use loopback only, never expose port 9876 to LAN/Internet, disable telemetry, and use safe mode as documented in the workflow.
- No paid MCP premium services, paid model APIs, cloud GPU or external generation endpoints under the zero-budget policy.
- Do not process private source media or credentials through remote services.

## Evidence and status
Report separately: generated, structurally validated, visually inspected, human-approved and published. These are different states. Update manifests and documentation only with results that were actually observed.
