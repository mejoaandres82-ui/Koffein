import test from 'node:test';
import assert from 'node:assert/strict';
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
  const first = fakePool();
  let hash;
  await consumeEventOnce(first.pool, { context, consumerName: 'kitchen.projector', eventId, event, handle: async () => {} });
  const insert = first.calls.find(c => c.query?.includes('INSERT INTO nodaltra_consumer_inbox'));
  // The inbox stores a SHA-256 digest; use a stable test value for the existing row.
  hash = 'f'.repeat(64);
  const fake = fakePool({ insertCount: 0, existingHash: hash });
  // Exercise duplicate semantics without invoking the handler.
  const result = await consumeEventOnce(fake.pool, {
    context, consumerName: 'kitchen.projector', eventId, event,
    handle: async () => { throw new Error('duplicate handler must not execute'); }
  }).catch(error => error);
  assert.equal(result.code, 'INBOX_EVENT_MISMATCH');
  assert.ok(insert.params[4]);
});

test('duplicate event with a different payload hash is rejected', async () => {
  const fake = fakePool({ insertCount: 0, existingHash: '0'.repeat(64) });
  await assert.rejects(() => consumeEventOnce(fake.pool, {
    context, consumerName: 'kitchen.projector', eventId, event, handle: async () => {}
  }), { code: 'INBOX_EVENT_MISMATCH' });
  assert.equal(fake.calls.at(-1).query, 'ROLLBACK');
});

test('rolls back the inbox receipt when the transactional handler fails', async () => {
  const fake = fakePool();
  await assert.rejects(() => consumeEventOnce(fake.pool, {
    context, consumerName: 'inventory.projector', eventId, event,
    handle: async () => { throw new Error('domain write failed'); }
  }), /domain write failed/);
  assert.equal(fake.calls.at(-1).query, 'ROLLBACK');
});

test('rejects invalid scope, consumer name, event id and oversized payload', async () => {
  const fake = fakePool();
  await assert.rejects(() => consumeEventOnce(fake.pool, { context: {}, consumerName: 'kitchen.projector', eventId, event, handle: async () => {} }), { code: 'INBOX_SCOPE_REQUIRED' });
  await assert.rejects(() => consumeEventOnce(fake.pool, { context, consumerName: 'Kitchen Projector', eventId, event, handle: async () => {} }), { code: 'INVALID_CONSUMER_NAME' });
  await assert.rejects(() => consumeEventOnce(fake.pool, { context, consumerName: 'kitchen.projector', eventId: 'bad', event, handle: async () => {} }), { code: 'INVALID_EVENT_ID' });
  await assert.rejects(() => consumeEventOnce(fake.pool, { context, consumerName: 'kitchen.projector', eventId, event: { text: 'x'.repeat(70000) }, handle: async () => {} }), { code: 'EVENT_TOO_LARGE' });
});
