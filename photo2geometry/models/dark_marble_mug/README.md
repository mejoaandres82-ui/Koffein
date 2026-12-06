# Obsidian — Dark Marble Mug

Procedural Blender construction for a contemporary black-marble ceramic mug.

## Build

Requires Blender 4.2+ (Blender 5.x recommended).

```bash
blender -b --python photo2geometry/models/dark_marble_mug/build_mug.py -- --output-dir build/dark_marble_mug
```

Outputs:
- `dark_marble_mug.blend` — editable native scene
- `dark_marble_mug.glb` — product geometry and material when the glTF exporter is available
- `dark_marble_mug_preview.png` — studio render

## Construction

- 92 mm height; 86 mm upper diameter; 64 mm base diameter.
- Hollow revolved vessel with explicit inner/outer surfaces, nominal 4 mm wall, closed underside and inner floor.
- Rolled lip and 6 mm nominal base thickness.
- Swept handle with 13 mm round section; Boolean union into the vessel where supported.
- Obsidian ceramic glaze: charcoal base, restrained grey mineral veins, dielectric response, clear coat and subtle micro-bump.
- Graphite studio, softbox strips and neutral/warm rim lighting.

## Realism boundary

This is a first procedural design pass, not a measured replica. The marble pattern is a procedural look-development shader, not a physically sampled stone texture or calibrated ceramic glaze. Review the generated preview before approving the visual result. For manufacturing, validate wall thickness, handle clearance, center of mass, rim comfort, shrinkage and food-contact glaze separately.

The machine-readable design contract is `mug_spec.v1.json`.
