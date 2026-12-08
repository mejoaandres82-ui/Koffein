import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const json = (path) => JSON.parse(read(path));

const menu = json("../catalog/koffein-digital-menu.v15.json");
const conceptSource = json("../catalog/kcx-menu-concept-source.v1.json");
const conceptAssets = json("../wordpress-plugin/koffein-coffee-experience/assets/kcx-menu-concept-assets.v1.json");
const servicewareMap = json("../catalog/kcx-menu-serviceware-map.v1.json");
const servicewareCatalog = json("../photo2geometry/factory/catalog/utensils.v1.json");
const approvals = json("../catalog/kcx-product-asset-approvals.v1.json");
const pairings = json("../wordpress-plugin/koffein-coffee-experience/assets/kcx-pairing-rules.v1.json");
const lab = json("../wordpress-plugin/koffein-coffee-experience/assets/kcx-coffee-lab.v7.json");
const flavorAtlas = json("../research/flavor-intelligence/ingredient-atlas.seed.v1.json");
const flavorGraph = json("../research/flavor-intelligence/flavor-relationships.seed.v1.json");
const plugin = read("../wordpress-plugin/koffein-coffee-experience/koffein-coffee-experience.php");
const analytics = read("../wordpress-plugin/koffein-coffee-experience/assets/kcx-neuro-analytics.js");
const offer = read("../docs/COMMERCIAL_PILOT_OFFER.md");
const checklist = read("../docs/CLIENT_ACCEPTANCE_CHECKLIST.md");
const releaseReport = read("../docs/FINAL_RELEASE_VALIDATION.md");
const rAndD = read("../docs/R_AND_D_STATUS_REGISTER.md");

test("the canonical menu contains all 62 records in the approved four-segment structure", () => {
  assert.equal(menu.product_count, 62);
  assert.equal(menu.products.length, 62);
  assert.deepEqual(
    menu.products.reduce((acc, item) => {
      acc[item.segment] = (acc[item.segment] || 0) + 1;
      return acc;
    }, {}),
    { Bebidas: 37, Alimentos: 14, "Café en grano": 6, Extras: 5 }
  );
});

test("62 menu 3D assets remain concepts with an explicit public disclaimer", () => {
  assert.equal(conceptSource.expected_product_count, 62);
  assert.equal(conceptSource.policy.approval_status, "pending-koffein-review");
  assert.equal(conceptAssets.product_count, 62);
  assert.equal(conceptAssets.policy.approved, false);
  assert.equal(conceptAssets.policy.approval_status, "pending-koffein-review");
  assert.equal(conceptAssets.policy.do_not_use_as_verified_product_photography, true);
  assert.match(conceptAssets.policy.description, /no representan una fotografía verificada ni una réplica exacta/i);
});

test("the 29 serviceware prototypes map to all 62 menu items without claiming actual café tableware", () => {
  assert.equal(servicewareCatalog.products.length, 29);
  assert.equal(servicewareMap.assignments.length, 62);
  assert.equal(servicewareMap.policy.mappings_are_proposed_not_verified, true);
  assert.equal(servicewareMap.policy.generated_serviceware_is_prototype_until_visual_ergonomic_and_material_review, true);
});

test("the public model approval registry remains fail-closed until human review", () => {
  assert.equal(approvals.policy.only_approved_assets_publish, true);
  assert.equal(approvals.assets.length, 0);
});

test("Smart Pairing does not publish unapproved commercial relations", () => {
  assert.equal(pairings.policy.requires_human_approval, true);
  assert.equal(pairings.policy.no_automatic_discounts, true);
  assert.equal(pairings.approved_pairings.length, 0);
});

test("Coffee Lab is optional learning and contains no transcribed prices or checkout action", () => {
  assert.equal(lab.item_count, 27);
  assert.equal(lab.technical_concept_count, 3);
  assert.equal(lab.retail_coffee_count, 3);
  assert.equal(lab.policy.learning_is_optional, true);
  assert.equal(lab.policy.no_checkout_or_order_actions, true);
  assert.equal(lab.policy.no_transcribed_prices, true);
});

test("Flavor Intelligence is included as a seed, not represented as a tested runtime engine", () => {
  assert.equal(flavorAtlas.status, "research_seed_not_complete");
  assert.equal(flavorAtlas.ingredients.length, 13);
  assert.equal(flavorGraph.status, "hypothesis_graph_seed");
  assert.equal(flavorGraph.relationships.length, 8);
  assert.match(read("../research/flavor-intelligence/README.md"), /not.*production recommendation engine/i);
});

test("the offer describes a supervised paid pilot, not a self-installing plugin or SaaS", () => {
  assert.match(offer, /piloto de implementación/i);
  assert.match(offer, /no venta de un plugin autoinstalable ni de un SaaS multi-tenant/i);
  assert.match(offer, /No afirmar todavía que aumenta ventas/i);
  assert.match(checklist, /Prueba de checkout y pago sandbox completada/);
});

test("remote analytics remain gated by explicit consent", () => {
  assert.match(analytics, /window\.KOFFEIN_ANALYTICS_CONSENT !== true/);
  assert.match(analytics, /window\.dataLayer\.push/);
});

test("the report records release evidence and explicitly blocks production until client acceptance", () => {
  assert.match(releaseReport, /Koffein Commerce/);
  assert.match(releaseReport, /Koffein Premium Experience/);
  assert.match(releaseReport, /Koffein V15 Menu \+ 3D/);
  assert.match(releaseReport, /No hay URL ni acceso administrativo a un WordPress\/WooCommerce de staging del cliente/);
  assert.match(releaseReport, /PENDIENTE — CI integral final de main e instalación\/aceptación en el entorno real del cliente/);
  assert.match(rAndD, /MikkTSpace/);
});

test("the installable adapter release is consistently versioned 0.3.5", () => {
  assert.match(plugin, /Version: 0\.3\.5/);
  assert.match(plugin, /const VERSION = '0\.3\.5'/);
});
