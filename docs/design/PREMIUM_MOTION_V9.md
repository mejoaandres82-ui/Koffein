# Koffein Living Coffee Experience — Premium Motion V9

## What changed
- GSAP 3.15.1 + ScrollTrigger: restrained hero choreography and on-scroll reveals.
- Lenis 1.3.30: smooth scrolling with native-scroll compatibility and reduced-motion support.
- Interactive CSS 3D treatment on every photograph in the page: pointer tilt, image parallax, depth and light response. Applied to hero/team, food, and coffee-origin product imagery; the Koffein logo is intentionally excluded.
- Search, filters, product modals, sensory notes and optional selection remain in the existing page.
- Motion uses progressive enhancement. If CDNs are unavailable, native scrolling and core page interactions remain usable; a small IntersectionObserver fallback reveals content.
- `prefers-reduced-motion` disables the motion choreography and image tilt.

## GitHub repositories researched and selected

1. **GSAP** — https://github.com/greensock/GSAP
   - Version pinned in the prototype: `3.15.1`.
   - Why: sequencing, ScrollTrigger, reliable cross-browser CSS animation, staggered editorial reveals.
   - GitHub README describes GSAP as framework-agnostic and supports CSS, SVG, canvas and WebGL. The repository publishes a standard no-charge license; review its current terms before a commercial production launch.

2. **Lenis** — https://github.com/darkroomengineering/lenis
   - Version pinned in the prototype: `1.3.30` (stable, not the `2.0.0-dev` prerelease line).
   - Why: smooth scrolling without replacing native scroll behavior; anchors; reduced-motion support; small footprint and no runtime dependencies.
   - License: MIT.

3. **Three.js** — https://github.com/mrdoob/three.js
   - Researched as the candidate for a future true WebGL/GLB coffee-object viewer; repository license is MIT.
   - Deliberately not loaded in V9. Existing Koffein assets are flat photographs, not 3D models or depth maps. Using a WebGL scene per photo would add weight and complexity without creating real volume. V9 instead uses CSS perspective and parallax for every photograph. For true volumetric models, commission or create optimized GLB assets first, then add one shared Three.js viewer for selected hero/product objects rather than one WebGL renderer per card.

## Assets and network
- This is a single-file HTML prototype with its current embedded photographs preserved.
- GSAP, ScrollTrigger and Lenis load from pinned jsDelivr CDN URLs. The first launch needs internet access to fetch those libraries and the page's existing external brand/logo/font URLs.
- If the animation CDN fails, native scroll and basic interactions continue; CSS 3D tilt also remains active through the local pointer handler unless reduced motion is requested.

## Motion and interaction rules
- Motion is editorial, short and low-amplitude; no constant distracting loops.
- No autoplay video, no sound, no cursor replacement.
- Photo tilt is capped at about 5 degrees on desktop and 2 degrees on touch.
- Reduced-motion users get static photography and no smooth-scroll enhancement.
- No WebGL renderer is created per photograph.

## Validation
- HTML parsed and checked for balanced script/style tags.
- Inline JavaScript syntax checked with Node.js.
- Browser smoke test covers initial render, menu filtering, photo tilt hooks, reduced-motion behavior and modal open/close. CDN availability depends on the viewer's network.

## Production follow-up
- Self-host pinned library assets or vendor them in a build pipeline for deterministic offline use.
- Replace or approve photography and logo assets with Koffein.
- Optimize image dimensions and modern formats (AVIF/WebP) once approved source files are available.
- Add real 3D/GLB only when product models or prepared depth maps exist.