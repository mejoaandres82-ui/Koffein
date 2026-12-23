import test from 'node:test';
import assert from 'node:assert/strict';
import {consumeOrderAcceptedEvent} from '../src/kitchen-ticket-consumer.mjs';

const event={eventId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',eventType:'order.accept',aggregateType:'order',payload:{orderId:'order-1',status:'accepted',acceptedAt:'2026-12-10T12:00:00.000Z'}};
const context={tenantId:'tenant-a',locationId:'location-a'};
test('projects accepted order lines into a queued kitchen ticket inside the inbox transaction',async()=>{
 const calls=[];
 const client={async query(sql,params=[]){calls.push({sql:String(sql),params});
  if(String(sql).includes('INSERT INTO nodaltra_consumer_inbox'))return {rowCount:1,rows:[{event_id:event.eventId}]};
  if(String(sql).includes('SELECT order_id,status'))return {rowCount:1,rows:[{order_id:'order-1',status:'accepted'}]};
  if(String(sql).includes('SELECT line_number'))return {rowCount:2,rows:[{line_number:1,item_id:'latte',quantity:2,item_name_snapshot:'Latte'},{line_number:2,item_id:'toast',quantity:1,item_name_snapshot:'Toast'}]};
  return {rowCount:1,rows:[]};
 },release(){}};
 const result=await consumeOrderAcceptedEvent({connect:async()=>client},{context,event});
 assert.equal(result.duplicate,false);
 assert.equal(result.result.status,'queued');
 assert.equal(result.result.lineCount,2);
 assert.equal(calls.filter(x=>x.sql.includes('INSERT INTO nodaltra_kitchen_tickets')).length,1);
 assert.equal(calls.filter(x=>x.sql.includes('INSERT INTO nodaltra_kitchen_ticket_lines')).length,2);
 assert.ok(calls.some(x=>x.sql==='COMMIT'),'Inbox receipt and ticket projection commit in the same transaction');
});
test('rejects an event that is not an accepted order',async()=>{
 await assert.rejects(()=>consumeOrderAcceptedEvent({}, {context,event:{...event,eventType:'order.submit'}}),{code:'INVALID_ORDER_ACCEPTED_EVENT'});
});
