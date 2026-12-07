# Obsidian ARC — low-profile graphite ceramic cup

Obsidian ARC is the current procedural 3D interpretation of the approved visual direction: a wide, low Japanese-inspired soft-cylinder/squircle body, deep graphite-black ceramic, restrained mineral flecks and a rounded squared-D handle.

This is an art-direction model, not a measured scan of a physical cup. Dimensional, ergonomic, material and food-contact claims remain unvalidated until compared with a real prototype/reference.

## Parametric design contract

All design controls live in \`mug_spec.v1.json\` and are consumed by \`build_mug.py\`.

| System | Applied controls |
|---|---|
| Primary form | 68 mm body height; 96 × 90 mm top; 86 × 80 mm base; superellipse exponent 2.8 |
| Ceramic shell | Hollow interior, continuous rim, nominal 4 mm walls and 8 mm base |
| Handle | Sampled cubic Bezier rounded-D loop, 12.5 mm swept tube and exact Boolean union |
| Finish | Opaque dielectric, metallic 0, near-black graphite base, restrained flecking, glaze coat |
| Microdetail | Approximately 80 µm procedural relief and very low-amplitude roughness variation |
| Web material | Smart UV unwrap; baked Base Color and tangent Normal textures packed into GLB |
| Studio | Dark cyclorama, four reflection cards, AgX/Cycles and six fixed inspection views |

These are controllable art-direction values, not measurements of an existing Koffein product or universal ceramic constants.

## Build with Blender

Requires Blender 5.2.4 LTS for the pinned GitHub Actions workflow.

\`\`\`bash
blender -b --python photo2geometry/models/dark_marble_mug/build_mug.py -- --output-dir build/obsidian_arc
\`\`\`

Expected outputs:
- \`obsidian_arc.blend\`: editable scene, source nodes, geometry, cameras, lights and packed maps.
- \`obsidian_arc.glb\`: product-only mesh with UV-baked Base Color and tangent Normal maps for web viewers.
- \`obsidian_arc_preview.png\`: hero render.
- \`views/*.png\`: front, side, top, handle macro and surface macro.
- \`textures/*.png\`: baked PBR maps.
- \`build_report.json\`: reproducibility and geometry/export checks.

## Realism constraints

- The surface is opaque, dielectric and non-metallic. Black ceramic gloss comes from the glaze response and studio reflections, not metallic.
- The previous high-contrast white marble webbing has been removed. Graphite flecks are intentionally low contrast.
- The procedural microrelief is physically scaled and subtle; it must not be exaggerated into dirt or rough noise.
- Studio light cards create reflections; highlights are not painted into base colour.
- The Blender source retains the editable procedural shader. GLB receives baked UV maps because procedural Blender nodes are not a dependable glTF material contract.
- A successful render or build does not equal human visual QA. Inspect each view before approval.

## Run status and quality boundary

The CI build fails on missing deliverables, failed Boolean union, non-manifold edges or failed texture baking. Human visual inspection remains pending until the render set is reviewed. Dimensions, capacity, grip comfort, manufacturing viability, glaze composition and food-contact safety are not certified by this model.
