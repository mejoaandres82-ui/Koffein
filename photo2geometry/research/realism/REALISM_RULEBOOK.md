# PHOTO2GEOMETRY — Realism Rulebook 0.1.0

## 1. Definition of realism

Realism is not synonymous with more polygons, 8K maps or surface noise. A result is realistic when geometry, optical material response, detail scale, illumination, camera and colour form a coherent system supported by reference evidence.

Evaluate separately:
1. **Geometric fidelity:** silhouette, dimensions, curvature, wall thickness and joints.
2. **Material fidelity:** reflectance, roughness, colour, glaze layer and microrelief.
3. **Lighting fidelity:** source distribution, source size, environment and reflections.
4. **Camera fidelity:** projection, focal length, exposure, white balance and depth of field.
5. **Image fidelity:** visual agreement under controlled conditions.

An attractive render does not prove dimensional or material fidelity.

## 2. Geometry rules

- Use real metric units from the start.
- Separate primary silhouette, secondary form and microdetail.
- Any variation that changes the silhouette must be actual geometry, not bump.
- Model the interior, wall thickness, rim, base/foot ring and handle attachments.
- Avoid mathematically perfect edges unless supported by the reference; bevels and deformations need a physical or documented art-direction rationale.
- Do not force perfect symmetry when the reference shows asymmetry, or introduce asymmetry without evidence.
- Handle attachments require continuous surface/volume integration. A simple intersection of two independent meshes is not an acceptable final joint.
- Do not use displacement to repair poor topology or reproduce global silhouette.

## 3. Glazed ceramic material rules

- Initial classification for common glazed ceramic: opaque, dielectric and non-metallic.
- Start with metallic = 0.0; do not fake ceramic gloss by increasing metallic.
- Keep the ceramic body and glaze response logically separate when the shader supports a coat layer.
- Roughness may vary spatially, but variations must be subtle and supported by glaze, handling or manufacturing evidence.
- Coat weight, coat roughness and coat IOR are calibration parameters, not universal constants.
- Do not add crazing, pinholes, dust, fingerprints, stains, chips or wear unless visible in the reference or requested as an explicit art variant.
- Studio reflections belong to the scene, not painted into albedo.
- Record base colour as an estimate conditioned by illumination, exposure and white balance.

### Reference candidate: Matter Library

The upstream recipe Porcelain_Glazed_Clean_Base_s01_v01 declares metalness 0.0, base IOR 1.5, coat weight 1.0, coat roughness 0.03 and coat IOR 1.52. Its recipe status is **draft** and its comment says it was drafted for a look-development set and has not been rigged. Treat it as a candidate starting point only. It is not a universal porcelain profile or a measurement of a Koffein product.

Source: https://github.com/Imrsv-tools/Matter-Library/blob/main/tools/converters/recipes/Porcelain_Glazed_Clean_Base_s01_v01.json

## 4. PBR texture rules

- Keep Base Color/Albedo, Roughness, Normal, Height/Displacement and Ambient Occlusion separate.
- Base Color is colour data (normally sRGB); Roughness, Metallic, Normal, Height and AO are data maps and must use a non-colour/linear interpretation.
- Confirm normal-map convention (OpenGL/Y+ or DirectX/Y-) before connection.
- Every texture records physical scale: metres per tile or known physical dimensions.
- Never use a high-frequency tile without checking its physical size against the object.
- Do not use generic Gaussian noise as a substitute for physical defects. Prefer causally meaningful patterns such as glaze pooling, abrasion, deposits, fingerprints or firing defects, and only when evidenced.
- Preserve source maps and generation parameters; do not keep only a flattened composite.
- Prefer measured/scanned sources for fidelity. Use procedural maps for reproducible, controlled variation.

## 5. Detail hierarchy

| Scale | Preferred representation | Examples | Rule |
|---|---|---|---|
| Macro | Mesh | profile, handle, base, rim, wall thickness | Changes silhouette or volume |
| Meso | Fine geometry / displacement | glaze pooling, soft deformation, irregular rim | Must correspond to actual relief |
| Micro | Normal / bump / roughness | fine grain, tiny scratches, micro-pores | Must not change silhouette |
| Optical | Shader | reflection, coat, roughness variation | Responds to illumination; not painted into albedo |

Use bump when detail only changes shading and is too small to affect silhouette. Use true displacement when visible relief must alter the surface and subdivision is sufficient. Combine them only when comparison renders show measurable improvement.

## 6. Lighting and render rules

- Keep evaluation lighting separate from artistic lighting.
- Use a high-dynamic-range environment and appropriately sized area lights to produce readable reflections on glaze.
- Add cards/softboxes only to control form, contrast and reflections; avoid arbitrary point-like specular highlights.
- Maintain a neutral, reproducible material test scene.
- Use Cycles for final reflection-sensitive evaluation when path tracing is required; tune samples and noise threshold to available hardware and image criteria.
- Record renderer, Blender version, samples, denoiser, resolution, exposure and view transform.
- AgX is a reasonable starting point for Blender colour management; it does not replace colour calibration.

## 7. Camera rules

- Record focal length or camera model when known; never infer physical dimensions from pixels alone.
- Avoid strong perspective when evaluating dimensions and silhouettes.
- Generate front, side, three-quarter, top/interior and macro views.
- Keep camera settings fixed across comparison iterations.
- Do not use depth of field, bloom, vignette or grading to hide geometric errors.

## 8. Visual validation

Each candidate should produce front, side, three-quarter, top/interior and macro views of the rim, handle joint and surface, plus a turntable or moving-light sequence for reflection inspection.

Measure independently:
- dimensional error against known measurements;
- IoU or Boundary F-score of silhouette when a reference mask exists;
- contour distance (e.g. Chamfer distance) after view alignment;
- mesh continuity, manifoldness and self-intersections;
- colour difference only under controlled light, exposure and white balance;
- roughness/coat response under a fixed light rig.

Do not label a model photorealistic without reproducible comparison, multiple views and material review under controlled lighting.

## 9. Provenance policy

Each map, shader and parameter records:
- source_type: scan, measured, procedural, library, inferred or manual;
- source URL, author/provider and licence;
- version or commit where available;
- physical texture scale;
- colour-space interpretation;
- transformations and generation parameters;
- calibration status and reviewer.

CC0 resources can support prototyping, but a generic porcelain texture must never be represented as the exact surface of a Koffein cup.
