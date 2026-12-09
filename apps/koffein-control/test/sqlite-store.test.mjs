import { ControlStore, ControlStoreError } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

async function withStore(run) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'koffein-control-'));
  const store = new ControlStore(path.join(directory, 'control.sqlite'));
  try { await run(store); }
  finally { store.close(); await rm(directory, { recursive:true, force:true }); }
}

const operation = (overrides = {}) => ({
  branchId:'branch-test', branchName:'Koffein Test', requestId:'request-0001',
  action:'order.created', payload:{ orderId:'order-001', totalMinor:12500 },
  actorId:'operator-01', expectedVersion:0, ...overrides
});

test('SQLite journal persists an operation and increments the branch version atomically', async () => {
  await withStore(store => {
    const result = store.appendOperation(operation());
    assert.equal(result.replayed, false);
    assert.equal(result.operation.resultingVersion, 1);
    const snapshot = store.getOperations('branch-test');
    assert.equal(snapshot.version, 1);
    assert.equal(snapshot.operations.length, 1);
    assert.equal(snapshot.operations[0].payload.totalMinor, 12500);
    assert.equal(store.health().database, 'ok');
    assert.equal(store.health().journalMode, 'wal');
  });
});

test('repeated request IDs are idempotent and do not duplicate the journal', async () => {
  await withStore(store => {
    const first = store.appendOperation(operation());
    const retry = store.appendOperation(operation());
    assert.equal(retry.replayed, true);
    assert.equal(retry.operation.id, first.operation.id);
    assert.equal(store.getOperations('branch-test').version, 1);
    assert.equal(store.getOperations('branch-test').operations.length, 1);
    assert.throws(
      () => store.appendOperation(operation({payload:{orderId:'different-order',totalMinor:12500}})),
      error => error instanceof ControlStoreError && error.code === 'IDEMPOTENCY_CONFLICT'
    );
  });
});

test('stale versions and unsupported actions are rejected without partial writes', async () => {
  await withStore(store => {
    store.appendOperation(operation());
    assert.throws(
      () => store.appendOperation(operation({requestId:'request-0002',expectedVersion:0})),
      error => error instanceof ControlStoreError && error.code === 'VERSION_CONFLICT' && error.status === 409
    );
    assert.throws(
      () => store.appendOperation(operation({requestId:'request-0003',expectedVersion:1,action:'payment.refund'})),
      error => error instanceof ControlStoreError && error.code === 'UNSUPPORTED_ACTION'
    );
    const snapshot = store.getOperations('branch-test');
    assert.equal(snapshot.version, 1);
    assert.equal(snapshot.operations.length, 1);
  });
});

test('branch identity cannot be silently renamed and payloads are bounded', async () => {
  await withStore(store => {
    store.appendOperation(operation());
    assert.throws(
      () => store.appendOperation(operation({requestId:'request-0002',expectedVersion:1,branchName:'Otra sucursal'})),
      error => error instanceof ControlStoreError && error.code === 'BRANCH_NAME_CONFLICT'
    );
    assert.throws(
      () => store.appendOperation(operation({requestId:'request-0003',expectedVersion:1,payload:{data:'x'.repeat(50_000)}})),
      error => error instanceof ControlStoreError && error.code === 'PAYLOAD_TOO_LARGE'
    );
    assert.equal(store.getOperations('branch-test').version, 1);
  });
});
