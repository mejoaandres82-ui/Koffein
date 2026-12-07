import { normalizeLocalFloCafeBaseUrl } from "../adapters/supply-read-adapter.mjs";

const API_PREFIX = "/api/integrations/v1";
const PAGE_SIZE = 100;
const MAX_PAGES = 100;

export class FloCafeChannelReadError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "FloCafeChannelReadError";
    this.code = code;
    this.details = details;
  }
}

function fail(code, message, details) {
  throw new FloCafeChannelReadError(code, message, details);
}

function parseJson(text) {
  try { return JSON.parse(text || "{}"); }
  catch { fail("INVALID_RESPONSE", "FloCafe returned a non-JSON integration response"); }
}

function positiveFractionDigits(value) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 6) {
    fail("INVALID_RESPONSE", "FloCafe currency fraction_digits is missing or invalid");
  }
  return value;
}

function validateMapping(row, index) {
  if (!row || typeof row !== "object" ||
      typeof row.entity_type !== "string" ||
      typeof row.entity_id !== "string" ||
      typeof row.external_id !== "string" ||
      typeof row.in_sync !== "boolean") {
    fail("INVALID_MAPPING", "FloCafe mapping row is incomplete", { index });
  }
  return row;
}

function validateProduct(product, index) {
  if (!product || typeof product !== "object" ||
      typeof product.id !== "string" ||
      typeof product.name !== "string" ||
      typeof product.price !== "number" || !Number.isFinite(product.price) || product.price < 0 ||
      typeof product.available !== "boolean" ||
      !Array.isArray(product.variants)) {
    fail("INVALID_PRODUCT", "FloCafe product response is incomplete", { index });
  }
  for (const [variantIndex, variant] of product.variants.entries()) {
    if (!variant || typeof variant.id !== "string" ||
        typeof variant.price !== "number" || !Number.isFinite(variant.price) || variant.price < 0 ||
        typeof variant.available !== "boolean" ||
        !(variant.online_price === null || variant.online_price === undefined ||
          (typeof variant.online_price === "number" && Number.isFinite(variant.online_price) && variant.online_price >= 0))) {
      fail("INVALID_PRODUCT_VARIANT", "FloCafe product variant response is incomplete", {
        productId: product.id, variantIndex
      });
    }
  }
  return product;
}

function validateTable(table, index) {
  if (!table || typeof table !== "object" || typeof table.id !== "string" ||
      typeof table.number !== "string" || typeof table.available !== "boolean" ||
      typeof table.status !== "string") {
    fail("INVALID_TABLE", "FloCafe table response is incomplete", { index });
  }
  return table;
}

function validateAddonGroup(group, index) {
  if (!group || typeof group !== "object" || typeof group.id !== "string" ||
      typeof group.name !== "string" || !Array.isArray(group.addons)) {
    fail("INVALID_ADDON_GROUP", "FloCafe add-on group response is incomplete", { index });
  }
  for (const [addonIndex, addon] of group.addons.entries()) {
    if (!addon || typeof addon.id !== "string" || typeof addon.name !== "string" ||
        typeof addon.price !== "number" || !Number.isFinite(addon.price) || addon.price < 0 ||
        typeof addon.available !== "boolean") {
      fail("INVALID_ADDON", "FloCafe add-on response is incomplete", { groupId: group.id, addonIndex });
    }
  }
  return group;
}

