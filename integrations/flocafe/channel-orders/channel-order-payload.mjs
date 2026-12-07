const API_PATH = "/api/integrations/v1/channel-orders";
const KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/;
const EXTERNAL_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

export class KoffeinChannelBridgeError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "KoffeinChannelBridgeError";
    this.code = code;
    this.details = details;
  }
}

function fail(code, message, details) {
  throw new KoffeinChannelBridgeError(code, message, details);
}

function safeExternalId(value, field, pattern = KEY_PATTERN) {
  const text = String(value ?? "").trim();
  if (!pattern.test(text)) fail("INVALID_EXTERNAL_ID", field + " is not a valid stable external ID");
  return text;
}

function requiredText(value, field, maximum = 500) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maximum) {
    fail("INVALID_FIELD", field + " must be non-empty text within " + maximum + " characters");
  }
  return value.trim();
}

function positiveInteger(value, field) {
  if (!Number.isSafeInteger(value) || value < 1 || value > 99) {
    fail("INVALID_QUANTITY", field + " must be a whole number from 1 to 99");
  }
  return value;
}

export function validateChannelOrderRegistry(registry) {
  if (!registry || typeof registry !== "object" || !Array.isArray(registry.products) ||
      !Array.isArray(registry.variants) || !Array.isArray(registry.addons)) {
    fail("INVALID_MAPPING_REGISTRY", "Registry must contain products, variants and add-ons arrays");
  }
  if (registry.products.length !== 62) {
    fail("INVALID_MAPPING_REGISTRY", "V15 channel map must contain exactly 62 menu products");
  }

  const unique = (values, label) => {
    const keys = values.filter(value => value !== null && value !== undefined && value !== "");
    if (new Set(keys).size !== keys.length) {
      fail("DUPLICATE_MAPPING", "Duplicate " + label + " in channel mapping registry");
    }
  };

  unique(registry.products.map(item => item.koffeinMenuId), "Koffein menu ID");
  unique(registry.products.map(item => item.wooSlug), "WooCommerce slug");

  const approvedWooIds = [];
  for (const item of registry.products) {
    if (item.status === "UNMAPPED") {
      if (item.wooProductId !== null || item.wooProductType !== null || item.floCafeProductId !== null ||
          item.approvedBy !== null || item.approvedAt !== null) {
        fail("UNMAPPED_ROW_HAS_IDS", "An UNMAPPED product row cannot contain WooCommerce or FloCafe IDs", {
          koffeinMenuId: item.koffeinMenuId
        });
      }
    } else if (item.status === "APPROVED") {
      const id = Number(item.wooProductId);
      if (!Number.isSafeInteger(id) || id <= 0 ||
          !["simple", "variable"].includes(item.wooProductType) ||
          typeof item.floCafeProductId !== "string" || !item.floCafeProductId.trim() ||
          typeof item.approvedBy !== "string" || !item.approvedBy.trim() ||
          typeof item.approvedAt !== "string" || !Number.isFinite(Date.parse(item.approvedAt)) ||
          typeof item.evidence !== "string" || !item.evidence.trim()) {
        fail("APPROVED_PRODUCT_INCOMPLETE", "APPROVED product row is missing identity, type, evidence or approval metadata", {
          koffeinMenuId: item.koffeinMenuId
        });
      }
      approvedWooIds.push(id);
    } else if (item.status !== "BLOCKED") {
      fail("INVALID_PRODUCT_MAPPING_STATUS", "Product mapping status is not valid", {
        koffeinMenuId: item.koffeinMenuId
      });
    }
  }
  unique(approvedWooIds, "approved WooCommerce product ID");

  unique(registry.variants.map(item => item.wooVariationId), "WooCommerce variation ID");
  for (const item of registry.variants) {
    if (item.status === "APPROVED" && (
      !Number.isSafeInteger(Number(item.wooProductId)) || Number(item.wooProductId) <= 0 ||
      !Number.isSafeInteger(Number(item.wooVariationId)) || Number(item.wooVariationId) <= 0 ||
      typeof item.floCafeProductId !== "string" || !item.floCafeProductId.trim() ||
      typeof item.floCafeVariantId !== "string" || !item.floCafeVariantId.trim() ||
      typeof item.approvedBy !== "string" || !item.approvedBy.trim() ||
      typeof item.approvedAt !== "string" || !Number.isFinite(Date.parse(item.approvedAt))
    )) {
      fail("APPROVED_VARIATION_INCOMPLETE", "APPROVED variant mapping is incomplete");
    }
  }
  unique(registry.addons.map(item => String(item.wooProductId) + ":" + String(item.wooAddonId)), "WooCommerce add-on identity");
  for (const item of registry.addons) {
    if (item.status === "APPROVED" && (
      !Number.isSafeInteger(Number(item.wooProductId)) || Number(item.wooProductId) <= 0 ||
      !Number.isSafeInteger(Number(item.wooAddonId)) || Number(item.wooAddonId) <= 0 ||
      typeof item.floCafeAddonId !== "string" || !item.floCafeAddonId.trim() ||
      typeof item.approvedBy !== "string" || !item.approvedBy.trim() ||
      typeof item.approvedAt !== "string" || !Number.isFinite(Date.parse(item.approvedAt))
    )) {
      fail("APPROVED_ADDON_INCOMPLETE", "APPROVED add-on mapping is incomplete");
    }
  }

  if (registry.approval?.liveEnabled !== false) {
    fail("LIVE_BRIDGE_DISABLED", "The channel-order bridge cannot be enabled for live traffic");
  }
  if (registry.environment === "UNMAPPED" &&
      (registry.approval?.ownerApproved === true || registry.approval?.stagingVerified === true ||
       registry.products.some(item => item.status === "APPROVED"))) {
    fail("UNMAPPED_REGISTRY_APPROVED", "An UNMAPPED registry cannot claim owner approval or staging verification");
  }
  return true;
}

