import test from 'node:test';
import assert from 'node:assert/strict';
import { createControlServer } from '../server.mjs';
import { ControlStore } from '../sqlite-store.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const bootstrapToken = 'kds-api-test-bootstrap-secret-with-more-than-32-characters';
const ticketId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

test('authenticated KDS API returns location-scoped tickets with the command aggregate version', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'nodaltra-kds-api-'));
  const store = new ControlStore(path.join(directory, 'control.sqlite'));
  store.ensureBranch({ id: 'kds-api-branch', name: 'KDS API test location' });
  const calls = [];
  const client = {
    async query(sql, params = []) {
      const statement = String(sql);
      calls.push({ statement, params });
      if (statement.includes('FROM nodaltra_kitchen_tickets t')) {
        return { rowCount: 1, rows: [{
          ticketId, orderId: 'order-kds-1', status: 'preparing',
          acceptedAt: '2026-12-10T10:00:00.000Z',
          createdAt: '2026-12-10T10:00:00.000Z',
          updatedAt: '2026-12-10T10:01:00.000Z',
          aggregateVersion: '3',
          lines: [{ lineNumber: 1, itemId: 'coffee-1', name: 'Latte', quantity: 2 }]
        }] };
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
    KOFFEIN_BOOTSTRAP_LOCATION_ID: 'location-kds-api-branch'
  };
  const { server } = createControlServer({ host: '127.0.0.1', port: 0, store, authConfig, commandRuntime });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const base = 'http://127.0.0.1:' + server.address().port;
    const unauthorized = await fetch(base + '/api/kitchen/tickets', {
      headers: { 'x-tenant-id': 'tenant-koffein-demo', 'x-location-id': 'location-kds-api-branch' }
    });
    assert.equal(unauthorized.status, 401);

    const boot = await fetch(base + '/api/auth/bootstrap', {
      method: 'POST',
      headers: { origin: base, 'content-type': 'application/json' },
      body: JSON.stringify({
        bootstrapToken, email: 'kds-owner@example.com', displayName: 'KDS Owner',
        password: 'A-strong-password-2026!'
      })
    });
    assert.equal(boot.status, 201);
    const cookie = boot.headers.get('set-cookie').split(';')[0];
    const response = await fetch(base + '/api/kitchen/tickets', {
      headers: {
        cookie,
        'x-tenant-id': 'tenant-koffein-demo',
        'x-location-id': 'location-kds-api-branch'
      }
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.tickets.length, 1);
    assert.equal(body.tickets[0].ticketId, ticketId);
    assert.equal(Number(body.tickets[0].aggregateVersion), 3);
    assert.equal(body.tickets[0].lines[0].name, 'Latte');
    const queueQuery = calls.find(call => call.statement.includes('FROM nodaltra_kitchen_tickets t'));
    assert.ok(queueQuery);
    assert.deepEqual(queueQuery.params, ['tenant-koffein-demo', 'location-kds-api-branch', null]);
    assert.match(queueQuery.statement, /av\.aggregate_type='kitchen_ticket'/);
    assert.match(queueQuery.statement, /GROUP BY t\.tenant_id,t\.location_id,t\.ticket_id,av\.version/);
    assert.ok(calls.some(call => call.statement.includes("set_config('app.tenant_id'")));
  } finally {
    await new Promise(resolve => server.close(resolve));
    store.close();
    await rm(directory, { recursive: true, force: true });
  }
});
