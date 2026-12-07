import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const schema = readJson("../contracts/koffein-os/v1/core.schema.json");
const fixtures = readJson("../contracts/koffein-os/v1/demo-fixtures.json");

test("Core schema declares a versioned JSON Schema contract", () => {
  assert.equal(schema.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.match(schema.$id, /koffein-os\/v1\/core\.schema\.json$/);
});

test("all required domain contracts exist", () => {
  for (const name of ["Money","TenantContext","BranchContext","CatalogProduct","CommerceOffer","OrderLine","Order","Payment","RecipeIngredient","Recipe","InventoryMovement","KitchenTicket","EventEnvelope"]) {
    assert.ok(schema.$defs[name], name + " contract is required");
    assert.equal(schema.$defs[name].type, "object");
    assert.ok(Array.isArray(schema.$defs[name].required));
    assert.equal(schema.$defs[name].additionalProperties, false);
  }
});

test("catalog identity is separate from live price and availability", () => {
  const product = schema.$defs.CatalogProduct;
  assert.ok(!("price" in product.properties));
  assert.ok(!("availability" in product.properties));
  assert.ok(schema.$defs.CommerceOffer.properties.price);
  assert.ok(schema.$defs.CommerceOffer.properties.availability);
  assert.ok(schema.$defs.CommerceOffer.properties.authority);
});

test("orders and payments have independent state machines and environment labels", () => {
  assert.ok(schema.$defs.Order.properties.status.enum.includes("FULFILLED"));
  assert.ok(!schema.$defs.Order.properties.status.enum.includes("PAID"));
  assert.ok(schema.$defs.Payment.properties.status.enum.includes("CAPTURED"));
  assert.ok(schema.$defs.Payment.properties.environment.enum.includes("DEMO"));
  assert.ok(schema.$defs.Payment.properties.environment.enum.includes("SANDBOX"));
  assert.ok(schema.$defs.Payment.properties.environment.enum.includes("LIVE"));
});

test("inventory movements are idempotent and append-oriented", () => {
  const movement = schema.$defs.InventoryMovement;
  assert.ok(movement.required.includes("idempotencyKey"));
  assert.ok(movement.properties.movementType.enum.includes("ORDER_CONSUMPTION"));
  assert.ok(movement.properties.movementType.enum.includes("REVERSAL"));
});

test("tenant and branch scope are present across operational records", () => {
  for (const name of ["CatalogProduct","CommerceOffer","Order","Payment","Recipe","InventoryMovement","KitchenTicket","EventEnvelope"]) {
    const contract = schema.$defs[name];
    assert.ok(contract.required.includes("tenantId"), name + " must be tenant-scoped");
    if (name !== "CatalogProduct" && name !== "Recipe" && name !== "Payment") {
      assert.ok(contract.required.includes("branchId"), name + " must be branch-scoped");
    }
  }
});

test("all demo fixtures are explicitly synthetic and internally cross-reference the same tenant/order", () => {
  assert.equal(fixtures.tenant.environment, "DEMO");
  assert.equal(fixtures.tenant.dataLabel, "SIMULATION");
  assert.equal(fixtures.branch.tenantId, fixtures.tenant.tenantId);
  assert.equal(fixtures.product.tenantId, fixtures.tenant.tenantId);
  assert.equal(fixtures.offer.dataLabel, "SIMULATION");
  assert.equal(fixtures.order.dataLabel, "SIMULATION");
  assert.equal(fixtures.payment.environment, "DEMO");
  assert.equal(fixtures.payment.provider, "SIMULATOR");
  assert.equal(fixtures.payment.orderId, fixtures.order.orderId);
  assert.equal(fixtures.ticket.orderId, fixtures.order.orderId);
  assert.equal(fixtures.movement.referenceId, fixtures.order.orderId);
  assert.equal(fixtures.event.correlationId, fixtures.order.orderId);
  assert.equal(fixtures.movement.idempotencyKey.length > 0, true);
  assert.equal(fixtures.offer.authority, "DEMO_ADAPTER");
});

test("the synthetic demo never masquerades as live Koffein data", () => {
  const serialized = JSON.stringify(fixtures);
  assert.match(serialized, /demo-/);
  assert.doesNotMatch(serialized, /WOOCOMMERCE/);
  assert.doesNotMatch(serialized, /LIVE/);
});
