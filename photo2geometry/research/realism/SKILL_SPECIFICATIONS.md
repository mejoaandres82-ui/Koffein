# PHOTO2GEOMETRY internal skill specifications

These are project capability contracts, not installed ChatGPT plugins or already-running autonomous agents. Each skill must consume and emit versioned JSON, preserve provenance and expose unresolved uncertainty.

## 1. Reference & Camera Analyst

**Purpose:** inspect source photographs before geometry or material fitting.

**Inputs:** image metadata, image pixels, optional reference scale, optional camera metadata.

**Outputs:** image quality, lens/perspective hypotheses, visible object bounds, occlusions, possible scale anchors, confidence and unknowns.

**Rules:** never infer physical scale from pixels without a valid anchor or calibration; keep detected, estimated and unknown values separate.

## 2. Geometry Fidelity Auditor

**Purpose:** compare the candidate mesh to reference evidence.

**Inputs:** silhouette masks, landmark sets, calibrated dimensions, mesh statistics and camera settings.

**Outputs:** dimensional residuals, silhouette IoU/boundary metrics, contour distance, wall-thickness checks, topology report and blocking defects.

**Rules:** a render score cannot override a critical dimension or topological failure; handle joints require explicit fusion/intersection validation.

## 3. PBR Material Author

**Purpose:** construct physically coherent material graphs and maps.

**Inputs:** material class, reference images, source asset metadata, material profile and renderer target.

**Outputs:** editable shader graph, separate maps, colour-space declarations, texture scale and provenance.

**Rules:** ceramics remain dielectric/non-metallic unless evidence says otherwise; avoid invented transmission, wear or defects; preserve control materials and compare candidates rather than overwriting them.

## 4. Surface Microdetail Designer

**Purpose:** add material-specific meso/micro detail.

**Inputs:** surface class, target render resolution, physical scale, reference evidence and LOD.

**Outputs:** procedural graph or texture maps with amplitude, frequency, physical tile scale and activation conditions.

**Rules:** detail must survive at target pixel size; no generic grunge; displacement, bump and geometry must be selected by physical scale and visible effect.

## 5. Product Lighting & Render TD

**Purpose:** create reproducible product-photography scenes.

**Inputs:** geometry, material candidate, camera profile, HDRI/lighting profile and quality target.

**Outputs:** Blender scene settings, camera and light rig, render manifest and reference views.

**Rules:** keep evaluation lighting fixed across material comparisons; never paint studio reflections into albedo; record Blender version, engine, samples, denoiser, exposure and view transform.

## 6. Realism QA & Iteration Controller

**Purpose:** inspect render evidence and propose controlled corrections.

**Inputs:** fixed reference views, previous iteration, render manifest, metric reports and approved target.

**Outputs:** defect classification, ranked parameter changes, before/after metrics and pass/block decision.

**Rules:** change only parameters connected to the diagnosed defect; separate geometry/material/lighting/camera failures; no self-approval by the vision model; human approval is required for product identity.