function normalizePosMappings(value) {
  const rows = Array.isArray(value) ? value : value && Array.isArray(value.data) ? value.data : null;
  if (!rows) fail("POS_MAPPINGS_REQUIRED", "A fresh FloCafe GET /mappings response with a data array is required");
  for (const [index, row] of rows.entries()) {
    if (!row || typeof row !== "object" ||
        typeof row.entity_type !== "string" ||
        typeof row.entity_id !== "string" ||
        typeof row.external_id !== "string" ||
        typeof row.in_sync !== "boolean") {
      fail("INVALID_POS_MAPPING", "FloCafe mapping row is missing entity_type, entity_id, external_id or in_sync", { index });
    }
  }
  return rows;
}

function ensureStagingApproval(registry) {
  if (!registry || registry.schemaVersion !== "1.0.0") {
    fail("INVALID_MAPPING_REGISTRY", "A Koffein/FloCafe mapping registry v1 is required");
  }
  if (registry.environment !== "STAGING") {
    fail("ENVIRONMENT_BLOCKED", "Channel order generation is available only for an explicitly approved STAGING registry");
  }
  if (registry.externalSystem !== "koffein") {
    fail("EXTERNAL_SYSTEM_MISMATCH", "FloCafe API key must be bound to external_system=koffein");
  }
  if (registry.approval?.ownerApproved !== true || registry.approval?.stagingVerified !== true ||
      registry.approval?.priceParityVerified !== true ||
      typeof registry.approval?.priceParityEvidence !== "string" ||
      !registry.approval.priceParityEvidence.trim() ||
      registry.dataLabel !== "STAGING_VERIFIED") {
    fail("MAPPING_APPROVAL_REQUIRED", "Owner approval, mapping verification and documented WooCommerce/POS price parity are required");
  }
  validateChannelOrderRegistry(registry);
  if (registry.approval?.liveEnabled === true) {
    fail("LIVE_BRIDGE_DISABLED", "This Koffein bridge module never enables live order submission");
  }
}

function mappingFor(posMappings, entityType, externalId) {
  const matches = posMappings.filter(item =>
    item.entity_type === entityType && item.external_id === externalId
  );
  if (matches.length > 1) fail("DUPLICATE_POS_MAPPING", "FloCafe returned duplicate mappings", { entityType, externalId });
  const mapping = matches[0];
  if (!mapping) fail("POS_MAPPING_MISSING", "No FloCafe mapping exists for " + externalId, { entityType, externalId });
  if (mapping.in_sync !== true) fail("POS_MAPPING_OUT_OF_SYNC", "FloCafe mapping changed since the last approved sync", { entityType, externalId });
  return requiredText(String(mapping.entity_id ?? ""), "FloCafe entity ID", 100);
}

function approvedProduct(registry, mappingRows, wooProductId, menuId) {
  const records = registry.products.filter(item =>
    Number(item.wooProductId) === wooProductId &&
    (menuId === undefined || menuId === null || item.koffeinMenuId === menuId)
  );
  if (records.length !== 1) {
    fail(records.length ? "AMBIGUOUS_PRODUCT_MAPPING" : "PRODUCT_MAPPING_MISSING",
      "WooCommerce product must have exactly one approved Koffein menu mapping",
      { wooProductId, menuId: menuId ?? null });
  }
  const record = records[0];
  if (record.status !== "APPROVED" || record.wooProductType === null) {
    fail("PRODUCT_NOT_APPROVED", "WooCommerce product mapping is not approved", { wooProductId });
  }
  const floProductId = mappingFor(mappingRows, "product", "woo-product:" + wooProductId);
  if (record.floCafeProductId !== floProductId) {
    fail("PRODUCT_MAPPING_MISMATCH", "Approved product ID does not match the current FloCafe mapping", { wooProductId });
  }
  return record;
}

