# Koffein — Image and 3D Asset Production Standard

Version 1.0.0 · 5 December 2026

## 1. Production decision

The default Koffein catalogue pipeline is **search → analyze → normalize → parametric Blender scene → render → GLB validation → Three.js**. It does not require a generative image model. Blender renders are local 2D images created from the same editable 3D model exported to GLB.

A generative image model may be used for moodboards only if explicitly approved, but it is not the source of truth for product identity and is not required for deliverables.

## 2. Six pipeline stages

1. Discover references through Openverse and Wikimedia Commons APIs.
2. Inspect results, record exact source/license/creator/attribution and assign a role.
3. Analyze only selected references with Ollama locally; validate the response against `reference-analysis.schema.json`.
4. Normalize measurements, evidence classes, uncertainty and unknowns under `reconstruction-standard.v1.json`.
5. Create one product-specific scene JSON and build with the matching Blender archetype adapter.
6. Render hero + exactly one three-zone lookbook + technical QA views; validate/optimize GLB; review in Three.js; approve before publication.

## 3. Mandatory rules

- Current Koffein catalogue and confirmed product facts are the authority. External photographs do not establish Koffein's serving.
- No hidden object part, ingredient, vessel, accessory, garnish, ice, foam, crema or layer may be invented.
- A single uncalibrated image cannot establish absolute scale. Preserve unknown dimensions as `null`.
- A scale prior from an archetype is permitted only for an orange/wireframe or otherwise clearly marked blockout.
- Every measurement must record source, unit, method, interval/error, evidence class, assumptions and status.
- Do not output fake confidence percentages. Use `verified`, `high`, `medium`, `low`, or `unresolved` only with a stated basis.
- Keep geometry separate from art direction. A reference for dramatic lighting does not prove cup geometry.
- External references need provenance and license review. A public image URL is not permission for commercial reuse.
- All final camera views must share the same approved model and material revision.
- The three-zone lookbook is one composite of three views from the same model; never three unrelated generated images.
- Final approval and publication are human decisions. An automated pass is only a technical pass.
- Do not commit large source photographs, model weights, caches or renders to Git unless intentionally approved. Git stores JSON, code and small approved evidence; large assets use LFS or external storage after deciding the storage plan.

## 4. Evidence classes

| Class | Meaning | Can define final product? |
|---|---|---|
| E1 | Confirmed Koffein facts, direct measurement, reliable manufacturer specification | Yes |
| E2 | Visible observation in an external reference | No; can inform generic shape/material candidates |
| E3 | Archetype prior or provisional range | No; blockout only |
| E4 | Composition, camera, lighting, background and editorial direction | No |

Never silently promote E2/E3/E4 to E1.

## 5. Scale protocol

Priority:
1. Direct measurement.
2. Verified manufacturer dimensions.
3. Known metric anchor in the same plane after perspective correction.
4. Multi-view relative geometry.
5. Archetype prior for blockout only.

Known-anchor transfer:

`target_mm = known_anchor_mm × target_pixel_span / anchor_pixel_span`

This simple formula is valid only when anchor and target share a plane or perspective is corrected. Include uncertainty from anchor measurement, pixel-edge selection and perspective. A model's depth map is not automatically a metric measurement. Without a metric anchor, keep absolute dimensions null.

## 6. Research per product and per view

For each product, search 3–8 references per relevant view, not hundreds. Required view slots: front, side, three-quarter, top and macro; context is optional. Each reference gets one role:
- geometry inspiration,
- material inspiration,
- lighting/composition,
- technical reference.

Do not force a view that cannot be observed. Mark it unresolved and keep the scene specification honest.

## 7. JSON contract

One file per product: `catalog/3d-scenes/<product_id>.scene.json`.

Required sections:
- identity and catalogue facts,
- archetype and adapter version,
- evidence ledger,
- geometry and dimensions,
- PBR materials,
- per-view research and camera,
- lighting and render profile,
- motion,
- output paths,
- QA and human approval.

Each physical parameter records: `value`, `unit`, `evidence_class`, `evidence_ids`, `method`, `uncertainty_or_range`, `status`, `assumptions`, `limitations`.

Unknowns are JSON `null`, not guessed defaults.

## 8. Standard image deliverables

- One standalone editorial hero, 4:5.
- One three-zone lookbook, exactly three distinct camera views rendered from the same model.
- Technical front, side, top and macro QA views.
- One build report with source revision, model revision, render settings, warnings and approval status.

Hero and lookbook are rendered in Blender, not generated by a text-to-image service. The official logo and typography are layered separately in the web composition; never ask a model to redraw the Koffein logo.

## 9. Blender and GPU profile

Target hardware is the current RTX 3050 Laptop GPU with 6 GB VRAM. Begin with EEVEE Next preview, half resolution, 32 samples, one camera at a time and texture maps capped at 2K. Use Cycles final with denoising and 64 samples as a conservative starting point; increase only after measuring render time and VRAM. If GPU memory is insufficient, fall back to CPU rather than failing the entire product queue.

No fluid simulation for a static menu product. No excessive subdivision or unnecessary high-resolution textures. Model only what the camera can reveal.

## 10. GLB and web acceptance

1. Export GLB from the final approved `.blend`.
2. Run Khronos glTF-Validator; any error blocks publication.
3. Inspect/optimize with glTF Transform; retain a source GLB and an optimized GLB.
4. Check model size, texture memory, named meshes, material appearance, origin, scale and animation playback.
5. Load with the shared Three.js viewer and test mobile/desktop plus no-WebGL fallback.
6. Approve hero/lookbook and model together.

## 11. Repository integration policy

The upstream project registry is `catalog/3d-scenes/external-tool-integrations.v1.json`. Repositories are classified as connected in code, required next integration, optional manual developer tool, research-only, or reference-only.

Do not vendor or install every repository. Add a dependency only when a specific pipeline stage needs it and license, maintenance, platform, GPU and security implications are recorded. The current Blender JSON builder remains canonical; MCP bridges and node-based tools are optional, never required.

## 12. Current capability boundary

Implemented: Openverse/Wikimedia metadata search, local Ollama image-analysis client, scale estimator, product scene JSON architecture, Blender builder for `espresso_beverage`, and portable tests.

Not yet implemented: automatic browser review/approval, adapters for milk/cold/food archetypes, automatic Blender execution from GitHub, GLB optimization/validation wrapper, live Three.js product integration and automatic final publication. These are explicit next milestones, not assumed capabilities.
