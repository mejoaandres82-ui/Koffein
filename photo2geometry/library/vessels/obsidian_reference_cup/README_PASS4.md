# OBSIDIAN Reference Cup — PASS 4

Pass 4 is a non-destructive refinement layer built on the approved Pass 3 radial section profile. It does **not** redesign the cup or alter the 33 approved control points. The Pass 3 branch remains an independent rollback point.

## Changes

- Increased tessellation: 768 radial segments × 18 Catmull–Rom profile subdivisions; the approved profile itself remains unchanged.
- Corrected coordinate conversion: authoring OBJ/STL remain Z-up and millimetres; glTF exports are right-handed, Y-up and metres.
- Seam-aware UV loop repair after Blender import, with a 35 mm UV reference radius for near-uniform texel density around the vessel.
- Deterministic 4K base color, tangent normal, roughness, neutral AO, metallic, ORM and 16-bit microheight maps.
- Non-metallic Principled ceramic shader, editable Blender scene, six Cycles diagnostic views and independent single/pair GLB exports.
- Automated checks for connected watertight geometry, normals, dimensions, UV values, texture dimensions/channels, Blender shader links, GLB axis/orientation, separate pair instances, OBJ/STL and SHA-256 manifest.

## Physical interpretation and limitations

The shader is a black glazed-ceramic dielectric look-development profile. Metallic is fixed at 0.0. IOR 1.52 is a literature-informed class prior within reported ranges for some silicate/borosilicate glaze systems; it is not a measurement of this physical cup. Roughness and coat values are artistic satin-glaze choices. Profilometer Ra is not interchangeable with Blender's dimensionless roughness or with peak-to-valley height. The microheight map is used as subtle shader relief, not literal mesh displacement.

All dimensions are inherited reference estimates inferred from a photograph, not physical metrology. No exact glaze formulation, physical sample, manufacturing drawing, food-contact certification or laboratory surface scan was supplied. Human review of all six Cycles renders remains an acceptance gate.

## Build

From this directory:

\`\`\`bash
python -m pip install -r requirements.txt
python build_reference_cup_pass4.py --output-dir . --texture-size 4096
blender --background --python-exit-code 17 --python build_blender_scene_pass4.py -- --input-dir . --output-dir build/studio_pass4 --samples 128 --resolution 1600
python -m unittest discover -s . -p "test_pass4_*.py" -v
python validate_pass4_outputs.py
\`\`\`

The dedicated GitHub Actions workflow downloads and checksum-verifies Blender 5.2.4, generates the geometry and 4K maps, builds the editable scene, exports both GLBs, renders the six views, runs tests and independent validation, and uploads the final deliverables as a time-limited Actions artifact. No generated geometry or render overwrites the Pass 3 source files.
