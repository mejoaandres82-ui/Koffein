export const PURCHASE_ORDER_STATUSES = Object.freeze([
  "DRAFT", "APPROVED", "ORDERED", "PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"
]);
export const OUTBOX_STATUSES = Object.freeze([
  "PENDING", "IN_FLIGHT", "POSTED", "NEEDS_RECONCILIATION", "BLOCKED", "FAILED_FINAL"
]);

export class ProcurementError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "ProcurementError";
    this.code = code;
    this.details = details;
  }
}

function fail(code, message, details) {
  throw new ProcurementError(code, message, details);
}
function requiredText(value, field) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 160) {
    fail("INVALID_FIELD", field + " must be a non-empty string of at most 160 characters", { field });
  }
  return value.trim();
}
function positiveSafeInteger(value, field) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    fail("INVALID_QUANTITY", field + " must be a positive safe integer", { field });
  }
  return value;
}
function nonNegativeSafeInteger(value, field) {
  if (!Number.isSafeInteger(value) || value < 0) {
    fail("INVALID_AMOUNT", field + " must be a non-negative safe integer", { field });
  }
  return value;
}
function currencyCode(value) {
  if (typeof value !== "string" || !/^[A-Z]{3}$/.test(value)) {
    fail("INVALID_CURRENCY", "Currency must be an ISO-style three-letter code");
  }
  return value;
}
function deepCopy(value) {
  return structuredClone(value);
}
function lineTotalMinor(unitCostMinor, quantityMilli) {
  const numerator = BigInt(unitCostMinor) * BigInt(quantityMilli);
  const rounded = (numerator + 500n) / 1000n;
  if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) {
    fail("AMOUNT_OVERFLOW", "Purchase line total exceeds safe integer precision");
  }
  return Number(rounded);
}
function convertQuantityMilli(quantityMilli, numerator, denominator) {
  const scaled = BigInt(quantityMilli) * BigInt(numerator);
  const divisor = BigInt(denominator);
  if (scaled % divisor !== 0n) {
    fail("UNIT_PRECISION_LOSS", "Unit conversion cannot be represented at 0.001 precision", {
      quantityMilli, numerator, denominator
    });
  }
  const result = scaled / divisor;
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) {
    fail("QUANTITY_OVERFLOW", "Converted quantity exceeds safe integer precision");
  }
  return Number(result);
}
function stableReceiptFingerprint(receipt) {
  const canonical = {
    receiptId: receipt.receiptId,
    receivedAt: receipt.receivedAt,
    lines: [...receipt.lines]
      .map(line => ({
        lineId: line.lineId,
        quantityMilli: line.quantityMilli
      }))
      .sort((a, b) => a.lineId.localeCompare(b.lineId))
  };
  // Exact canonical JSON is used for replay comparison; this is not a security signature.
  return JSON.stringify(canonical);
}
function stableReturnFingerprint(returnInput) {
  const canonical = {
    returnId: returnInput.returnId,
    returnedAt: returnInput.returnedAt,
    supplierDocumentReference: returnInput.supplierDocumentReference || null,
    lines: [...returnInput.lines]
      .map(line => ({
        lineId: line.lineId,
        quantityMilli: line.quantityMilli,
        reason: line.reason
      }))
      .sort((a, b) => a.lineId.localeCompare(b.lineId))
  };
  return JSON.stringify(canonical);
}
function assertStatus(order, allowed) {
  if (!allowed.includes(order.status)) {
    fail("INVALID_STATE", "Purchase order is not in a state that allows this operation", {
      current: order.status, allowed
    });
  }
}
function assertActor(actorId) {
  return requiredText(actorId, "actorId");
}
function assertTimestamp(value, field) {
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    fail("INVALID_TIMESTAMP", field + " must be an ISO-8601 timestamp");
  }
  return value;
}

