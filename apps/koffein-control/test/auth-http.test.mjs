import test from 'node:test';
import assert from 'node:assert/strict';
import { createControlServer } from '../server.mjs';
import { ControlStore } from '../sqlite-store.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const bootstrapToken = 'local-test-bootstrap-token-with-32-plus-characters';

test('HTTP bootstrap creates the first owner, login issues a host-only session and logout revokes it', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'koffein-auth-http-'));
  const store = new ControlStore(path.join(directory, 'control.sqlite'));
  store.ensureBranch({ id: 'auth-test-branch', name: 'Auth test branch' });
  const authConfig = {
    KOFFEIN_BOOTSTRAP_TOKEN: bootstrapToken,
    KOFFEIN_BOOTSTRAP_TENANT_ID: 'tenant-koffein-demo',
    KOFFEIN_BOOTSTRAP_LOCATION_ID: 'location-auth-test-branch'
  };
  const { server } = createControlServer({ host: '127.0.0.1', port: 0, store, authConfig });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const origin = base;
    assert.ok(store.db.prepare('SELECT 1 FROM locations WHERE id=? AND status=\'active\'').get('location-branch-queretaro-demo'));
    const status = await fetch(`${base}/api/auth/bootstrap-status`);
    assert.deepEqual(await status.json(), { authRequired: false, required: true, configured: true, available: true });

    const boot = await fetch(`${base}/api/auth/bootstrap`, {
      method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        bootstrapToken, email: 'Owner@Example.com', displayName: 'Initial Owner',
        password: 'A-strong-password-2026!'
      })
    });
    assert.equal(boot.status, 201);
    const bootBody = await boot.json();
    assert.equal(bootBody.user.email, 'owner@example.com');
    assert.equal(Object.hasOwn(bootBody, 'token'), false);
    const cookieHeader = boot.headers.get('set-cookie');
    assert.match(cookieHeader, /HttpOnly/);
    assert.match(cookieHeader, /SameSite=Strict/);
    assert.ok(cookieHeader.includes('Path=/api'));
    assert.doesNotMatch(cookieHeader, /Domain=/);
    const cookie = cookieHeader.split(';')[0];

    const me = await fetch(`${base}/api/auth/me?tenantId=tenant-koffein-demo&locationId=location-auth-test-branch`, { headers: { cookie } });
    assert.equal(me.status, 200);
    const meBody = await me.json();
    assert.equal(meBody.user.email, 'owner@example.com');
    assert.ok(meBody.authorization.permissions.includes('operations.manage'));

    const secondBootstrap = await fetch(`${base}/api/auth/bootstrap`, {
      method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        bootstrapToken, email: 'second@example.com', displayName: 'Second Owner',
        password: 'Another-strong-password-2026!'
      })
    });
    assert.equal(secondBootstrap.status, 409);

    const logout = await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { origin, cookie } });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
    const afterLogout = await fetch(`${base}/api/auth/me`, { headers: { cookie } });
    assert.equal(afterLogout.status, 401);

    const login = await fetch(`${base}/api/auth/login`, {
      method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'OWNER@example.com', password: 'A-strong-password-2026!' })
    });
    assert.equal(login.status, 200);
    assert.equal((await login.json()).scopes[0].locationId, 'location-auth-test-branch');
    assert.ok(login.headers.get('set-cookie'));

    const invalidLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'owner@example.com', password: 'incorrect-password' })
    });
    assert.equal(invalidLogin.status, 401);
  } finally {
    await new Promise(resolve => server.close(resolve));
    store.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('bootstrap and login mutations reject missing or hostile Origin', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'koffein-auth-origin-'));
  const store = new ControlStore(path.join(directory, 'control.sqlite'));
  const { server } = createControlServer({ host: '127.0.0.1', port: 0, store, authConfig: {} });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const origin of [undefined, 'https://attacker.example']) {
      const headers = { 'content-type': 'application/json' };
      if (origin) headers.origin = origin;
      const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers, body: '{}' });
      assert.equal(response.status, 403);
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
    store.close();
    await rm(directory, { recursive: true, force: true });
  }
});


