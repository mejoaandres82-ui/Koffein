# KOFFEIN — Repository Status (2026-12-05)

## Repository
- GitHub: https://github.com/mejoaandres82-ui/Koffein
- Default branch: main
- Implementation branch: \`feat/v12-segmented-menu-foundation\`
- Public repository; changes are isolated on a feature branch and not merged to \`main\`.

## Implemented in V12 foundation
- Runnable native HTML/CSS/JavaScript frontend at repository root.
- Four primary menu segments and secondary filters.
- 62 menu records (37 beverages, 14 foods, 6 coffee records, 5 extras).
- Search, product detail modal, local selection with quantities, safe localStorage fallback, copy-to-bar request, responsive styling and reduced-motion fallback.
- Generated concept photo atlas and official Koffein logo URL.
- Basic Node smoke test for catalogue counts, unique IDs and preserved ambiguities.

## Source provenance
The V12 plan names \`koffein_segmented_premium_menu_v11.html\` and \`koffein_menu_catalog_v11.json\`; those exact files were not accessible in the working file set during this implementation. The V10 historical prototype remains archived. The V12 app is newly implemented from the available V11/V12 requirements, owner-provided transcription and design references.

## Not yet implemented / not verified
- WooCommerce Store API, product/variation ID mapping, stock synchronization, checkout and payment.
- No real order submission. “Mi selección” is local only and copies a consultation request.
- Figma editable design file not created.
- GLB/GLTF product models and Three.js hero scenes not created; first cut uses 2.5D.
- Product photography is conceptual and awaits Koffein approval.
- Production hosting, QR, analytics, CRM and payment configuration remain pending.
- End-to-end browser QA on HTTPS staging remains pending.

## Known data caveats
- Bagel prices differ between two transcribed menu images.
- Strudel, cheesecake and panqué prices differ between the two images.
- The third smoothie name, bulk prices, second bowl name, tea price attribution and “P. Spice” expansion remain unresolved.
- These items are explicitly marked; no conflict has been silently resolved.

## Commands
- \`npm run dev\` — local server on http://127.0.0.1:4173
- \`npm test\` — catalogue integrity test
