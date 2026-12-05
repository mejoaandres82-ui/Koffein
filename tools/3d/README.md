# Koffein 3D Product Foundry

This repository has an automated, catalog-driven 3D asset pipeline.

## What it does

1. Reads all menu entries from src/menu-data.js.
2. Uses Blender Python to build a separate procedural 3D object for every product.
3. Exports one GLB per product to public/models.
4. Renders one unique dark-studio JPEG poster from that same model to public/assets/products.
5. Writes public/models/manifest.json to map each product ID to its own GLB and poster.
6. The web app uses the unique poster on each card and loads the actual GLB in the product detail view.

The generator does not use a shared image atlas.

## Automatic GitHub generation

The workflow .github/workflows/build-3d-product-assets.yml runs when menu or generator source files change. It can also be started manually:

1. Open the repository Actions tab.
2. Select Build Koffein 3D product assets.
3. Press Run workflow.
4. The workflow creates or updates the GLB models, product renders, and manifest in the same branch.

The standard GitHub-hosted Linux runner and Blender are enough for procedural geometry and rendering. CUDA is not required for this default generator.

## Run locally (optional)

Install Blender 4.x and Node.js. From the repository root, run:

    node tools/3d/export-catalog.mjs /tmp/koffein-products.json
    blender --background --factory-startup --python tools/3d/build-models.py -- --catalog /tmp/koffein-products.json --models public/models --posters public/assets/products
    node tools/3d/verify-assets.mjs

## Visual and commercial boundary

Procedural models are premium visual concepts, not verified replicas of Koffein's physical drinks or food. They are generated from catalog names and categories. Ingredients, glassware, portions, serving style, prices, and availability must be approved by Koffein before public ordering.

## Optional AI image-to-3D upgrade

For an approved product photograph, reconstruct-photo.py can call the official VAST-AI-Research/TripoSR project.

- TripoSR code and weights are MIT according to its official README.
- It reconstructs a plausible 3D shape from one photo; unseen surfaces are inferred.
- The upstream README reports about 6 GB VRAM for a single image.
- Standard GitHub Actions runners and standard Codespaces are not assumed to have an NVIDIA GPU.
- The workflow does not fetch large AI weights or start GPU inference automatically.

On Windows, optional TripoSR source setup is:

    powershell -ExecutionPolicy Bypass -File tools/3d/install-triposr.ps1

Then install a PyTorch/CUDA combination compatible with the installed GPU and follow TripoSR's upstream installation instructions.

## Web viewer

The frontend uses Google's @google/model-viewer web component. Product cards use pre-rendered posters so the page does not download all 62 GLBs at once. The detail view loads the corresponding model with rotate, zoom, and touch controls.

## Asset paths

- public/models/{id}.glb — interactive 3D model
- public/assets/products/{id}.jpg — unique rendered poster
- public/models/manifest.json — product-to-model mapping

Generated assets should not be edited manually.
