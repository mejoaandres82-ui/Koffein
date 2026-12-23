import test from 'node:test';
import assert from 'node:assert/strict';
import {deliverKitchenOutboxEvent,runKitchenOutboxWorker} from '../src/kitchen-outbox-worker.mjs';

const context={tenantId:'tenant-a',locationId:'location-a'};
const event={eventId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',eventType:'order.accept',aggregateType:'order',payload:{orderId:'order-a',status:'accepted',acceptedAt:'2026-12-10T12:00:00.000Z'}};
test('routes accepted-order events to the transactional kitchen consumer',async()=>{
 const calls=[];const client={async query(sql,params=[]){calls.push(String(sql));
  if(String(sql).includes('INSERT INTO nodaltra_consumer_inbox'))return {rowCount:1,rows:[{event_id:event.eventId}]};
  if(String(sql).includes('SELECT order_id,status'))return {rowCount:1,rows:[{order_id:'order-a',status:'accepted'}]};
  if(String(sql).includes('SELECT line_number'))return {rowCount:1,rows:[{line_number:1,item_id:'latte',quantity:1,item_name_snapshot:'Latte'}]};
  return {rowCount:1,rows:[]};
 },release(){}};
 const result=await deliverKitchenOutboxEvent({connect:async()=>client},{context,event,topic:'order.accept'});
 assert.equal(result.result.status,'queued');
 assert.ok(calls.includes('COMMIT'));
});
test('does not consume unrelated outbox topics',async()=>{
 await assert.rejects(()=>deliverKitchenOutboxEvent({}, {context,event,topic:'order.submit'}),{code:'KITCHEN_TOPIC_UNSUPPORTED'});
});
test('worker is scoped to order.accept and requires tenant/location',()=>{
 assert.throws(()=>runKitchenOutboxWorker({},{}),/tenant y sucursal/);
});
