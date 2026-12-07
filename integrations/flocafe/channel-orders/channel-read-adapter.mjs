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
      !(typeof table.number === "string" || (typeof table.number === "number" && Number.isFinite(table.number))) ||
      typeof table.available !== "boolean" ||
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

function decimalToMinorUnits(value, fractionDigits) {
  if (!Number.isSafeInteger(fractionDigits) || fractionDigits < 0 || fractionDigits > 6) {
    fail("INVALID_PRICE_PRECISION", "Price fraction digits must be from 0 to 6");
  }
  const text = typeof value === "number" && Number.isFinite(value) ? String(value) : String(value ?? "");
  const match = /^(\\d+)(?:\\.(\\d+))?$/.exec(text);
  if (!match) fail("INVALID_POS_PRICE", "FloCafe POS price must be a non-negative decimal number");
  const whole = match[1];
  const fraction = match[2] ?? "";
  if (fraction.length > fractionDigits && /[^0]/.test(fraction.slice(fractionDigits))) {
    fail("POS_PRICE_PRECISION_LOSS", "FloCafe POS price has more precision than the currency supports");
  }
  const normalizedFraction = fraction.slice(0, fractionDigits).padEnd(fractionDigits, "0");
  const factor = 10n ** BigInt(fractionDigits);
  const result = BigInt(whole) * factor + BigInt(normalizedFraction || "0");
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) {
    fail("PRICE_OVERFLOW", "Price exceeds safe integer minor-unit precision");
  }
  return Number(result);
}

export function compareWooToFloCafePriceParity({
  wooPriceMinor,
  wooCurrency,
  wooFractionDigits,
  wooTaxBasis,
  floCafePrice,
  floCafeCurrency,
  floCafeFractionDigits,
  floCafeTaxBasis
}) {
  const validBasis = value => value === "INCLUSIVE" || value === "EXCLUSIVE";
  if (!validBasis(wooTaxBasis) || !validBasis(floCafeTaxBasis)) {
    return { status: "UNVERIFIED", reason: "TAX_DISPLAY_BASIS_UNKNOWN" };
  }
  if (wooTaxBasis !== floCafeTaxBasis) {
    return {
      status: "MISMATCH",
      reason: "TAX_DISPLAY_BASIS_MISMATCH",
      wooTaxBasis,
      floCafeTaxBasis
    };
  }
  if (typeof wooCurrency !== "string" || !/^[A-Z]{3}$/.test(wooCurrency) ||
      typeof floCafeCurrency !== "string" || !/^[A-Z]{3}$/.test(floCafeCurrency) ||
      wooCurrency !== floCafeCurrency) {
    return {
      status: "MISMATCH",
      reason: "CURRENCY_MISMATCH",
      wooCurrency: wooCurrency ?? null,
      floCafeCurrency: floCafeCurrency ?? null
    };
  }
  if (!Number.isSafeInteger(wooFractionDigits) || wooFractionDigits < 0 || wooFractionDigits > 6 ||
      wooFractionDigits !== floCafeFractionDigits) {
    return {
      status: "MISMATCH",
      reason: "CURRENCY_PRECISION_MISMATCH",
      wooFractionDigits,
      floCafeFractionDigits
    };
  }
  const wooText = String(wooPriceMinor ?? "");
  if (!/^\\d+$/.test(wooText)) {
    return { status: "UNVERIFIED", reason: "WOO_PRICE_MINOR_UNAVAILABLE" };
  }
  const wooMinor = Number(wooText);
  if (!Number.isSafeInteger(wooMinor) || wooMinor < 0) {
    return { status: "UNVERIFIED", reason: "WOO_PRICE_MINOR_INVALID" };
  }
  let floCafeMinor;
  try {
    floCafeMinor = decimalToMinorUnits(floCafePrice, floCafeFractionDigits);
  } catch (error) {
    return {
      status: "UNVERIFIED",
      reason: error instanceof Error && "code" in error ? error.code : "POS_PRICE_INVALID"
    };
  }
  return {
    status: wooMinor === floCafeMinor ? "MATCH" : "MISMATCH",
    reason: wooMinor === floCafeMinor ? "EXACT_MINOR_UNIT_MATCH" : "PRICE_MISMATCH",
    currency: wooCurrency,
    fractionDigits: wooFractionDigits,
    taxBasis: wooTaxBasis,
    wooPriceMinor: wooMinor,
    floCafePriceMinor: floCafeMinor,
    deltaMinor: floCafeMinor - wooMinor
  };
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
    if (addonGroups && (
      addonGroups.currency !== products.currency ||
      addonGroups.fractionDigits !== products.fractionDigits
    )) {
      fail("CURRENCY_CHANGED_DURING_SNAPSHOT", "FloCafe product and add-on group money metadata do not match");
    }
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