export function createSupplier(input) {
  const supplierId = requiredText(input.supplierId, "supplierId");
  const name = requiredText(input.name, "name");
  const currency = currencyCode(input.currency || "MXN");
  const leadTimeDays = input.leadTimeDays ?? 0;
  if (!Number.isSafeInteger(leadTimeDays) || leadTimeDays < 0 || leadTimeDays > 365) {
    fail("INVALID_LEAD_TIME", "leadTimeDays must be an integer from 0 to 365");
  }
  return {
    supplierId,
    name,
    currency,
    leadTimeDays,
    paymentTerms: String(input.paymentTerms || "NOT_CONFIGURED"),
    taxIdReference: input.taxIdReference ? String(input.taxIdReference) : null,
    active: input.active !== false,
    dataLabel: input.dataLabel || "SIMULATION"
  };
}


export function createSupplierItem(input, supplier) {
  if (!supplier || supplier.active !== true) {
    fail("SUPPLIER_UNAVAILABLE", "An active supplier is required for a supplier item");
  }
  const currency = currencyCode(input.currency || supplier.currency);
  if (currency !== supplier.currency) {
    fail("CURRENCY_MISMATCH", "Supplier item currency must match supplier currency");
  }
  const conversionNumerator = positiveSafeInteger(input.conversionNumerator ?? 1, "conversionNumerator");
  const conversionDenominator = positiveSafeInteger(input.conversionDenominator ?? 1, "conversionDenominator");
  const packSizeMilli = positiveSafeInteger(input.packSizeMilli, "packSizeMilli");
  const minimumOrderQuantityMilli = positiveSafeInteger(
    input.minimumOrderQuantityMilli ?? packSizeMilli, "minimumOrderQuantityMilli"
  );
  // Validate that the declared pack and MOQ can be represented in the stock base unit.
  convertQuantityMilli(packSizeMilli, conversionNumerator, conversionDenominator);
  convertQuantityMilli(minimumOrderQuantityMilli, conversionNumerator, conversionDenominator);
  const quotedUnitCostMinor = nonNegativeSafeInteger(input.quotedUnitCostMinor, "quotedUnitCostMinor");
  const priceEffectiveAt = assertTimestamp(input.priceEffectiveAt, "priceEffectiveAt");
  return {
    supplierItemId: requiredText(input.supplierItemId, "supplierItemId"),
    supplierId: supplier.supplierId,
    supplyId: requiredText(input.supplyId, "supplyId"),
    supplierSku: requiredText(input.supplierSku, "supplierSku"),
    itemLabel: requiredText(input.itemLabel, "itemLabel"),
    purchaseUnit: requiredText(input.purchaseUnit, "purchaseUnit"),
    baseUnit: requiredText(input.baseUnit, "baseUnit"),
    conversionNumerator,
    conversionDenominator,
    packSizeMilli,
    minimumOrderQuantityMilli,
    quotedUnitCostMinor,
    currency,
    priceEffectiveAt,
    quoteReference: input.quoteReference ? String(input.quoteReference) : null,
    active: input.active !== false,
    dataLabel: input.dataLabel || "SIMULATION"
  };
}

