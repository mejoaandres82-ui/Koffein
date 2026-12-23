import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { consumeEventOnce } from '../src/consumer-inbox.mjs';

const context = { tenantId: 'tenant-a', locationId: 'location-a' };
const eventId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
function fakePool({ insertCount = 1, existingHash = 'f'.repeat(64) } = {}) {
  const calls = [];
  const client = {
    async query(sql, params = []) {
      const query = String(sql);
      calls.push({ query, params });
      if (query.includes('INSERT INTO nodaltra_consumer_inbox')) return { rowCount: insertCount, rows: insertCount ? [{ event_id: eventId }] : [] };
      if (query.includes('SELECT event_hash')) return { rowCount: 1, rows: [{ event_hash: existingHash }] };
      return { rowCount: 1, rows: [] };
    },
    release() { calls.push({ release: true }); }
  };
  return { calls, pool: { async connect() { return client; } } };
}
const event = { eventId, type: 'order.created', data: { orderId: 'order-a', total: 100 } };

test('executes consumer handler and commits inbox receipt atomically', async () => {
  const fake = fakePool(); let handled;
  const result = await consumeEventOnce(fake.pool, {
    context, consumerName: 'kitchen.projector', eventId, event,
    handle: async (tx, payload, scope) => { handled = { tx, payload, scope }; return { applied: true }; }
  });
  assert.equal(result.duplicate, false);
  assert.equal(result.result.applied, true);
  assert.equal(handled.payload, event);
  assert.equal(handled.scope.tenantId, 'tenant-a');
  assert.ok(fake.calls.some(c => c.query?.includes("set_config('app.tenant_id'")));
  assert.equal(fake.calls.at(-2).query, 'COMMIT');
});

test('skips a duplicate event when the canonical payload hash matches', async () => {
  const canonical = JSON.stringify({ data: { orderId: 'order-a', total: 100 }, eventId, type: 'order.created' });
  const hash = createHash('sha256').update(canonical).digest('hex');
  const fake = fakePool({ insertCount: 0, existingHash: hash });
  const reorderedEvent = { type: 'order.created', data: { total: 100, orderId: 'order-a' }, eventId };
  const result = await consumeEventOnce(fake.pool, {
    context, consumerName: 'kitchen.projector', eventId, event: reorderedEvent,
    handle: async () => { throw new Error('duplicate handler must not execute'); }
  });
  assert.equal(result.duplicate, true);
  assert.equal(fake.calls.at(-2).query, 'COMMIT');
});

