# PHOTO2GEOMETRY — Realism Research

**Pack:** 0.1.0  
**Integrated:** 2026-12-06  
**Status:** research baseline; not calibrated against a physical Koffein object.

This directory adds a realism research and governance layer to the existing PHOTO2GEOMETRY library. It does not replace existing vessel recipes. The current mug_with_handle PBR recipe remains the control until controlled Blender renders compare it against the Matter Library ceramic candidate.

## Contents

- REALISM_RULEBOOK.md — geometry, physical materials, texture scale, microdetail, lighting, camera, rendering and QA rules.
- INTEGRATION_DECISIONS.md — how external resources fit the repository without silently changing existing recipes.
- RESOURCE_REGISTRY.json — evaluated repositories, resources, roles, licences and adoption status.
- SKILL_SPECIFICATIONS.md — internal PHOTO2GEOMETRY capability contracts.
- ../../profiles/ceramic_glazed_material_profile.v0.1.0.json — Matter Library-derived candidate; not a Koffein measurement.
- ../../profiles/product_studio_render_profile.v0.1.0.json — reproducible neutral look-development setup.
- ../../schemas/material_spec.schema.json — initial JSON contract.

## Relationship to current recipes

The existing photo2geometry/library/vessels/mug_with_handle recipes remain authoritative for the current archetype implementation. New realism values are tracked as candidates and must pass side-by-side render comparison before becoming the archetype default.

The Matter Library porcelain recipe is currently marked **draft** upstream. Its values are useful for a material experiment, not proof that the exact finish of a Koffein cup has been identified.

## Acceptance workflow

1. Record the source, licence, version and provenance of every external material or texture.
2. Preserve the existing mug material as the control.
3. Create a separate candidate material from the ceramic profile.
4. Render both materials on identical geometry, UVs, camera, exposure and lighting.
5. Compare highlights, reflection width, base colour, roughness response and microdetail.
6. Promote a candidate only after technical QA and human review.
7. Keep source maps and editable node graphs; do not commit third-party binaries unless their licence and repository size are appropriate.

## Important limitations

- The pack does not include third-party texture binaries, HDRIs, model weights or external assets.
- A material recipe is not a scanned texture of the Koffein cup.
- PBR values cannot be certified from an uncalibrated photograph.
- Blender execution, render inspection and product-specific calibration remain pending until performed and recorded.

## Controlled material experiments

The first Blender material implementation lives in [photo2geometry/materials](../../materials/README.md). It builds the existing mug geometry once and compares the current recipe against glossy, satin and matte Principled BSDF variants. Its [headless Blender 5.2.4 workflow](../../../.github/workflows/photo2geometry-material-lab.yml) produces images and a report for human review.

## External production tools

See the [PHOTO2GEOMETRY external integration hub](../../integrations/README.md). It connects MaterialCreator for procedural texture generation, Open Painter for layered material authoring, UV Toolkit for unwrap/packing, Auto Bake for texture atlases, and COLMAP for multi-view reconstruction. Pinned releases, commits and licences are tracked in the tool registry.
