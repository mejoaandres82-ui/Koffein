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
- A change to `tools/factory/dispatch.json` dispatches one named product. The workflow is enabled on `feat/3d-product-lab-2026-12-05` and `feat/neuro-motion-commerce-v13`.
- Manual workflow dispatch accepts one product ID.
- The workflow commits generated research manifests and scene drafts back to the same branch.

## Vision-analysis boundary

The existing reference analyzer uses local Ollama/Moondream. GitHub-hosted runners do not provide a persistent local Ollama runtime or a free unlimited vision API. Therefore the first cloud stage records analysis as pending rather than inventing image observations. A future adapter can use an explicitly configured, budget-limited vision endpoint or a self-hosted runner. No paid key is required for reference discovery and JSON draft generation.

## 3D rendering boundary

The repository's production Blender adapter currently supports only the `espresso_beverage` archetype. Other archetypes have scene profiles and specifications but not completed production adapters. V13 integrates this factory with a gated GLB-to-viewer handoff; no unsupported archetype is claimed to render or publish. The final-model workflow remains blocked until the product-specific packet, reference identity, measured geometry, independent QA and human approval pass.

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


## Espresso doble — pilot reference pass (6 December 2026)

The short-query run used `espresso cup` and `demitasse cup` and returned **31 metadata matches** across Openverse and Wikimedia Commons with no provider errors. The results include a mixture of CC0/public-domain, attribution, share-alike and no-derivatives licenses.

The 31 results are E2 inspiration only. They have not been visually reviewed, they are not photos of the Koffein serving, and no third-party image has been added to the product asset folder. The [V13 Reference Review gallery](tools/reference-research/review-references.html) lets a human inspect thumbnails and source/license metadata. The espresso research packet remains draft and the final-model gate remains blocked.


## Photo intake pause and Japanese small-cup design profile (7 December 2026)

Photo intake is temporarily disabled by `assets/product-intake/intake-policy.v1.json`. The asset indexer exits before scanning `incoming/`; historical files are left untouched and not indexed. The review page no longer exposes directions to submit photographs.

The Espresso doble concept uses `catalog/3d-scenes/profiles/japanese_small_handleless_cup.v1.json`: 70 mm maximum outer diameter, 56 mm height, 62.4 mm inner rim diameter, 46 mm base diameter, and an approximately 4 mm nominal wall. These are provisional design dimensions informed by public Japanese cup comparables, not physical measurements of Koffein's current service vessel.

The Blender builder now has a separate concept mode. On 7 December 2026, the workflow generated espresso_doble__CONCEPT.blend, espresso_doble__CONCEPT.glb, four QA views and five render/lookbook images. Khronos glTF Validator 2.0.0-dev.3.10 reported 0 errors and 0 warnings. The concept GLB is validated independently and is never synchronized into the public V13 model manifest. The exact Koffein serving vessel, finish and recipe remain unverified; the final gate still requires product identity review, independent QA and human approval.
