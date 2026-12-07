# Product GLB assets

This directory stores only product-specific GLB files that have been approved for use by Koffein.

## Naming and mapping

- Use stable product IDs from the menu catalogue, for example espresso_doble.glb.
- Export to `assets/products/<product_id>/exports/<product_id>.glb`.
- Do not edit `koffein-product-models.v13.json` manually. Run the GitHub Actions workflow **KOFFEIN | APPROVED 3D PRODUCTION** with `build_assets=true`; its final step verifies the hash-bound human-approved dossier, checks the GLB with Khronos Validator and registers the relative path in the V13 manifest.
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
- No approved GLB is currently registered in the V13 viewer manifest. The viewer is intentionally dormant until a product passes the evidence, human approval, Blender build and Khronos validation gates.
