import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  authenticatePassword, createSession, ensureIdentityAccessSchema,
  getActiveSession, hashPassword, revokeSession, setUserPassword, verifyPassword
} from './identity-access.mjs';

function fixture() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users(
      id TEXT PRIMARY KEY,email_normalized TEXT NOT NULL UNIQUE,display_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL,updated_at TEXT NOT NULL
    ) STRICT;
  `);
  ensureIdentityAccessSchema(db);
  db.prepare('INSERT INTO users(id,email_normalized,display_name,status,created_at,updated_at) VALUES(?,?,?,?,?,?)')
    .run('user-1','owner@example.test','Owner','active','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z');
  return db;
}

test('password hashes use unique salts and verify without storing plaintext', async () => {
  const first = await hashPassword('correct horse battery staple');
  const second = await hashPassword('correct horse battery staple');
  assert.notEqual(first, second);
  assert.equal(await verifyPassword('correct horse battery staple', first), true);
  assert.equal(await verifyPassword('incorrect password', first), false);
  assert.equal(await verifyPassword('correct horse battery staple', 'invalid'), false);
  await assert.rejects(hashPassword('short'), { code: 'INVALID_PASSWORD' });
});

test('credential lifecycle authenticates normalized email and locks repeated failures', async t => {
  const db = fixture();
  t.after(() => db.close());
  await setUserPassword(db, { userId:'user-1', password:'a sufficiently long password' });
  assert.deepEqual(await authenticatePassword(db, { email:' OWNER@EXAMPLE.TEST ', password:'a sufficiently long password' }), { userId:'user-1' });
  for (let i=0;i<5;i++) assert.equal(await authenticatePassword(db, { email:'owner@example.test', password:'wrong password' }), null);
  const locked = db.prepare('SELECT failed_attempts,locked_until FROM user_credentials WHERE user_id=?').get('user-1');
  assert.equal(locked.failed_attempts, 5);
  assert.ok(Date.parse(locked.locked_until) > Date.now());
  assert.equal(await authenticatePassword(db, { email:'owner@example.test', password:'a sufficiently long password' }), null);
});

test('password changes revoke every active session', async t => {
  const db = fixture();
  t.after(() => db.close());
  await setUserPassword(db, { userId:'user-1', password:'first sufficiently long password' });
  const session = createSession(db, { userId:'user-1' });
  assert.ok(getActiveSession(db, session.token));
  await setUserPassword(db, { userId:'user-1', password:'second sufficiently long password' });
  assert.equal(getActiveSession(db, session.token), null);
  const row = db.prepare('SELECT revoked_at FROM auth_sessions').get();
  assert.ok(row.revoked_at);
  assert.deepEqual(await authenticatePassword(db, { email:'owner@example.test', password:'second sufficiently long password' }), { userId:'user-1' });
});

test('unknown and suspended accounts do not authenticate', async t => {
  const db = fixture();
  t.after(() => db.close());
  await setUserPassword(db, { userId:'user-1', password:'a sufficiently long password' });
  assert.equal(await authenticatePassword(db, { email:'missing@example.test', password:'a sufficiently long password' }), null);
  db.prepare("UPDATE users SET status='suspended' WHERE id='user-1'").run();
  assert.equal(await authenticatePassword(db, { email:'owner@example.test', password:'a sufficiently long password' }), null);
});

test('sessions store only token digests and can be inspected, expired and revoked', t => {
  const db = fixture();
  t.after(() => db.close());
  const now = Date.parse('2026-12-09T12:00:00.000Z');
  const session = createSession(db, { userId:'user-1', now, ttlMs:60_000 });
  assert.equal(typeof session.token, 'string');
  assert.equal(db.prepare('SELECT token_hash FROM auth_sessions').get().token_hash.includes(session.token), false);
  assert.equal(getActiveSession(db, session.token, { now:now+1 }).userId, 'user-1');
  assert.equal(getActiveSession(db, session.token, { now:now+60_000 }), null);
  assert.equal(revokeSession(db, session.token, { now:now+2 }), true);
  assert.equal(revokeSession(db, session.token, { now:now+3 }), false);
  assert.equal(getActiveSession(db, session.token, { now:now+4 }), null);
});

test('suspended users cannot authenticate or create new sessions', async t => {
  const db = fixture();
  t.after(() => db.close());
  await setUserPassword(db, { userId:'user-1', password:'a sufficiently long password' });
  db.prepare("UPDATE users SET status='suspended' WHERE id='user-1'").run();
  assert.equal(await authenticatePassword(db, { email:'owner@example.test', password:'a sufficiently long password' }), null);
  assert.throws(() => createSession(db, { userId:'user-1' }), { code:'USER_NOT_ACTIVE' });
});

test('passwords longer than the supported maximum are never truncated into a valid credential', async t => {
  const db = fixture();
  t.after(() => db.close());
  const maximumPassword = 'x'.repeat(128);
  await setUserPassword(db, { userId:'user-1', password:maximumPassword });
  assert.deepEqual(await authenticatePassword(db, { email:'owner@example.test', password:maximumPassword }), { userId:'user-1' });
  assert.equal(await authenticatePassword(db, { email:'owner@example.test', password:maximumPassword + 'attacker-suffix' }), null);
});
