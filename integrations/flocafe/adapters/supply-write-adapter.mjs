import { normalizeLocalFloCafeBaseUrl } from "./supply-read-adapter.mjs";

const API_PREFIX = "/api/integrations/v1";
const OPENAPI_PATH = API_PREFIX + "/openapi.json";
const ATOMIC_MODE = "transactional-ledger-v1";
const LEDGER_REFERENCE = "integration_supply_posting";

export class FloCafeSupplyWriteError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "FloCafeSupplyWriteError";
    this.code = code;
    this.details = details;
  }
}

function fail(code, message, details) {
  throw new FloCafeSupplyWriteError(code, message, details);
}

function parseJson(text, label) {
  try { return JSON.parse(text || "{}"); }
  catch { fail("INVALID_RESPONSE", label + " returned a non-JSON response"); }
}

function safeEventText(value, field, max = 160) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    fail("INVALID_EVENT", field + " must be non-empty text");
  }
  return value.trim();
}

function safeIdempotencyKey(value) {
  if (typeof value !== "string" || !/^[\x21-\x7e]{1,128}$/.test(value)) {
    fail("INVALID_IDEMPOTENCY_KEY", "Procurement event idempotencyKey must be 1–128 printable ASCII characters");
  }
  return value;
}

function requireStagingApproval(approval, expectedExternalSystem) {
  if (!approval || approval.ownerApproved !== true ||
      approval.stagingVerified !== true ||
      approval.liveEnabled !== false ||
      approval.dataLabel !== "STAGING_VERIFIED" ||
      approval.externalSystem !== expectedExternalSystem) {
    fail("STAGING_APPROVAL_REQUIRED",
      "Posting requires owner-approved STAGING_VERIFIED configuration with live writes disabled");
  }
}

function requireApprovedSupplyMapping(approval, supplyId, expectedBaseUnit) {
  const mappings = approval?.supplyMappings;
  const mapping = mappings && Object.prototype.hasOwnProperty.call(mappings, supplyId)
    ? mappings[supplyId]
    : null;
  if (!mapping || mapping.status !== "APPROVED" ||
      mapping.supplyId !== supplyId ||
      typeof mapping.approvedBy !== "string" || !mapping.approvedBy.trim() ||
      typeof mapping.approvedAt !== "string" || !Number.isFinite(Date.parse(mapping.approvedAt)) ||
      typeof mapping.evidence !== "string" || !mapping.evidence.trim()) {
    fail("SUPPLY_MAPPING_REQUIRED",
      "The exact FloCafe supply ID must have an owner-approved mapping with verifier, timestamp and evidence");
  }
  if (typeof mapping.baseUnit !== "string" ||
      mapping.baseUnit.trim().toLowerCase() !== expectedBaseUnit) {
    fail("SUPPLY_UNIT_MAPPING_MISMATCH",
      "The approved FloCafe supply base unit does not match the Procurement event base unit");
  }
}

function movementRequest(event, externalSystem) {
  if (!event || typeof event !== "object") fail("INVALID_EVENT", "A Procurement stock-posting event is required");
  if (event.dataLabel !== "VERIFIED") fail("STAGING_EVENT_REQUIRED", "Only explicitly VERIFIED Procurement events may be written; SIMULATION and UNCONFIRMED data are never posted");
  const supplyId = safeEventText(event.supplyId, "supplyId", 100);
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(supplyId)) {
    fail("INVALID_EVENT", "supplyId contains unsupported path characters");
  }
  const idempotencyKey = safeIdempotencyKey(event.idempotencyKey);
  const referenceId = externalSystem + ":" + idempotencyKey;
  if (!Number.isSafeInteger(event.quantityMilli) || event.quantityMilli <= 0) {
    fail("INVALID_EVENT", "quantityMilli must be a positive safe integer");
  }
  const unit = safeEventText(event.unit, "unit", 16).toLowerCase();
  if (!["each", "g", "kg", "ml", "l"].includes(unit)) {
    fail("INVALID_EVENT", "unit is not supported by FloCafe supplies");
  }
  const currency = safeEventText(event.currency, "currency", 3).toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) fail("INVALID_EVENT", "currency must be a three-letter code");
  const quantity = event.quantityMilli / 1000;
  if (!Number.isFinite(quantity) || quantity <= 0) fail("INVALID_EVENT", "quantityMilli exceeds supported precision");

  if (event.movementType === "PURCHASE_RECEIPT" && event.inventoryDirection === "INCREASE") {
    if (!Number.isSafeInteger(event.totalCostMinor) || event.totalCostMinor < 0) {
      fail("INVALID_EVENT", "A purchase receipt requires non-negative totalCostMinor");
    }
    return {
      supplyId,
      idempotencyKey,
      referenceId,
      body: {
        movement_type: "receive",
        quantity,
        unit,
        currency,
        total_cost_minor: event.totalCostMinor
      },
      expectedMovementType: "receive",
      expectedDelta: quantity
    };
  }

  if (event.movementType === "SUPPLIER_RETURN" && event.inventoryDirection === "DECREASE") {
    if (!Number.isSafeInteger(event.totalCostMinor) || event.totalCostMinor < 0) {
      fail("INVALID_EVENT", "A supplier return requires a non-negative credit total");
    }
    return {
      supplyId,
      idempotencyKey,
      referenceId,
      body: {
        movement_type: "adjustment",
        quantity: -quantity,
        unit,
        currency,
        credit_total_minor: event.totalCostMinor
      },
      expectedMovementType: "adjustment",
      expectedDelta: -quantity
    };
  }

  fail("MOVEMENT_DIRECTION_MISMATCH",
    "Only PURCHASE_RECEIPT/INCREASE and SUPPLIER_RETURN/DECREASE events can be posted");
}