export function buildReorderProposal(input) {
  const item = input.supplierItem;
  if (!item || item.active !== true) {
    fail("SUPPLIER_ITEM_UNAVAILABLE", "An active supplier item is required");
  }
  const purchaseUnit = requiredText(item.purchaseUnit, "purchaseUnit");
  const baseUnit = requiredText(item.baseUnit, "baseUnit");
  const conversionNumerator = BigInt(positiveSafeInteger(item.conversionNumerator, "conversionNumerator"));
  const conversionDenominator = BigInt(positiveSafeInteger(item.conversionDenominator, "conversionDenominator"));
  const packSizeMilli = positiveSafeInteger(item.packSizeMilli, "packSizeMilli");
  const minimumOrderQuantityMilli = positiveSafeInteger(item.minimumOrderQuantityMilli, "minimumOrderQuantityMilli");
  const quotedUnitCostMinor = nonNegativeSafeInteger(item.quotedUnitCostMinor, "quotedUnitCostMinor");
  const currency = currencyCode(item.currency);
  const onHandQuantityMilli = nonNegativeSafeInteger(input.onHandQuantityMilli, "onHandQuantityMilli");
  const averageDailyConsumptionMilli = nonNegativeSafeInteger(
    input.averageDailyConsumptionMilli, "averageDailyConsumptionMilli"
  );
  const minimumStockMilli = nonNegativeSafeInteger(input.minimumStockMilli ?? 0, "minimumStockMilli");
  const leadTimeDays = input.leadTimeDays;
  const safetyDays = input.safetyDays ?? 0;
  if (!Number.isSafeInteger(leadTimeDays) || leadTimeDays < 0 || leadTimeDays > 365) {
    fail("INVALID_LEAD_TIME", "leadTimeDays must be an integer from 0 to 365");
  }
  if (!Number.isSafeInteger(safetyDays) || safetyDays < 0 || safetyDays > 365) {
    fail("INVALID_SAFETY_DAYS", "safetyDays must be an integer from 0 to 365");
  }
  const targetQuantityMilli = minimumStockMilli +
    averageDailyConsumptionMilli * (leadTimeDays + safetyDays);
  if (!Number.isSafeInteger(targetQuantityMilli)) {
    fail("QUANTITY_OVERFLOW", "Reorder target exceeds safe integer precision");
  }
  const rawRequiredBaseQuantityMilli = Math.max(0, targetQuantityMilli - onHandQuantityMilli);
  if (rawRequiredBaseQuantityMilli === 0) {
    return {
      status: "NO_ACTION",
      supplierItemId: item.supplierItemId,
      targetQuantityMilli,
      onHandQuantityMilli,
      averageDailyConsumptionMilli,
      leadTimeDays,
      safetyDays,
      minimumStockMilli,
      rawRequiredBaseQuantityMilli: 0,
      baseUnit,
      purchaseUnit,
      requiredPurchaseQuantityMilliBeforePack: 0,
      recommendedOrderQuantityMilli: 0,
      estimatedCostMinor: 0,
      currency,
      requiresApproval: true,
      autoSubmit: false,
      dataLabel: input.dataLabel || "SIMULATION"
    };
  }

  // Stock and demand use the base unit (e.g. grams); supplier pack/MOQ/cost use the purchase unit (e.g. kilograms).
  // Convert the required base quantity back to purchase quantity, rounding upward so the plan never under-orders.
  const requiredNumerator = BigInt(rawRequiredBaseQuantityMilli) * conversionDenominator;
  const requiredDenominator = conversionNumerator;
  const requiredPurchaseBig = (requiredNumerator + requiredDenominator - 1n) / requiredDenominator;
  if (requiredPurchaseBig > BigInt(Number.MAX_SAFE_INTEGER)) {
    fail("QUANTITY_OVERFLOW", "Required purchase quantity exceeds safe integer precision");
  }
  const requiredPurchaseQuantityMilli = Number(requiredPurchaseBig);
  const pack = BigInt(packSizeMilli);
  const required = requiredPurchaseBig;
  const packRounded = ((required + pack - 1n) / pack) * pack;
  const minimum = BigInt(minimumOrderQuantityMilli);
  const minimumRounded = ((minimum + pack - 1n) / pack) * pack;
  const recommended = packRounded > minimumRounded ? packRounded : minimumRounded;
  if (recommended > BigInt(Number.MAX_SAFE_INTEGER)) {
    fail("QUANTITY_OVERFLOW", "Recommended order quantity exceeds safe integer precision");
  }
  const recommendedOrderQuantityMilli = Number(recommended);
  const estimatedCostMinor = lineTotalMinor(quotedUnitCostMinor, recommendedOrderQuantityMilli);
  return {
    status: "SUGGESTED",
    supplierItemId: item.supplierItemId,
    targetQuantityMilli,
    onHandQuantityMilli,
    averageDailyConsumptionMilli,
    leadTimeDays,
    safetyDays,
    minimumStockMilli,
    rawRequiredBaseQuantityMilli,
    baseUnit,
    purchaseUnit,
    requiredPurchaseQuantityMilliBeforePack: requiredPurchaseQuantityMilli,
    recommendedOrderQuantityMilli,
    recommendedPurchaseUnit: purchaseUnit,
    estimatedCostMinor,
    currency,
    requiresApproval: true,
    autoSubmit: false,
    dataLabel: input.dataLabel || "SIMULATION"
  };
}