export function createFloCafeChannelReadAdapter({
  baseUrl,
  getAccessToken,
  fetchImpl = globalThis.fetch
}) {
  const origin = normalizeLocalFloCafeBaseUrl(baseUrl);
  if (typeof getAccessToken !== "function") {
    fail("TOKEN_PROVIDER_REQUIRED", "An API key provider callback is required");
  }
  if (typeof fetchImpl !== "function") {
    fail("FETCH_UNAVAILABLE", "A fetch implementation is required");
  }

  async function request(path, { signal } = {}) {
    const target = new URL(path, origin);
    const allowed = new Set([
      API_PREFIX + "/mappings",
      API_PREFIX + "/products",
      API_PREFIX + "/addon-groups",
      API_PREFIX + "/tables"
    ]);
    if (target.origin !== origin || !allowed.has(target.pathname)) {
      fail("UNSAFE_PATH", "Only allow-listed FloCafe integration read routes are permitted");
    }
    const token = await getAccessToken();
    if (typeof token !== "string" || !token.trim()) {
      fail("AUTH_REQUIRED", "A current FloCafe Integration API key is required");
    }

    let response;
    try {
      response = await fetchImpl(target.toString(), {
        method: "GET",
        headers: {
          Authorization: "Bearer " + token,
          Accept: "application/json"
        },
        cache: "no-store",
        redirect: "error",
        signal
      });
    } catch (error) {
      throw new FloCafeChannelReadError("TRANSPORT_UNAVAILABLE", "FloCafe integration API could not be reached", {
        cause: error instanceof Error ? error.message : "unknown"
      });
    }

    const payload = parseJson(await response.text());
    if (!response.ok) {
      const apiError = payload?.error;
      const code = apiError?.code === "demo_mode" ? "DEMO_MODE_GUARD" :
        apiError?.code === "missing_scope" ? "MISSING_SCOPE" : "FLOCAFE_HTTP_ERROR";
      throw new FloCafeChannelReadError(code, "FloCafe rejected the integration read request", {
        status: response.status,
        error: typeof apiError?.message === "string" ? apiError.message : "request_failed",
        scope: apiError?.details?.scope
      });
    }
    return payload;
  }

  async function getMappings({ signal } = {}) {
    const payload = await request(API_PREFIX + "/mappings", { signal });
    if (!Array.isArray(payload.data)) {
      fail("INVALID_RESPONSE", "FloCafe GET /mappings must return a data array");
    }
    const data = payload.data.map(validateMapping);
    return Object.freeze({ data, capturedAt: new Date().toISOString() });
  }

  async function listPages(path, validateRow, { signal, maxPages = MAX_PAGES } = {}) {
    const data = [];
    let cursor = null;
    let currency = null;
    let fractionDigits = null;
    let pageCount = 0;

    do {
      const query = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (cursor) query.set("cursor", cursor);
      const payload = await request(path + "?" + query.toString(), { signal });
      if (!Array.isArray(payload.data)) {
        fail("INVALID_RESPONSE", "FloCafe paginated response must include a data array", { path });
      }
      data.push(...payload.data.map(validateRow));
      if (payload.currency !== undefined) {
        if (typeof payload.currency !== "string" || !/^[A-Z]{3}$/.test(payload.currency)) {
          fail("INVALID_RESPONSE", "FloCafe returned an invalid currency", { path });
        }
        if (currency !== null && currency !== payload.currency) {
          fail("CURRENCY_CHANGED_DURING_SNAPSHOT", "FloCafe currency changed between pages");
        }
        currency = payload.currency;
      }
      if (payload.fraction_digits !== undefined) {
        const digits = positiveFractionDigits(payload.fraction_digits);
        if (fractionDigits !== null && fractionDigits !== digits) {
          fail("CURRENCY_CHANGED_DURING_SNAPSHOT", "FloCafe currency precision changed between pages");
        }
        fractionDigits = digits;
      }
      cursor = payload.next_cursor ?? null;
      if (cursor !== null && (typeof cursor !== "string" || cursor.length > 64)) {
        fail("INVALID_CURSOR", "FloCafe returned an invalid next_cursor");
      }
      pageCount += 1;
      if (pageCount >= maxPages && cursor !== null) {
        fail("PAGE_LIMIT", "FloCafe read snapshot exceeded the configured page limit", { path, maxPages });
      }
    } while (cursor !== null);

    return { data, currency, fractionDigits, pageCount, capturedAt: new Date().toISOString() };
  }

  async function listProducts(options = {}) {
    const result = await listPages(API_PREFIX + "/products", validateProduct, options);
    if (result.currency === null || result.fractionDigits === null) {
      fail("INVALID_RESPONSE", "FloCafe product pages must include currency and fraction_digits");
    }
    return result;
  }

  async function listAddonGroups(options = {}) {
    return listPages(API_PREFIX + "/addon-groups", validateAddonGroup, options);
  }

  async function listTables(options = {}) {
    return listPages(API_PREFIX + "/tables", validateTable, options);
  }

  async function captureSnapshot({ includeTables = false, includeAddonGroups = true, signal } = {}) {
    const [mappings, products, addonGroups, tables] = await Promise.all([
      getMappings({ signal }),
      listProducts({ signal }),
      includeAddonGroups ? listAddonGroups({ signal }) : Promise.resolve(null),
      includeTables ? listTables({ signal }) : Promise.resolve(null)
    ]);
    return Object.freeze({
      environment: "STAGING_READ_ONLY",
      source: "FLOCAFE_INTEGRATION_API",
      capturedAt: new Date().toISOString(),
      mappings: mappings.data,
      products: products.data,
      currency: products.currency,
      fractionDigits: products.fractionDigits,
      addonGroups: addonGroups?.data ?? null,
      tables: tables?.data ?? null,
      writesEnabled: false
    });
  }

  return Object.freeze({
    capabilities: Object.freeze({
      readMappings: true,
      readProducts: true,
      readAddonGroups: true,
      readTables: true,
      writeOrders: false,
      writeMenu: false,
      writePayments: false,
      writeInventory: false
    }),
    getMappings,
    listProducts,
    listAddonGroups,
    listTables,
    captureSnapshot
  });
}
