#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CATALOG_PATH = resolve(ROOT, "catalog/demo-commerce-catalog.v1.json");
const PROFILE_PATH = resolve(ROOT, "catalog/3d-scenes/demo-product-profiles.v1.json");
const BASE_SCENE_PATH = resolve(ROOT, "catalog/3d-scenes/espresso_doble.scene.json");
const OUTPUT_DIR = resolve(ROOT, "catalog/3d-scenes/generated-demo");

const ARCHETYPE_PALETTES = {
  espresso_beverage: "#3A1D13",
  espresso_milk_beverage: "#71442E",
  cold_beverage: "#563522",
  tea_infusion: "#A66B35",
  matcha_beverage: "#637B3D",
  cacao_beverage: "#48291F",
  coffee_bag: "#1B1917"
};

// Every entry is an art-direction decision, not a claim about Koffein's real recipe or service.
const VESSEL_FINISHES = {
  satin_charcoal: { base_color_srgb: "#191817", roughness: 0.34, coat_weight: 0.12, coat_roughness: 0.42 },
  warm_ivory_glaze: { base_color_srgb: "#E8DCCB", roughness: 0.25, coat_weight: 0.34, coat_roughness: 0.24 },
  soft_rose_ceramic: { base_color_srgb: "#DCC2BF", roughness: 0.32, coat_weight: 0.22, coat_roughness: 0.31 },
  soft_sage_ceramic: { base_color_srgb: "#AAB7A0", roughness: 0.38, coat_weight: 0.18, coat_roughness: 0.36 },
  wabi_sabi_sand: { base_color_srgb: "#CFC3AD", roughness: 0.48, coat_weight: 0.12, coat_roughness: 0.5 },
  satin_ceramic: { base_color_srgb: "#D8CCBB", roughness: 0.4, coat_weight: 0.18, coat_roughness: 0.36 }
};

const VESSEL_VARIANTS = {
  espresso_low: { height: 0.92, base: 0.97, rim: 1.04, belly: 0.025 },
  espresso_taller: { height: 1.04, base: 0.96, rim: 0.98, belly: 0.005 },
  cappuccino_bowl: { height: 0.94, base: 1.02, rim: 1.055, belly: 0.045 },
  flat_white_low: { height: 0.90, base: 1.01, rim: 1.035, belly: 0.018 },
  latte_tall: { height: 1.10, base: 0.95, rim: 0.98, belly: 0.01 },
  mocha_cacao: { height: 1.02, base: 1.00, rim: 0.97, belly: -0.012 },
  affogato_bowl: { height: 0.88, base: 1.03, rim: 1.06, belly: 0.055 },
  highball_classic: { height: 1.04, base: 0.97, rim: 1.00, belly: 0.005 },
  highball_slim: { height: 1.13, base: 0.92, rim: 0.91, belly: -0.006 },
  shakerato_tall: { height: 1.17, base: 0.95, rim: 0.93, belly: 0.018 },
  tea_tulip: { height: 1.10, base: 0.91, rim: 0.98, belly: 0.065 },
  jasmine_cup: { height: 0.97, base: 0.97, rim: 1.045, belly: 0.035 },
  botanical_bowl: { height: 0.92, base: 1.02, rim: 1.06, belly: 0.045 },
  earl_grey_classic: { height: 1.08, base: 0.94, rim: 0.99, belly: 0.018 },
  mint_tall: { height: 1.12, base: 0.93, rim: 0.96, belly: 0.02 },
  chai_tumbler: { height: 1.04, base: 0.96, rim: 1.00, belly: -0.018 },
  matcha_bowl: { height: 0.96, base: 1.02, rim: 1.04, belly: 0.06 },
  cacao_bowl: { height: 0.94, base: 1.04, rim: 1.045, belly: 0.035 },
  cacao_tall: { height: 1.08, base: 0.94, rim: 0.98, belly: 0.03 },
  cold_brew_highball: { height: 1.12, base: 0.96, rim: 0.96, belly: 0.012 },
  cold_tonic_highball: { height: 1.08, base: 0.94, rim: 0.98, belly: 0.025 },
  cold_mineral_tall: { height: 1.16, base: 0.91, rim: 0.93, belly: 0.008 },
  water_highball: { height: 1.02, base: 0.98, rim: 1.02, belly: 0.005 },
  water_slim_highball: { height: 1.15, base: 0.91, rim: 0.92, belly: -0.004 },
  tonic_wide_highball: { height: 0.98, base: 1.02, rim: 1.035, belly: 0.012 },
  cola_classic: { height: 1.06, base: 0.96, rim: 0.99, belly: 0.04 },
  extra_espresso_low: { height: 0.86, base: 0.98, rim: 1.025, belly: 0.02 }
};

