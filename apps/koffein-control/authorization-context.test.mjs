import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { ensureEnterpriseCoreSchema } from './enterprise-core-schema.mjs';
import { ensureIdentityAccessSchema } from './identity-access.mjs';
import { resolveAuthorizationContext, hasPermission, requirePermission } from './authorization-context.mjs';

function fixture() {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE branches(id TEXT PRIMARY KEY,name TEXT NOT NULL,created_at TEXT NOT NULL)');
  db.prepare('INSERT INTO branches(id,name,created_at) VALUES(?,?,?)').run('branch-queretaro-demo','Querétaro demo','2026-01-01T00:00:00.000Z');
  ensureEnterpriseCoreSchema(db);
  ensureIdentityAccessSchema(db);
  const now = '2026-12-09T12:00:00.000Z';
  db.prepare("INSERT INTO users(id,email_normalized,display_name,status,created_at,updated_at) VALUES('u1','u@example.test','User','active',?,?)").run(now,now);
  db.prepare("INSERT INTO memberships(id,tenant_id,user_id,status,created_at) VALUES('m1','tenant-koffein-demo','u1','active',?)").run(now);
  db.prepare("INSERT INTO membership_role_bindings(id,tenant_id,membership_id,role_id,scope_type,scope_id,created_at) VALUES('b1','tenant-koffein-demo','m1','role-koffein-operator','tenant',NULL,?)").run(now);
  return db;
}

test('authorization context resolves only active membership and matching location scope', t => {
  const db=fixture(); t.after(()=>db.close());
  const ctx=resolveAuthorizationContext(db,{userId:'u1',tenantId:'tenant-koffein-demo',locationId:'location-branch-queretaro-demo'});
  assert.equal(ctx.membershipId,'m1');
  assert.equal(hasPermission(ctx,'operations.read'),true);
  assert.equal(hasPermission(ctx,'operations.manage'),false);
  assert.throws(()=>requirePermission(ctx,'operations.manage'),{code:'PERMISSION_DENIED'});
});

test('authorization rejects cross-tenant or inactive locations', t => {
  const db=fixture(); t.after(()=>db.close());
  assert.throws(()=>resolveAuthorizationContext(db,{userId:'u1',tenantId:'tenant-koffein-demo',locationId:'location-does-not-exist'}),{code:'LOCATION_OUT_OF_SCOPE'});
  db.prepare("UPDATE memberships SET status='revoked' WHERE id='m1'").run();
  assert.throws(()=>resolveAuthorizationContext(db,{userId:'u1',tenantId:'tenant-koffein-demo',locationId:'location-branch-queretaro-demo'}),{code:'MEMBERSHIP_REQUIRED'});
});

test('location-scoped roles do not leak permissions into another location', t => {
  const db=fixture(); t.after(()=>db.close());
  const now='2026-12-09T12:00:00.000Z';
  db.prepare("INSERT INTO locations(id,tenant_id,legal_entity_id,business_unit_id,code,name,location_type,timezone,currency_code,status,created_at) VALUES('location-second','tenant-koffein-demo','entity-koffein-demo','unit-koffein-demo','SECOND','Second','cafe','America/Mexico_City','MXN','active',?)").run(now);
  db.prepare("INSERT INTO membership_role_bindings(id,tenant_id,membership_id,role_id,scope_type,scope_id,created_at) VALUES('b2','tenant-koffein-demo','m1','role-koffein-manager','location','location-branch-queretaro-demo',?)").run(now);
  const first=resolveAuthorizationContext(db,{userId:'u1',tenantId:'tenant-koffein-demo',locationId:'location-branch-queretaro-demo'});
  const second=resolveAuthorizationContext(db,{userId:'u1',tenantId:'tenant-koffein-demo',locationId:'location-second'});
  assert.equal(hasPermission(first,'operations.manage'),true);
  assert.equal(hasPermission(second,'operations.manage'),false);
});