test('authenticated command ingress derives scope from session and prices orders from PostgreSQL catalog', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'koffein-command-http-'));
  const store = new ControlStore(path.join(directory, 'control.sqlite'));
  store.ensureBranch({ id: 'auth-command-branch', name: 'Command test branch' });
  const calls = [];
  const client = {
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (sql.includes('SELECT device_id FROM nodaltra_devices')) return { rowCount: 1, rows: [{ device_id: 'device-test' }] };
      if (sql.includes('INSERT INTO nodaltra_command_receipts')) return { rowCount: 1, rows: [{ request_id: params[2] }] };
      if (sql.includes('SELECT version FROM nodaltra_aggregate_versions')) return { rowCount: 1, rows: [{ version: 0 }] };
      if (sql.includes('FROM nodaltra_catalog_items')) return { rowCount: 1, rows: [{ item_id: 'coffee-test', name: 'Café de prueba', price_minor: '4500', currency: 'MXN', catalog_version: 'catalog-v1' }] };
      return { rowCount: 1, rows: [] };
    },
    release() {}
  };
  const commandRuntime = { pool: { async connect() { return client; } } };
  const authConfig = {
    KOFFEIN_REQUIRE_AUTH: 'true',
    KOFFEIN_BOOTSTRAP_TOKEN: bootstrapToken,
    KOFFEIN_BOOTSTRAP_TENANT_ID: 'tenant-koffein-demo',
    KOFFEIN_BOOTSTRAP_LOCATION_ID: 'location-auth-command-branch'
  };
  const { server } = createControlServer({ host: '127.0.0.1', port: 0, store, authConfig, commandRuntime });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const origin = base;
    const unauthorized = await fetch(`${base}/api/commands`, {
      method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{}'
    });
    assert.equal(unauthorized.status, 401);

    const boot = await fetch(`${base}/api/auth/bootstrap`, {
      method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ bootstrapToken, email: 'command-owner@example.com', displayName: 'Command Owner', password: 'A-strong-password-2026!' })
    });
    assert.equal(boot.status, 201);
    const cookie = boot.headers.get('set-cookie').split(';')[0];
    const response = await fetch(`${base}/api/commands`, {
      method: 'POST',
      headers: {
        origin, cookie, 'content-type': 'application/json',
        'x-tenant-id': 'tenant-koffein-demo', 'x-location-id': 'location-auth-command-branch'
      },
      body: JSON.stringify({
        schemaVersion: 1, requestId: '22222222-2222-4222-8222-222222222222',
        deviceId: 'device-test', aggregateType: 'order', aggregateId: 'order-http-1',
        expectedVersion: 0, commandType: 'order.submit', occurredAt: '2026-12-09T12:00:00.000Z',
        payload: { items: [{ productId: 'coffee-test', quantity: 2, price: 1 }] }
      })
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.outcome, 'accepted');
    assert.equal(result.data.totalMinor, 9000);
    assert.equal(result.data.status, 'received');
    assert.ok(calls.some(call => call.sql.includes('INSERT INTO nodaltra_orders')));
    assert.ok(calls.some(call => call.sql.includes('INSERT INTO nodaltra_outbox')));
    assert.ok(calls.some(call => call.sql.includes("set_config('app.tenant_id'")));
  } finally {
    await new Promise(resolve => server.close(resolve));
    store.close();
    await rm(directory, { recursive: true, force: true });
  }
});