function applyVesselVariant(profile, variantId) {
  if (!variantId) return profile;
  const variant = VESSEL_VARIANTS[variantId];
  if (!variant) throw new Error("Unknown DEMO vessel variant: " + variantId);
  if (profile.geometry_type === "soft_pouch_blockout") return profile;
  const output = structuredClone(profile);
  const sourceCurve = output.profile_curve || [];
  const sourceDimensions = output.dimensions_mm || {};
  const sourceMaxZ = Math.max(...sourceCurve.map(point => Number(point[1])));
  if (!Number.isFinite(sourceMaxZ) || sourceMaxZ <= 0) {
    throw new Error("Invalid profile height before applying vessel variant: " + output.id);
  }
  output.profile_curve = sourceCurve.map(([radius, z]) => {
    const t = Number(z) / sourceMaxZ;
    const radialScale = variant.base + (variant.rim - variant.base) * t + variant.belly * Math.sin(Math.PI * t);
    return [
      Number((Number(radius) * radialScale).toFixed(3)),
      Number((Number(z) * variant.height).toFixed(3))
    ];
  });
  output.dimensions_mm = {
    ...sourceDimensions,
    height_mm: Number((Number(sourceDimensions.height_mm || sourceMaxZ) * variant.height).toFixed(2)),
    max_diameter_mm: Number((Number(sourceDimensions.max_diameter_mm || 0) * Math.max(variant.base, variant.rim, (variant.base + variant.rim) / 2 + Math.abs(variant.belly))).toFixed(2)),
    inner_diameter_mm: sourceDimensions.inner_diameter_mm ? Number((sourceDimensions.inner_diameter_mm * variant.rim).toFixed(2)) : sourceDimensions.inner_diameter_mm,
    base_diameter_mm: sourceDimensions.base_diameter_mm ? Number((sourceDimensions.base_diameter_mm * variant.base).toFixed(2)) : sourceDimensions.base_diameter_mm
  };
  output.variant_id = variantId;
  return output;
}

