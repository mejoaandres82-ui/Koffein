# PHOTO2GEOMETRY — Automatic Utensil Factory 0.1.0

**The production system lives in this GitHub repository.** Source code, JSON specifications, tests, generated GLB products, editable Blender scenes, Cycles previews and manifests are versioned here. No local download is required to operate the production pathway.

## GitHub-native operation

The workflow `.github/workflows/photo2geometry-utensil-factory.yml` runs when the catalog, geometry engine, tests, render script or factory workflow changes, and can also be started manually from the GitHub Actions tab.

For each run GitHub:

1. Installs pinned geometry dependencies.
2. Runs factory compilation and tests.
3. Builds every SKU from the JSON catalog.
4. Downloads and verifies the pinned Blender runtime.
5. Creates an editable `.blend` and Cycles preview for each GLB.
6. Generates a checksum manifest.
7. Commits the generated library back into this branch.

Permanent generated outputs are stored under:

`photo2geometry/factory/library/generated/<product_id>/`

The generated library includes the GLB, editable Blender project and Cycles preview for each product, plus batch manifests and checksums. GitHub Actions artifacts are only a temporary secondary copy; the committed library is the persistent source of truth.

The workflow's path filters intentionally exclude `library/generated/**`, so committing generated products does not start an endless rebuild loop.

## Architecture

**One production pathway, multiple parametric families, many product specifications.** Product-specific information lives in JSON; reusable geometry, material, export, validation and rendering engines are shared.

- Product JSON catalog.
- Geometry-family dispatcher.
- Parametric vessel builder.
- Flatware blockout builder.
- Shared material preset registry.
- GLB export in metres and re-import validation.
- Blender batch scene and Cycles rendering.
- Persistent generated-product library in GitHub.

No per-SKU Python script is needed when a product fits an existing family. A new family requires one reusable builder, not a new end-to-end workflow.

## Implemented families

- **rotational_vessel:** cups, espresso cups, tumblers, cereal/serving bowls, plates, saucers and ramekins. Shared parametric lathe with inner wall and floor.
- **flatware:** spoon, fork and knife starter blockouts. These use named solid parts; spoon concavity, cutlery edge profiles, ergonomics and connected-shell refinement remain future product-quality work.

## Add products

Add another record to `catalog/utensils.v1.json` conforming to `schemas/product_spec.schema.json`. If it belongs to an existing family, the next GitHub build automatically creates its GLB, Blender scene, Cycles preview and permanent generated-library entry.

A new family such as pitcher, teapot, kettle or kitchen tool needs one reusable geometry builder; after that, variants are catalog data.

## Current quality boundary

Generated assets are prototypes until they pass product-specific proportions, ergonomics, topology, UV/material QA, independent GLB inspection and human visual review. The initial flatware is blockout geometry, not commercial-ready industrial design. Dimensions are proposals, not measured products.

The full OBSIDIAN ceramic microtexture/shader workflow is currently the high-quality reference implementation; its complete material stack still needs to be generalized into family-level material builders before every utensil reaches the same realism standard.
