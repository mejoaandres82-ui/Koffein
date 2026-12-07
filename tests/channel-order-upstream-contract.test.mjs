import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ROOT = new URL("../upstream/flocafe/", import.meta.url);
function upstream(path) {
  return readFileSync(new URL(path, ROOT), "utf8");
}

function routeBlock(source, routePath) {
  const marker = `path: '${routePath}'`;
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `route ${routePath} exists`);
  const next = source.indexOf(String.fromCharCode(10) + "  },", start);
  return source.slice(start, next < 0 ? source.length : next);
}

test("pinned FloCafe exposes the expected channel-order route and exact payload fields", () => {
  const route = upstream("main/routes/integration-api.ts");
  const shared = upstream("shared/channel-orders.ts");
  const start = route.indexOf("path: '/channel-orders'");
  assert.ok(start >= 0, "channel-order route exists");
  const routeBlock = route.slice(start, start + 2200);
  for (const field of ["scope: 'orders:write'", "gateway_order_id", "order_type", "table_id", "customer:", "items:", "product_id", "variant_id", "special_instructions", "addons:"]) {
    assert.ok(routeBlock.includes(field), "route exposes " + field);
  }
  assert.ok(routeBlock.includes("submitChannelOrder(context, req.body)"));
  for (const field of ["'dine_in'", "'takeaway'", "'delivery'"]) {
    assert.ok(routeBlock.includes(field) || shared.includes(field));
  }
  assert.ok(shared.includes("gatewayOrderId: 100"));
  assert.ok(shared.includes("items: 50"));
  assert.ok(shared.includes("quantity: 99"));
  assert.ok(shared.includes("addonsPerItem: 20"));
});

test("all external write routes require Idempotency-Key and persist replay fingerprints", () => {
  const route = upstream("main/routes/integration-api.ts");
  assert.ok(route.includes("requireIdempotencyKey(req.get('Idempotency-Key'))"));
  assert.ok(route.includes("runIdempotent("));
  assert.ok(route.includes("requestFingerprint(req.method, req.path, req.body)"));
  assert.ok(route.includes("inTurn(key.externalSystem"));
});

test("FloCafe binds source from the API key and rejects pay-now/manual payment", () => {
  const orders = upstream("main/services/integrations/orders.ts");
  assert.ok(orders.includes("api:${context.key.externalSystem}"));
  assert.ok(orders.includes("raw.source !== undefined && raw.source !== boundSource"));
  assert.ok(orders.includes("raw.payment_intent === 'pay_now' || raw.manual_method_id !== undefined"));
  assert.ok(orders.includes("raw.source = boundSource"));
});

test("FloCafe integration API is disabled in built-in Demo mode", () => {
  const route = upstream("main/routes/integration-api.ts");
  assert.ok(route.includes("if (isDemoMode())"));
  assert.ok(route.includes("'demo_mode'"));
});

test("FloCafe channel inbox deduplicates source plus gateway_order_id and prices from POS", () => {
  const service = upstream("main/services/channel-orders.ts");
  assert.ok(service.includes("SELECT * FROM channel_orders WHERE source = ? AND gateway_order_id = ?"));
  assert.ok(service.includes(".get(submission.source, submission.gateway_order_id)"));
  assert.ok(service.includes("estimate(submission.items)"));
  assert.ok(service.includes("getTenantCurrency()"));
  assert.ok(service.includes("submission.payment_intent === 'pay_now' ? 'pay_now_pending' : 'pay_later'"));
  assert.ok(service.includes("status = 'pending_review'"));
});

test("FloCafe API key scopes are least-privilege and bound to an accountable staff user", () => {
  const integrations = upstream("shared/integrations.ts");
  const keys = upstream("main/services/integrations/keys.ts");
  assert.ok(integrations.includes("'orders:write': 'orders.create'"));
  assert.ok(integrations.includes("'menu:read': 'catalog.view'"));
  assert.ok(integrations.includes("'tables:read': 'tables.view'"));
  assert.ok(integrations.includes("'payments:record': 'payments.take'"));
  assert.ok(integrations.includes("SENSITIVE_SCOPES"));
  assert.ok(keys.includes("external_system: unknown"));
  assert.ok(/normalizeScopes\(value:\s*unknown,\s*actorId:\s*string\)/.test(keys));
  assert.ok(keys.includes("hasPermission(actorId, permission)"));
  assert.ok(keys.includes("EXTERNAL_SYSTEM_PATTERN"));
});

test("FloCafe mapping API returns typed mappings with in_sync drift detection", () => {
  const route = upstream("main/routes/integration-api.ts");
  const menuSync = upstream("main/services/integrations/menu-sync.ts");
  assert.ok(route.includes("path: '/mappings'"));
  assert.ok(route.includes("scope: 'menu:read'"));
  assert.ok(menuSync.includes("export function listMappings(system: string)"));
  assert.ok(menuSync.includes("entity_type: row.entity_type"));
  assert.ok(menuSync.includes("entity_id: row.entity_id"));
  assert.ok(menuSync.includes("external_id: row.external_id"));
  assert.ok(menuSync.includes("in_sync: entityHash(row.entity_type, row.entity_id) === row.last_synced_hash"));
});


test("pinned FloCafe read routes expose mappings, POS products, add-ons and optional dining tables",()=>{
  const route=upstream("main/routes/integration-api.ts");
  const read=upstream("main/services/integrations/read.ts");
  const mappingRoute=routeBlock(route, "/mappings");
  const productsRoute=routeBlock(route, "/products");
  const addonRoute=routeBlock(route, "/addon-groups");
  const tablesRoute=routeBlock(route, "/tables");

  assert.ok(mappingRoute.includes("scope: 'menu:read'"));
  assert.ok(mappingRoute.includes("listMappings(key.externalSystem)"));
  assert.ok(productsRoute.includes("scope: 'menu:read'"));
  assert.ok(productsRoute.includes("query: pageQuery"));
  assert.ok(productsRoute.includes("listProducts(parsePage(req.query), key.scopes)"));
  assert.ok(addonRoute.includes("scope: 'menu:read'"));
  assert.ok(addonRoute.includes("listAddonGroups(parsePage(req.query))"));
  assert.ok(tablesRoute.includes("scope: 'tables:read'"));
  assert.ok(tablesRoute.includes("listTables(parsePage(req.query))"));
  assert.ok(read.includes("export function listProducts"));
  assert.ok(read.includes("export function listAddonGroups"));
  assert.ok(read.includes("export function listTables"));
});

test("channel order estimated subtotal uses POS product/variant/add-on price, not Woo price or online_price",()=>{
  const service=upstream("main/services/channel-orders.ts");
  const start=service.indexOf("function estimate(items: ChannelOrderItem[])");
  const end=service.indexOf("function parseSubmission",start);
  const estimate=service.slice(start,end);
  assert.ok(estimate.includes("SELECT price FROM products WHERE id = ?"));
  assert.ok(estimate.includes("SELECT price FROM product_variants WHERE id = ?"));
  assert.ok(estimate.includes("SELECT price FROM addons WHERE id = ?"));
  assert.ok(estimate.includes("variant.get(item.variant_id)"));
  assert.ok(estimate.includes("product.get(item.product_id)"));
  assert.ok(!estimate.includes("online_price"));
});
