import test from 'node:test';
import assert from 'node:assert/strict';
import { createControlServer } from '../server.mjs';
import { ControlStore } from '../sqlite-store.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const bootstrapToken = 'auth-enforcement-test-secret-32-characters-minimum';

test('enforced API requires a session, permission and exact tenant/location branch scope', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'koffein-auth-enforce-'));
  const store = new ControlStore(path.join(directory, 'control.sqlite'));
  store.ensureBranch({ id: 'auth-protected-branch', name: 'Protected branch' });
  store.ensureBranch({ id: 'auth-other-branch', name: 'Other branch' });
  const authConfig = {
    KOFFEIN_REQUIRE_AUTH: 'true',
    KOFFEIN_BOOTSTRAP_TOKEN: bootstrapToken,
    KOFFEIN_BOOTSTRAP_TENANT_ID: 'tenant-koffein-demo',
    KOFFEIN_BOOTSTRAP_LOCATION_ID: 'location-auth-protected-branch'
  };
  const { server } = createControlServer({ host: '127.0.0.1', port: 0, store, authConfig });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const origin = base;
    const unauthenticated = await fetch(`${base}/api/operations?branchId=auth-protected-branch`);
    assert.equal(unauthenticated.status, 401);

    const bootstrap = await fetch(`${base}/api/auth/bootstrap`, {
      method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        bootstrapToken, email: 'secure-owner@example.com', displayName: 'Secure Owner',
        password: 'A-strong-password-2026!'
      })
    });
    assert.equal(bootstrap.status, 201);
    const cookie = bootstrap.headers.get('set-cookie').split(';')[0];
    const headers = { cookie, 'x-tenant-id': 'tenant-koffein-demo', 'x-location-id': 'location-auth-protected-branch' };

    const missingScope = await fetch(`${base}/api/operations?branchId=auth-protected-branch`, { headers: { cookie } });
    assert.equal(missingScope.status, 400);

    const readable = await fetch(`${base}/api/operations?branchId=auth-protected-branch`, { headers });
    assert.equal(readable.status, 200);

    const crossLocation = await fetch(`${base}/api/operations?branchId=auth-protected-branch`, {
      headers: { ...headers, 'x-location-id': 'location-auth-other-branch' }
    });
    assert.equal(crossLocation.status, 404);

    const write = await fetch(`${base}/api/operations`, {
      method: 'POST', headers: { ...headers, origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        branchId: 'auth-protected-branch', branchName: 'Protected branch',
        requestId: 'secure-write-0001', action: 'order.created',
        payload: { orderId: 'order-1' }, actorId: 'attacker-controlled', expectedVersion: 0
      })
    });
    assert.equal(write.status, 201);
    const writeBody = await write.json();
    const identity = await fetch(`${base}/api/auth/me`, { headers });
    assert.equal(identity.status, 200);
    assert.equal(writeBody.operation.actorId, (await identity.json()).user.id);
    assert.notEqual(writeBody.operation.actorId, 'attacker-controlled');
  } finally {
    await new Promise(resolve => server.close(resolve));
    store.close();
    await rm(directory, { recursive: true, force: true });
  }
});
