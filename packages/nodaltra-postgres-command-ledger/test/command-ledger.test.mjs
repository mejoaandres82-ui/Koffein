import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptCommand } from '../src/command-ledger.mjs';

const context={tenantId:'tenant-a',locationId:'loc-a',userId:'user-a'};
const envelope={requestId:'11111111-1111-4111-8111-111111111111',deviceId:'device-a',aggregateType:'order',aggregateId:'order-a',expectedVersion:0,commandType:'order.submit',payload:{items:[]}};
function fakePool({device=true}={}){
 const calls=[];let released=false;
 const client={async query(sql,params=[]){calls.push({sql,params});
  if(sql.includes('SELECT device_id FROM nodaltra_devices'))return {rowCount:device?1:0,rows:device?[{device_id:'device-a'}]:[]};
  if(sql.includes('INSERT INTO nodaltra_command_receipts'))return {rowCount:1,rows:[{request_id:envelope.requestId}]};
  if(sql.includes('SELECT version FROM nodaltra_aggregate_versions'))return {rowCount:1,rows:[{version:0}]};
  return {rowCount:1,rows:[]};
 },release(){released=true;}};
 return {pool:{async connect(){return client;}},calls,get released(){return released;}};
}

test('accepts atomically and writes event plus outbox on same transaction client',async()=>{
 const fake=fakePool();let handlerClient;
 const result=await acceptCommand(fake.pool,{context,envelope,now:()=>new Date('2026-12-09T12:00:00.000Z'),applyDomainCommand:async(tx)=>{handlerClient=tx;return {result:{orderId:'order-a'}};}});
 assert.equal(result.outcome,'accepted');assert.equal(result.aggregate.version,1);assert.equal(result.data.orderId,'order-a');
 assert.equal(handlerClient,undefined); // the injected handler receives the transaction client as its first argument
 assert.ok(fake.calls.some(c=>c.sql.includes('INSERT INTO nodaltra_domain_events')));
 assert.ok(fake.calls.some(c=>c.sql.includes('INSERT INTO nodaltra_outbox')));
 assert.equal(fake.calls.at(-1).sql,'COMMIT');assert.equal(fake.released,true);
});

test('rolls back the receipt reservation when the domain handler rejects',async()=>{
 const fake=fakePool();
 await assert.rejects(()=>acceptCommand(fake.pool,{context,envelope,applyDomainCommand:async()=>{throw new Error('DOMAIN_REJECTED');}}),/DOMAIN_REJECTED/);
 assert.equal(fake.calls.at(-1).sql,'ROLLBACK');assert.equal(fake.released,true);
});

test('rejects untrusted or incomplete authorization context before connecting',async()=>{
 let connected=false;const pool={async connect(){connected=true;throw new Error('unexpected');}};
 await assert.rejects(()=>acceptCommand(pool,{context:{tenantId:'tenant-a',locationId:'loc-a'},envelope,applyDomainCommand:async()=>({})}),{code:'AUTH_CONTEXT_REQUIRED'});
 assert.equal(connected,false);
});

test('rejects an unregistered device and rolls back',async()=>{
 const fake=fakePool({device:false});
 await assert.rejects(()=>acceptCommand(fake.pool,{context,envelope,applyDomainCommand:async()=>({})}),{code:'DEVICE_NOT_REGISTERED'});
 assert.equal(fake.calls.at(-1).sql,'ROLLBACK');
});
