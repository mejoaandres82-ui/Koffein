import { resolveUnknownStockPosting } from "./procurement-domain.mjs";

export class ProcurementReconciliationError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "ProcurementReconciliationError";
    this.code = code;
    this.details = details;
  }
}

function fail(code, message, details = {}) {
  throw new ProcurementReconciliationError(code, message, details);
}

function remoteMovementId(value) {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    return String(value);
  }
  if (typeof value === "string" && value.trim() && value.trim().length <= 160) {
    return value.trim();
  }
  fail("REMOTE_MOVEMENT_ID_INVALID", "A matching FloCafe ledger row must include a stable remote movement ID");
}

/**
 * Reconcile an uncertain outbox event using FloCafe's read-only supply ledger.
 *
 * This module deliberately performs no write. A matching remote movement can
 * resolve the outbox to POSTED. A missing row in a read snapshot is not proof
 * of non-commit and therefore remains NEEDS_RECONCILIATION until a human
 * explicitly confirms absence through a separate approval action.
 */
export async function reconcileUnknownStockPosting(event, {
  adapter,
  actorId,
  at,
  signal
} = {}) {
  if (!event || typeof event !== "object" || event.status !== "NEEDS_RECONCILIATION") {
    fail("OUTBOX_NOT_UNKNOWN", "Only outbox events in NEEDS_RECONCILIATION may be inspected");
  }
  if (!adapter || typeof adapter.inspectStockPosting !== "function") {
    fail("READ_ADAPTER_REQUIRED", "A FloCafe read-only stock inspection adapter is required");
  }

  const inspection = await adapter.inspectStockPosting(event, { signal });
  if (!inspection || typeof inspection !== "object" || inspection.safeToRetry !== false) {
    fail("UNSAFE_INSPECTION_RESULT", "The ledger inspection did not provide an explicit non-retryable result");
  }

  if (inspection.status === "FOUND_MATCHING_MOVEMENT") {
    if (!inspection.movement || typeof inspection.movement !== "object") {
      fail("REMOTE_MOVEMENT_REQUIRED", "A matching ledger inspection must include the remote movement");
    }
    const updatedEvent = resolveUnknownStockPosting(event, {
      actorId,
      at,
      remoteMovementId: remoteMovementId(inspection.movement.id)
    });
    return Object.freeze({
      decision: "REMOTE_MOVEMENT_CONFIRMED",
      nextEvent: updatedEvent,
      inspection,
      mayRetry: false,
      writesPerformed: false
    });
  }

  if (inspection.status === "NOT_FOUND_IN_CURRENT_LEDGER") {
    return Object.freeze({
      decision: "HUMAN_CONFIRMATION_REQUIRED",
      nextEvent: structuredClone(event),
      inspection,
      mayRetry: false,
      writesPerformed: false
    });
  }

  fail("UNKNOWN_INSPECTION_STATUS", "FloCafe returned an unsupported stock inspection status", {
    status: inspection.status ?? null
  });
}
