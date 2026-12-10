import test from 'node:test';
import assert from 'node:assert/strict';
import { claimOutboxBatch, markOutboxPublished, rescheduleOutboxFailure, publishOutboxBatch, renewOutboxLease, runOutboxWorker, getOutboxHealth } from '../src/outbox-publisher.mjs';

const context = { tenantId: 'tenant-a', locationId: 'location-a' };
const eventId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
function fakePool({ rows = [{ eventId, topic: 'order.created', payload: { eventId, orderId: 'order-a' }, attempts: 1, leaseToken: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' }], healthRows = [{ pending: '2', leased: '1', dead_lettered: '3', published: '9', oldest_pending_at: '2026-12-09T10:00:00.000Z' }] } = {}) {
  const calls = [];
  const client = {
    async query(sql, params = []) {
      calls.push({ scope: 'tx', sql: String(sql), params });
      if (String(sql).includes('RETURNING o.event_id')) return { rowCount: rows.length, rows };
      if (String(sql).includes('count(*) FILTER')) return { rowCount: 1, rows: healthRows };
      return { rowCount: 1, rows: [] };
    },
    release() { calls.push({ scope: 'release' }); }
  };
  return {
    calls,
    pool: {
      async connect() { return client; }
    }
  };
}

test('claims a scoped bounded batch using leases and SKIP LOCKED', async () => {
  const fake = fakePool();
  const result = await claimOutboxBatch(fake.pool, { context, workerId: 'worker-01', limit: 10, leaseSeconds: 30 });
  assert.equal(result.length, 1);
  assert.equal(result[0].eventId, eventId);
  const claim = fake.calls.find(c => c.sql.includes('FOR UPDATE SKIP LOCKED'));
  assert.ok(claim);
  assert.deepEqual(claim.params.slice(0, 2), ['tenant-a', 'location-a']);
  assert.ok(fake.calls.some(c => c.sql.includes("set_config('app.tenant_id'")));
  assert.equal(fake.calls.at(-2).sql, 'COMMIT');
});

test('claims only explicitly subscribed topics and rejects malformed topic filters', async () => {
 const fake=fakePool();
 await claimOutboxBatch(fake.pool,{context,workerId:'worker-01',topics:['order.accept']});
 const claim=fake.calls.find(c=>c.sql.includes('FOR UPDATE SKIP LOCKED'));
 assert.ok(claim.sql.includes('topic=ANY($7)'));
 assert.deepEqual(claim.params[6],['order.accept']);
 await assert.rejects(()=>claimOutboxBatch(fake.pool,{context,topics:['not a topic']}),{code:'INVALID_TOPICS'});
});

test('marks published only with the matching worker lease', async () => {
  const fake = fakePool();
  await markOutboxPublished(fake.pool, { context, eventId, workerId: 'worker-01', leaseToken: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' });
  const update = fake.calls.find(c => c.sql?.includes('UPDATE nodaltra_outbox SET published_at'));
  assert.ok(update.sql.includes('locked_by=$4'));
  assert.deepEqual(update.params.slice(0, 5), ['tenant-a', 'location-a', eventId, 'worker-01', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc']);
});

test('schedules capped exponential retry and stores only a safe error code', async () => {
  const fake = fakePool();
  const now = new Date('2026-12-09T12:00:00.000Z');
  const result = await rescheduleOutboxFailure(fake.pool, {
    context, eventId, workerId: 'worker-01', leaseToken: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', attempts: 4, error: { code: 'UPSTREAM_TIMEOUT' }, now
  });
  assert.equal(result.delaySeconds, 40);
  assert.equal(result.retryAt.toISOString(), '2026-12-09T12:00:40.000Z');
  const update = fake.calls.find(c => c.sql?.includes('available_at=CASE'));
  assert.equal(update.params[6], 'UPSTREAM_TIMEOUT');
  assert.equal(update.params[8], 'cccccccc-cccc-4ccc-8ccc-cccccccccccc');
});

test('publishes at least once with stable event id and marks only after delivery', async () => {
  const fake = fakePool(); let delivered;
  const result = await publishOutboxBatch(fake.pool, {
    context, workerId: 'worker-01',
    deliver: async (event, metadata) => { delivered = { event, metadata }; }
  });
  assert.equal(result.results[0].status, 'published');
  assert.equal(delivered.metadata.idempotencyKey, eventId);
  assert.ok(fake.calls.findIndex(c => c.sql?.includes('UPDATE nodaltra_outbox SET published_at')) >
    fake.calls.findIndex(c => c.sql?.includes('FOR UPDATE SKIP LOCKED')));
});

test('delivery failures release the lease and schedule retry without marking published', async () => {
  const fake = fakePool();
  const result = await publishOutboxBatch(fake.pool, {
    context, workerId: 'worker-01',
    deliver: async () => { throw Object.assign(new Error('private detail must not persist'), { code: 'BROKER_DOWN' }); },
    now: new Date('2026-12-09T12:00:00.000Z')
  });
  assert.equal(result.results[0].status, 'retry_scheduled');
  assert.equal(result.results[0].delaySeconds, 5);
  const update = fake.calls.find(c => c.sql?.includes('available_at=CASE'));
  assert.ok(update.sql.includes('available_at='));
  assert.equal(update.params[6], 'BROKER_DOWN');
  assert.equal(update.params[8], 'cccccccc-cccc-4ccc-8ccc-cccccccccccc');
  assert.ok(!JSON.stringify(fake.calls).includes('private detail'));
});



test('reports scoped outbox health without returning event payloads', async () => {
  const fake = fakePool();
  const health = await getOutboxHealth(fake.pool, { context });
  assert.deepEqual(health, {
    pending: 2, leased: 1, deadLettered: 3, published: 9,
    oldestPendingAt: '2026-12-09T10:00:00.000Z'
  });
  const query = fake.calls.find(c => c.sql?.includes('count(*) FILTER'));
  assert.deepEqual(query.params.slice(0, 2), ['tenant-a', 'location-a']);
  assert.ok(!query.sql.includes('payload'));
});

test('fencing token is required to renew and acknowledge a claim', async () => {
  const fake = fakePool();
  const token = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  await renewOutboxLease(fake.pool, { context, eventId, workerId: 'worker-01', leaseToken: token, leaseSeconds: 30 });
  const update = fake.calls.find(c => c.sql?.includes('SET locked_until='));
  assert.equal(update.params[4], token);
  assert.ok(update.sql.includes('lease_token=$5'));
});

test('exhausted deliveries are dead-lettered instead of retried forever', async () => {
  const fake = fakePool();
  const result = await rescheduleOutboxFailure(fake.pool, {
    context, eventId, workerId: 'worker-01', leaseToken: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    attempts: 12, maxAttempts: 12, error: { code: 'PERMANENT_FAILURE' }
  });
  assert.equal(result.status, 'dead_lettered');
  const update = fake.calls.find(c => c.sql?.includes('UPDATE nodaltra_outbox SET'));
  assert.ok(update.sql.includes('dead_lettered_at=CASE'));
  assert.equal(update.params[7], true);
});

test('worker stops gracefully after the current batch when aborted', async () => {
  const fake = fakePool({ rows: [] });
  const controller = new AbortController();
  const result = await runOutboxWorker(fake.pool, {
    context, workerId: 'worker-01', deliver: async () => {},
    signal: controller.signal, onBatch: async () => controller.abort()
  });
  assert.equal(result.stopped, true);
  assert.equal(result.totals.batches, 1);
});

test('rejects invalid scope and unbounded batches', async () => {
  const fake = fakePool();
  await assert.rejects(() => claimOutboxBatch(fake.pool, { context: {}, limit: 1 }), { code: 'OUTBOX_SCOPE_REQUIRED' });
  await assert.rejects(() => claimOutboxBatch(fake.pool, { context, limit: 101 }), { code: 'INVALID_BATCH_SIZE' });
});
