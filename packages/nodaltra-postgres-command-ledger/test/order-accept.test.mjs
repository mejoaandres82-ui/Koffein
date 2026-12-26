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


test('consumes recipe stock on acceptance using the same transaction client',async()=>{
 const calls=[];
 const tx={async query(sql,params=[]){
  calls.push({sql,params});
  if(sql.includes('SELECT order_id,status')) return {rowCount:1,rows:[{order_id:'order-1',status:'received'}]};
  if(sql.includes('SELECT line_number AS')) return {rowCount:1,rows:[{lineNumber:1,itemId:'latte',quantity:2,itemName:'Latte'}]};
  if(sql.includes('SELECT inventory_tracked')) return {rowCount:1,rows:[{inventory_tracked:true}]};
  if(sql.includes('SELECT l.ingredient_id,l.quantity_per_product')) return {rowCount:1,rows:[{ingredient_id:'milk',quantity_per_product:'0.200000',recipe_version:2}]};
  if(sql.includes('SELECT request_hash,movement_id')) return {rowCount:0,rows:[]};
  if(sql.includes('SELECT quantity,average_unit_cost_minor')) return {rowCount:1,rows:[{quantity:'1.000000',average_unit_cost_minor:'0'}]};
  return {rowCount:1,rows:[]};
 }};
 const result=await createOrderAcceptHandler()(tx,{context,envelope});
 assert.equal(result.result.status,'accepted');
 const movement=calls.find(call=>call.sql.includes('INSERT INTO nodaltra_inventory_movements'));
 assert.ok(movement);
 assert.equal(movement.params[5],'-0.4');
 assert.equal(movement.params[11],'latte');
 assert.equal(movement.params[12],2);
 assert.ok(calls.some(call=>call.sql.includes("SET status='accepted'")));
});
