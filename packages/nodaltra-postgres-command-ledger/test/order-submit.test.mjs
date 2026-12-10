import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrderSubmitHandler } from '../src/order-submit.mjs';

function txFor(catalogRows){
 const statements=[];
 return {statements,async query(sql,params=[]){statements.push({sql,params});if(sql.includes('FROM nodaltra_catalog_items')){const row=catalogRows.find(x=>x.item_id===params[2]);return {rowCount:row?1:0,rows:row?[row]:[]};}return {rowCount:1,rows:[]};}};
}
const context={tenantId:'tenant-a',locationId:'location-a',userId:'user-a'};
const envelope={aggregateId:'order-123',deviceId:'device-1',payload:{items:[{productId:'latte',quantity:2}]}};
test('prices order from server catalog and stores immutable snapshots',async()=>{
 const tx=txFor([{item_id:'latte',name:'Latte',price_minor:'6500',currency:'MXN',catalog_version:'catalog-v3'}]);
 const result=await createOrderSubmitHandler({now:()=>new Date('2026-12-09T12:00:00.000Z')})(tx,{context,envelope});
 assert.equal(result.result.totalMinor,13000);
 assert.equal(result.result.status,'received');
 assert.equal(result.eventPayload.snapshot.lines[0].unitPriceMinor,6500);
 assert.ok(tx.statements.some(s=>s.sql.includes('INSERT INTO nodaltra_orders')));
 assert.ok(tx.statements.some(s=>s.sql.includes('INSERT INTO nodaltra_order_lines')));
});
test('rejects client-supplied price fields by ignoring them and using catalog price',async()=>{
 const tx=txFor([{item_id:'latte',name:'Latte',price_minor:'6500',currency:'MXN',catalog_version:'v1'}]);
 const result=await createOrderSubmitHandler()(tx,{context,envelope:{...envelope,payload:{items:[{productId:'latte',quantity:1,price:1,unitPriceMinor:1}]}}});
 assert.equal(result.result.totalMinor,6500);
});
test('rejects unavailable catalog items before creating an order',async()=>{
 const tx=txFor([]);
 await assert.rejects(()=>createOrderSubmitHandler()(tx,{context,envelope}),{code:'CATALOG_ITEM_UNAVAILABLE'});
 assert.equal(tx.statements.some(s=>s.sql.includes('INSERT INTO nodaltra_orders')),false);
});
test('rejects malformed quantities and duplicate product lines',async()=>{
 const handler=createOrderSubmitHandler(),tx=txFor([]);
 await assert.rejects(()=>handler(tx,{context,envelope:{...envelope,payload:{items:[{productId:'latte',quantity:0}]}}}),{code:'INVALID_ORDER'});
 await assert.rejects(()=>handler(tx,{context,envelope:{...envelope,payload:{items:[{productId:'latte',quantity:1},{productId:'latte',quantity:2}]}}}),{code:'INVALID_ORDER'});
});
