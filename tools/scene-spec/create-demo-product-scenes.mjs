#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CATALOG_PATH = resolve(ROOT, "catalog/demo-commerce-catalog.v1.json");
const PROFILE_PATH = resolve(ROOT, "catalog/3d-scenes/demo-product-profiles.v1.json");
const BASE_SCENE_PATH = resolve(ROOT, "catalog/3d-scenes/espresso_doble.scene.json");
const OUTPUT_DIR = resolve(ROOT, "catalog/3d-scenes/generated-demo");

export function makeDemoScene(item, profile, baseScene) {
  if (!item?.simulation_only || !profile?.id || !baseScene?.scene) {
    throw new TypeError("A DEMO-only catalog item, geometry profile and base scene are required.");
  }
  const id = "demo_" + item.id.toLowerCase().replace(/[^a-z0-9_]+/g, "_");
  const liquidPalette = {
    espresso_beverage: "#2B160F",
    espresso_milk_beverage: "#6A3C27",
    cold_beverage: "#583522",
    tea_infusion: "#A66B2E",
    matcha_beverage: "#607343",
    cacao_beverage: "#3B241D",
    coffee_bag: "#181614"
  };
  const fill = Number(item.sample_geometry?.fill_ratio || 0.72);
  const isPackaging = profile.geometry_type === "soft_pouch_blockout";
  const vessel = {
    object_name: isPackaging ? "DEMO_COFFEE_POUCH" : "DEMO_VESSEL",
    geometry_type: isPackaging ? "soft_pouch_blockout" : "lathed_vessel",
    design_profile_id: profile.id,
    profile_curve: isPackaging ? null : profile.profile_curve,
    dimensions_mm: profile.dimensions_mm,
    radial_segments: 144,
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
      ice_count: item.archetype === "cold_beverage" ? 3 : 0,
      milk_layer: item.archetype === "espresso_milk_beverage",
      steam_enabled: false,
      packaging_seam: isPackaging,
      simulation_only: true
    }
  };
  if (item.archetype === "food_side") parts.vessel.object_name = "DEMO_PLATE";
  if (item.archetype === "matcha_beverage") parts.vessel.object_name = "DEMO_MATCHA_BOWL";
  const color = liquidPalette[item.archetype] || "#583522";
  const material = {
    material_type: profile.material.type,
    base_color_srgb: profile.material.base_color_srgb,
    roughness: profile.material.roughness,
    metallic: profile.material.metallic || 0,
    transmission: profile.material.transmission || 0,
    ior: profile.material.ior,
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
  scene.production_stage = "demo_parametric_scene_generated";
  scene.demo_only = true;
  scene.simulation_only = true;
  scene.system_intent = {
    summary: "Geometría individual de demostración generada para " + item.name + ". Todos los parámetros son sintéticos y no identifican el producto servido por Koffein.",
    generation_strategy: "DEMO_CATALOG_RECORD_TO_ARCHETYPE_TO_PARAMETRIC_PROFILE_TO_BLENDER",
    image_generation_required: false,
    outputs_per_product: ["GLB individual de demostración", "Blend de fuente reproducible", "Vistas QA bajo demanda"],
    principle: "No es una reconstrucción de un producto real ni es elegible para publicación comercial."
  };
  scene.sources_of_truth = {
    demo_catalogue: { path: "catalog/demo-commerce-catalog.v1.json", role: "Synthetic product sample; not a commercial source of truth." },
    demo_geometry_profiles: { path: "catalog/3d-scenes/demo-product-profiles.v1.json", role: "Synthetic profile parameters for this demonstration." },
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
    consistency: "No photographs are used. Only synthetic parameterized geometry is rendered.",
    reference_images: [],
    reference_roles: { dimensions: "Synthetic sample parameters only.", rule: "Never describe this geometry as Koffein's actual vessel or packaging." }
  };
  scene.geometry = {
    status: "demo_only",
    coordinate_system: { up_axis: "Z", units: "metric", real_world_scale: "synthetic_demo_dimensions_not_measured" },
    modeling_strategy: "Independent procedural geometry based on the product archetype and a synthetic profile; no generic mesh is recolored as another product.",
    parts,
    archetype_id: item.archetype,
    model_method: profile.geometry_type
  };
  scene.materials = {
    status: "synthetic_demo_lookdev",
    vessel: material,
    espresso_liquid: { base_color_srgb: color, roughness: 0.24, metallic: 0, ior: 1.333, transmission: 0, evidence_status: "synthetic_demo_only" },
    milk: { base_color_srgb: "#E8DCCB", roughness: 0.3, evidence_status: "synthetic_demo_only" },
    ice: { base_color_srgb: "#D5E7EA", roughness: 0.12, transmission: 0.75, ior: 1.31, evidence_status: "synthetic_demo_only" }
  };
  scene.visual_direction = {
    source: "Koffein visual system · demonstration",
    style: "Editorial product studio, warm cream / charcoal / copper contrast, tactile PBR look-development.",
    prohibitions: ["No real Koffein product identity claim.", "No made-up logo on packaging.", "No unsupported garnishes, latte art or accessories."]
  };
  scene.scene = structuredClone(baseScene.scene);
  scene.scene.blender.project_file = "assets/products/" + id + "/model/" + id + "__DEMO.blend";
  scene.image_deliverables = {
    generation_strategy: "render_from_individual_demo_scene",
    ai_image_generation_required: false,
    editorial_hero: { file: "assets/products/" + id + "/renders/" + id + "__DEMO__editorial-hero.png", type: "synthetic_demo_render" },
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
    build_contract: "synthetic_demo_geometry",
    structural_glb_validation_required: true,
    human_product_identity_approval: "not_applicable_demo_not_for_publication",
    self_intersections: "requires_dedicated_mesh_intersection_test_not_claimed_here",
    simulation_only: true
  };
  scene.unresolved_fields = [
    "All physical dimensions are generated sample values.",
    "Actual Koffein vessel, ingredients, recipes, portions and product packaging are not represented.",
    "This asset is not approved for the public storefront."
  ];
  scene.build_sequence = [
    "Load the DEMO_ONLY product record.",
    "Resolve the product-specific synthetic geometry profile.",
    "Build independent vessel or packaging geometry.",
    "Build the separate liquid, foam or ice components required by this archetype.",
    "Apply sample PBR materials and the shared studio rig.",
    "Export a DEMO-suffixed GLB and inspect its QA report.",
    "Keep the asset outside the approved public viewer manifest."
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
    const profileId = item.sample_geometry?.vessel_profile_id || (item.type === "coffee_retail_sample" ? "coffee_bag_pouch_demo" : undefined);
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
    archetypes: [...new Set(specs.map(entry => entry.scene.product_archetype))],
    public_approval: false
  }, null, 2));
}
