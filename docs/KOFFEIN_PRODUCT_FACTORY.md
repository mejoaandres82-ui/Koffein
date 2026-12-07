# Koffein Product Factory — GitHub-first

## Purpose

The factory runs from GitHub Actions. No local Blender, Node.js, Python or model downloads are required on the owner's computer.

## Current automated stage

For each product explicitly dispatched or changed in the canonical catalogue, the workflow:

1. Searches Openverse and Wikimedia Commons using their public APIs.
2. Stores reference metadata, creator, source URL, license and attribution.
3. Creates one product-specific scene JSON draft from the canonical catalogue.
4. Attaches external references as E2 visual inspiration only.
5. Keeps dimensions, recipe, vessel identity and hidden geometry unresolved unless independently verified.

The pipeline deliberately does not bulk-download images. A source URL is not a commercial-use permission; inspect the file's exact license and attribution before reuse.

## Triggering

- A push that changes `catalog/koffein_content_model_v7.json` processes only product records changed in that commit.
- Manual workflow dispatch accepts one product ID.
- The workflow commits generated research manifests and scene drafts back to the same branch.

## Vision-analysis boundary

The existing reference analyzer uses local Ollama/Moondream. GitHub-hosted runners do not provide a persistent local Ollama runtime or a free unlimited vision API. Therefore the first cloud stage records analysis as pending rather than inventing image observations. A future adapter can use an explicitly configured, budget-limited vision endpoint or a self-hosted runner. No paid key is required for reference discovery and JSON draft generation.

## 3D rendering boundary

The repository has a Blender builder, but its production adapter currently supports only the espresso archetype. Other archetypes are specifications, not completed builders. This workflow does not claim to render unsupported products or publish fabricated final models. The separate V13 branch contains a broad procedural concept-model generator; it must be reconciled with these evidence rules before being connected.

## Files

- `tools/factory/run-product-factory.mjs` — orchestration.
- `tools/factory/test-product-factory.mjs` — portable unit tests.
- `assets/product-intake/research/<product_id>/reference-manifest.json` — source provenance.
- `catalog/3d-scenes/<product_id>.scene.json` — product-specific draft.

## Free-tier safeguards

- No paid image-generation service.
- No bulk image download.
- No API key or secret is required for the initial discovery step.
- One catalogue change processes only changed products.
- API failures are recorded; they do not become fabricated evidence.


## Query strategy (V13)

The factory now uses two focused English-language query variants per product family rather than one generic menu phrase. Queries run sequentially against Openverse and Wikimedia Commons, with provenance and provider errors retained per query. For the Espresso doble pilot the queries target demitasse/espresso serving vessels and ceramic espresso cups.

A zero-result manifest is valid evidence that the selected providers did not return matching metadata for those queries; it is not a reason to substitute unlicensed imagery or fabricate a product model. External references remain E2 geometry inspiration only.
