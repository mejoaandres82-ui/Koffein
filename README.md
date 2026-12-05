# KOFFEIN — Casa Tostadora

**Cinematic Interactive Menu · V12 implementation foundation**

Koffein is a specialty coffee roastery and café in Centro, Santiago de Querétaro, Mexico. This repository contains the digital menu implementation, its source catalogue, design system, research and historic prototypes.

## Run the menu locally

Requirements: Node.js 18 or newer.

\`\`\`bash
npm install
npm run dev
\`\`\`

Open http://127.0.0.1:4173 in your browser. The project has no runtime dependencies; \`npm install\` is optional. Run the catalogue checks with:

\`\`\`bash
npm test
\`\`\`

## V12 experience

- Four primary sections: **Bebidas**, **Alimentos**, **Café en grano**, **Extras**.
- Secondary filters, search, product details, optional learning context, and a locally saved selection.
- 62 catalogue entries: 37 beverages, 14 foods, 6 coffee records and 5 extras.
- Dark espresso / ivory / copper visual system, official Koffein logo, generated concept photography and lightweight 2.5D card motion.
- Responsive layout and reduced-motion fallback.

## Data integrity and ordering

- Transcribed prices are provisional, not live WooCommerce prices.
- The two conflicting bagel and dessert price lists are kept visible as conflicts; no value is silently selected.
- Unreadable names, ingredients and bulk-coffee prices stay marked for confirmation.
- Three coffee-origin cards link to their product pages on the official store.
- The current “Mi selección” feature is local only and copies a consultation request for the café bar. It does **not** create an order.
- WooCommerce Store API, product/variation IDs, stock, cart nonce/token, checkout and payment must be configured and tested separately before accepting digital orders.
- Concept images require Koffein approval before publication.
- Real GLB/GLTF models and Figma source file are not included in this first frontend cut.

## Source provenance

The V12 plan references \`koffein_segmented_premium_menu_v11.html\` and \`koffein_menu_catalog_v11.json\`, but those exact files were not accessible in the working file set during implementation. The prior V10 prototype remains archived. This V12 app is newly implemented from the available V11/V12 architecture, the owner-provided menu transcription and available design references; it is not presented as a verbatim V11 import.

## Repository map

- \`index.html\`, \`src/\`, \`server.mjs\` — runnable menu frontend.
- \`tests/\` — catalogue integrity smoke test.
- \`docs/\` — product, design, validation and integration specifications.
- \`catalog/\` — structured menu and educational content source.
- \`archive/\` — historic prototypes and research references.