export function createPurchaseOrder(input, supplier) {
  const purchaseOrderId = requiredText(input.purchaseOrderId, "purchaseOrderId");
  if (!supplier || supplier.active !== true) {
    fail("SUPPLIER_UNAVAILABLE", "An active supplier is required");
  }
  const supplierId = requiredText(input.supplierId, "supplierId");
  if (supplierId !== supplier.supplierId) {
    fail("SUPPLIER_MISMATCH", "Purchase order supplier does not match supplier record");
  }
  const currency = currencyCode(input.currency || supplier.currency);
  if (currency !== supplier.currency) {
    fail("CURRENCY_MISMATCH", "Purchase order currency must match supplier currency");
  }
  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    fail("EMPTY_PURCHASE_ORDER", "A purchase order must contain at least one line");
  }
  const seen = new Set();
  const lines = input.lines.map((raw, index) => {
    const lineId = requiredText(raw.lineId, "lines[" + index + "].lineId");
    if (seen.has(lineId)) fail("DUPLICATE_LINE", "Purchase order line IDs must be unique", { lineId });
    seen.add(lineId);
    const orderedQuantityMilli = positiveSafeInteger(raw.orderedQuantityMilli, "orderedQuantityMilli");
    const packSizeMilli = positiveSafeInteger(raw.packSizeMilli ?? 1, "packSizeMilli");
    const minimumOrderQuantityMilli = nonNegativeSafeInteger(
      raw.minimumOrderQuantityMilli ?? 0, "minimumOrderQuantityMilli"
    );
    if (minimumOrderQuantityMilli > orderedQuantityMilli) {
      fail("BELOW_MINIMUM_ORDER", "Ordered quantity is below supplier minimum", { lineId });
    }
    if (orderedQuantityMilli % packSizeMilli !== 0) {
      fail("PACK_SIZE_MISMATCH", "Ordered quantity must be a whole number of supplier packs", {
        lineId, packSizeMilli, orderedQuantityMilli
      });
    }
    const conversionNumerator = positiveSafeInteger(raw.conversionNumerator ?? 1, "conversionNumerator");
    const conversionDenominator = positiveSafeInteger(raw.conversionDenominator ?? 1, "conversionDenominator");
    // Validate conversion precision before approval or receiving.
    convertQuantityMilli(orderedQuantityMilli, conversionNumerator, conversionDenominator);
    convertQuantityMilli(packSizeMilli, conversionNumerator, conversionDenominator);
    const unitCostMinor = nonNegativeSafeInteger(raw.unitCostMinor, "unitCostMinor");
    return {
      lineId,
      supplyId: requiredText(raw.supplyId, "supplyId"),
      itemLabel: requiredText(raw.itemLabel, "itemLabel"),
      supplierSku: raw.supplierSku ? String(raw.supplierSku) : null,
      purchaseUnit: requiredText(raw.purchaseUnit, "purchaseUnit"),
      baseUnit: requiredText(raw.baseUnit, "baseUnit"),
      conversionNumerator,
      conversionDenominator,
      orderedQuantityMilli,
      receivedQuantityMilli: 0,
      returnedQuantityMilli: 0,
      unitCostMinor,
      packSizeMilli,
      minimumOrderQuantityMilli,
      currency
    };
  });
  const subtotalMinor = lines.reduce((sum, line) => {
    const value = lineTotalMinor(line.unitCostMinor, line.orderedQuantityMilli);
    const total = sum + value;
    if (!Number.isSafeInteger(total)) fail("AMOUNT_OVERFLOW", "Purchase order total exceeds safe integer precision");
    return total;
  }, 0);

  return {
    purchaseOrderId,
    supplierId,
    supplierNameSnapshot: supplier.name,
    currency,
    status: "DRAFT",
    createdAt: assertTimestamp(input.createdAt, "createdAt"),
    createdBy: requiredText(input.createdBy, "createdBy"),
    lines,
    subtotalMinor,
    receipts: [],
    returns: [],
    audit: [{
      action: "PURCHASE_ORDER_CREATED",
      actorId: input.createdBy,
      at: input.createdAt,
      dataLabel: input.dataLabel || "SIMULATION"
    }],
    dataLabel: input.dataLabel || "SIMULATION"
  };
}

