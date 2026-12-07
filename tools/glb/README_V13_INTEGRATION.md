# Koffein Product Factory — branch V13

The GitHub-first product factory is now enabled on both:
- `feat/3d-product-lab-2026-12-05`
- `feat/neuro-motion-commerce-v13`

It discovers openly licensed visual references and produces provenance-aware research/scene drafts. External references are E2 visual inspiration only. The current cloud workflow does not have a configured free vision-analysis runtime and does not generate final meshes or product photography.

## How to run

GitHub Actions → **KOFFEIN | FACTORIA 3D — PRODUCT DISCOVERY** → Run workflow → select a product ID from `catalog/koffein_content_model_v7.json`.

The workflow intentionally dispatches one product at a time. It does not issue an uncontrolled batch over the 62-item catalogue.

## From approved dossier to V13 viewer

The separate **KOFFEIN | APPROVED 3D PRODUCTION** workflow accepts a product ID and an explicit `build_assets` option. It requires:
1. approved research report;
2. human-reviewed and approved identity photographs;
3. approved measured geometry and material;
4. production instructions with a supported Blender adapter;
5. independent QA with no critical/high findings;
6. explicit human approval and a SHA-256-bound handoff.

When a real build is requested, Blender creates and exports the GLB, the Khronos validator checks it, and `tools/glb/sync-approved-to-v13-viewer.mjs` re-checks the approval/handoff and validates the final GLB before adding the path to `assets/models/koffein-product-models.v13.json`.

If any gate fails, no viewer entry is added. The current Espresso doble packet is pending and blocked; no exact model is published for it.

## Model visibility

The browser viewer loads one approved GLB only when its product detail opens. The original catalogue, in-café shortlist and product prices are unchanged. No generic model is labelled as a real Koffein serving.
