# KOFFEIN — Brand and Design System

## Art direction
**Keywords:** cinematic, editorial, premium, tactile, coffee culture, photographic, intimate, high contrast, warm and precise.

This should feel like a specialty roastery's editorial product catalogue, not a generic restaurant template.

## Working color tokens
These are design exploration values, not an official final brand manual.

| Token | Value | Use |
|---|---|---|
| Espresso | `#110E0B` | Main background |
| Roasted surface | `#211811` | Cards and surfaces |
| Warm ivory | `#F1E4D3` | Main text |
| Copper | `#B87945` | Active tabs and accents |
| Cream gold | `#D8B78E` | Premium highlights |
| Secondary text | `#B9A999` | Secondary text on dark surfaces |

Validate all final colors against WCAG contrast. Avoid pale text on cream surfaces and low-contrast copper on black.

## Typography and layout
- Editorial serif for headlines and featured products.
- Sans-serif for product names, body copy, prices and controls.
- Monospaced small caps only for secondary indices and section labels.
- Large hero photography, concise product copy and visible prices.
- Generous spacing and clear focus hierarchy.

## Photography
- Generate photorealistic product images with consistent warm/cinematic lighting.
- Use one image per product unless a family image genuinely applies to several products.
- Do not generate words, fake logos or fake product labels inside the image.
- Compose the official Koffein logo as a separate real asset.
- Generated images are illustrative until Koffein approves that they match the served product.
- Depict only confirmed ingredients. Use neutral styling when recipe details remain unconfirmed.
- Use actual packaging photography for exact coffee bags wherever possible.

## Motion by product family
| Family | Visual treatment |
|---|---|
| Espresso / hot coffee | Gentle steam, warm light and small camera movement |
| Pour-over methods | Restrained pour-inspired light movement |
| Cold Brew / cold drinks | Condensation, refraction and bubbles |
| Tea / tisanes | Gentle leaves, petals and infusion movement |
| Matcha | Fine powder and restrained green light |
| Cacao | Powder texture and steam |
| Frappés / smoothies | Creamy texture, fruit and condensation |
| Food | Close-up editorial detail and a soft light sweep |
| Coffee bags | Slow package parallax and origin details |

Motion must not obscure product names, ingredients, prices or CTAs. Respect `prefers-reduced-motion`.

## 2.5D and real 3D
- Every product may use a normal photo with CSS perspective, pointer tilt and parallax (2.5D).
- Real WebGL/Three.js models should be reserved for hero items such as espresso, Cold Brew and coffee bags.
- Exact 3D packaging needs approved multi-angle photos, dimensions or GLB/GLTF models.
- Every 3D view must have a static image fallback.

## Official logo
Use the official transparent PNG separately:
`https://koffein.mx/wp-content/uploads/2026/09/Koffein-logo-trans.png`
Never ask the image model to recreate it.
