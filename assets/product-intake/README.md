# Koffein — Product Image Intake

**Purpose:** receive real, individually identified photographs of each menu product so the team can classify them, build product-specific visual treatments and prepare unique 3D assets.

## Where to upload

Put product photographs in:

`assets/product-intake/incoming/`

You may put all product photographs in that folder. The indexer reads the filename and maps it to a product in `catalog/koffein_content_model_v7.json`.

## Naming convention

Use:

`<product-alias>__<sequence>-<view>.<extension>`

Examples:

- `matcha__01-front.jpg`
- `matcha__02-three-quarter.jpg`
- `matcha__03-side.jpg`
- `matcha__04-top.jpg`
- `latte__01-front.jpg`
- `latte__02-three-quarter.jpg`
- `cold-brew__01-front.webp`
- `espresso-doble__01-front.jpg`

The current alias map is in `aliases.json`. Product IDs and product names in the catalogue are also recognized automatically. If a product name is ambiguous, the indexer leaves the file unresolved instead of guessing.

### View labels

Use one of these labels when possible:

| Label | Meaning |
|---|---|
| `front` | Front view |
| `three-quarter` | 30–45 degree view |
| `side` | Side profile |
| `back` | Back view |
| `top` | Top / overhead view |
| `detail` | Close-up of texture, foam, crema, garnish or glass |
| `pour` | Pouring / liquid stream |
| `action` | Preparation or movement |
| `unspecified` | Angle not identified |

You can use Spanish aliases such as `frente`, `lateral`, `cenital`, `detalle` and `vertido`; the indexer normalizes them.

## Photo capture guide

For each real drink, aim for 5–8 photographs of **the same serving**, not different servings:

1. Front, camera at the height of the drink.
2. Three-quarter left.
3. Three-quarter right.
4. Side.
5. Top / overhead.
6. Texture detail (foam, crema, bubbles, surface or visible layers).
7. Back, only if it reveals a relevant feature.
8. Pour or preparation action, only when it is part of the real product experience.

Keep the same glass/cup, serving size, garnish and lighting across views. Use a clean neutral background and avoid portrait-mode blur around the rim. Keep the complete vessel visible in at least the front and side views. Capture the actual product; do not add ingredients, toppings, latte art or branding that are not present in the real serving.

Recommended: original camera files or high-quality JPG/PNG/WebP, sharp focus, at least ~1600 px on the long edge. Do not send screenshots from social media when original photos are available.

## What happens after upload

Run:

```bash
node tools/asset-intake/index-assets.mjs
```

The script reads the catalogue and generates `catalog/product-image-index.json`, mapping every accepted image to its product ID, sequence and camera view. Unrecognized/ambiguous images are listed under `unmatched_images`; no file is silently assigned to the wrong drink.

The generated index is a **review queue**, not approval. Every photograph begins with `review_status: "pending_review"`. A person must approve that the photo accurately represents the served product before it is public.

## 3D production rule

The image set is used as visual reference and, where suitable, photogrammetry input. It does not automatically produce a faithful photorealistic model. Transparent glasses, reflective liquids, foam and crema often need a Blender-built vessel/liquid scene with custom materials and lighting. Each drink receives its own model/scene and animation parameters; the viewer runtime can be shared.

Do not infer missing ingredients, volumes, recipe ratios, garnish, glassware or serving sizes from a product name. Only catalogue facts that are confirmed by Koffein can become labels or model details.

## Folder map

- `incoming/` — manually uploaded source photographs.
- `reference-scenes/` — references for a specific 3D scene, including the requested coffee-pour reference.
- `approved/` — photographs approved for publication.
- `rejected/` — incorrect, duplicate or superseded references.

Keep originals intact. Do not overwrite originals with edited versions.