const PRODUCT_ART_DIRECTION = {
  espresso_doble: { vessel_variant: "espresso_low", top_style: "crema", garnish_style: "coffee_beans", liquid_color: "#32180F", accent_color: "#B97742", secondary_color: "#D8B27A", cup_finish: "satin_charcoal" },
  americano: { vessel_variant: "espresso_taller", top_style: "thin_crema", garnish_style: "coffee_beans", liquid_color: "#5A3828", accent_color: "#C38A58", secondary_color: "#E0C6A1", cup_finish: "satin_charcoal" },
  cappuccino: { vessel_variant: "cappuccino_bowl", top_style: "latte_rosetta", garnish_style: "latte_art", liquid_color: "#68412E", accent_color: "#A66B45", secondary_color: "#F1E7D8", foam_color: "#F3EBDD", cup_finish: "warm_ivory_glaze" },
  flat_white: { vessel_variant: "flat_white_low", top_style: "latte_heart", garnish_style: "latte_art", liquid_color: "#744A35", accent_color: "#9D6548", secondary_color: "#F2E9DA", foam_color: "#F3ECDD", cup_finish: "warm_ivory_glaze" },
  latte: { vessel_variant: "latte_tall", top_style: "latte_leaf", garnish_style: "latte_art", liquid_color: "#8A6047", accent_color: "#B17B55", secondary_color: "#F1E8D9", foam_color: "#F4EDDF", cup_finish: "warm_ivory_glaze" },
  mocha: { vessel_variant: "mocha_cacao", top_style: "cocoa_dust", garnish_style: "cocoa_dust", liquid_color: "#4A281E", accent_color: "#B67A4E", secondary_color: "#E2C7A7", foam_color: "#EADCCB", cup_finish: "warm_ivory_glaze" },
  affogato: { vessel_variant: "affogato_bowl", top_style: "gelato_scoop", garnish_style: "gelato_and_cacao", liquid_color: "#3A1B12", accent_color: "#E8D9B8", secondary_color: "#B8784B", foam_color: "#F4E7CD", cup_finish: "satin_charcoal" },
  espresso_tonic: { vessel_variant: "highball_classic", vessel_profile_override: "glass_tall_demo", top_style: "citrus_wheel", garnish_style: "citrus_and_bubbles", liquid_color: "#C08A4B", accent_color: "#E7A94D", secondary_color: "#F0D9A4", ice_count: 4, bubble_count: 18 },
  espresso_mineral: { vessel_variant: "highball_slim", vessel_profile_override: "glass_tall_demo", top_style: "sparkling_bubbles", garnish_style: "coffee_float_and_bubbles", liquid_color: "#8C6749", accent_color: "#D7E6E1", secondary_color: "#B8D6D2", ice_count: 3, bubble_count: 24 },
  shakerato: { vessel_variant: "shakerato_tall", vessel_profile_override: "glass_tall_demo", top_style: "silk_foam", garnish_style: "foam_and_cacao", liquid_color: "#5A3021", accent_color: "#D5B28A", secondary_color: "#F0E4D3", ice_count: 0, bubble_count: 0 },
  good_feeling: { vessel_variant: "tea_tulip", top_style: "botanical_petals", garnish_style: "berry_rose_petals", liquid_color: "#B56D62", accent_color: "#D77E92", secondary_color: "#E9B5A4", cup_finish: "soft_rose_ceramic" },
  jazmin: { vessel_variant: "jasmine_cup", top_style: "jasmine_petals", garnish_style: "jasmine_blossoms", liquid_color: "#A88B55", accent_color: "#F3EEE0", secondary_color: "#CAD4A9", cup_finish: "soft_rose_ceramic" },
  abril_mexico: { vessel_variant: "botanical_bowl", top_style: "botanical_petals", garnish_style: "mexican_flower_mix", liquid_color: "#A55E48", accent_color: "#D88D72", secondary_color: "#E8C36D", cup_finish: "warm_ivory_glaze" },
  earl_grey: { vessel_variant: "earl_grey_classic", top_style: "bergamot_twist", garnish_style: "bergamot_peel", liquid_color: "#9A6532", accent_color: "#D5A34C", secondary_color: "#E7D0A4", cup_finish: "warm_ivory_glaze" },
  mint: { vessel_variant: "mint_tall", top_style: "mint_leaves", garnish_style: "mint_leaf_pair", liquid_color: "#9BA66A", accent_color: "#7F9A62", secondary_color: "#C6D2A8", cup_finish: "soft_sage_ceramic" },
  chai_casa: { vessel_variant: "chai_tumbler", top_style: "spice_blossom", garnish_style: "cinnamon_and_spice", liquid_color: "#98613B", accent_color: "#AE7145", secondary_color: "#DAB37A", foam_color: "#E7D5BD", cup_finish: "warm_ivory_glaze" },
  matcha_puro: { vessel_variant: "matcha_bowl", top_style: "matcha_whisk", garnish_style: "matcha_microfoam", liquid_color: "#687D3C", accent_color: "#A9B977", secondary_color: "#D9E0B7", foam_color: "#B9CA8A", cup_finish: "wabi_sabi_sand" },
  cacao_50: { vessel_variant: "cacao_bowl", top_style: "cocoa_dust", garnish_style: "cacao_powder", liquid_color: "#512D22", accent_color: "#A56A48", secondary_color: "#D6B18D", foam_color: "#E8D8C4", cup_finish: "warm_ivory_glaze" },
  cacao_cardamomo: { vessel_variant: "cacao_tall", top_style: "cardamom_pods", garnish_style: "cardamom_and_cacao", liquid_color: "#4B2A23", accent_color: "#87905B", secondary_color: "#C9A779", foam_color: "#E8D7C1", cup_finish: "soft_sage_ceramic" },
  cold_brew: { vessel_variant: "cold_brew_highball", top_style: "ice_window", garnish_style: "ice_and_coffee_beans", liquid_color: "#503020", accent_color: "#C08A55", secondary_color: "#E1C8A0", ice_count: 5, bubble_count: 10 },
  cold_brew_tonic: { vessel_variant: "cold_tonic_highball", top_style: "citrus_wheel", garnish_style: "citrus_and_bubbles", liquid_color: "#9A714C", accent_color: "#E5AC52", secondary_color: "#D6E5D7", ice_count: 4, bubble_count: 28 },
  cold_brew_mineral: { vessel_variant: "cold_mineral_tall", top_style: "sparkling_bubbles", garnish_style: "coffee_float_and_bubbles", liquid_color: "#8B6749", accent_color: "#B9D8D5", secondary_color: "#E5EEE8", ice_count: 4, bubble_count: 24 },
  agua_mineral_nacional: { vessel_variant: "water_highball", top_style: "sparkling_bubbles", garnish_style: "clear_bubbles", liquid_color: "#D5E4DF", accent_color: "#A9CCC7", secondary_color: "#F1F4E9", ice_count: 3, bubble_count: 32 },
  agua_mineral_importada: { vessel_variant: "water_slim_highball", top_style: "sparkling_bubbles", garnish_style: "clear_bubbles", liquid_color: "#C8DAD7", accent_color: "#D6E1DD", secondary_color: "#F2F3EA", ice_count: 4, bubble_count: 36 },
  agua_tonica: { vessel_variant: "tonic_wide_highball", top_style: "citrus_wheel", garnish_style: "citrus_and_bubbles", liquid_color: "#C9B47A", accent_color: "#E5C66D", secondary_color: "#F0E1B5", ice_count: 4, bubble_count: 28 },
  coca: { vessel_variant: "cola_classic", top_style: "sparkling_bubbles", garnish_style: "cola_bubbles", liquid_color: "#4B241B", accent_color: "#B86B42", secondary_color: "#E0C3A1", ice_count: 4, bubble_count: 26 },
  extra_espresso: { vessel_variant: "extra_espresso_low", top_style: "thin_crema", garnish_style: "coffee_beans", liquid_color: "#32180F", accent_color: "#B97742", secondary_color: "#D8B27A", cup_finish: "satin_charcoal" },
  "KOF-RETAIL-001": { top_style: "packaging_label", garnish_style: "coffee_beans", label_color: "#D8B98A", accent_color: "#B77A45", secondary_color: "#EFE0C8", label_edition: "ORIGIN SERIES 01" },
  "KOF-RETAIL-002": { top_style: "packaging_label", garnish_style: "coffee_beans", label_color: "#D8D3C1", accent_color: "#657C71", secondary_color: "#ECE9DE", label_edition: "ORIGIN SERIES 02" },
  "KOF-RETAIL-003": { top_style: "packaging_label", garnish_style: "coffee_beans", label_color: "#D8C2A7", accent_color: "#A8644E", secondary_color: "#F0E1D2", label_edition: "ORIGIN SERIES 03" }
};

