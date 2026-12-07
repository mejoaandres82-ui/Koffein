# Koffein — Product Image Intake & Individual 3D Pipeline

## Goal

Give the project owner one predictable inbox for real product photographs, then create a separate visual/3D asset for each confirmed menu item. A shared viewer may render the assets, but product identity, geometry, materials, and animation remain product-specific.

## Photo intake pause — authoritative policy (7 December 2026)

**This pipeline is currently disabled. Do not upload photographs, scan the incoming folder, run the indexer, or process historical files.** The source of truth is `assets/product-intake/intake-policy.v1.json` (`enabled=false`, `accepts_uploads=false`, `scans_incoming=false`). The review page is a paused-state notice without an upload input. Existing files remain untouched.

The intake directory, filename aliases and indexing utility are retained as legacy infrastructure only. Their presence is not permission to use them. Re-enabling requires an explicit policy change and review.

While intake is paused, continue with product-specific parametric specifications, geometry, material look-development, lighting, Blender builds, renders and technical QA. Any output based only on a prior or provisional profile remains a concept; it cannot assert real Koffein identity, dimensions, recipe, fill level or ingredients.

### Deferred capture protocol (not active)

The notes below describe future evidence requirements only. They are not current upload instructions and must not be executed until photo intake is explicitly re-enabled.

If a future authorized capture takes place, the preferred view set is front, left/right three-quarter, side, top, material/surface detail and (optionally) documented preparation. Use the same serving across views, retain originals and record a calibrated scale anchor or direct measurements. A single uncalibrated image cannot establish absolute dimensions.

## Capture protocol for each beverage

Minimum useful set:
1. Front / eye-level.
2. Three-quarter left.
3. Three-quarter right.
4. Side.
5. Top.
6. Detail of real surface/foam/crema/layers.
7. Optional back and preparation/pour.

Use the same actual serving in all views. Keep camera distance, focal length, cup, fill level, lighting and background consistent. Use a turntable or carefully walk the camera around the object; ensure significant overlap between adjacent views. Do not use portrait-mode depth blur. Preserve originals.

Important limitation: transparent glass, glossy liquids, crema, foam and dark reflective surfaces are difficult for ordinary photogrammetry. The reference photos are essential for visual fidelity, but a reliable commercial model may need a Blender-built vessel and liquid geometry with separately tuned physically based materials. A single image-to-3D model is a starting mesh, not proof of a faithful reconstruction.

## Per-product asset package

Each product will eventually have an individual package:

- `source/` — original photographs.
- `model/` — editable Blender `.blend` source.
- `exports/` — optimized `.glb` for the browser.
- `textures/` — dedicated texture maps where needed.
- `motion/` — product-specific animation parameters and storyboards.
- `qa/` — screenshots, mesh/material checks, approval state.

Proposed eventual path:
`assets/products/<product_id>/{source,model,exports,textures,motion,qa}/`

Do not generate ingredient geometry from unconfirmed descriptions. Do not turn a generic drink mesh into all products by changing only its color. Every beverage gets its own model brief, vessel shape, surface, liquid/foam geometry, material set, camera framing, and motion design.

## Browser viewer

- Three.js provides one reusable, lazy-loaded WebGL viewer component.
- Load only the selected product's GLB; never create one renderer per product card.
- Use OrbitControls for pointer/touch rotation, zoom limits and auto-rotation that stops after user interaction.
- Keep a poster photograph fallback when WebGL, the model or the CDN is unavailable.
- Support `prefers-reduced-motion`.
- Animate distinct layers: liquid stream, droplets, coffee beans and atmospheric particles. These are optional layers, not part of the static product mesh.
- Render on demand when possible; dispose geometries, materials, textures and renderer resources on close.
- Performance target for each hero model: about 2–3 MB compressed or less, ideally under 100k triangles, textures generally ≤2048 px. High-detail masters remain in Blender/source storage.

## Reference scene: coffee pour + beans

The user supplied a monochrome reference scene on 2026-12-05. It should be stored in `assets/product-intake/reference-scenes/` as the source image when available in the local working environment.

Rebuild strategy:
1. Identify the exact vessel/appliance silhouette from the reference before modeling; do not guess geometry.
2. Create a Blender scene with named parts and real dimensions once supplied/estimated from reference.
3. Separate static object geometry from animated coffee stream, droplets and bean particles.
4. Build the coffee stream as a tapered mesh/curve with animated reveal or controlled geometry; add droplets as instanced particles.
5. Use instanced bean meshes with deterministic transforms and a seed for stable renders.
6. Export the static model and web-friendly animation/particle instructions separately. Use Three.js for the user-rotatable scene and interactive animation.
7. Compare front, side and three-quarter renders against the supplied reference. Record differences before calling the result faithful.

The scene is not yet a verified Blender-authored model. The image is a reference; a Blender installation and original high-resolution source image must be available to generate and inspect the native `.blend` and `.glb`.

## Source-of-truth policy

The official product catalogue remains `catalog/koffein_content_model_v7.json` until a reviewed replacement is approved. The generated image index is an asset overlay; it must not overwrite product text, ingredients, price, or confirmation status. WooCommerce remains the source of truth for live price, variants, stock and checkout once integrated.
