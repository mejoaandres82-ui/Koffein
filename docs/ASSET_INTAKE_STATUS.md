# Product Image Intake — Status (7 December 2026)

<badge>PAUSED BY PROJECT POLICY</badge>

The photo-intake pipeline is intentionally inactive. The machine-readable policy is `assets/product-intake/intake-policy.v1.json`.

- `enabled`: `false`
- `accepts_uploads`: `false`
- `scans_incoming`: `false`
- Existing files: leave untouched; do not process, move, delete or index them.
- New files: do not accept or add incoming photographs.
- Review UI: `tools/asset-intake/review.html` displays the paused state and contains no file input.
- Indexer: exits before traversing incoming files while the policy is disabled.

## Deferred pipeline references

The following paths and tools are retained for historical continuity only. They are not an instruction to upload, scan or run the indexer while the policy remains disabled:

- Former intake location: `assets/product-intake/incoming/`
- Reference scene folder: `assets/product-intake/reference-scenes/`
- Naming guide: `assets/product-intake/README.md`
- Indexer: `tools/asset-intake/index-assets.mjs`
- Historical image-index target: `catalog/product-image-index.json`

Reactivation requires an explicit change to the machine-readable policy and review workflow. Do not infer permission from the existence of these folders or tools.

## Active work while intake is paused

Continue with the JSON-driven scene factory, parametric geometry, Blender procedural modeling, PBR materials, controlled lighting, QA renders, GLB container validation, Khronos validation and human approval gates. The Japanese small-cup profile is a provisional design reference, not a measured Koffein vessel.
