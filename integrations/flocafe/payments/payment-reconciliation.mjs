const ORDER_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/;

export class PaymentReconciliationError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "PaymentReconciliationError";
    this.code = code;
    this.details = details;
  }
}

function fail(code, message, details) {
  throw new PaymentReconciliationError(code, message, details);
}

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function toMinorUnits(value) {
  const raw = typeof value === "number" ? String(value) : text(value);
  if (!/^(0|[1-9]\d*)(?:\.\d{1,2})?$/.test(raw)) {
    fail("INVALID_ORDER_TOTAL", "WooCommerce total must be a non-negative decimal with at most two fraction digits");
  }
  const [whole, fraction = ""] = raw.split(".");
  const minor = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  if (!Number.isSafeInteger(minor)) fail("ORDER_TOTAL_OUT_OF_RANGE", "Order total exceeds safe integer minor-unit range");
  return minor;
}

/**
 * Classifies a server-verified WooCommerce order without submitting anything
 * to FloCafe. Paid orders must never be sent to FloCafe's pay_later channel.
 * This first adapter deliberately supports MXN only (two decimal places).
 */
export function classifyWooCommerceOrderPayment(order, { verifiedSource = false } = {}) {
  if (!verifiedSource) {
    return Object.freeze({ decision: "BLOCKED", reason: "UNVERIFIED_SOURCE", channelOrderAllowed: false });
  }
  if (!order || typeof order !== "object") fail("INVALID_ORDER", "A WooCommerce order is required");

  const orderId = text(String(order.id ?? ""));
  if (!ORDER_ID_PATTERN.test(orderId)) fail("INVALID_ORDER_ID", "WooCommerce order ID is invalid");
  const status = text(order.status).toLowerCase();
  const paymentStatus = text(order.payment_status).toLowerCase();
  const transactionId = text(order.transaction_id);
  const datePaid = text(order.date_paid);
  const currency = text(order.currency).toUpperCase();

  if (currency !== "MXN") fail("UNSUPPORTED_CURRENCY", "The Koffein pilot reconciliation adapter currently supports MXN only");
  const amountMinor = toMinorUnits(order.total);

  if (["cancelled", "refunded", "failed", "trash"].includes(status) ||
      ["failed", "refunded", "voided"].includes(paymentStatus)) {
    return Object.freeze({
      decision: "BLOCKED",
      reason: "TERMINAL_ORDER_OR_PAYMENT_STATUS",
      orderId,
      status,
      amountMinor,
      currency,
      channelOrderAllowed: false
    });
  }

  const paidSignal = ["paid", "captured", "completed"].includes(paymentStatus) ||
    Boolean(datePaid) || Boolean(transactionId) || ["processing", "completed"].includes(status);
  const unpaidSignal = ["pending", "on-hold"].includes(status) &&
    paymentStatus === "unpaid" && !datePaid && !transactionId;

  if (paidSignal && paymentStatus === "unpaid") {
    return Object.freeze({
      decision: "BLOCKED",
      reason: "CONFLICTING_PAYMENT_EVIDENCE",
      orderId,
      status,
      amountMinor,
      currency,
      channelOrderAllowed: false
    });
  }

  if (paidSignal) {
    return Object.freeze({
      decision: "PAID_RECONCILIATION_REQUIRED",
      reason: "EXTERNAL_PAYMENT_MUST_BE_RECONCILED",
      orderId,
      externalOrderRef: "woo-order-" + orderId,
      amountMinor,
      currency,
      paymentReferencePresent: Boolean(transactionId),
      paymentAuthority: "WOOCOMMERCE_SERVER_VERIFIED",
      posImportAllowed: false,
      channelOrderAllowed: false,
      networkSubmitted: false
    });
  }

  if (unpaidSignal && (!order.payment_method || order.payment_method === "not_required")) {
    return Object.freeze({
      decision: "UNPAID_CASHIER_REVIEW",
      reason: "PAY_LATER_CHANNEL_ONLY",
      orderId,
      amountMinor,
      currency,
      posImportAllowed: false,
      channelOrderAllowed: true,
      networkSubmitted: false
    });
  }

  return Object.freeze({
    decision: "BLOCKED",
    reason: "PAYMENT_STATE_AMBIGUOUS",
    orderId,
    status,
    amountMinor,
    currency,
    channelOrderAllowed: false
  });
}

/**
 * Readiness check for a future POS adapter. It does not perform a write.
 * FloCafe's current pay_later endpoint cannot satisfy this contract.
 */
export function evaluateExternalSettlementEvidence(reconciliation, posEvidence) {
  if (!reconciliation || reconciliation.decision !== "PAID_RECONCILIATION_REQUIRED") {
    fail("RECONCILIATION_RECORD_REQUIRED", "A paid-order reconciliation record is required");
  }
  if (!posEvidence || typeof posEvidence !== "object") {
    return Object.freeze({ decision: "PENDING", reason: "POS_EVIDENCE_MISSING", reconciled: false });
  }
  if (posEvidence.paymentMode !== "external_settlement" ||
      posEvidence.externalSettlementAccepted !== true) {
    return Object.freeze({ decision: "BLOCKED", reason: "POS_EXTERNAL_SETTLEMENT_UNSUPPORTED", reconciled: false });
  }
  if (text(posEvidence.externalOrderRef) !== reconciliation.externalOrderRef) {
    return Object.freeze({ decision: "BLOCKED", reason: "EXTERNAL_ORDER_REFERENCE_MISMATCH", reconciled: false });
  }
  if (posEvidence.amountMinor !== reconciliation.amountMinor ||
      text(posEvidence.currency).toUpperCase() !== reconciliation.currency) {
    return Object.freeze({ decision: "BLOCKED", reason: "PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH", reconciled: false });
  }
  if (!text(posEvidence.settlementReference)) {
    return Object.freeze({ decision: "BLOCKED", reason: "SETTLEMENT_REFERENCE_REQUIRED", reconciled: false });
  }
  return Object.freeze({
    decision: "RECONCILED",
    reason: "EXTERNAL_SETTLEMENT_MATCHED",
    reconciled: true,
    networkSubmitted: false
  });
}