export function approvePurchaseOrder(order, { actorId, at }) {
  assertStatus(order, ["DRAFT"]);
  const actor = assertActor(actorId);
  const timestamp = assertTimestamp(at, "at");
  const next = deepCopy(order);
  next.status = "APPROVED";
  next.approvedBy = actor;
  next.approvedAt = timestamp;
  next.audit.push({ action: "PURCHASE_ORDER_APPROVED", actorId: actor, at: timestamp, dataLabel: next.dataLabel });
  return next;
}

export function markPurchaseOrderOrdered(order, { actorId, at, externalReference = null }) {
  assertStatus(order, ["APPROVED"]);
  const actor = assertActor(actorId);
  const timestamp = assertTimestamp(at, "at");
  const next = deepCopy(order);
  next.status = "ORDERED";
  next.orderedBy = actor;
  next.orderedAt = timestamp;
  next.externalReference = externalReference ? requiredText(externalReference, "externalReference") : null;
  next.audit.push({ action: "PURCHASE_ORDER_SENT", actorId: actor, at: timestamp, dataLabel: next.dataLabel });
  return next;
}

export function cancelPurchaseOrder(order, { actorId, at, reason }) {
  assertStatus(order, ["DRAFT", "APPROVED", "ORDERED", "PARTIALLY_RECEIVED", "RECEIVED"]);
  const actor = assertActor(actorId);
  const timestamp = assertTimestamp(at, "at");
  const note = requiredText(reason, "reason");
  if (order.receipts.length > 0) {
    fail("RECEIPTS_EXIST", "A purchase order with receipts cannot be cancelled; use a return/credit workflow");
  }
  const next = deepCopy(order);
  next.status = "CANCELLED";
  next.cancelledBy = actor;
  next.cancelledAt = timestamp;
  next.cancelReason = note;
  next.audit.push({ action: "PURCHASE_ORDER_CANCELLED", actorId: actor, at: timestamp, reason: note, dataLabel: next.dataLabel });
  return next;
}