test('device administration is authenticated, permission-gated and scoped to the selected location', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'koffein-device-http-'));
  const store = new ControlStore(path.join(directory, 'control.sqlite'));
  store.ensureBranch({ id: 'device-admin-branch', name: 'Device admin branch' });
  const devices = new Map();
  const calls = [];
  const client = {
    async query(sql, params = []) {
      const statement = String(sql).trim();
      calls.push({ statement, params });
      if (statement.startsWith('SELECT device_id AS')) {
        return { rowCount: devices.size, rows: [...devices.values()].map(d => ({ ...d })) };
      }
      if (statement.startsWith('SELECT status, location_id')) {
        const existing = devices.get(params[1]);
        return { rowCount: existing ? 1 : 0, rows: existing ? [{ status: existing.status, location_id: existing.location_id }] : [] };
      }
      if (statement.startsWith('INSERT INTO nodaltra_devices')) {
        devices.set(params[1], { deviceId: params[1], location_id: params[2], status: 'active' });
        return { rowCount: 1, rows: [] };
      }
      if (statement.startsWith('UPDATE nodaltra_devices')) {
        const existing = devices.get(params[2]);
        if (!existing || existing.location_id !== params[1] || existing.status !== 'active') return { rowCount: 0, rows: [] };
        existing.status = 'revoked';
        return { rowCount: 1, rows: [{ device_id: params[2] }] };
      }
      return { rowCount: 1, rows: [] };
    },
    release() {}
  };
  const commandRuntime = { pool: { async connect() { return client; } } };
  const authConfig = {
    KOFFEIN_REQUIRE_AUTH: 'true',
    KOFFEIN_BOOTSTRAP_TOKEN: bootstrapToken,
    KOFFEIN_BOOTSTRAP_TENANT_ID: 'tenant-koffein-demo',
    KOFFEIN_BOOTSTRAP_LOCATION_ID: 'location-device-admin-branch'
  };
  const { server } = createControlServer({ host: '127.0.0.1', port: 0, store, authConfig, commandRuntime });
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const base = `http://127.0.0.1:${server.address().port}`, origin = base;
    const unauthenticated = await fetch(`${base}/api/devices/register`, {
      method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ deviceId: 'kitchen-01' })
    });
    assert.equal(unauthenticated.status, 401);
    const boot = await fetch(`${base}/api/auth/bootstrap`, {
      method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ bootstrapToken, email: 'device-owner@example.com', displayName: 'Device Owner', password: 'A-strong-password-2026!' })
    });
    assert.equal(boot.status, 201);
    const cookie = boot.headers.get('set-cookie').split(';')[0];
    const headers = { origin, cookie, 'content-type': 'application/json', 'x-tenant-id': 'tenant-koffein-demo', 'x-location-id': 'location-device-admin-branch' };
    const registered = await fetch(`${base}/api/devices/register`, {
      method: 'POST', headers, body: JSON.stringify({ deviceId: 'kitchen-01', tenantId: 'attacker-tenant', locationId: 'attacker-location' })
    });
    assert.equal(registered.status, 201);
    assert.equal((await registered.json()).status, 'active');
    assert.ok(calls.some(call => call.statement.includes("set_config('app.tenant_id'") && call.params[0] === 'tenant-koffein-demo' && call.params[1] === 'location-device-admin-branch'));
    const duplicate = await fetch(`${base}/api/devices/register`, { method: 'POST', headers, body: JSON.stringify({ deviceId: 'kitchen-01' }) });
    assert.equal(duplicate.status, 200);
    assert.equal((await duplicate.json()).alreadyRegistered, true);
    const revoked = await fetch(`${base}/api/devices/kitchen-01/revoke`, { method: 'POST', headers, body: '{}' });
    assert.equal(revoked.status, 200);
    assert.equal((await revoked.json()).status, 'revoked');
    const reEnroll = await fetch(`${base}/api/devices/register`, { method: 'POST', headers, body: JSON.stringify({ deviceId: 'kitchen-01' }) });
    assert.equal(reEnroll.status, 409);
    const listed = await fetch(`${base}/api/devices`, { headers });
    assert.equal(listed.status, 200);
    assert.equal((await listed.json()).devices[0].status, 'revoked');
    const ownerRole = store.db.prepare(`
      SELECT b.role_id FROM membership_role_bindings b
      JOIN memberships m ON m.id=b.membership_id
      WHERE m.user_id=(SELECT id FROM users WHERE email_normalized='device-owner@example.com')
      LIMIT 1
    `).get();
    store.db.prepare("DELETE FROM role_permissions WHERE tenant_id='tenant-koffein-demo' AND role_id=? AND permission_code='platform.organization.manage'").run(ownerRole.role_id);
    const denied = await fetch(`${base}/api/devices/register`, { method: 'POST', headers, body: JSON.stringify({ deviceId: 'cashier-02' }) });
    assert.equal(denied.status, 403);
    assert.equal(devices.has('cashier-02'), false);
  } finally {
    await new Promise(resolve => server.close(resolve));
    store.close();
    await rm(directory, { recursive: true, force: true });
  }
});