function resolveVariant(registry, posMappings, productRecord, wooVariationId) {
  if (productRecord.wooProductType === "simple") {
    if (wooVariationId !== null && wooVariationId !== undefined && Number(wooVariationId) !== 0) {
      fail("UNEXPECTED_VARIATION", "A simple WooCommerce product cannot carry a variation ID");
    }
    return null;
  }
  if (productRecord.wooProductType !== "variable") {
    fail("UNKNOWN_PRODUCT_TYPE", "Only verified simple or variable WooCommerce products can be bridged");
  }
  const variationId = Number(wooVariationId);
  if (!Number.isSafeInteger(variationId) || variationId <= 0) {
    fail("VARIATION_REQUIRED", "A variable WooCommerce product must have a selected variation");
  }
  const variants = registry.variants.filter(item =>
    Number(item.wooVariationId) === variationId &&
    Number(item.wooProductId) === Number(productRecord.wooProductId)
  );
  if (variants.length !== 1 || variants[0].status !== "APPROVED") {
    fail("VARIATION_MAPPING_MISSING", "Selected WooCommerce variation has no approved FloCafe mapping", { variationId });
  }
  const posId = mappingFor(posMappings, "product_variant", "woo-variation:" + variationId);
  if (variants[0].floCafeVariantId !== posId || variants[0].floCafeProductId !== productRecord.floCafeProductId) {
    fail("VARIATION_MAPPING_MISMATCH", "Variation mapping does not match its approved parent product", { variationId });
  }
  return posId;
}

function resolveAddons(registry, posMappings, lineAddons, wooProductId) {
  if (lineAddons === undefined || lineAddons === null) return [];
  if (!Array.isArray(lineAddons) || lineAddons.length > 20) {
    fail("INVALID_ADDONS", "A line can contain at most 20 explicitly mapped add-ons");
  }
  return lineAddons.map((addon, index) => {
    const addonId = Number(addon.wooAddonId);
    if (!Number.isSafeInteger(addonId) || addonId <= 0) {
      fail("INVALID_ADDON_ID", "WooCommerce add-on IDs must be positive integers", { index });
    }
    const quantity = addon.quantity === undefined ? 1 : positiveInteger(addon.quantity, "addon quantity");
    const record = registry.addons.find(item =>
      Number(item.wooAddonId) === addonId &&
      Number(item.wooProductId) === wooProductId &&
      item.status === "APPROVED"
    );
    if (!record) fail("ADDON_MAPPING_MISSING", "Add-on has no approved FloCafe mapping", { addonId });
    const floAddonId = mappingFor(posMappings, "addon", "woo-addon:" + addonId);
    if (record.floCafeAddonId !== floAddonId) {
      fail("ADDON_MAPPING_MISMATCH", "Add-on mapping does not match the approved registry", { addonId });
    }
    return { id: floAddonId, quantity };
  });
}

/**
 * Build a FloCafe external channel-order request.
 *
 * This function has no network access and never sends the request. It accepts
 * only unpaid WooCommerce orders, uses current POS mappings, excludes all
 * money/payment fields, and returns an Idempotency-Key that must be reused
 * unchanged for retries.
 */
