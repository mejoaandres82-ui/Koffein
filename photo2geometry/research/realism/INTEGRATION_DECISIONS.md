# Integration decisions — Realism Pack 0.1.0

## Repository placement

The realism pack is integrated under photo2geometry/research/realism/ with shared profiles and contracts under photo2geometry/profiles/ and photo2geometry/schemas/.

## Do not silently replace the existing mug material

The existing archetype currently has an art-direction PBR baseline in:
- photo2geometry/library/vessels/mug_with_handle/pbr_shader_recipe.json
- photo2geometry/library/vessels/mug_with_handle/physical_materials_recipe.json
- photo2geometry/library/vessels/mug_with_handle/microgeometry_recipe.json
- photo2geometry/library/vessels/mug_with_handle/optics_recipe.json
- photo2geometry/library/vessels/mug_with_handle/render_recipe.json

Its current glazed material is an art-direction baseline: roughness 0.22, IOR 1.5, coat weight 0.12 and coat roughness 0.18. It is not an approved physical measurement, but it is the existing control and must remain intact.

The new candidate profile records Matter Library's glazed-porcelain starting values: body roughness reference 0.4, base IOR 1.5, coat weight 1.0, coat roughness 0.03 and coat IOR 1.52. The Matter Library recipe itself is marked draft upstream. It must be tested, not adopted as truth.

## Required comparison experiment

Create two materials on the same geometry:
- **Control:** current glazed_porcelain_neutral from the existing mug recipe.
- **Candidate:** ceramic_glazed_porcelain_reference_001 from the new profile.

Hold fixed:
- mesh and UV layout;
- camera transforms, focal length and sensor;
- light sources, HDRI and power;
- exposure and AgX settings;
- render engine, samples, denoiser and output resolution.

Inspect front, three-quarter, top/interior, rim macro and handle-joint macro views. Compare reflection width, highlight shape, roughness response, colour and visible microdetail. Keep all outputs and settings in a report.

## Promotion gate

The candidate may replace the existing baseline only when:
1. Blender execution is recorded with an exact version.
2. Both variants have been rendered under the same fixed rig.
3. Geometry and material QA are reported separately.
4. The physical reference or art-direction target is explicitly identified.
5. A human review approves the chosen finish.
6. Provenance, licence and texture-scale fields are complete.

Until then, status = reference_starting_point_not_calibrated remains mandatory.

## MCP decision

MCP integration is an execution/automation layer. It may create nodes, set parameters, render views and return scene information, but it is not itself a realism algorithm. PHOTO2GEOMETRY will keep its own JSON contracts and quality gates so the system is not locked to one MCP server.

The two Blender MCP repositories remain candidates. No server or Blender add-on has been installed or connected in this commit.

## Implemented controlled material lab

The first material lab implementation is in photo2geometry/materials/.

- ceramic_finish_variants.v0.1.0.json defines the existing control plus glossy, satin and matte experiments.
- material_profiles.py validates scalar ranges and colour conversion without bpy.
- blender_pbr.py builds editable Principled BSDF node graphs in Blender.
- material_lab.py constructs the mug once, fingerprints the geometry and camera/light rig, swaps materials and renders selected views.
- .github/workflows/photo2geometry-material-lab.yml pins the Blender 5.2.4 Linux build, verifies its published SHA-256 list, runs pure-Python tests, and renders an initial hero view on push or on manual dispatch.

The workflow output must be inspected before any finish is promoted. The lab report deliberately leaves render_inspected=false and visual_qa_passed=false.
