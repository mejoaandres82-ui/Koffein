import {
  claimStockPosting,
  markStockPostingBlocked,
  markStockPostingSucceeded,
  markStockPostingUnknown
} from "./procurement-domain.mjs";

export class ProcurementPostingError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ProcurementPostingError";
    this.code = code;
  }
}

function fail(code, message) {
  throw new ProcurementPostingError(code, message);
}

function errorCode(error) {
  return typeof error?.code === "string" && error.code.trim()
    ? error.code.trim()
    : "POSTING_REFUSED";
}

function errorMessage(error) {
  const message = typeof error?.message === "string" ? error.message.trim() : "";
  return (message || "FloCafe did not accept the supply posting").slice(0, 160);
}

function assertTimestamp(value, field) {
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    fail("INVALID_TIMESTAMP", field + " must be an ISO-8601 timestamp");
  }
}

function isUnknownRemoteOutcome(error) {
  const code = errorCode(error);
  return error?.details?.outcome === "UNKNOWN" ||
    [
      "TRANSPORT_OUTCOME_UNKNOWN",
      "SERVER_OUTCOME_UNKNOWN",
      "REMOTE_RESPONSE_UNKNOWN",
      "REMOTE_MOVEMENT_MISMATCH"
    ].includes(code);
}

/**
 * Execute one pending stock event through the gated FloCafe write adapter.
 *
 * Outcomes are deliberately split:
 * - POSTED: the server returned and Koffein verified the movement.
 * - NEEDS_RECONCILIATION: a POST may have committed but its outcome is unknown.
 * - BLOCKED: the server definitely did not apply the request (or capability/
 *   approval preflight failed). It can only return to PENDING via an explicit
 *   operator requeue with an actor, timestamp and reason.
 *
 * No branch retries automatically. The caller must persist nextEvent before
 * rendering success or allowing an operator to take another action.
 */
export async function postPendingStockPosting(event, {
  adapter,
  workerId,
  claimedAt,
  completedAt,
  signal
} = {}) {
  if (!event || typeof event !== "object" || event.status !== "PENDING") {
    fail("OUTBOX_NOT_PENDING", "Only PENDING stock events can be submitted");
  }
  if (!adapter || typeof adapter.postStockMovement !== "function") {
    fail("WRITE_ADAPTER_REQUIRED", "A gated FloCafe supply write adapter is required");
  }

  assertTimestamp(completedAt, "completedAt");
  const claimed = claimStockPosting(event, { workerId, at: claimedAt });
  let result;
  try {
    result = await adapter.postStockMovement(claimed, { signal });
  } catch (error) {
    const code = errorCode(error);
    const message = errorMessage(error);
    if (isUnknownRemoteOutcome(error)) {
      const nextEvent = markStockPostingUnknown(claimed, {
        at: completedAt,
        reason: (code + ": " + message).slice(0, 160)
      });
      return Object.freeze({
        decision: "REMOTE_OUTCOME_UNKNOWN",
        nextEvent,
        error: { code, message },
        remoteMutationPossible: true,
        automaticRetry: false
      });
    }

    const nextEvent = markStockPostingBlocked(claimed, {
      at: completedAt,
      code: code.slice(0, 160),
      reason: message
    });
    return Object.freeze({
      decision: "BLOCKED_NOT_APPLIED",
      nextEvent,
      error: { code, message },
      remoteMutationPossible: false,
      automaticRetry: false
    });
  }

  if (!result || result.status !== "POSTED" ||
      (typeof result.remoteMovementId !== "string" && typeof result.remoteMovementId !== "number") ||
      !String(result.remoteMovementId).trim() || String(result.remoteMovementId).trim().length > 160) {
    const reason = "FloCafe's write adapter returned an incomplete success response";
    const nextEvent = markStockPostingUnknown(claimed, {
      at: completedAt,
      reason
    });
    return Object.freeze({
      decision: "REMOTE_OUTCOME_UNKNOWN",
      nextEvent,
      error: { code: "REMOTE_RESPONSE_UNKNOWN", message: reason },
      remoteMutationPossible: true,
      automaticRetry: false
    });
  }

  const nextEvent = markStockPostingSucceeded(claimed, {
    remoteMovementId: String(result.remoteMovementId),
    at: completedAt
  });
  return Object.freeze({
    decision: "POSTED",
    nextEvent,
    result,
    remoteMutationPossible: true,
    automaticRetry: false
  });
}
