# KOFFEIN · Research-to-Production Orchestrator

Coordinate one product dossier at a time. Research, decisions and execution are separate stages.

## Inputs
- Product ID: `{{PRODUCT_ID}}`
- Catalogue: `catalog/koffein_content_model_v7.json`
- Dossier: `assets/product-intake/research/{{PRODUCT_ID}}/`
- Stage prompts: files 01–05 in this directory.

## Rules
1. Work on one product ID only. Never reuse another product's geometry.
2. Read repository files and preserve existing work. Never overwrite a report without a deliberate revision.
3. Run in order: research → visual analysis → geometry specification → independent audit → production handoff.
4. Output complete UTF-8 Markdown/JSON files at exact paths. JSON has no comments, fences or trailing commas.
5. Never claim a search, image inspection, measurement, Blender build, render, GLB or test occurred unless it actually did.
6. Separate catalogue transcription, owner-confirmed facts, primary sources, external visual references, inference and estimates.
7. External images are analogues, not proof of Koffein's actual product. Unknown dimensions remain null.
8. “2 oz” in a menu description is not a vessel dimension or fill-height measurement.
9. Store sources, findings, concise decisions and evidence-based justifications. Do not request or store private chain-of-thought.
10. Structural validity does not imply production approval. Never bypass a blocker.

## Handoff
Return complete file contents, target paths, validation results, blockers and next stage. Do not claim a GitHub write unless files were committed.