export function getDemoArtDirection(item) {
  const defaults = {
    top_style: item.archetype === "espresso_milk_beverage" ? "latte_art" : (item.archetype === "matcha_beverage" ? "matcha_whisk" : "crema"),
    garnish_style: "none",
    liquid_color: ARCHETYPE_PALETTES[item.archetype] || "#583522",
    accent_color: "#B9794F",
    secondary_color: "#E8DCCB",
    foam_color: "#F1E7D8",
    ice_count: item.archetype === "cold_beverage" ? 4 : 0,
    bubble_count: item.archetype === "cold_beverage" ? 16 : 0,
    vessel_profile_override: null,
    cup_finish: "satin_ceramic",
    label_color: "#E7D8C2",
    label_edition: "DEMO / SAMPLE"
  };
  return { ...defaults, ...(PRODUCT_ART_DIRECTION[item.id] || {}), product_id: item.id, title: item.name };
}

export function makeDemoScene(item, profile, baseScene) {
  if (!item?.simulation_only || !profile?.id || !baseScene?.scene) {
    throw new TypeError("A DEMO-only catalog item, geometry profile and base scene are required.");
  }
  const id = "demo_" + item.id.toLowerCase().replace(/[^a-z0-9_]+/g, "_");
  const art = getDemoArtDirection(item);
  profile = applyVesselVariant(profile, art.vessel_variant);
  const isPackaging = profile.geometry_type === "soft_pouch_blockout";
  const fill = Number(item.sample_geometry?.fill_ratio || 0.72);
  const vessel = {
    object_name: isPackaging ? "DEMO_COFFEE_POUCH" : (item.archetype === "matcha_beverage" ? "DEMO_MATCHA_BOWL" : "DEMO_VESSEL"),
    geometry_type: isPackaging ? "soft_pouch_blockout" : "lathed_vessel",
    design_profile_id: profile.id,
    design_variant_id: profile.variant_id || null,
    profile_curve: isPackaging ? null : profile.profile_curve,
    dimensions_mm: profile.dimensions_mm,
    radial_segments: 192,
    surface_finish: art.cup_finish,
    status: "synthetic_design_profile_not_actual_koffein_vessel",
    simulation_only: true
  };
  const parts = {
    vessel,
    espresso_liquid: {
      object_name: "DEMO_PRIMARY_LIQUID",
      geometry_type: "contained_demo_liquid",
      fill_height_ratio: isPackaging ? null : fill,
      interior_floor_z_mm: isPackaging ? null : 5,
      status: "synthetic_visual_fill_only_not_a_recipe",
      simulation_only: true
    },
    crema: { visibility: "demo_visual_layer", thickness_mm: 0.8, status: "synthetic_visual_only" },
    demo_components: {
      top_style: art.top_style,
      garnish_style: art.garnish_style,
      accent_color: art.accent_color,
      secondary_color: art.secondary_color,
      foam_color: art.foam_color,
      label_color: art.label_color,
      label_edition: art.label_edition,
      product_label: item.name,
      ice_count: art.ice_count,
      bubble_count: art.bubble_count,
      milk_layer: item.archetype === "espresso_milk_beverage",
      steam_enabled: false,
      packaging_seam: isPackaging,
      simulation_only: true
    }
  };
  const finish = VESSEL_FINISHES[art.cup_finish] || {};
  const isGlass = profile.material.type === "glass";
  const material = {
    material_type: profile.material.type,
    base_color_srgb: isGlass ? profile.material.base_color_srgb : (finish.base_color_srgb || profile.material.base_color_srgb),
    roughness: isGlass ? profile.material.roughness : (finish.roughness ?? profile.material.roughness),
    metallic: profile.material.metallic || 0,
    transmission: profile.material.transmission || 0,
    ior: profile.material.ior,
    coat_weight: isGlass ? 0.16 : (finish.coat_weight ?? 0.22),
    coat_roughness: isGlass ? 0.1 : (finish.coat_roughness ?? 0.3),
    surface_texture: profile.material.surface_texture,
    evidence_status: "synthetic_demo_material_not_actual_koffein_material",
    simulation_only: true
  };
  const scene = structuredClone(baseScene);
  scene.schema_version = "1.0.0";
  scene.document_type = "koffein_product_3d_scene_spec";
  scene.asset_id = "KOF-DEMO-3D-" + id.toUpperCase();
  scene.product_id = id;
  scene.product_archetype = item.archetype;
  scene.status = "blockout_only";
  scene.production_stage = "premium_demo_lookdev";
  scene.demo_only = true;
  scene.simulation_only = true;
  scene.system_intent = {
    summary: "Modelo 3D editorial individual para " + item.name + ". Geometría, presentación, acabados y detalles visuales generados exclusivamente para demostración.",
    generation_strategy: "DEMO_CATALOG_RECORD_TO_PRODUCT_ART_DIRECTION_TO_PARAMETRIC_PROFILE_TO_BLENDER",
    image_generation_required: false,
    outputs_per_product: ["GLB premium de demostración", "Render editorial hero individual", "Vistas QA reproducibles bajo demanda"],
    principle: "El diseño es una propuesta visual sintética; no reconstruye ni identifica el producto o servicio real de Koffein."
  };
  scene.sources_of_truth = {
    demo_catalogue: { path: "catalog/demo-commerce-catalog.v1.json", role: "Synthetic product sample; not a commercial source of truth." },
    demo_geometry_profiles: { path: "catalog/3d-scenes/demo-product-profiles.v1.json", role: "Synthetic profile parameters for this demonstration." },
    per_product_art_direction: { source: "tools/scene-spec/create-demo-product-scenes.mjs", role: "Synthetic product-specific visual brief." },
    photography: { state: "disabled_by_project_policy", use: false },
    no_real_product_identity_claim: true
  };
  scene.product = {
    id,
    name: item.name + " · DEMO",
    category_id: item.category,
    brand: "Koffein (demonstration only)",
    menu_facts: {
      ingredients: { value: item.ingredients_sample || [], status: "synthetic_sample_only_not_allergen_data" },
      sample_recipe: item.sample_recipe,
      sample_price_mxn: item.demo_price_mxn,
      status: "generated_demo_data_not_real_recipe_or_price"
    }
  };
  scene.reference_contract = {
    minimum_for_first_blockout: [],
    recommended_for_model_approval: [],
    consistency: "No photographs are used. Only synthetic parameterized geometry and product-specific decorative geometry are rendered.",
    reference_images: [],
    reference_roles: { dimensions: "Synthetic sample parameters only.", rule: "Never describe this geometry as Koffein's actual vessel, recipe or packaging." }
  };
  scene.geometry = {
    status: "demo_only",
    coordinate_system: { up_axis: "Z", units: "metric", real_world_scale: "synthetic_demo_dimensions_not_measured" },
    modeling_strategy: "Independent product scene with product-specific surface treatment, liquid finish and decorative geometry. No product is a generic mesh recolored as another.",
    parts,
    archetype_id: item.archetype,
    model_method: profile.geometry_type,
    vessel_profile_variant: profile.variant_id || null,
    art_direction_id: item.id
  };
  scene.materials = {
    status: "synthetic_demo_lookdev",
    vessel: material,
    espresso_liquid: {
      base_color_srgb: art.liquid_color,
      roughness: 0.2,
      metallic: 0,
      ior: 1.333,
      transmission: 0,
      coat_weight: 0.18,
      coat_roughness: 0.18,
      evidence_status: "synthetic_demo_only"
    },
    milk: { base_color_srgb: art.foam_color, roughness: 0.31, subsurface: 0.08, evidence_status: "synthetic_demo_only" },
    foam: { base_color_srgb: art.foam_color, roughness: 0.38, subsurface: 0.1, evidence_status: "synthetic_demo_only" },
    ice: { base_color_srgb: "#D8E8E6", roughness: 0.16, transmission: 0.62, ior: 1.31, coat_weight: 0.2, evidence_status: "synthetic_demo_only" },
    garnish: { base_color_srgb: art.accent_color, roughness: 0.42, coat_weight: 0.12, evidence_status: "synthetic_demo_only" },
    garnish_secondary: { base_color_srgb: art.secondary_color, roughness: 0.46, evidence_status: "synthetic_demo_only" },
    packaging_label: { base_color_srgb: art.label_color, roughness: 0.72, evidence_status: "synthetic_demo_only" },
    packaging_ink: { base_color_srgb: art.accent_color, roughness: 0.66, evidence_status: "synthetic_demo_only" }
  };
  scene.visual_direction = {
    source: "Koffein visual system · demonstration",
    style: "Premium editorial product studio, tactile ceramics, polished drink surfaces, botanical and ingredient details, warm charcoal / cream / copper contrast.",
    product_art_direction: art,
    prohibitions: ["No real Koffein product identity claim.", "No official Koffein logo or unsupported packaging claim.", "All garnish, finish and ingredient details are synthetic visual proposals."]
  };
  scene.scene = structuredClone(baseScene.scene);
  scene.scene.blender.project_file = "assets/products/" + id + "/model/" + id + "__DEMO.blend";
  scene.image_deliverables = {
    generation_strategy: "render_from_individual_demo_scene",
    ai_image_generation_required: false,
    editorial_hero: {
      file: "assets/products/" + id + "/renders/" + id + "__DEMO__editorial-hero.png",
      type: "synthetic_demo_render",
      target_resolution: [1200, 1500],
      aspect_ratio: "4:5"
    },
    three_zone_lookbook: { file: "assets/products/" + id + "/renders/" + id + "__DEMO__three-zone-lookbook.png", type: "synthetic_demo_composite", exact_zone_count: 3 }
  };
  scene.motion = { status: "static_demo_asset", auto_rotation: false, simulation_only: true };
  scene.web_export = {
    format: "glb",
    file: "assets/products/" + id + "/exports/" + id + "__DEMO.glb",
    public_viewer_registration: false,
    approval_status: "demo_only_not_approved"
  };
  scene.quality_assurance = {
    build_contract: "synthetic_demo_geometry_and_premium_lookdev",
    structural_glb_validation_required: true,
    individual_hero_render_required: true,
    product_art_direction_required: true,
    human_product_identity_approval: "not_applicable_demo_not_for_publication",
    self_intersections: "requires_dedicated_mesh_intersection_test_not_claimed_here",
    simulation_only: true
  };
  scene.unresolved_fields = [
    "All physical dimensions and vessel materials are generated sample values.",
    "Actual Koffein products, serviceware, ingredients, recipes, portions and packaging are not reconstructed.",
    "The decorative details are conceptual demo styling, not verified service instructions.",
    "This asset is not approved for the public storefront."
  ];
  scene.build_sequence = [
    "Load the DEMO_ONLY product record.",
    "Resolve the product-specific synthetic geometry profile and art direction.",
    "Build independent vessel or retail packaging geometry with tactile finish details.",
    "Build product-specific liquid, microfoam, ice, bubbles, botanical or garnish components.",
    "Apply PBR material parameters and the shared editorial studio rig.",
    "Render the individual 4:5 editorial hero and export a DEMO-suffixed GLB.",
    "Inspect QA outputs and keep the asset outside the approved public viewer manifest."
  ];
  return scene;
}

