KOFFEIN — Replica-first 3D asset research and realism stack

## Correct production order

1. Find an already-published, licensed model for the same product form or closest defensible structure.
2. Pin its source commit/page/license; download the original and record exact size and SHA-256.
3. Validate the original source. Preserve it byte-for-byte in the source area.
4. Duplicate it into a separate refinement collection. Keep original geometry, UVs, materials, texture links and silhouette.
5. Add realism layers appropriate to the asset type: PBR-preserving roughness/normal detail, macro/micro relief, separate secondary geometry, physical contact and studio presentation.
6. Compare the refinement copy with Koffein-approved photographs and measured dimensions. An analog is never the exact product.
7. Export and test a derivative only after visual approval, Khronos validation, tangents and actual web-viewer QA.

## Current published sources

- Mint: pinned CC0 catalog at commit 30616e2cdbb52e363b8ed278ad15a488a6dfccf0. Selected bases now include cheesecake, brownie, avocado, ice, bagel, croissant, muffin, sandwich, pie/tart, bread, cookie and container references. The selected catalog does not contain an exact espresso/cappuccino/latte/matcha/chai prepared Koffein serving.
- Poly Haven: official CC0 scanned-model library. GitHub Actions downloads .blend models and their texture dependencies. Selected scans: croissant, carrot cake and lemon. The first two are structural/surface references; lemon is an ingredient reference. Preserve the original and provide the library's requested visible attribution.

## Realism stack

Canonical rules are in catalog/realism-layer-stack.v1.json; source/product mappings are in catalog/replica-source-map.v1.json. The order is source immutability, replica copy, PBR preservation, macro surface, micro surface, secondary geometry, physical components, contact/edge refinement, lighting, export QA.

The Blender implementation is tools/blender/replica_realism_stack.py. Its smoke test uses a synthetic control object only to prove that the source mesh/material remain untouched. It does not claim the test cube is a Koffein product.

## Known gaps

Prepared espresso and milk drinks do not have exact published meshes in the pinned Mint food catalog. These will use a mapped Koffein vessel plus independent beverage components, based on approved product references and confirmed service details. Retail coffee pouches require official Koffein artwork and measured packaging. No analog is automatically approved for the storefront.
