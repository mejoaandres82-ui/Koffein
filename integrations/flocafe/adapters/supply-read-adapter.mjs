const BASE_PATH = "/api/supplies";
const DEFAULT_PAGE_SIZE = 500;
const MAX_RECONCILIATION_PAGES = 100;
const QUANTITY_TOLERANCE = 1e-8;

export class FloCafeSupplyAdapterError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "FloCafeSupplyAdapterError";
    this.code = code;
    this.details = details;
  }
}

function isPrivateIpv4(hostname) {
  const parts = hostname.split(".");
  if (parts.length !== 4 || parts.some(part => !/^\d{1,3}$/.test(part))) return false;
  const octets = parts.map(Number);
  if (octets.some(value => value < 0 || value > 255)) return false;
  return octets[0] === 10 ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 192 && octets[1] === 168);
}

export function normalizeLocalFloCafeBaseUrl(value) {
  let url;
  try { url = new URL(value); }
  catch { throw new FloCafeSupplyAdapterError("INVALID_BASE_URL", "FloCafe base URL must be a valid absolute URL"); }

  const hostname = url.hostname.toLowerCase();
  const localHost = hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]" ||
    hostname === "flo.local" ||
    hostname.endsWith(".local") ||
    isPrivateIpv4(hostname);

  if (!["http:", "https:"].includes(url.protocol) || !localHost ||
      url.username || url.password || url.search || url.hash ||
      (url.pathname !== "/" && url.pathname !== "")) {
    throw new FloCafeSupplyAdapterError(
      "UNSAFE_BASE_URL",
      "FloCafe connector accepts only a local/LAN base URL without embedded credentials, path, query or fragment"
    );
  }
  return url.origin;
}

function normalizeUnit(value) {
  return String(value ?? "").trim().toLowerCase();
}

export function floCafeProcurementReasonMarker(idempotencyKey) {
  const key = safeText(idempotencyKey, "idempotencyKey");
  const marker = "KOFFEIN_OS_PROCUREMENT:" + key;
  if (marker.length > 500) {
    throw new FloCafeSupplyAdapterError("INVALID_ARGUMENT", "The procurement marker exceeds FloCafe's reason length limit");
  }
  return marker;
}

function safePositiveInteger(value, field) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new FloCafeSupplyAdapterError("INVALID_ARGUMENT", field + " must be a positive integer");
  }
  return number;
}

function safeText(value, field) {
  if (typeof value !== "string" || !value.trim() || value.length > 256) {
    throw new FloCafeSupplyAdapterError("INVALID_ARGUMENT", field + " must be non-empty text");
  }
  return value.trim();
}

function parseJson(text) {
  if (!text) return {};
  try { return JSON.parse(text); }
  catch { throw new FloCafeSupplyAdapterError("INVALID_RESPONSE", "FloCafe returned a non-JSON response"); }
}

function assertMovementShape(movement) {
  if (!movement || typeof movement !== "object" ||
      typeof movement.supply_id !== "string" ||
      !(movement.reference_type === null || typeof movement.reference_type === "string") ||
      !(movement.reference_id === null || typeof movement.reference_id === "string") ||
      typeof movement.movement_type !== "string" ||
      typeof movement.quantity_delta !== "number" ||
      typeof movement.unit !== "string" ||
      !Number.isFinite(movement.quantity_delta)) {
    throw new FloCafeSupplyAdapterError("INVALID_RESPONSE", "FloCafe supply movement response is missing required ledger fields");
  }
  return movement;
}

