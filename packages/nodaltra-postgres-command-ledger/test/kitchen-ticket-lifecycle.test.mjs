import test from 'node:test';
import assert from 'node:assert/strict';
import {createKitchenTicketLifecycleHandler} from '../src/kitchen-ticket-lifecycle.mjs';

const context={tenantId:'tenant-a',locationId:'location-a',userId:'user-a'};
const base={aggregateId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',payload:{},requestId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'};
function txFor(status='queued',exists=true){
 const calls=[];return {calls,async query(sql,params=[]){calls.push({sql,params});
  if(sql.includes('SELECT ticket_id,status'))return {rowCount:exists?1:0,rows:exists?[{ticket_id:base.aggregateId,status}]:[]};
  return {rowCount:1,rows:[]};
 }};
}
test('enforces the complete queued → preparing → ready → served lifecycle',async()=>{
 const handler=createKitchenTicketLifecycleHandler({now:()=>new Date('2026-12-10T12:00:00.000Z')});
 const steps=[['kitchen.ticket.start','queued','preparing'],['kitchen.ticket.ready','preparing','ready'],['kitchen.ticket.serve','ready','served']];
 for(const [commandType,from,to] of steps){const tx=txFor(from);const result=await handler(tx,{context,envelope:{...base,commandType}});
  assert.equal(result.result.status,to);assert.ok(tx.calls.some(x=>x.sql.includes('INSERT INTO nodaltra_kitchen_ticket_transitions')));
 }
});
test('allows cancellation only before ready',async()=>{
 const handler=createKitchenTicketLifecycleHandler();
 for(const status of ['queued','preparing'])assert.equal((await handler(txFor(status),{context,envelope:{...base,commandType:'kitchen.ticket.cancel'}})).result.status,'cancelled');
 await assert.rejects(()=>handler(txFor('ready'),{context,envelope:{...base,commandType:'kitchen.ticket.cancel'}}),{code:'KITCHEN_TRANSITION_INVALID'});
});
test('rejects skipped, repeated and client-controlled transitions',async()=>{
 const handler=createKitchenTicketLifecycleHandler();
 await assert.rejects(()=>handler(txFor('queued'),{context,envelope:{...base,commandType:'kitchen.ticket.ready'}}),{code:'KITCHEN_TRANSITION_INVALID'});
 await assert.rejects(()=>handler(txFor('preparing'),{context,envelope:{...base,commandType:'kitchen.ticket.start'}}),{code:'KITCHEN_TRANSITION_INVALID'});
 await assert.rejects(()=>handler(txFor(),{context,envelope:{...base,commandType:'kitchen.ticket.start',payload:{status:'served'}}}),{code:'INVALID_KITCHEN_PAYLOAD'});
});
test('does not reveal tickets from another location',async()=>{
 await assert.rejects(()=>createKitchenTicketLifecycleHandler()(txFor('queued',false),{context,envelope:{...base,commandType:'kitchen.ticket.start'}}),{code:'KITCHEN_TICKET_NOT_FOUND'});
});