export function receivePurchaseOrder(order, receiptInput, { actorId }) {
  const actor = assertActor(actorId);
  const receiptId = requiredText(receiptInput.receiptId, "receiptId");
  const receivedAt = assertTimestamp(receiptInput.receivedAt, "receivedAt");
  if (!Array.isArray(receiptInput.lines) || receiptInput.lines.length === 0) {
    fail("EMPTY_RECEIPT", "A goods receipt must include at least one line");
  }
  const fingerprint = stableReceiptFingerprint(receiptInput);
  const prior = order.receipts.find(item => item.receiptId === receiptId);
  if (prior) {
    if (prior.fingerprint !== fingerprint) {
      fail("IDEMPOTENCY_CONFLICT", "Receipt ID was already used with different quantities", { receiptId });
    }
    return {
      purchaseOrder: deepCopy(order),
      receipt: deepCopy(prior),
      stockPostingEvents: [],
      duplicate: true
    };
  }
  assertStatus(order, ["ORDERED", "PARTIALLY_RECEIVED"]);

  const next = deepCopy(order);
  const requestedLines = new Map();
  for (const item of receiptInput.lines) {
    const lineId = requiredText(item.lineId, "lineId");
    if (requestedLines.has(lineId)) fail("DUPLICATE_RECEIPT_LINE", "Receipt line IDs must be unique", { lineId });
    requestedLines.set(lineId, positiveSafeInteger(item.quantityMilli, "quantityMilli"));
  }

  const receiptLines = [];
  const stockPostingEvents = [];
  for (const [lineId, quantityMilli] of requestedLines) {
    const line = next.lines.find(item => item.lineId === lineId);
    if (!line) fail("UNKNOWN_PURCHASE_LINE", "Receipt references a line outside this purchase order", { lineId });
    const remaining = line.orderedQuantityMilli - line.receivedQuantityMilli;
    if (quantityMilli > remaining) {
      fail("OVER_RECEIPT", "Received quantity exceeds the outstanding purchase quantity", {
        lineId, remainingQuantityMilli: remaining, requestedQuantityMilli: quantityMilli
      });
    }
    const baseQuantityMilli = convertQuantityMilli(
      quantityMilli, line.conversionNumerator, line.conversionDenominator
    );
    const totalCostMinor = lineTotalMinor(line.unitCostMinor, quantityMilli);
    line.receivedQuantityMilli += quantityMilli;
    receiptLines.push({
      lineId,
      supplyId: line.supplyId,
      purchaseQuantityMilli: quantityMilli,
      purchaseUnit: line.purchaseUnit,
      baseQuantityMilli,
      baseUnit: line.baseUnit,
      totalCostMinor,
      currency: line.currency
    });
    const idempotencyKey = "koffein:procurement:" + receiptId + ":" + lineId;
    if (idempotencyKey.length > 128) {
      fail("IDEMPOTENCY_KEY_TOO_LONG", "Stock posting idempotency key exceeds FloCafe's 128-character limit", { receiptId, lineId });
    }
    stockPostingEvents.push({
      eventId: "stock-posting:" + receiptId + ":" + lineId,
      idempotencyKey,
      movementType: "PURCHASE_RECEIPT",
      inventoryDirection: "INCREASE",
      receiptId,
      purchaseOrderId: next.purchaseOrderId,
      supplierId: next.supplierId,
      supplyId: line.supplyId,
      quantityMilli: baseQuantityMilli,
      unit: line.baseUnit,
      totalCostMinor,
      currency: line.currency,
      status: "PENDING",
      attempts: 0,
      createdAt: receivedAt,
      dataLabel: next.dataLabel
    });
  }

  const receipt = {
    receiptId,
    purchaseOrderId: next.purchaseOrderId,
    supplierId: next.supplierId,
    receivedAt,
    receivedBy: actor,
    lines: receiptLines,
    fingerprint,
    dataLabel: next.dataLabel
  };
  next.receipts.push(receipt);
  const allReceived = next.lines.every(line => line.receivedQuantityMilli === line.orderedQuantityMilli);
  next.status = allReceived ? "RECEIVED" : "PARTIALLY_RECEIVED";
  next.audit.push({
    action: "PURCHASE_ORDER_GOODS_RECEIVED",
    actorId: actor,
    at: receivedAt,
    receiptId,
    dataLabel: next.dataLabel
  });

  return {
    purchaseOrder: next,
    receipt,
    stockPostingEvents,
    duplicate: false
  };
}

