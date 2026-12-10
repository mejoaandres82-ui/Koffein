import { createControlServer } from '../server.mjs';
import { ControlStore } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('Control MVP refuses non-loopback bind addresses', () => {
  assert.throws(() => createControlServer({ host:'0.0.0.0', port:4173 }), { code:'LOCAL_BIND_REQUIRED' });
  assert.throws(() => createControlServer({ host:'192.168.1.20', port:4173 }), { code:'LOCAL_BIND_REQUIRED' });
});

test('local API health, append, replay, read and Origin protection', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'koffein-control-api-'));
  const store = new ControlStore(path.join(directory, 'control.sqlite'));
  const { server } = createControlServer({ host:'127.0.0.1', port:0, store });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    const base = `http://127.0.0.1:${address.port}`;
    const health = await fetch(`${base}/api/health`);
    assert.equal(health.status, 200);
    assert.equal((await health.json()).storage, 'sqlite');

    const payload = {
      branchId:'branch-api', branchName:'Koffein API test',
      requestId:'api-request-001', action:'order.created',
      payload:{orderId:'api-order-001'}, actorId:'operator-01', expectedVersion:0
    };
    const rejected = await fetch(`${base}/api/operations`, {
      method:'POST', headers:{'content-type':'application/json',origin:'https://malicious.example'},
      body:JSON.stringify(payload)
    });
    assert.equal(rejected.status, 403);

    const headers = {'content-type':'application/json',origin:base};
    const created = await fetch(`${base}/api/operations`, {method:'POST',headers,body:JSON.stringify(payload)});
    assert.equal(created.status, 201);
    assert.equal((await created.json()).operation.resultingVersion, 1);
    const replay = await fetch(`${base}/api/operations`, {method:'POST',headers,body:JSON.stringify(payload)});
    assert.equal(replay.status, 200);
    assert.equal((await replay.json()).replayed, true);
    const workspaceState = {
      schemaVersion:1, branchId:'branch-workspace-api', branchName:'Workspace API',
      ingredients:[], suppliers:[], recipes:[], products:[{id:'product-api-1',name:'Producto API'}], orders:[],
      purchaseOrders:[], stockMovements:[], cashMovements:[], cashShifts:[],
      wasteRecords:[], audit:[]
    };
    const initialWorkspace = await fetch(`${base}/api/workspace?branchId=branch-workspace-api&branchName=Workspace%20API`);
    assert.equal((await initialWorkspace.json()).version, 0);
    const savedWorkspace = await fetch(`${base}/api/workspace`, {
      method:'PUT', headers, body:JSON.stringify({
        branchId:'branch-workspace-api', branchName:'Workspace API',
        expectedVersion:0, state:workspaceState
      })
    });
    assert.equal(savedWorkspace.status, 200);
    const savedBody=await savedWorkspace.json();assert.equal(savedBody.version,1);assert.equal(savedBody.recordedEvents,1);
    const loadedWorkspace = await fetch(`${base}/api/workspace?branchId=branch-workspace-api&branchName=Workspace%20API`);
    assert.deepEqual((await loadedWorkspace.json()).state,workspaceState);
    const intelligenceResponse=await fetch(`${base}/api/database/intelligence?branchId=branch-workspace-api`);
    assert.equal(intelligenceResponse.status,200);
    const intelligence=await intelligenceResponse.json();
    assert.equal(intelligence.sourceMode,'workspace');
    assert.equal(intelligence.totals.recordedEvents,1);
    assert.equal(intelligence.coverage.find(item=>item.domain==='catalog').status,'observed');

    const listing = await fetch(`${base}/api/operations?branchId=branch-api`);
    const data = await listing.json();
    assert.equal(data.version, 1);
    assert.equal(data.operations.length, 1);
  } finally {
    await new Promise(resolve => server.close(resolve));
    store.close();
    await rm(directory, {recursive:true,force:true});
  }
});
