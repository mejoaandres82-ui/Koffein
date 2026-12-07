import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  classifyWooCommerceOrderPayment,
  evaluateExternalSettlementEvidence,
  PaymentReconciliationError
} from "../integrations/flocafe/payments/payment-reconciliation.mjs";

const paidOrder = {
  id: 1042,
  status: "processing",
  payment_status: "paid",
  total: "125.50",
  currency: "MXN",
  transaction_id: "gateway-ref-1042",
  date_paid: "2026-12-07T10:00:00"
};

test("payment reconciliation schema is valid JSON and versioned", () => {
  const schema = JSON.parse(readFileSync(new URL("../contracts/koffein-os/v1/payment-reconciliation.schema.json", import.meta.url), "utf8"));
  assert.equal(schema.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.equal(schema.properties.posImportAllowed.const, false);
  assert.equal(schema.properties.networkSubmitted.const, false);
});

test("unverified client-supplied payment claims are blocked", () => {
  const result = classifyWooCommerceOrderPayment(paidOrder, { verifiedSource: false });
  assert.equal(result.decision, "BLOCKED");
  assert.equal(result.reason, "UNVERIFIED_SOURCE");
});

test("server-verified paid WooCommerce orders are held for reconciliation, never sent to pay_later", () => {
  const result = classifyWooCommerceOrderPayment(paidOrder, { verifiedSource: true });
  assert.equal(result.decision, "PAID_RECONCILIATION_REQUIRED");
  assert.equal(result.externalOrderRef, "woo-order-1042");
  assert.equal(result.amountMinor, 12550);
  assert.equal(result.currency, "MXN");
  assert.equal(result.posImportAllowed, false);
  assert.equal(result.channelOrderAllowed, false);
  assert.equal(result.networkSubmitted, false);
});

test("unpaid pending orders remain eligible only for cashier review", () => {
  const result = classifyWooCommerceOrderPayment({
    id: 1043, status: "pending", payment_status: "unpaid",
    total: "65.00", currency: "MXN", payment_method: "not_required"
  }, { verifiedSource: true });
  assert.equal(result.decision, "UNPAID_CASHIER_REVIEW");
  assert.equal(result.channelOrderAllowed, true);
  assert.equal(result.posImportAllowed, false);
  assert.equal(result.networkSubmitted, false);
});

test("conflicting paid and unpaid signals fail closed", () => {
  const result = classifyWooCommerceOrderPayment({
    id: 1044, status: "pending", payment_status: "unpaid",
    transaction_id: "unexpected-ref", total: "65.00", currency: "MXN"
  }, { verifiedSource: true });
  assert.equal(result.reason, "CONFLICTING_PAYMENT_EVIDENCE");
  assert.equal(result.channelOrderAllowed, false);
});

test("terminal orders cannot enter the POS bridge", () => {
  const result = classifyWooCommerceOrderPayment({
    id: 1045, status: "refunded", payment_status: "refunded",
    total: "65.00", currency: "MXN"
  }, { verifiedSource: true });
  assert.equal(result.reason, "TERMINAL_ORDER_OR_PAYMENT_STATUS");
});

test("malformed totals and currencies are rejected", () => {
  assert.throws(() => classifyWooCommerceOrderPayment({
    ...paidOrder, total: "1.239"
  }, { verifiedSource: true }), PaymentReconciliationError);
  assert.throws(() => classifyWooCommerceOrderPayment({
    ...paidOrder, currency: "MX"
  }, { verifiedSource: true }), PaymentReconciliationError);
});

test("POS evidence missing remains pending and cannot imply reconciliation", () => {
  const record = classifyWooCommerceOrderPayment(paidOrder, { verifiedSource: true });
  assert.deepEqual(evaluateExternalSettlementEvidence(record, null), {
    decision: "PENDING", reason: "POS_EVIDENCE_MISSING", reconciled: false
  });
});

test("current pay_later POS channel is not accepted as external settlement", () => {
  const record = classifyWooCommerceOrderPayment(paidOrder, { verifiedSource: true });
  const result = evaluateExternalSettlementEvidence(record, {
    paymentMode: "pay_later", externalSettlementAccepted: false
  });
  assert.equal(result.reason, "POS_EXTERNAL_SETTLEMENT_UNSUPPORTED");
  assert.equal(result.reconciled, false);
});

test("wrong external order reference or amount cannot reconcile", () => {
  const record = classifyWooCommerceOrderPayment(paidOrder, { verifiedSource: true });
  const wrongReference = evaluateExternalSettlementEvidence(record, {
    paymentMode: "external_settlement", externalSettlementAccepted: true,
    externalOrderRef: "woo-order-else", amountMinor: 12550, currency: "MXN",
    settlementReference: "pos-settlement-1"
  });
  assert.equal(wrongReference.reason, "EXTERNAL_ORDER_REFERENCE_MISMATCH");

  const wrongAmount = evaluateExternalSettlementEvidence(record, {
    paymentMode: "external_settlement", externalSettlementAccepted: true,
    externalOrderRef: "woo-order-1042", amountMinor: 12549, currency: "MXN",
    settlementReference: "pos-settlement-1"
  });
  assert.equal(wrongAmount.reason, "PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH");
});

test("matching external settlement evidence is a local reconciliation decision only", () => {
  const record = classifyWooCommerceOrderPayment(paidOrder, { verifiedSource: true });
  const result = evaluateExternalSettlementEvidence(record, {
    paymentMode: "external_settlement", externalSettlementAccepted: true,
    externalOrderRef: "woo-order-1042", amountMinor: 12550, currency: "MXN",
    settlementReference: "pos-settlement-1042"
  });
  assert.equal(result.decision, "RECONCILED");
  assert.equal(result.reconciled, true);
  assert.equal(result.networkSubmitted, false);
});

test("processing order with explicit unpaid state is treated as conflicting evidence", () => {
  const result = classifyWooCommerceOrderPayment({
    id: 1046, status: "processing", payment_status: "unpaid",
    total: "65.00", currency: "MXN"
  }, { verifiedSource: true });
  assert.equal(result.reason, "CONFLICTING_PAYMENT_EVIDENCE");
  assert.equal(result.channelOrderAllowed, false);
});

test("the first reconciliation adapter rejects unsupported currency precision", () => {
  assert.throws(() => classifyWooCommerceOrderPayment({
    ...paidOrder, currency: "USD"
  }, { verifiedSource: true }), error => error.code === "UNSUPPORTED_CURRENCY");
});
