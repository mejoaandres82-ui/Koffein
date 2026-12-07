# Product GLB assets

This directory stores only product-specific GLB files that have been approved for use by Koffein.

## Naming and mapping

- Use stable product IDs from the menu catalogue, for example espresso_doble.glb.
- Register the relative path in koffein-product-models.v13.json.
- The prototype resolves the GLB only when the matching product detail is opened.
- Leave src as null until the exact model and its commercial use are approved.

## Acceptance before activation

- The geometry must represent the real served vessel/product, not a generic substitute.
- Verify scale, silhouette, handle/rim/wall thickness, fill level and product-specific details against approved references.
- Verify physically plausible material, roughness, reflectance and lighting.
- Optimize geometry and textures; test on a mid-range mobile device.
- Confirm the file can be distributed on the public menu and that all texture/brand rights are cleared.
- Keep a static approved photograph as the fallback.
- Test OrbitControls with touch, keyboard context and prefers-reduced-motion.
- No GLB file currently exists in this directory. The viewer is intentionally dormant until an approved file is added.
