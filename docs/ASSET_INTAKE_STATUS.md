# Product Image Intake — Status

- Repository: `mejoaandres82-ui/Koffein`
- Working branch: `feat/3d-product-lab-2026-12-05`
- Manual upload folder: `assets/product-intake/incoming/`
- Reference scene folder: `assets/product-intake/reference-scenes/`
- Naming guide: `assets/product-intake/README.md`
- Indexer: `tools/asset-intake/index-assets.mjs`
- Generated image index: `catalog/product-image-index.json`

## Upload and index workflow

1. Upload images into `assets/product-intake/incoming/`.
2. Name each image using `<alias>__<sequence>-<view>.<extension>`.
3. Run `node tools/asset-intake/index-assets.mjs`.
4. Review `catalog/product-image-index.json`; resolve items under `unmatched_images`.
5. Review images visually and move approved source images to the approved asset flow only after validation.
6. Create one dedicated Blender source file and GLB for each product.

No drink-specific GLB or Blender file is claimed to exist at this stage. Those are generated after the owner's source images and final confirmed product descriptions are supplied.
