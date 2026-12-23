import test from "node:test";
import assert from "node:assert/strict";
import {
  getBusinessModel,
  listBusinessModels,
  resolveBusinessModel
} from "../src/index.mjs";

test("publica perfiles por giro sin afirmar capacidades que siguen planeadas", () => {
  const models = listBusinessModels();
  const codes = models.map(model => model.code);
  assert.deepEqual(codes.sort(), [
    "agro_input_supplier",
    "bakery",
    "cafe",
    "cold_storage_operator",
    "cooperative_aggregator",
    "crop_producer",
    "food_processor",
    "hybrid_food_network",
    "livestock_producer",
    "logistics_operator",
    "mixed_agro_producer",
    "packing_processor",
    "producer_manufacturer",
    "restaurant",
    "supplier_distributor",
    "wholesale_buyer"
  ]);
  const supplier = getBusinessModel("supplier_distributor");
  assert.ok(supplier.modules.some(module => module.code === "b2b_network" && module.status === "implemented"));
  assert.ok(supplier.modules.some(module => module.code === "procurement" && module.status === "implemented"));
  assert.ok(supplier.modules.some(module => module.code === "carrier_network" && module.status === "implemented"));
  assert.ok(supplier.modules.some(module => module.code === "logistics_dispatch" && module.status === "implemented"));
  assert.ok(supplier.modules.some(module => module.code === "inventory_goods_ledger" && module.status === "planned"));
  assert.equal(supplier.defaultModules.includes("inventory_ingredient_ledger"), false);
});

test("resuelve perfiles agrícolas y pecuarios usando lotes Agro, no inventario de ingredientes",()=>{
 for(const industryCode of ["crop_producer","livestock_producer","mixed_agro_producer"]){
  const profile=resolveBusinessModel({industryCode});
  assert.equal(profile.settings.inventoryMode,"none");
  for(const module of ["agro_production","agro_marketplace","agro_traceability","b2b_network"]) assert.ok(profile.enabledModules.includes(module));
 }
});
test("separa el perfil comprador mayorista del productor",()=>{
 const buyer=resolveBusinessModel({industryCode:"wholesale_buyer"});
 assert.ok(buyer.enabledModules.includes("agro_marketplace"));
 assert.ok(buyer.enabledModules.includes("b2b_network"));
 assert.equal(buyer.enabledModules.includes("agro_production"),false);
});
test("resuelve un modelo de cafetería con configuración normalizada", () => {
  const result = resolveBusinessModel({
    industryCode: "cafe",
    organizationStructure: "single_location",
    settings: {
      currencyCode: "MXN",
      timeZone: "America/Mexico_City",
      channels: ["pickup", "counter"],
      inventoryMode: "ingredients"
    }
  });
  assert.equal(result.industryCode, "cafe");
  assert.equal(result.structureStatus, "implemented");
  assert.deepEqual(result.settings.channels, ["counter", "pickup"]);
  assert.ok(result.enabledModules.includes("kitchen_kds"));
});

test("permite clasificar un grupo multi-sucursal y expone sus limitaciones", () => {
  const result = resolveBusinessModel({
    industryCode: "restaurant",
    organizationStructure: "multi_location"
  });
  assert.equal(result.structureStatus, "partial");
  assert.match(result.structureLimitation, /administración integral/);
});

test("aplica canales y modo de inventario por giro", () => {
  const restaurant = resolveBusinessModel({ industryCode: "restaurant" });
  assert.deepEqual(restaurant.settings.channels, ["counter","delivery","pickup","table_service"]);
  assert.equal(restaurant.settings.inventoryMode, "ingredients");

  const supplier = resolveBusinessModel({ industryCode: "supplier_distributor" });
  assert.deepEqual(supplier.settings.channels, ["wholesale"]);
  assert.equal(supplier.settings.inventoryMode, "none");
  assert.equal(supplier.enabledModules.includes("inventory_ingredient_ledger"), false);
});

test("impide ajustes de inventario incompatibles con los módulos del perfil", () => {
  assert.throws(
    () => resolveBusinessModel({ industryCode: "supplier_distributor", settings: { inventoryMode: "ingredients" } }),
    { code: "INVENTORY_MODULE_REQUIRED" }
  );
  assert.throws(
    () => resolveBusinessModel({ industryCode: "restaurant", settings: { inventoryMode: "none" } }),
    { code: "INVENTORY_MODE_CONFLICT" }
  );
});