export function recordSupplierReturn(order, returnInput, { actorId }) {
  const actor = assertActor(actorId);
  const returnId = requiredText(returnInput.returnId, "returnId");
  const returnedAt = assertTimestamp(returnInput.returnedAt, "returnedAt");
  if (!Array.isArray(returnInput.lines) || returnInput.lines.length === 0) {
    fail("EMPTY_RETURN", "A supplier return must include at least one line");
  }
  const fingerprint = stableReturnFingerprint(returnInput);
  const prior = (order.returns || []).find(item => item.returnId === returnId);
  if (prior) {
    if (prior.fingerprint !== fingerprint) {
      fail("IDEMPOTENCY_CONFLICT", "Return ID was already used with different quantities or reasons", { returnId });
    }
    return {
      purchaseOrder: deepCopy(order),
      supplierReturn: deepCopy(prior),
      stockPostingEvents: [],
      duplicate: true
    };
  }
  assertStatus(order, ["PARTIALLY_RECEIVED", "RECEIVED"]);

  const next = deepCopy(order);
  const requestedLines = new Map();
  for (const item of returnInput.lines) {
    const lineId = requiredText(item.lineId, "lineId");
    if (requestedLines.has(lineId)) {
      fail("DUPLICATE_RETURN_LINE", "Supplier return line IDs must be unique", { lineId });
    }
    requestedLines.set(lineId, {
      quantityMilli: positiveSafeInteger(item.quantityMilli, "quantityMilli"),
      reason: requiredText(item.reason, "reason")
    });
  }

  const returnLines = [];
  const stockPostingEvents = [];
  let creditTotalMinor = 0;
  for (const [lineId, item] of requestedLines) {
    const line = next.lines.find(candidate => candidate.lineId === lineId);
    if (!line) fail("UNKNOWN_PURCHASE_LINE", "Return references a line outside this purchase order", { lineId });
    const availableToReturn = line.receivedQuantityMilli - (line.returnedQuantityMilli || 0);
    if (item.quantityMilli > availableToReturn) {
      fail("OVER_RETURN", "Returned quantity exceeds the quantity previously received and not yet returned", {
        lineId,
        availableToReturnMilli: availableToReturn,
        requestedQuantityMilli: item.quantityMilli
      });
    }
    const baseQuantityMilli = convertQuantityMilli(
      item.quantityMilli, line.conversionNumerator, line.conversionDenominator
    );
    const creditMinor = lineTotalMinor(line.unitCostMinor, item.quantityMilli);
    creditTotalMinor += creditMinor;
    if (!Number.isSafeInteger(creditTotalMinor)) {
      fail("AMOUNT_OVERFLOW", "Supplier credit total exceeds safe integer precision");
    }
    line.returnedQuantityMilli = (line.returnedQuantityMilli || 0) + item.quantityMilli;
    returnLines.push({
      lineId,
      supplyId: line.supplyId,
      purchaseQuantityMilli: item.quantityMilli,
      purchaseUnit: line.purchaseUnit,
      baseQuantityMilli,
      baseUnit: line.baseUnit,
      creditMinor,
      currency: line.currency,
      reason: item.reason
    });
    const idempotencyKey = "koffein:procurement:return:" + returnId + ":" + lineId;
    if (idempotencyKey.length > 128) {
      fail("IDEMPOTENCY_KEY_TOO_LONG", "Supplier return idempotency key exceeds FloCafe's 128-character limit", { returnId, lineId });
    }
    stockPostingEvents.push({
      eventId: "stock-return:" + returnId + ":" + lineId,
      idempotencyKey,
      movementType: "SUPPLIER_RETURN",
      inventoryDirection: "DECREASE",
      returnId,
      purchaseOrderId: next.purchaseOrderId,
      supplierId: next.supplierId,
      supplyId: line.supplyId,
      quantityMilli: baseQuantityMilli,
      unit: line.baseUnit,
      totalCostMinor: creditMinor,
      currency: line.currency,
      status: "PENDING",
      attempts: 0,
      createdAt: returnedAt,
      dataLabel: next.dataLabel
    });
  }

  const supplierReturn = {
    returnId,
    purchaseOrderId: next.purchaseOrderId,
    supplierId: next.supplierId,
    returnedAt,
    returnedBy: actor,
    supplierDocumentReference: returnInput.supplierDocumentReference
      ? requiredText(returnInput.supplierDocumentReference, "supplierDocumentReference")
      : null,
    lines: returnLines,
    creditTotalMinor,
    currency: next.currency,
    fingerprint,
    dataLabel: next.dataLabel
  };
  next.returns = [...(next.returns || []), supplierReturn];
  next.audit.push({
    action: "SUPPLIER_RETURN_RECORDED",
    actorId: actor,
    at: returnedAt,
    returnId,
    dataLabel: next.dataLabel
  });

  return {
    purchaseOrder: next,
    supplierReturn,
    stockPostingEvents,
    duplicate: false
  };
}

