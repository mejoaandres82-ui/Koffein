import test from 'node:test';
import assert from 'node:assert/strict';
import { executeCommandIngress } from '../command-ingress.mjs';

const valid={schemaVersion:1,requestId:'11111111-1111-4111-8111-111111111111',deviceId:'device-a',aggregateType:'order',aggregateId:'order-a',expectedVersion:0,commandType:'order.submit',occurredAt:'2026-12-09T12:00:00.000Z',payload:{items:[]}};

test('rejects untrusted tenant and actor fields before touching persistence',async()=>{
 let connected=false;
 await assert.rejects(()=>executeCommandIngress({pool:{async connect(){connected=true;}},context:{tenantId:'t',locationId:'l',userId:'u'},body:{...valid,tenantId:'attacker'},handlers:{'order.submit':async()=>({})}}),{code:'UNTRUSTED_COMMAND_FIELD'});
 assert.equal(connected,false);
});

test('does not accept commands without a registered domain handler',async()=>{
 let connected=false;
 await assert.rejects(()=>executeCommandIngress({pool:{async connect(){connected=true;}},context:{tenantId:'t',locationId:'l',userId:'u'},body:valid,handlers:{}}),{code:'COMMAND_HANDLER_UNAVAILABLE'});
 assert.equal(connected,false);
});

test('requires trusted server authorization context',async()=>{
 let connected=false;
 await assert.rejects(()=>executeCommandIngress({pool:{async connect(){connected=true;}},context:{tenantId:'t',locationId:'l'},body:valid,handlers:{'order.submit':async()=>({})}}),{code:'AUTH_CONTEXT_REQUIRED'});
 assert.equal(connected,false);
});
