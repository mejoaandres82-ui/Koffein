# Koffein PHOTO2GEOMETRY — Beverage system

The beverage is a first-class 3D product component, not a colour decal or a flat image placed inside a vessel. Every served drink is built from independently named geometry, material, surface and optional presentation layers, then assembled with the correct vessel.

## Governing pipeline

**Menu facts + real serving references → beverage archetype → geometry and material specification → Blender scene → controlled Cycles renders → topology / visual QA → GLB → Three.js viewer.**

The repository is the source of truth. GitHub Actions builds the assets from source and stores generated deliverables as workflow artifacts. A local download or manual asset copy is not part of the canonical workflow.

## Shared component contract

| Component | Role | Rule |
|---|---|---|
| VESSEL | Real serving cup or glass | Reuse the approved vessel mesh and its interior boundary |
| LIQUID_BODY | Main contained drink volume | Closed mesh constrained to the vessel interior |
| LIQUID_SURFACE | Exposed top surface | Gravity-oriented; separate geometry where a surface effect requires it |
| MENISCUS | Liquid-to-wall contact | Parameterized; activate only when supported by reference or validated material behavior |
| CREMA / MICROFOAM / FOAM | Surface layers | Separate meshes, conditional on the actual served drink |
| ICE / SOLIDS / GARNISH | Discrete contents | Model only when visible and confirmed in the real serving |
| CONDENSATION | Exterior cold-vessel droplets | Belongs to the vessel exterior, never the drink interior |
| STEAM / POUR / SPLASH | Motion or heat effects | Separate optional animation pass; never invent it in a still asset |

## Supported beverage families to implement

The existing project archetypes remain the classification authority:

- espresso_beverage: one espresso body; crema is optional and evidence-gated.
- espresso_long_beverage: long espresso / Americano-style body; water and espresso are not represented as separate layers unless the served appearance supports it.
- espresso_milk_beverage: coffee, milk and microfoam roles; latte art is conditional and must come from real reference.
- cold_beverage: contained cold liquid, optional ice and exterior condensation, each represented separately.
- carbonated_beverage: liquid body; bubbles are only enabled when the target presentation visibly contains them.
- tea_or_infusion: infusion body and only the visible solids or botanicals confirmed by the product reference.
- cacao_or_chocolate_beverage: denser liquid body and optional confirmed foam or topping.

Not every family needs fluid simulation. Static menu photography is normally best served by deterministic, watertight geometry and calibrated PBR materials. Simulation belongs to a separate animation task when pouring, splashing, mixing or moving ice is actually required.

## Data and realism integrity

Every parameter must declare its provenance and state. The project distinguishes:

- measured: measured from the actual physical object or a valid scale reference.
- verified: confirmed by Koffein or a verified product source.
- estimated: inferred from photographic evidence with explicit confidence.
- provisional: look-development value used only to build or compose a preview.
- unknown: do not infer or silently replace.

A menu transcription is not a recipe. A stated serving volume is not a fill-height measurement. A generated or procedural material is not evidence of the real drink. A technically successful render is not product approval.

## Current pilot — OBSIDIAN × Espresso doble

The espresso_doble module is the first beverage implementation. It:

- Reads the radial PROFILE from the OBSIDIAN cup's existing source builder, avoiding a second independently invented vessel shape.
- Generates an independent closed espresso volume with a gravity-level surface.
- Keeps the optional meniscus parameter disabled by default.
- Keeps crema, foam, bubbles, steam and latte art disabled until real references justify them.
- Uses editable Principled BSDF material nodes with restrained roughness and bump variation.
- Creates a Blender master scene, a combined cup-plus-beverage GLB, hero render, inspection views and a machine-readable QA report through GitHub Actions.

The current 0.22 fill-height ratio is a composition-only blockout. The catalog's transcribed 2 oz is explicitly unverified and is not used to derive the geometry. Actual beverage yield, fill height, crema and optical appearance remain unresolved until Koffein's bar confirms them and real serving photos are reviewed.

## Acceptance gates

1. Beverage body is a closed, manifold mesh and stays inside the approved vessel profile.
2. Vessel and drink remain separate named objects/materials in Blender and GLB.
3. No invented recipe, serving volume, layer, bubble pattern, garnish or accessory.
4. Geometry is in metric units and every non-measured value is visibly marked provisional.
5. Hero, top, front and macro views use a fixed render setup for comparison.
6. QA report states unresolved fields and keeps final_approval false until human review.
7. Web viewer has an image fallback and is lazy-loaded; it does not block menu ordering.
