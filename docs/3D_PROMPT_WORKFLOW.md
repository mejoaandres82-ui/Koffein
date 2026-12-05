# Koffein — Individual Prompt Workflow

Read docs/3D_PROMPTS_PER_PRODUCT_V1.md for the source rules and product brief index. Use catalog/product_3d_prompts_v1.json for complete self-contained prompts; each object contains full_prompt.

## Procedure
1. Upload original photos to assets/product-intake/incoming/.
2. Name files using product alias, sequence and view angle.
3. Run node tools/asset-intake/index-assets.mjs.
4. Confirm photos under the correct product_id.
5. Copy that product's complete full_prompt from the JSON and provide its source photos to the Blender/modeling agent.
6. Create a dedicated Blender scene and GLB for that product. Do not reuse generic geometry.
7. Compare hero/front/side/top renders to photos before approval.

## Deliverables
- assets/products/<product_id>/model/<product_id>.blend
- assets/products/<product_id>/exports/<product_id>.glb
- assets/products/<product_id>/renders/
- assets/products/<product_id>/qa/

An asset remains pending until the actual serving, contents and visual details have been reviewed. Older menu transcription items must be reconciled before publication.