export async function buildDemoSpecs({ write = false } = {}) {
  const [catalog, profilesFile, baseScene] = await Promise.all([
    readFile(CATALOG_PATH, "utf8").then(JSON.parse),
    readFile(PROFILE_PATH, "utf8").then(JSON.parse),
    readFile(BASE_SCENE_PATH, "utf8").then(JSON.parse)
  ]);
  if (catalog.mode !== "DEMO_ONLY") throw new Error("Demo catalog mode gate failed.");
  const profiles = new Map(profilesFile.profiles.map(profile => [profile.id, profile]));
  const specs = [];
  for (const item of catalog.items) {
    const art = getDemoArtDirection(item);
    const profileId = art.vessel_profile_override || item.sample_geometry?.vessel_profile_id || (item.type === "coffee_retail_sample" ? "coffee_bag_pouch_demo" : undefined);
    const profile = profiles.get(profileId);
    if (!profile) throw new Error("Missing profile " + profileId + " for " + item.id);
    const scene = makeDemoScene(item, profile, baseScene);
    if (scene.demo_only !== true || scene.web_export.public_viewer_registration !== false) {
      throw new Error("Scene publication guard failed for " + item.id);
    }
    specs.push({ path: resolve(OUTPUT_DIR, scene.product_id + ".scene.json"), scene });
  }
  if (write) {
    await mkdir(OUTPUT_DIR, { recursive: true });
    for (const entry of specs) {
      await writeFile(entry.path, JSON.stringify(entry.scene, null, 2) + "\n", "utf8");
    }
  }
  return specs;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const write = process.argv.includes("--write");
  const specs = await buildDemoSpecs({ write });
  console.log(JSON.stringify({
    mode: "DEMO_ONLY",
    spec_count: specs.length,
    output: write ? OUTPUT_DIR : "validation_only_no_files_written",
    art_directions: specs.map(entry => ({
      product_id: entry.scene.geometry.art_direction_id,
      top_style: entry.scene.geometry.parts.demo_components.top_style,
      garnish_style: entry.scene.geometry.parts.demo_components.garnish_style
    })),
    public_approval: false
  }, null, 2));
}
