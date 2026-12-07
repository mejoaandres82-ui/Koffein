import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ROOT = new URL("../integrations/flocafe/upstream-extension/", import.meta.url);
const migration = readFileSync(new URL("migration-v141.sql", ROOT), "utf8");
const service = readFileSync(new URL("atomic-supply-postings.ts", ROOT), "utf8");
const route = readFileSync(new URL("INTEGRATION-API-ROUTE.md", ROOT), "utf8");
const adapter = readFileSync(new URL("../adapters/supply-write-adapter.mjs", ROOT), "utf8");

test("upstream migration stores durable external idempotency and unique ledger references", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS integration_supply_postings/);
  assert.match(migration, /PRIMARY KEY \(external_system, idempotency_key\)/);
  assert.match(migration, /request_hash TEXT NOT NULL/);
  assert.match(migration, /movement_id INTEGER UNIQUE REFERENCES supply_movements\(id\)/);
  assert.match(migration, /response_json TEXT/);
  assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS idx_supply_movements_integration_posting_reference/);
  assert.match(migration, /WHERE reference_type = 'integration_supply_posting'/);
});

test("upstream service claims, posts, audits and saves the replay response inside one transaction", () => {
  const txn = service.indexOf("return withTxn(() => {");
  const claim = service.indexOf("INSERT OR IGNORE INTO integration_supply_postings");
  const movement = service.indexOf("recordSupplyMovement(db");
  const audit = service.indexOf("recordAudit({");
  const result = service.indexOf("UPDATE integration_supply_postings");
  assert.ok(txn >= 0 && claim > txn && movement > claim && audit > movement && result > audit);
  assert.match(service, /requestFingerprint\(context\.req\.method, context\.req\.path, context\.req\.body\)/);
  assert.match(service, /referenceType: REFERENCE_TYPE/);
  assert.match(service, /referenceId/);
  assert.match(service, /KOFFEIN_OS_PROCUREMENT:/);
  assert.match(service, /currency_mismatch/);
  assert.match(service, /movementType === 'receive'/);
  assert.match(service, /movementType === 'adjustment'/);
});

test("upstream route contract bypasses generic response-cache idempotency only for the atomic writer", () => {
  assert.match(route, /scope: 'supplies:write'/);
  assert.match(route, /atomic: true/);
  assert.match(route, /transactional-ledger-v1/);
  assert.match(route, /durableLedgerReference: 'integration_supply_posting'/);
  assert.match(route, /if \(route\.atomic\)/);
  assert.match(route, /runIdempotent\(/);
});

test("Koffein write adapter refuses to post without the exact server capability handshake", () => {
  assert.match(adapter, /transactional-ledger-v1/);
  assert.match(adapter, /integration_supply_posting/);
  assert.match(adapter, /ATOMIC_CAPABILITY_REQUIRED/);
  assert.match(adapter, /mode !== "STAGING"/);
  assert.match(adapter, /STAGING_VERIFIED/);
  assert.match(adapter, /liveEnabled !== false/);
});

test("new event validates current currency and exact supply base unit after the replay branch", () => {
  const duplicateBranch = service.indexOf("if (claim.changes === 0)");
  const replayReturn = service.indexOf("replayed: true", duplicateBranch);
  const currencyCheck = service.indexOf("const tenantCurrency = getTenantCurrency()", duplicateBranch);
  const supplyLookup = service.indexOf("getSupply(db, supplyId)", duplicateBranch);
  const movementWrite = service.indexOf("recordSupplyMovement(db", duplicateBranch);

  assert.ok(duplicateBranch >= 0, "durable duplicate lookup must exist");
  assert.ok(replayReturn > duplicateBranch, "same-key replay must return stored response");
  assert.ok(currencyCheck > replayReturn, "mutable currency validation must happen after replay");
  assert.ok(supplyLookup > replayReturn && supplyLookup < movementWrite,
    "the actual base unit must be checked before movement insertion");
  assert.match(service, /supply_unit_mismatch/);
  assert.ok(service.includes("new IntegrationError(422, 'currency_mismatch'"));
  assert.ok(service.includes("new IntegrationError(422, 'currency_precision_unknown'"));
});

test("supply write scope is least-privilege and sensitive by default", () => {
  assert.ok(route.includes("'supplies:write': 'supplies.manage'"));
  assert.ok(route.includes("SENSITIVE_SCOPES") && route.includes("'supplies:write'"));
});
