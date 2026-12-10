import test from 'node:test';
import assert from 'node:assert/strict';
import {createOrderAcceptHandler} from '../src/order-accept.mjs';

const context={tenantId:'tenant-a',locationId:'location-a',userId:'user-a'};
const envelope={aggregateId:'order-1',payload:{}};
function txFor(status='received',exists=true){
 const calls=[];
 return {calls,async query(sql,params=[]){
  calls.push({sql,params});
  if(sql.includes('SELECT order_id,status')) return {rowCount:exists?1:0,rows:exists?[{order_id:'order-1',status}]:[]};
  return {rowCount:1,rows:[]};
 }};
}
test('accepts a received order and emits the kitchen hand-off event',async()=>{
 const tx=txFor();
 const result=await createOrderAcceptHandler({now:()=>new Date('2026-12-10T12:00:00.000Z')})(tx,{context,envelope});
 assert.equal(result.result.status,'accepted');
 assert.equal(result.eventPayload.orderId,'order-1');
 assert.ok(tx.calls.some(x=>x.sql.includes("SET status='accepted'")));
});
test('does not accept an order twice or skip its required state',async()=>{
 await assert.rejects(()=>createOrderAcceptHandler()(txFor('accepted'),{context,envelope}),{code:'ORDER_TRANSITION_INVALID'});
 await assert.rejects(()=>createOrderAcceptHandler()(txFor('preparing'),{context,envelope}),{code:'ORDER_TRANSITION_INVALID'});
});
test('does not accept an order outside the authenticated location',async()=>{
 await assert.rejects(()=>createOrderAcceptHandler()(txFor('received',false),{context,envelope}),{code:'ORDER_NOT_FOUND'});
});
test('rejects client-controlled transition payloads',async()=>{
 await assert.rejects(()=>createOrderAcceptHandler()(txFor(),{context,envelope:{...envelope,payload:{status:'accepted'}}}),{code:'INVALID_ORDER_ACCEPT_PAYLOAD'});
});