test("permite habilitar los dominios económicos opcionales en un perfil proveedor", () => {
  const result = resolveBusinessModel({ industryCode: "supplier_distributor", enabledModules: ["procurement","carrier_network","logistics_dispatch","finance_cash_payments","b2b_network"] });
  for (const module of ["procurement","carrier_network","logistics_dispatch","finance_cash_payments","b2b_network"]) {
    assert.ok(result.enabledModules.includes(module));
    assert.equal(result.modules.find(item => item.code === module).status, "implemented");
  }
});

test("rechaza estructuras de franquicia que aún no tienen reglas ni permisos", () => {
  assert.throws(
    () => resolveBusinessModel({ industryCode: "restaurant", organizationStructure: "franchise" }),
    { code: "ORGANIZATION_STRUCTURE_NOT_IMPLEMENTED" }
  );
});

test("rechaza campos de configuración que no pertenecen al contrato versionado", () => {
  assert.throws(
    () => resolveBusinessModel({ industryCode: "cafe", settings: { arbitrarySql: "DROP TABLE" } }),
    { code: "UNKNOWN_MODEL_SETTING" }
  );
});

test("valida zona horaria, moneda, canales y modo de inventario", () => {
  assert.throws(() => resolveBusinessModel({ industryCode: "cafe", settings: { timeZone: "Not/AZone" } }), { code: "INVALID_TIME_ZONE" });
  assert.throws(() => resolveBusinessModel({ industryCode: "cafe", settings: { currencyCode: "mxn" } }), { code: "INVALID_CURRENCY" });
  assert.throws(() => resolveBusinessModel({ industryCode: "cafe", settings: { channels: ["counter", "counter"] } }), { code: "INVALID_CHANNELS" });
  assert.throws(() => resolveBusinessModel({ industryCode: "cafe", settings: { inventoryMode: "guess" } }), { code: "INVALID_INVENTORY_MODE" });
});


test("el servidor solo permite módulos implementados que estén habilitados en el perfil", async () => {
  const { assertBusinessModelModule } = await import("../src/index.mjs");
  const profile = resolveBusinessModel({ industryCode: "restaurant" });
  assert.equal(assertBusinessModelModule(profile, "catalog_basic"), true);
  assert.throws(
    () => assertBusinessModelModule(profile, "procurement"),
    { code: "MODULE_NOT_ENABLED", status: 403 }
  );
  assert.throws(
    () => assertBusinessModelModule(profile, "b2b_network"),
    { code: "MODULE_NOT_ENABLED", status: 403 }
  );
  const enabled = resolveBusinessModel({ industryCode: "restaurant", enabledModules: ["procurement","carrier_network","logistics_dispatch","finance_cash_payments","b2b_network"] });
  assert.equal(assertBusinessModelModule(enabled, "procurement"), true);
  assert.equal(assertBusinessModelModule(enabled, "b2b_network"), true);
  assert.throws(() => assertBusinessModelModule(enabled, "production_bom"), { code: "MODULE_NOT_IMPLEMENTED", status: 403 });
  assert.throws(
    () => assertBusinessModelModule({ ...profile, enabledModules: ["identity_access"] }, "catalog_basic"),
    { code: "MODULE_NOT_ENABLED", status: 403 }
  );
  assert.throws(
    () => assertBusinessModelModule(null, "catalog_basic"),
    { code: "BUSINESS_MODEL_NOT_CONFIGURED", status: 409 }
  );
});

test("rechaza inventario de mercancía o mixto mientras solo existe el ledger de ingredientes", () => {
  assert.throws(
    () => resolveBusinessModel({ industryCode: "supplier_distributor", settings: { inventoryMode: "goods" } }),
    { code: "INVENTORY_MODE_NOT_IMPLEMENTED", status: 403 }
  );
  assert.throws(
    () => resolveBusinessModel({ industryCode: "restaurant", settings: { inventoryMode: "mixed" } }),
    { code: "INVENTORY_MODE_NOT_IMPLEMENTED", status: 403 }
  );
});
