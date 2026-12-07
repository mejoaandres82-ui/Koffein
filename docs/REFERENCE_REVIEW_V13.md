# Koffein — Reference Review V13

## Purpose

A static review page for product-specific external reference metadata gathered by the GitHub-first factory. It shows thumbnails, provenance, creator, source link, provider and license string to help a human judge visual relevance.

It is **not** an approval system. It cannot change research status, accept a reference as Koffein product identity or add third-party images to the production catalogue.

## Open the review page

Serve the repository root over HTTP/HTTPS, then open:

`tools/reference-research/review-references.html`

Examples:
- GitHub Codespaces port-forwarded static server.
- A temporary local static server from the repository root.

The page loads the selected product's manifest from `assets/product-intake/research/<product_id>/reference-manifest.json`. It has no external JavaScript dependencies and does not download images to the repository; image previews load their existing provider URLs on demand.

## License filters

The labels are heuristic filters based on the provider's license string:
- CC0 / Public Domain
- Attribution / ShareAlike
- No derivatives
- Check license

They are not legal determinations. Always open the original source and verify the full license version, attribution instructions, commercial rights, and restrictions before reuse. Do not alter or redistribute ND media.

## Evidence policy

All results from Openverse/Wikimedia are classified **E2 visual inspiration**. They can inform camera composition, generic vessel archetypes or styling exploration. They do not establish:
- Koffein's real cup/glass or physical dimensions;
- current drink recipe, fill level or crema;
- ingredients, garnish or presentation;
- commercial rights to Koffein's own product photography.

The Espresso doble pilot returned 31 metadata matches after the short-query pass (`espresso cup`, `demitasse cup`). No visual analysis or human review has yet been recorded. The product identity packet remains draft and the production gate remains blocked.

## Related files

- Manifest: `assets/product-intake/research/espresso_doble/reference-manifest.json`
- Research dossier: `assets/product-intake/research/espresso_doble/research-report.md`
- Scene draft: `catalog/3d-scenes/espresso_doble.scene.json`
- Factory: `tools/factory/run-product-factory.mjs`
- Approval gate: `tools/research/validate-research-packet.mjs`
