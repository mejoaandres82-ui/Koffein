# Repository research register — Koffein V13

**Audit date:** 2026-12-07  
**Scope:** commercial menu, motion, browser 3D, Blender production, GLB QA, browser testing and cart architecture.  
**Selection rule:** integrate only capabilities that solve a current gap and fit the existing vanilla HTML/CSS/JS + Blender architecture. Upstream repositories are references unless a dependency is explicitly recorded in `package.json`; no upstream source tree was copied into Koffein.

## Scoring model

Scores are internal comparative judgments, not independent security certifications. Each candidate is scored 0–100 using the project weights: technical capability 20, compatibility 20, maintenance 15, code quality 15, performance 10, security posture 10, license/provenance 10. A high score does not waive version, license or security review.

| Candidate | Domain / role | License (upstream metadata) | Latest activity observed | Score | Decision |
|---|---|---|---|---:|---|
| [Three.js](https://github.com/mrdoob/three.js) | WebGL, GLTFLoader, OrbitControls, shared viewer | MIT | pushed 2026-12-06 | 97 | **Accept / already integrated** |
| [Khronos glTF-Validator](https://github.com/KhronosGroup/glTF-Validator) | Structural glTF/GLB validation | Apache-2.0 | pushed 2026-11-24; observed package tag `2.0.0-dev.3.10` is prerelease | 97 | **Accept / CI gate** |
| [glTF Transform](https://github.com/donmccurdy/glTF-Transform) | GLB inspection/optimization and compression | MIT | pushed 2026-11-30 | 96 | **Accept / toolchain installed; production optimization not yet proven** |
| [GSAP](https://github.com/greensock/GSAP) | Timeline and ScrollTrigger motion | GreenSock Standard License; no-charge commercial use described by upstream; not an OSI/MIT license | pushed 2026-11-04 | 94 | **Accept / already integrated via pinned CDN** |
| [Lenis](https://github.com/darkroomengineering/lenis) | Optional smooth scrolling | MIT | pushed 2026-12-03 | 94 | **Accept / already integrated via pinned CDN** |
| [Blender](https://github.com/blender/blender) | Procedural modeling, materials, lighting, render and GLB export | GPL-2.0-or-later for Blender source; the Blender project states generated artwork/output can be used commercially | pushed 2026-12-07 | 94 | **Accept / CI build tool** |
| [Playwright](https://github.com/microsoft/playwright) | Chromium/Firefox/WebKit browser automation | Apache-2.0 | pushed 2026-12-06 | 94 | **Investigate / not installed** |
| [Codrops ScrollBasedLayoutAnimations](https://github.com/Codrops/ScrollBasedLayoutAnimations) | Editorial scroll-layout reference | MIT | pushed 2026-10-31 | 84 | **Reference only / no code copied** |

## Implementation findings and adaptation

### Three.js
- V13 uses an on-demand ES module viewer and loads Three.js, GLTFLoader and OrbitControls only after an approved model is requested.
- CDN import pins observed in V13: Three.js `0.187.0`.
- Retain one shared renderer/viewer; product-specific GLBs remain separate assets. The manifest approval gate remains the publication boundary.
- Do not add React Three Fiber: the product is still vanilla JavaScript and no React migration has been justified.

### GSAP and Lenis
- V13 currently references GSAP `3.15.1` and Lenis `1.3.30` through version-pinned CDN URLs.
- Retain their current scope; do not add Motion One or another overlapping animation runtime.
- GSAP's terms are not interchangeable with MIT. Recheck GreenSock's current license and distribution conditions before packaging, self-hosting, or changing the delivery model.
- Lenis remains progressive enhancement; native scrolling and reduced-motion paths must remain usable.

### Blender, glTF Transform and Khronos
- Blender's JSON-driven builder is retained as the deterministic scene source. Only the `espresso_beverage` adapter is implemented for final builds; the Japanese cup scene is an explicitly provisional concept.
- Khronos glTF-Validator is invoked by the concept/asset workflows. The current espresso concept's previously stored validation report records zero errors and zero warnings; this does not certify product identity, visual fidelity, self-intersection or customer approval.
- glTF Transform is present as a CLI dependency and the workflow smoke-tests command availability. Optimization has not yet been demonstrated on an approved public product asset; keep source and optimized files separate.
- BlenderProc (GPL-3.0, heavier procedural dataset dependency) is deferred: current need is addressed by the existing bpy builder and multi-view render rig.
- Sverchok and MCP-for-Blender are not adopted: they introduce additional runtime/execution surface without a required production capability.

### Browser testing
- Playwright is the preferred next candidate for real viewport, keyboard, responsive and accessibility regression tests. It is not currently installed or configured; current successful workflows are syntax/schema/unit/read-only API checks, not full browser E2E.
- Browser E2E must target an approved HTTPS staging origin. Do not run order or payment submissions against the live store.

### Commercial/cart architecture
- WooCommerce Store API is publicly accessible for customer-facing product/cart/checkout routes. The V13 product catalogue connector stays read-only; a separate Cart-Token client now implements cart routes but is not yet wired to the UI or validated against the shop's CORS/browser origin.
- Official docs describe an anonymous Cart-Token flow for headless carts. It still requires browser-origin/CORS verification and a site-specific checkout/payment-method check before enabling mutations or a checkout UI.
- No cart write, checkout POST, payment or real order was performed during this audit.

## Explicit exclusions

| Candidate / pattern | Decision | Reason |
|---|---|---|
| React Three Fiber / React UI kits | Do not integrate now | Would force a framework shift solely to reuse components; no measurable current benefit over the existing vanilla modules. |
| React Bits | Exclude from direct commercial reuse pending legal review | Upstream notes MIT + Commons Clause, not plain MIT. |
| BlenderProc | Defer | GPL-3.0, substantial dependency/runtime overhead not needed for first deterministic product pipeline. |
| Extra motion libraries | Exclude | Duplicates GSAP/Lenis/native CSS capabilities and increases payload/maintenance. |
| Scraping/search-page image downloads | Exclude | Existing metadata-only Openverse/Wikimedia path preserves provenance and avoids treating reference imagery as Koffein product identity. |

## Reproducibility and supply-chain gaps

- The root `package.json` currently declares ranges (`^4.2.0`, `^2.0.0-dev.3.10`) rather than exact versions, and no root lockfile was present in the inspected branch. Workflows use `npm install`, not `npm ci`. This means the Node toolchain is not yet lockfile-reproducible.
- The Blender workflow installs the runner's apt package rather than a pinned Blender build/container digest. Record the version in each run; pin an image/version before production release.
- GitHub Actions use major-version tags such as `actions/checkout@v4`, `setup-node@v4`, `upload-artifact@v4`. For hardened release workflows, pin actions to reviewed full commit SHAs.
- GSAP is CDN-pinned but its license is non-OSI; Three.js and Lenis are MIT. Keep a generated dependency/license inventory before a commercial self-hosted bundle.
- No dependency was added by this research cycle. No unknown scripts or repository archives were executed.

## Next verification gates

1. Add a lockfile and migrate compatible workflows to `npm ci`; first resolve and inspect the exact dependency tree.
2. Pin the Blender runner/container and GitHub Actions to reviewed SHAs.
3. Add Playwright on a branch-local harness after an HTTPS preview/staging URL is approved.
4. Run glTF Transform against a copy of the concept asset, compare file size/material appearance/texture fidelity in the actual viewer, and keep the original export untouched.
5. Build the next Blender archetype only when its product-specific geometry contract can be validated without inventing Koffein-specific ingredients, vessel identity or measurements.
6. Verify Cart-Token/CORS using an authorized staging origin before enabling storefront cart mutations; verify payment gateway support before any checkout POST.

## Sources

- GSAP: https://github.com/greensock/GSAP and https://gsap.com/community/standard-license/
- Lenis: https://github.com/darkroomengineering/lenis
- Three.js: https://github.com/mrdoob/three.js
- glTF Transform: https://github.com/donmccurdy/glTF-Transform
- Khronos validator: https://github.com/KhronosGroup/glTF-Validator
- Blender source license and usage notes: https://github.com/blender/blender and https://www.blender.org/about/license/
- Playwright: https://github.com/microsoft/playwright
- Codrops reference: https://github.com/Codrops/ScrollBasedLayoutAnimations
- WooCommerce Store API: https://developer.woocommerce.com/docs/apis/store-api/
- WooCommerce Cart Tokens: https://developer.woocommerce.com/docs/apis/store-api/cart-tokens/
- WooCommerce Checkout API: https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/checkout/
