# Obsidian ARC — Architectural Dark Marble Mug

Second design pass for PHOTO2GEOMETRY. This replaces the conventional rotational mug silhouette with an architectural soft-square vessel and a geometric D-shaped handle.

## Design language

- Contemporary sculptural tableware; compact, deliberate proportions.
- Soft-square (superellipse) body rather than a standard cylinder.
- Near-vertical walls with a restrained outward flare.
- Fine eased rim and clean foot transition.
- Geometric D-loop handle with flatter top/bottom runs and softened edges.
- Black obsidian ceramic glaze with restrained grey mineral filaments.

## Build

Requires Blender 4.2+ (Blender 5.x recommended).

```bash
blender -b --python photo2geometry/models/dark_marble_mug/build_mug.py -- --output-dir build/dark_marble_mug
```

Outputs: editable `.blend`, export `.glb`, and studio preview `.png`.

## Dimensions

- Height: 94 mm
- Top width/depth: approximately 78.8 × 74.1 mm
- Base width/depth: approximately 66.8 × 62.8 mm
- Nominal wall thickness: 4 mm
- Handle tube diameter: 13.6 mm

## Realism and validation boundary

This is a procedural design model, not a measured physical scan. The material is a procedural look-development shader, not a calibrated production glaze. Inspect the new render before visual approval. Confirm Boolean handle union, wall thickness, mesh normals, rim comfort, handle ergonomics, center of mass and food-contact glaze before manufacturing.
