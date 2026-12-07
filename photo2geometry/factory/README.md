# PHOTO2GEOMETRY — Automatic Utensil Factory 0.1.0

**One production pathway, multiple parametric families, many product specifications.** Product-specific information lives in JSON; reusable geometry, material, export, validation and rendering engines are shared.

## Automatic pathway

1. Add or edit a SKU record in the product catalog.
2. The dispatcher selects its geometry family.
3. The family builder generates meshes from parametric dimensions.
4. A reusable PBR material preset is assigned.
5. GLB is exported in metres and reloaded for validation.
6. A batch manifest is produced.
7. Blender imports every GLB, creates an editable .blend scene and a Cycles studio preview.
8. GitHub Actions uploads the entire batch.

No per-SKU Python script is needed when a product fits an existing family. A new family requires one reusable builder, not a new end-to-end pipeline.

## Implemented families

- **rotational_vessel:** cups, espresso cups, tumblers, cereal/serving bowls, plates, saucers and ramekins. Shared parametric lathe with inner wall and floor.
- **flatware:** spoon, fork and knife starter blockouts. These use named solid parts; spoon concavity, cutlery edge profiles, ergonomics and connected-shell refinement remain future product-quality work.

## Run locally

\`\`\`bash
python -m pip install -r requirements.txt
python build.py --catalog catalog/utensils.v1.json --output build/products
PYTHONPATH=src python -m unittest discover -s tests -v
\`\`\`

## Add a product without code

Add one JSON record conforming to schemas/product_spec.schema.json. If it belongs to a supported family, the batch engine generates it automatically. A new family such as pitcher, teapot, kettle or kitchen tool needs one reusable builder.

## Quality boundary

Generated assets are prototypes until they pass product-specific proportions, ergonomics, topology, UV/material QA, independent GLB inspection and human visual review. The initial flatware is blockout geometry, not commercial-ready industrial design. Dimensions are proposals, not measured products.