export function buildFloCafeChannelOrderRequest({ order, registry, posMappings }) {
  ensureStagingApproval(registry);
  const mappingRows = normalizePosMappings(posMappings);

  if (!order || typeof order !== "object") fail("INVALID_ORDER", "A WooCommerce order object is required");
  const externalOrderId = safeExternalId(order.id, "WooCommerce order ID", EXTERNAL_KEY_PATTERN);
  if (!["pending", "on-hold"].includes(order.status)) {
    fail("ORDER_STATUS_BLOCKED", "Only unpaid pending/on-hold orders can enter the cashier-review channel");
  }
  if (order.payment_status !== "unpaid" || order.transaction_id) {
    fail("PAYMENT_ALREADY_COLLECTED", "This bridge cannot ingest paid orders or orders with a payment transaction");
  }
  if (order.payment_method && order.payment_method !== "not_required") {
    fail("PAYMENT_METHOD_PRESENT", "A payment method must not be configured on a pay-later channel order");
  }

  const fulfillment = order.fulfillment || {};
  const orderType = fulfillment.type;
  if (!["dine_in", "takeaway", "delivery"].includes(orderType)) {
    fail("INVALID_ORDER_TYPE", "Fulfillment type must be selected explicitly");
  }
  if (orderType === "delivery") {
    fail("DELIVERY_ADDRESS_NOT_SUPPORTED", "FloCafe channel orders do not accept a delivery address; delivery remains blocked until an approved address-handling contract exists");
  }
  const posTableId = fulfillment.posTableId == null ? null : requiredText(String(fulfillment.posTableId), "POS table ID", 100);
  if (orderType === "dine_in" && !posTableId) {
    fail("POS_TABLE_REQUIRED", "Dine-in channel orders require a real active FloCafe table ID");
  }
  if (orderType === "dine_in" && (
    registry.fulfillment?.dineInTableMappingStatus !== "STAGING_VERIFIED" ||
    !Array.isArray(registry.fulfillment.posTableIds) ||
    !registry.fulfillment.posTableIds.includes(posTableId)
  )) {
    fail("POS_TABLE_MAPPING_REQUIRED", "Dine-in table must be verified in the staging mapping registry");
  }
  if (orderType !== "dine_in" && posTableId) {
    fail("UNEXPECTED_POS_TABLE", "Only dine-in orders can include a POS table ID");
  }

  if (!Array.isArray(order.line_items) || order.line_items.length < 1 || order.line_items.length > 50) {
    fail("INVALID_LINE_ITEMS", "WooCommerce order must contain 1 to 50 item lines");
  }

  const items = order.line_items.map((line, index) => {
    const wooProductId = Number(line.product_id);
    if (!Number.isSafeInteger(wooProductId) || wooProductId <= 0) {
      fail("INVALID_WOO_PRODUCT_ID", "Every line must contain a real WooCommerce product ID", { index });
    }
    const menuId = line.koffeinMenuId == null ? null : requiredText(line.koffeinMenuId, "Koffein menu ID", 100);
    const productRecord = approvedProduct(registry, mappingRows, wooProductId, menuId);
    const quantity = positiveInteger(Number(line.quantity), "line quantity");
    const variantId = resolveVariant(registry, mappingRows, productRecord, line.variation_id);
    const addons = resolveAddons(registry, mappingRows, line.addons, wooProductId);
    const specialInstructions = line.specialInstructions == null
      ? undefined
      : requiredText(line.specialInstructions, "special instructions", 500);

    return {
      product_id: productRecord.floCafeProductId,
      ...(variantId ? { variant_id: variantId } : {}),
      quantity,
      ...(specialInstructions ? { special_instructions: specialInstructions } : {}),
      ...(addons.length ? { addons } : {})
    };
  });

  const gatewayOrderId = "koffein-woo-" + externalOrderId;
  if (gatewayOrderId.length > 100) {
    fail("GATEWAY_ORDER_ID_TOO_LONG", "FloCafe gateway_order_id is limited to 100 characters");
  }
  const payload = {
    gateway_order_id: gatewayOrderId,
    order_type: orderType,
    ...(posTableId ? { table_id: posTableId } : {}),
    items,
    ...(order.note ? { note: requiredText(order.note, "order note", 500) } : {})
  };

  const customer = order.customer || {};
  if (order.customerConsent === true) {
    const name = [customer.first_name, customer.last_name].filter(Boolean).join(" ").trim();
    const phone = typeof customer.phone === "string" ? customer.phone.trim() : "";
    if (name || phone) {
      payload.customer = {
        ...(name ? { name: requiredText(name, "customer name", 80) } : {}),
        ...(phone ? { phone: requiredText(phone, "customer phone", 30) } : {})
      };
    }
  }

  const idempotencyKey = "koffein-woo-order-" + externalOrderId;
  if (idempotencyKey.length > 128) fail("IDEMPOTENCY_KEY_TOO_LONG", "WooCommerce order ID cannot form a valid idempotency key");

  return Object.freeze({
    method: "POST",
    path: API_PATH,
    headers: Object.freeze({ "Idempotency-Key": idempotencyKey }),
    body: Object.freeze(payload),
    mode: "STAGING_DRY_RUN_ONLY",
    networkSubmitted: false
  });
}

export function assertChannelOrderPayloadHasNoMoneyOrPayment(payload) {
  const body = payload?.body ?? payload;
  if (!body || typeof body !== "object") fail("INVALID_PAYLOAD", "A channel order payload is required");
  const forbidden = [
    "price", "prices", "subtotal", "total", "tax", "tax_amount", "discount",
    "payment", "payments", "payment_method", "payment_status", "transaction_id",
    "currency", "stock", "stock_quantity", "available"
  ];
  const found = [];
  function walk(value, prefix = "") {
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? prefix + "." + key : key;
      if (forbidden.includes(key.toLowerCase())) found.push(path);
      walk(child, path);
    }
  }
  walk(body);
  if (found.length) fail("FORBIDDEN_COMMERCE_FIELDS", "Channel-order payload must not carry price, payment, stock or tax fields", { fields: found });
  return true;
}