export function createFloCafeSupplyReadAdapter({
  baseUrl,
  getAccessToken,
  fetchImpl = globalThis.fetch
}) {
  const origin = normalizeLocalFloCafeBaseUrl(baseUrl);
  if (typeof getAccessToken !== "function") {
    throw new FloCafeSupplyAdapterError("TOKEN_PROVIDER_REQUIRED", "Provide an access-token callback; tokens are never persisted by this adapter");
  }
  if (typeof fetchImpl !== "function") {
    throw new FloCafeSupplyAdapterError("FETCH_UNAVAILABLE", "A fetch implementation is required");
  }

  async function request(path, { signal } = {}) {
    const target = new URL(path, origin);
    const supplyIdPath = target.pathname.startsWith(BASE_PATH + "/") &&
      target.pathname.slice(BASE_PATH.length + 1).length > 0 &&
      !target.pathname.slice(BASE_PATH.length + 1).includes("/");
    const allowedPath = target.pathname === BASE_PATH ||
      target.pathname === BASE_PATH + "/movements" ||
      supplyIdPath;
    if (target.origin !== origin || !allowedPath) {
      throw new FloCafeSupplyAdapterError("UNSAFE_PATH", "Only FloCafe supply read paths are permitted");
    }
    const token = await getAccessToken();
    if (typeof token !== "string" || !token.trim()) {
      throw new FloCafeSupplyAdapterError("AUTH_REQUIRED", "A current FloCafe staff access token is required");
    }

    let response;
    try {
      response = await fetchImpl(origin + path, {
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
      throw new FloCafeSupplyAdapterError(
        "TRANSPORT_UNAVAILABLE",
        "FloCafe supply ledger could not be reached",
        { cause: error instanceof Error ? error.message : "unknown" }
      );
    }

    const payload = parseJson(await response.text());
    if (!response.ok) {
      const code = payload?.code === "demo_mode" ? "DEMO_MODE_GUARD" : "FLOCAFE_HTTP_ERROR";
      throw new FloCafeSupplyAdapterError(code, "FloCafe rejected the supply ledger request", {
        status: response.status,
        error: typeof payload?.error === "string" ? payload.error : "request_failed"
      });
    }
    return payload;
  }

  async function listSupplies({ search, includeInactive = false, lowStock = false, signal } = {}) {
    const query = new URLSearchParams();
    if (search) query.set("search", safeText(search, "search"));
    if (includeInactive) query.set("include_inactive", "true");
    if (lowStock) query.set("low_stock", "true");
    const suffix = query.size ? "?" + query.toString() : "";
    const payload = await request(BASE_PATH + suffix, { signal });
    if (!Array.isArray(payload.supplies)) {
      throw new FloCafeSupplyAdapterError("INVALID_RESPONSE", "FloCafe supplies response must contain a supplies array");
    }
    return payload.supplies;
  }

  async function getSupply(supplyId, { signal } = {}) {
    const id = safeText(supplyId, "supplyId");
    const payload = await request(BASE_PATH + "/" + encodeURIComponent(id), { signal });
    if (!payload.supply || payload.supply.id !== id) {
      throw new FloCafeSupplyAdapterError("INVALID_RESPONSE", "FloCafe did not return the requested supply");
    }
    return payload.supply;
  }

  async function listSupplyMovements({ supplyId, movementType, search, beforeId, perPage = DEFAULT_PAGE_SIZE, signal } = {}) {
    const query = new URLSearchParams();
    if (supplyId) query.set("supply_id", safeText(supplyId, "supplyId"));
    if (movementType) query.set("movement_type", safeText(movementType, "movementType"));
    if (search) query.set("search", safeText(search, "search"));
    if (beforeId !== undefined) query.set("before_id", String(safePositiveInteger(beforeId, "beforeId")));
    query.set("per_page", String(Math.min(safePositiveInteger(perPage, "perPage"), DEFAULT_PAGE_SIZE)));
    const payload = await request(BASE_PATH + "/movements?" + query.toString(), { signal });
    if (!Array.isArray(payload.movements)) {
      throw new FloCafeSupplyAdapterError("INVALID_RESPONSE", "FloCafe movements response must contain a movements array");
    }
    return {
      movements: payload.movements.map(assertMovementShape),
      nextCursor: payload.nextCursor === undefined ? null : payload.nextCursor
    };
  }

  async function findMovementByIdempotencyKey({ supplyId, idempotencyKey, signal }) {
    const expectedSupplyId = safeText(supplyId, "supplyId");
    const expectedReason = floCafeProcurementReasonMarker(idempotencyKey);
    const found = [];
    let beforeId;
    let pages = 0;

    do {
      const page = await listSupplyMovements({
        supplyId: expectedSupplyId,
        ...(expectedReason.length <= 128 ? { search: expectedReason } : {}),
        beforeId,
        perPage: DEFAULT_PAGE_SIZE,
        signal
      });
      found.push(...page.movements.filter(item =>
        item.supply_id === expectedSupplyId &&
        item.reason === expectedReason
      ));
      beforeId = page.nextCursor;
      pages += 1;
      if (pages >= MAX_RECONCILIATION_PAGES && beforeId !== null) {
        throw new FloCafeSupplyAdapterError(
          "RECONCILIATION_PAGE_LIMIT",
          "The movement search reached its page limit; do not retry a stock write automatically"
        );
      }
    } while (beforeId !== null);

    if (found.length > 1) {
      throw new FloCafeSupplyAdapterError(
        "DUPLICATE_REMOTE_MOVEMENTS",
        "FloCafe already contains more than one movement with this Koffein idempotency marker",
        { count: found.length }
      );
    }
    return found[0] || null;
  }

  async function inspectStockPosting(event, { signal } = {}) {
    if (!event || typeof event !== "object") {
      throw new FloCafeSupplyAdapterError("INVALID_ARGUMENT", "A stock posting event is required");
    }
    const expectedReason = floCafeProcurementReasonMarker(event.idempotencyKey);
    const movement = await findMovementByIdempotencyKey({
      supplyId: event.supplyId,
      idempotencyKey: event.idempotencyKey,
      signal
    });
    if (!movement) {
      return {
        status: "NOT_FOUND_IN_CURRENT_LEDGER",
        safeToRetry: false,
        message: "Absence in this read snapshot is not proof that an earlier write was never committed."
      };
    }

    const expectedMovementType = event.movementType === "PURCHASE_RECEIPT" ? "receive" :
      event.movementType === "SUPPLIER_RETURN" ? "adjustment" : null;
    const expectedDelta = (event.quantityMilli / 1000) *
      (event.inventoryDirection === "DECREASE" ? -1 : event.inventoryDirection === "INCREASE" ? 1 : 0);
    const matches =
      expectedMovementType !== null &&
      movement.reason === expectedReason &&
      movement.movement_type === expectedMovementType &&
      normalizeUnit(movement.unit) === normalizeUnit(event.unit) &&
      Math.abs(movement.quantity_delta - expectedDelta) <= QUANTITY_TOLERANCE &&
      ((movement.reference_type === null && movement.reference_id === null) ||
        (movement.reference_type === "integration_supply_posting" &&
          movement.reference_id === "koffein:" + event.idempotencyKey));

    if (!matches) {
      throw new FloCafeSupplyAdapterError(
        "REMOTE_MOVEMENT_CONFLICT",
        "FloCafe contains a movement with the same idempotency marker but different type, unit or quantity",
        { movementId: movement.id }
      );
    }
    return {
      status: "FOUND_MATCHING_MOVEMENT",
      safeToRetry: false,
      referenceMode: movement.reference_type === "integration_supply_posting"
        ? "DURABLE_LEDGER_REFERENCE"
        : "LEGACY_REASON_MARKER",
      movement
    };
  }

  return Object.freeze({
    capabilities: Object.freeze({
      readSupplies: true,
      readMovements: true,
      inspectIdempotencyReasonMarker: true,
      writeMovements: false
    }),
    listSupplies,
    getSupply,
    listSupplyMovements,
    findMovementByIdempotencyKey,
    inspectStockPosting
  });
}
