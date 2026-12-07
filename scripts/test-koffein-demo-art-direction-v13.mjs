#!/usr/bin/env node
import assert from "node:assert/strict";
import { buildDemoSpecs } from "../tools/scene-spec/create-demo-product-scenes.mjs";

const specs = await buildDemoSpecs({ write: false });
assert.equal(specs.length, 30, "All 30 demo products must receive one scene.");
const topStyles = new Set();
const garnishStyles = new Set();
const productIds = new Set();
const vesselVariants = new Set();

for (const entry of specs) {
  const scene = entry.scene;
  const id = scene.geometry.art_direction_id;
  const art = scene.visual_direction.product_art_direction;
  const components = scene.geometry.parts.demo_components;
  productIds.add(id);
  topStyles.add(components.top_style);
  garnishStyles.add(components.garnish_style);
  if (scene.geometry.vessel_profile_variant) vesselVariants.add(scene.geometry.vessel_profile_variant);

  assert.equal(scene.demo_only, true, id + " must remain DEMO_ONLY.");
  assert.equal(scene.simulation_only, true, id + " must remain simulation_only.");
  assert.equal(scene.web_export.public_viewer_registration, false, id + " must not enter the public viewer.");
  assert.equal(art.product_id, id, id + " must have matching individual art direction.");
  assert.ok(components.top_style && components.garnish_style, id + " must define its own top/garnish treatment.");
  assert.ok(/^#[0-9A-F]{6}$/i.test(components.accent_color), id + " must have a valid accent color.");
  assert.ok(scene.quality_assurance.individual_hero_render_required, id + " must require an individual hero render.");
  assert.ok(scene.image_deliverables.editorial_hero.file.endsWith("__DEMO__editorial-hero.png"));

  if (["espresso_tonic", "espresso_mineral", "shakerato"].includes(id)) {
    assert.equal(scene.geometry.parts.vessel.design_profile_id, "glass_tall_demo", id + " must use its tall glass concept.");
  }
  if (id.startsWith("KOF-RETAIL-")) {
    assert.equal(components.top_style, "packaging_label", id + " must use the retail packaging art direction.");
  }
}

assert.equal(productIds.size, 30, "Product IDs must be unique.");
assert.equal(vesselVariants.size, 27, "Every menu beverage must have its own parametric vessel silhouette.");
assert.ok(topStyles.size >= 16, "Expected at least 16 distinct top treatments; got " + topStyles.size + ".");
assert.ok(garnishStyles.size >= 12, "Expected at least 12 distinct garnish treatments; got " + garnishStyles.size + ".");

console.log(JSON.stringify({
  status: "PASS",
  products: productIds.size,
  unique_top_styles: topStyles.size,
  unique_garnish_styles: garnishStyles.size,
  unique_vessel_profiles: vesselVariants.size,
  publication: "DEMO_ONLY / never registered in public viewer"
}, null, 2));
