# KOFFEIN — Technical Architecture

## Preferred architecture
Keep the lightweight HTML/CSS/JavaScript foundation unless a concrete need justifies a framework migration.

Layers:
1. Presentation: HTML, responsive CSS, accessible components and design tokens.
2. Interaction: JS modules for segments, filters, search, product details, selection and cart state.
3. Motion: GSAP/ScrollTrigger; Lenis as optional smooth-scroll enhancement.
4. 3D: Three.js for selected WebGL hero objects; CSS perspective/parallax for photo cards.
5. Commerce adapter: WooCommerce Store API for products, cart and checkout.
6. Catalogue: structured product metadata, approved descriptions, educational content and WooCommerce IDs.

## Runtime and setup
Recommended structure: `package.json`, `src/`, `public/assets/`, `catalog/`, `docs/`, `archive/`.

After a reviewed package configuration exists:
```bash
npm install
npm run dev
npm run build
npm run preview
```
Do not install dependencies in an unknown folder; confirm active directory and package.json first.

## GitHub development
GitHub is the source of truth. Codespaces can provide cloud VS Code/Node; Actions can automate checks/build/deploy; GitHub Pages can publish a static frontend but cannot run a private backend or protect WooCommerce secrets. Use HTTPS staging before production.

## Motion and 3D
- Keep a static fallback for every WebGL scene.
- Lazy-load 3D only when visible or requested.
- Avoid one WebGL renderer per product card.
- Respect `prefers-reduced-motion`.
- All functions must work without hover or WebGL.
- Use real GLB/GLTF models only when authorized multi-angle photos, dimensions or models are available.

## Security
- Never expose authenticated WooCommerce REST API keys in browser code.
- Administrative calls, if needed, run server-side with least-privilege credentials.
- Use Store API Nonce Token or Cart Token for cart/checkout writes.
- Never store payment data, passwords or API secrets in localStorage.
- Separate staging and production.

## Performance and accessibility
Optimize images to AVIF/WebP, specify dimensions, lazy-load below the fold, dynamically import 3D, release GPU resources and test on mid-range phones. Use semantic navigation, keyboard control, visible focus, Escape-close dialogs, meaningful alt text, strong contrast and reduced-motion fallbacks.
