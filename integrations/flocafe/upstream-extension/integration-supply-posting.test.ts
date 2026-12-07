/**
 * Disposable SQLite acceptance test for the Koffein atomic supply-posting
 * extension. Copied into FloCafe's tests/ folder by the upstream installer.
 */
const Module = require('module');
const originalLoad = Module._load;
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('node:assert/strict');

const testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flo-koffein-supply-posting-'));
Module._load = function (request: string, parent: unknown, isMain: boolean) {
  if (request === 'electron') {
    return {
      app: { isPackaged: true, getPath: () => testDir, getVersion: () => 'test' },
      safeStorage: {
        isEncryptionAvailable: () => true,
        encryptString: (value: string) => Buffer.from('sealed:' + value, 'utf8'),
        decryptString: (value: Buffer) => value.toString('utf8').slice('sealed:'.length),
      },
    };
  }
  return originalLoad.apply(this, arguments as any);
};

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'koffein-supply-posting-test-secret';
process.env.FLO_E2E_DB_PATH = path.join(testDir, 'flo.db');

const { initTestDb, seedOwnerUser, now } = require('./helpers/test-setup');
const dbModule = require('../main/db');
const { postSupplyMovement } = require('../main/services/integrations/supply-postings');
const { IntegrationError } = require('../main/services/integrations/errors');

let db: any;
let owner: any;

function context(key: string, body: Record<string, unknown>, apiKeyId = 'api-key-original') {
  return {
    req: {
      method: 'POST',
      path: '/supplies/supply-koffein-test/movements',
      body,
    },
    key: { id: apiKeyId, externalSystem: 'koffein' },
    userId: owner.userId,
    idempotencyKey: key,
  };
}

function call(key: string, body: Record<string, unknown>, apiKeyId?: string) {
  return postSupplyMovement(context(key, body, apiKeyId), 'supply-koffein-test', body);
}

function expectIntegrationError(fn: () => unknown, statusCode: number, code: string) {
  let caught: any = null;
  try {
    fn();
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'expected IntegrationError ' + code);
  assert.ok(caught instanceof IntegrationError, 'error must use FloCafe IntegrationError');
  assert.equal(caught.statusCode, statusCode);
  assert.equal(caught.code, code);
}

