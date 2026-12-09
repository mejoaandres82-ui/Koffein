import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ControlStore } from './sqlite-store.mjs';
import { ENTERPRISE_CORE_DEMO_IDS } from './enterprise-core-schema.mjs';

function temporaryDatabase(t) {
  const directory = mkdtempSync(path.join(tmpdir(), 'nodaltra-enterprise-core-'));
  const databasePath = path.join(directory, 'control.sqlite');
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return databasePath;
}

test('enterprise core creates tenant hierarchy, permissions and demo branch scope', t => {
  const store = new ControlStore(temporaryDatabase(t));
  t.after(() => store.close());
  store.ensureBranch({ id: 'branch-core-test', name: 'Sucursal de prueba' });
  const branch = store.db.prepare(
    'SELECT b.id,b.tenant_id,b.location_id,t.slug,l.name,l.currency_code ' +
    'FROM branches b JOIN tenants t ON t.id=b.tenant_id JOIN locations l ON l.id=b.location_id WHERE b.id=?'
  ).get('branch-core-test');
  assert.equal(branch.tenant_id, ENTERPRISE_CORE_DEMO_IDS.tenantId);
  assert.equal(branch.location_id, 'location-branch-core-test');
  assert.equal(branch.slug, 'koffein-demo');
  assert.equal(branch.name, 'Sucursal de prueba');
  assert.equal(branch.currency_code, 'MXN');
  assert.equal(store.db.prepare('SELECT COUNT(*) AS count FROM roles').get().count, 3);
  assert.equal(store.db.prepare('SELECT COUNT(*) AS count FROM permissions').get().count, 8);
  assert.ok(store.db.prepare('SELECT COUNT(*) AS count FROM role_permissions').get().count >= 8);
  assert.deepEqual(store.db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('enterprise core upgrades an existing branch-only database without losing rows', t => {
  const databasePath = temporaryDatabase(t);
  const legacy = new DatabaseSync(databasePath);
  legacy.exec(
    'CREATE TABLE branches(id TEXT PRIMARY KEY,name TEXT NOT NULL,created_at TEXT NOT NULL) STRICT;' +
    "INSERT INTO branches(id,name,created_at) VALUES('branch-legacy','Sucursal heredada','2026-01-01T00:00:00.000Z');"
  );
  legacy.close();
  const store = new ControlStore(databasePath);
  t.after(() => store.close());
  const migrated = store.db.prepare(
    'SELECT b.id,b.name,b.tenant_id,b.location_id,l.name AS location_name ' +
    'FROM branches b JOIN locations l ON l.id=b.location_id WHERE b.id=?'
  ).get('branch-legacy');
  assert.equal(migrated.name, 'Sucursal heredada');
  assert.equal(migrated.location_name, 'Sucursal heredada');
  assert.equal(migrated.tenant_id, ENTERPRISE_CORE_DEMO_IDS.tenantId);
  assert.equal(migrated.location_id, 'location-branch-legacy');
  assert.equal(store.db.prepare('SELECT COUNT(*) AS count FROM platform_schema_migrations WHERE version=1').get().count, 1);
  assert.deepEqual(store.db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('enterprise core migration is idempotent across restarts', t => {
  const databasePath = temporaryDatabase(t);
  const first = new ControlStore(databasePath);
  first.ensureBranch({ id: 'branch-repeat', name: 'Sucursal repetida' });
  first.close();
  const second = new ControlStore(databasePath);
  t.after(() => second.close());
  assert.equal(second.db.prepare('SELECT COUNT(*) AS count FROM tenants').get().count, 1);
  assert.equal(second.db.prepare('SELECT COUNT(*) AS count FROM locations WHERE id=?').get('location-branch-repeat').count, 1);
  assert.equal(second.db.prepare('SELECT COUNT(*) AS count FROM roles').get().count, 3);
  assert.deepEqual(second.db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('composite tenant keys reject cross-tenant membership-role bindings', t => {
  const store = new ControlStore(temporaryDatabase(t));
  t.after(() => store.close());
  const now = new Date().toISOString();
  store.db.prepare("INSERT INTO tenants(id,slug,name,created_at,updated_at) VALUES('tenant-other','other','Other',?,?)").run(now, now);
  store.db.prepare("INSERT INTO users(id,email_normalized,display_name,created_at,updated_at) VALUES('user-other','other@example.test','Other',?,?)").run(now, now);
  store.db.prepare("INSERT INTO memberships(id,tenant_id,user_id,status,created_at) VALUES('membership-other','tenant-other','user-other','active',?)").run(now);
  store.db.prepare("INSERT INTO roles(id,tenant_id,code,name,is_system,created_at) VALUES('role-other','tenant-other','viewer','Viewer',0,?)").run(now);
  assert.throws(() => store.db.prepare(
    "INSERT INTO membership_role_bindings(id,tenant_id,membership_id,role_id,scope_type,scope_id,created_at) " +
    "VALUES('binding-invalid',?,?,?,'tenant',NULL,?)"
  ).run(ENTERPRISE_CORE_DEMO_IDS.tenantId, 'membership-other', 'role-koffein-owner', now), /FOREIGN KEY constraint failed/);
  assert.deepEqual(store.db.prepare('PRAGMA foreign_key_check').all(), []);
});