export function claimStockPosting(event, { workerId, at }) {
  if (event.status !== "PENDING") {
    fail("OUTBOX_NOT_PENDING", "Only pending stock events can be claimed", { eventId: event.eventId, status: event.status });
  }
  const next = deepCopy(event);
  next.status = "IN_FLIGHT";
  next.workerId = assertActor(workerId);
  next.claimedAt = assertTimestamp(at, "at");
  next.attempts += 1;
  return next;
}

export function markStockPostingSucceeded(event, { remoteMovementId, at }) {
  if (event.status !== "IN_FLIGHT") {
    fail("OUTBOX_NOT_IN_FLIGHT", "Only in-flight stock events can be acknowledged");
  }
  const next = deepCopy(event);
  next.status = "POSTED";
  next.remoteMovementId = requiredText(remoteMovementId, "remoteMovementId");
  next.postedAt = assertTimestamp(at, "at");
  return next;
}

export function markStockPostingUnknown(event, { at, reason }) {
  if (event.status !== "IN_FLIGHT") {
    fail("OUTBOX_NOT_IN_FLIGHT", "Only in-flight events can enter reconciliation");
  }
  const next = deepCopy(event);
  next.status = "NEEDS_RECONCILIATION";
  next.unknownAt = assertTimestamp(at, "at");
  next.unknownReason = requiredText(reason, "reason");
  return next;
}

export function markStockPostingBlocked(event, { at, code, reason }) {
  if (event.status !== "IN_FLIGHT") {
    fail("OUTBOX_NOT_IN_FLIGHT", "Only in-flight events can be blocked after a known non-application");
  }
  const next = deepCopy(event);
  next.status = "BLOCKED";
  next.blockedAt = assertTimestamp(at, "at");
  next.blockedCode = requiredText(code, "code");
  next.blockedReason = requiredText(reason, "reason");
  return next;
}

export function requeueBlockedStockPosting(event, { actorId, at, reason }) {
  if (event.status !== "BLOCKED") {
    fail("OUTBOX_NOT_BLOCKED", "Only blocked stock events can be manually requeued");
  }
  const next = deepCopy(event);
  next.status = "PENDING";
  next.requeuedBy = assertActor(actorId);
  next.requeuedAt = assertTimestamp(at, "at");
  next.requeueReason = requiredText(reason, "reason");
  return next;
}

export function resolveUnknownStockPosting(event, { actorId, at, remoteMovementId = null, confirmedAbsent = false }) {
  if (event.status !== "NEEDS_RECONCILIATION") {
    fail("OUTBOX_NOT_UNKNOWN", "Only events requiring reconciliation can be resolved");
  }
  const actor = assertActor(actorId);
  const timestamp = assertTimestamp(at, "at");
  const next = deepCopy(event);
  if (remoteMovementId) {
    next.status = "POSTED";
    next.remoteMovementId = requiredText(remoteMovementId, "remoteMovementId");
    next.postedAt = timestamp;
    next.reconciledAs = "FOUND_REMOTE_MOVEMENT";
  } else if (confirmedAbsent === true) {
    next.status = "PENDING";
    next.reconciledAs = "CONFIRMED_ABSENT";
  } else {
    fail("RECONCILIATION_REQUIRED", "Confirm that no remote movement exists before retrying");
  }
  next.reconciledBy = actor;
  next.reconciledAt = timestamp;
  return next;
}