function validateMovement(movement, expected) {
  if (!movement || typeof movement !== "object" ||
      (typeof movement.id !== "number" && typeof movement.id !== "string") ||
      String(movement.id).trim() === "" || String(movement.id).trim().length > 160 ||
      movement.supply_id !== expected.supplyId ||
      movement.movement_type !== expected.expectedMovementType ||
      typeof movement.quantity_delta !== "number" ||
      !Number.isFinite(movement.quantity_delta) ||
      Math.abs(movement.quantity_delta - expected.expectedDelta) > 1e-8 ||
      typeof movement.unit !== "string" ||
      movement.unit.toLowerCase() !== expected.body.unit ||
      movement.reference_type !== LEDGER_REFERENCE ||
      movement.reference_id !== expected.referenceId) {
    fail("REMOTE_MOVEMENT_MISMATCH",
      "FloCafe response does not match the requested supply, movement type, quantity, unit or durable integration reference");
  }
  return movement;
}

export function createFloCafeSupplyWriteAdapter({
  baseUrl,
  getAccessToken,
  mode = "DISABLED",
  approval = null,
  expectedExternalSystem = "koffein",
  fetchImpl = globalThis.fetch
} = {}) {
  const origin = normalizeLocalFloCafeBaseUrl(baseUrl);
  if (typeof getAccessToken !== "function") {
    fail("TOKEN_PROVIDER_REQUIRED", "Provide an access-token callback; credentials are never persisted");
  }
  if (typeof fetchImpl !== "function") fail("FETCH_UNAVAILABLE", "A fetch implementation is required");
  if (!["DISABLED", "STAGING"].includes(mode)) fail("INVALID_MODE", "Mode must be DISABLED or STAGING");
  if (expectedExternalSystem !== "koffein") fail("EXTERNAL_SYSTEM_BLOCKED", "This adapter is bound to external_system=koffein");
  if (mode === "STAGING") requireStagingApproval(approval, expectedExternalSystem);

  async function request(path, { method = "GET", body, idempotencyKey, signal } = {}) {
    const allowed = path === OPENAPI_PATH ||
      (method === "POST" && /^\/api\/integrations\/v1\/supplies\/[A-Za-z0-9_-]{1,100}\/movements$/.test(path));
    if (!allowed) fail("UNSAFE_PATH", "Only the FloCafe OpenAPI contract and atomic supply-movement route are allowed");

    const token = await getAccessToken();
    if (typeof token !== "string" || !token.trim()) fail("AUTH_REQUIRED", "A current FloCafe Integration API key is required");

    const headers = { Authorization: "Bearer " + token, Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

    let response;
    try {
      response = await fetchImpl(origin + path, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        cache: "no-store",
        redirect: "error",
        signal
      });
    } catch (error) {
      const code = method === "POST" ? "TRANSPORT_OUTCOME_UNKNOWN" : "TRANSPORT_UNAVAILABLE";
      const message = method === "POST"
        ? "FloCafe did not return the movement response. Keep the outbox event blocked and reconcile with the same idempotency key."
        : "FloCafe OpenAPI capability lookup failed before a movement POST was attempted.";
      throw new FloCafeSupplyWriteError(code, message, {
        outcome: method === "POST" ? "UNKNOWN" : "NOT_APPLIED",
        writeAttempted: method === "POST",
        cause: error instanceof Error ? error.message : "unknown"
      });
    }
    let payload;
    try {
      payload = parseJson(await response.text(), "FloCafe");
    } catch (error) {
      if (method === "POST") {
        throw new FloCafeSupplyWriteError(
          "REMOTE_RESPONSE_UNKNOWN",
          "FloCafe accepted no readable JSON response after the movement POST; reconcile before any retry.",
          { outcome: "UNKNOWN", writeAttempted: true, cause: error instanceof Error ? error.message : "invalid response" }
        );
      }
      throw error;
    }
    if (!response.ok) {
      const apiError = payload?.error;
      const code = typeof apiError?.code === "string" ? apiError.code : "FLOCAFE_HTTP_ERROR";
      const outcomeUnknown = method === "POST" && (response.status >= 500 || response.status === 409);
      const outcomeCode = outcomeUnknown
        ? "SERVER_OUTCOME_UNKNOWN"
        : method === "GET" && response.status >= 500
          ? "SERVER_UNAVAILABLE"
          : code;
      const message = outcomeCode === "SERVER_OUTCOME_UNKNOWN"
        ? "FloCafe returned a server error after the movement POST. Reconcile the same idempotency key before any retry."
        : typeof apiError?.message === "string"
          ? apiError.message
          : "FloCafe rejected the supply movement";
      throw new FloCafeSupplyWriteError(outcomeCode, message, {
        outcome: outcomeUnknown ? "UNKNOWN" : "NOT_APPLIED",
        writeAttempted: method === "POST",
        status: response.status,
        upstreamCode: code,
        details: apiError?.details ?? null
      });
    }
    return { payload, response };
  }

  async function inspectAtomicCapability({ signal } = {}) {
    const { payload } = await request(OPENAPI_PATH, { signal });
    const path = payload?.paths?.["/supplies/{id}/movements"];
    const operation = path?.post;
    if (!operation ||
        operation["x-required-scope"] !== "supplies:write" ||
        operation["x-idempotency-mode"] !== ATOMIC_MODE ||
        operation["x-durable-ledger-reference"] !== LEDGER_REFERENCE) {
      fail("ATOMIC_CAPABILITY_REQUIRED",
        "FloCafe does not advertise the required transactional supply-posting contract");
    }
    return Object.freeze({
      supported: true,
      scope: operation["x-required-scope"],
      idempotencyMode: operation["x-idempotency-mode"],
      durableLedgerReference: operation["x-durable-ledger-reference"]
    });
  }

  async function postStockMovement(event, { signal } = {}) {
    if (mode !== "STAGING") fail("WRITE_DISABLED", "Supply writes are disabled; explicitly configure approved STAGING mode");
    requireStagingApproval(approval, expectedExternalSystem);
    const expected = movementRequest(event, expectedExternalSystem);
    requireApprovedSupplyMapping(approval, expected.supplyId, expected.body.unit);
    await inspectAtomicCapability({ signal });

    const path = API_PREFIX + "/supplies/" + encodeURIComponent(expected.supplyId) + "/movements";
    const { payload, response } = await request(path, {
      method: "POST",
      body: expected.body,
      idempotencyKey: expected.idempotencyKey,
      signal
    });
    let movement;
    try {
      movement = validateMovement(payload?.movement, expected);
    } catch (error) {
      throw new FloCafeSupplyWriteError(
        "REMOTE_RESPONSE_UNKNOWN",
        "FloCafe returned success but the movement response did not match the requested posting; reconcile before retrying.",
        { outcome: "UNKNOWN", writeAttempted: true, cause: error instanceof Error && "code" in error ? error.code : "response_mismatch" }
      );
    }
    return Object.freeze({
      status: "POSTED",
      remoteMovementId: String(movement.id),
      movement,
      idempotencyReplayed: response.headers?.get?.("Idempotent-Replayed") === "true",
      writesPerformed: true
    });
  }

  return Object.freeze({
    capabilities: Object.freeze({
      readAtomicWriteContract: true,
      writeMovements: mode === "STAGING" && Boolean(approval),
      defaultMode: "DISABLED",
      liveWrites: false
    }),
    inspectAtomicCapability,
    postStockMovement
  });
}
