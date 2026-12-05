# Koffein 3D Asset Pipeline

## Architecture

Use Blender procedural geometry for automatic, GPU-free catalog-wide model generation; use TripoSR as an optional single-image reconstruction upgrade; use Google's model-viewer web component for customer-side GLB interaction.

- Blender is the modeller: it creates geometry, materials, lighting, and renders.
- TripoSR is optional AI reconstruction: it infers a mesh from an approved product photograph and requires a compatible Python/PyTorch environment and GPU for practical batch work.
- model-viewer is the browser viewer: it loads GLB, camera controls, auto-rotation, and touch interaction. It does not create models.

## Default pipeline

src/menu-data.js → export-catalog.mjs → Blender Python → per-product GLB + JPEG poster → public/models/manifest.json → menu cards and product detail viewer.

One catalog ID always gets its own model and poster. The frontend no longer chooses product imagery by a shared atlas index.

## Approval

All automatically generated procedural models are labelled procedural-concept and pending-koffein-review. Do not describe them as exact product photographs. Confirm real ingredients, glassware, portions, serving styles, and availability before publishing.


## Server path convention

The current Node static server serves from the repository root. Generated files therefore live in `models/` and `assets/products/`, matching the browser URLs `/models/...` and `/assets/products/...`. Do not move them under a `public/` directory unless the server root is changed too.