try {
  db = initTestDb();
  owner = seedOwnerUser(db);
  dbModule.upsertSettings({
    country: 'MX',
    currency: 'MXN',
    currency_symbol: '$',
    timezone: 'America/Mexico_City',
    business_name: 'Koffein Atomic Supply Test',
    onboarding_completed: 'true',
  });

  db.prepare(`
    INSERT INTO supplies (id, name, base_unit, stock_quantity, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, 1, ?, ?)
  `).run('supply-koffein-test', 'Koffein Test Coffee', 'g', 0, now(), now());

  const receipt = {
    movement_type: 'receive',
    quantity: 250,
    unit: 'g',
    currency: 'MXN',
    total_cost_minor: 12345,
  };

  // First request writes exactly one movement and its durable response.
  const first = call('receipt-001', receipt);
  assert.equal(first.status, 201);
  assert.equal(first.replayed, false);
  assert.equal(first.body.movement.quantity_delta, 250);
  assert.equal(first.body.movement.unit, 'g');
  assert.equal(first.body.movement.reference_type, 'integration_supply_posting');
  assert.equal(first.body.movement.reference_id, 'koffein:receipt-001');
  assert.equal(db.prepare('SELECT stock_quantity FROM supplies WHERE id = ?')
    .get('supply-koffein-test').stock_quantity, 250);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM supply_movements WHERE supply_id = ?')
    .get('supply-koffein-test').n, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM integration_supply_postings')
    .get().n, 1);

  // Exact replay survives API-key rotation and mutable tenant/supply metadata.
  db.prepare('UPDATE supplies SET base_unit = ? WHERE id = ?')
    .run('kg', 'supply-koffein-test');
  dbModule.upsertSettings({ currency: 'USD' });
  const replay = call('receipt-001', receipt, 'api-key-after-rotation');
  assert.equal(replay.status, first.status);
  assert.equal(replay.replayed, true);
  assert.deepEqual(replay.body, first.body);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM supply_movements WHERE supply_id = ?')
    .get('supply-koffein-test').n, 1);
  assert.equal(db.prepare('SELECT stock_quantity FROM supplies WHERE id = ?')
    .get('supply-koffein-test').stock_quantity, 250);

  // Same key + different payload is a hard conflict, never a second movement.
  expectIntegrationError(
    () => call('receipt-001', { ...receipt, quantity: 251 }),
    409,
    'idempotency_conflict',
  );
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM supply_movements WHERE supply_id = ?')
    .get('supply-koffein-test').n, 1);

  // A failed unit validation rolls back the durable claim and stock operation.
  dbModule.upsertSettings({ currency: 'MXN' });
  const wrongUnit = { ...receipt, quantity: 10, total_cost_minor: 500 };
  expectIntegrationError(() => call('wrong-unit-001', wrongUnit), 422, 'supply_unit_mismatch');
  assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM integration_supply_postings
    WHERE external_system = 'koffein' AND idempotency_key = 'wrong-unit-001'`).get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM supply_movements WHERE supply_id = ?')
    .get('supply-koffein-test').n, 1);

  // Currency mismatch is a definite pre-write refusal and also rolls back claim.
  db.prepare('UPDATE supplies SET base_unit = ? WHERE id = ?')
    .run('g', 'supply-koffein-test');
  dbModule.upsertSettings({ currency: 'USD' });
  expectIntegrationError(
    () => call('wrong-currency-001', { ...receipt, currency: 'MXN', quantity: 5 }),
    422,
    'currency_mismatch',
  );
  assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM integration_supply_postings
    WHERE external_system = 'koffein' AND idempotency_key = 'wrong-currency-001'`).get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM supply_movements WHERE supply_id = ?')
    .get('supply-koffein-test').n, 1);

  // Supplier return is a negative adjustment; its credit is audit evidence only.
  dbModule.upsertSettings({ currency: 'MXN' });
  const supplierReturn = {
    movement_type: 'adjustment',
    quantity: -25,
    unit: 'g',
    currency: 'MXN',
    credit_total_minor: 2500,
  };
  const returned = call('return-001', supplierReturn);
  assert.equal(returned.status, 201);
  assert.equal(returned.body.movement.movement_type, 'adjustment');
  assert.equal(returned.body.movement.quantity_delta, -25);
  assert.equal(returned.body.movement.total_cost, null);
  assert.equal(returned.body.movement.reference_id, 'koffein:return-001');
  assert.equal(db.prepare('SELECT stock_quantity FROM supplies WHERE id = ?')
    .get('supply-koffein-test').stock_quantity, 225);
  assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM audit_log
    WHERE action = 'supply.integration_movement_posted'`).get().n, 2);

  // Inject an audit failure after stock movement creation. The outer
  // transaction must roll back the movement, stock delta and idempotency claim.
  db.exec(`
    CREATE TRIGGER fail_koffein_supply_audit
    BEFORE INSERT ON audit_log
    WHEN NEW.action = 'supply.integration_movement_posted'
    BEGIN
      SELECT RAISE(ABORT, 'forced Koffein audit failure');
    END;
  `);
  let auditFailure: any = null;
  try {
    call('audit-failure-001', { ...receipt, quantity: 10, total_cost_minor: 1000 });
  } catch (error) {
    auditFailure = error;
  }
  assert.ok(auditFailure, 'the injected audit failure must escape the service');
  db.exec('DROP TRIGGER fail_koffein_supply_audit');
  assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM integration_supply_postings
    WHERE external_system = 'koffein' AND idempotency_key = 'audit-failure-001'`).get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM supply_movements WHERE supply_id = ?')
    .get('supply-koffein-test').n, 2);
  assert.equal(db.prepare('SELECT stock_quantity FROM supplies WHERE id = ?')
    .get('supply-koffein-test').stock_quantity, 225);

  // Unique references are an independent defense against double application.
  assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM supply_movements
    WHERE reference_type = 'integration_supply_posting'`).get().n, 2);

  console.log('Koffein atomic supply posting acceptance passed (replay, conflict, rollback, unit, currency, return, audit-failure atomicity).');
} finally {
  try { dbModule.closeDatabase(); } catch {}
  try { fs.rmSync(testDir, { recursive: true, force: true }); } catch {}
}
