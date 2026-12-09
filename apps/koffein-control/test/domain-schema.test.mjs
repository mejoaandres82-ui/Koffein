import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {ControlStore} from '../sqlite-store.mjs';
const base=(overrides={})=>({
 schemaVersion:1,branchId:'branch-domain',branchName:'Koffein Domain',demo:true,
 ingredients:[{id:'ing-beans',name:'Café',category:'Café',unit:'g',stock:500,minimum:100,unitCostMinor:62,status:'pending'}],
 suppliers:[{id:'sup-one',name:'Proveedor demo',contact:'Contacto',phone:'',notes:'',status:'pending_review'}],
 products:[{id:'espresso',name:'Espresso',category:'Café',priceMinor:4200,station:'bar',recipeId:'recipe-espresso'}],
 recipes:[{id:'recipe-espresso',productId:'espresso',name:'Espresso',version:1,lines:[['ing-beans',18]]}],
 orders:[{id:'order-one',table:'MOSTRADOR',orderType:'pickup',channel:'pos',state:'completed',paymentState:'captured',paymentMethod:'cash_demo',paymentReference:'demo-ref',paidAt:'2026-12-09T12:00:00.000Z',createdAt:'2026-12-09T11:55:00.000Z',totalMinor:4200,ticketState:'served',lines:[{id:'line-one',productId:'espresso',recipeId:'recipe-espresso',recipeVersion:1,name:'Espresso',quantity:1,unitPriceMinor:4200,lineTotalMinor:4200,station:'bar'}],demo:true}],
 purchaseOrders:[{id:'po-one',supplierId:'sup-one',status:'ordered',createdAt:'2026-12-09T11:00:00.000Z',expectedAt:null,lines:[{id:'po-line-one',ingredientId:'ing-beans',description:'Café',orderedQuantity:100,receivedQuantity:0,rejectedQuantity:0,purchaseUnitId:'g',unitPriceMinor:62,lineTotalMinor:6200}],totalMinor:6200,demo:true}],
 stockMovements:[{id:'move-one',ingredientId:'ing-beans',direction:'out',quantity:18,type:'Consumo de receta',reason:'Pedido order-one',sourceId:'order-one',occurredAt:'2026-12-09T12:00:00.000Z',actor:'Operador demo',idempotencyKey:'idem-move-one'}],
 cashMovements:[{id:'cash-move-one',shiftId:'shift-one',direction:'in',amountMinor:5000,reason:'Fondo adicional',at:'2026-12-09T11:30:00.000Z'}],
 cashShift:{id:'shift-one',openedAt:'2026-12-09T10:00:00.000Z',openedBy:'Operador demo',openingMinor:100000,notes:'',status:'open'},
 cashShifts:[],wasteRecords:[{id:'waste-one',ingredientId:'ing-beans',quantity:2,reason:'Caducidad',notes:'Demo',at:'2026-12-09T10:30:00.000Z',actor:'Operador demo'}],
 audit:[{id:'audit-one',at:'2026-12-09T10:00:00.000Z',actor:'Sistema demo',action:'Inicialización',details:'Datos ficticios'}],
 ...overrides
});
async function withStore(run){const dir=await mkdtemp(path.join(os.tmpdir(),'koffein-domain-schema-'));const store=new ControlStore(path.join(dir,'control.sqlite'));try{await run(store);}finally{store.close();await rm(dir,{recursive:true,force:true});}}
test('workspace is projected into normalized catalog, recipe, purchasing, order, inventory, payment, cash and audit tables atomically',async()=>{
 await withStore(store=>{
  const state=base(),saved=store.saveWorkspace({branchId:state.branchId,branchName:state.branchName,expectedVersion:0,state});
  assert.equal(saved.version,1);
  const count=table=>Number(store.db.prepare('SELECT COUNT(*) AS count FROM '+table).get().count);
  for(const table of ['menu_categories','menu_items','ingredients','recipes','recipe_versions','recipe_components','suppliers','purchase_orders','purchase_order_lines','orders','order_lines','payments','stock_movements','waste_records','cash_shifts','cash_movements','audit_logs'])assert.equal(count(table),1,table);
  assert.equal(store.db.prepare('SELECT is_demo FROM payments').get().is_demo,1);
  assert.equal(store.db.prepare('SELECT current_stock FROM ingredients WHERE id=?').get('ing-beans').current_stock,500);
  assert.equal(store.db.prepare('SELECT quantity FROM recipe_components WHERE recipe_id=? AND version=1').get('recipe-espresso').quantity,18);
  assert.equal(store.db.prepare('SELECT recipe_version FROM order_lines WHERE id=?').get('line-one').recipe_version,1);
  assert.equal(store.getDomainProjectionState(state.branchId).workspaceVersion,1);
  assert.deepEqual(store.db.prepare('PRAGMA foreign_key_check').all(),[]);
 });
});
test('repeated workspace saves do not duplicate append-only movements, waste, payment or audit records',async()=>{
 await withStore(store=>{
  const state=base();store.saveWorkspace({branchId:state.branchId,branchName:state.branchName,expectedVersion:0,state});
  store.saveWorkspace({branchId:state.branchId,branchName:state.branchName,expectedVersion:1,state});
  for(const table of ['payments','stock_movements','waste_records','audit_logs'])assert.equal(Number(store.db.prepare('SELECT COUNT(*) AS count FROM '+table).get().count),1,table);
 });
});
test('recipe version history is immutable and same-version edits roll back the entire workspace save',async()=>{
 await withStore(store=>{
  const first=base();store.saveWorkspace({branchId:first.branchId,branchName:first.branchName,expectedVersion:0,state:first});
  const second=base({recipes:[{id:'recipe-espresso',productId:'espresso',name:'Espresso',version:2,lines:[['ing-beans',20]]}]});
  store.saveWorkspace({branchId:second.branchId,branchName:second.branchName,expectedVersion:1,state:second});
  assert.equal(Number(store.db.prepare('SELECT COUNT(*) AS count FROM recipe_versions').get().count),2);
  assert.equal(store.db.prepare('SELECT quantity FROM recipe_components WHERE recipe_id=? AND version=1').get('recipe-espresso').quantity,18);
  assert.equal(store.db.prepare('SELECT quantity FROM recipe_components WHERE recipe_id=? AND version=2').get('recipe-espresso').quantity,20);
  const invalid=base({recipes:[{id:'recipe-espresso',productId:'espresso',name:'Espresso editado sin versión nueva',version:2,lines:[['ing-beans',25]]}]});
  assert.throws(()=>store.saveWorkspace({branchId:invalid.branchId,branchName:invalid.branchName,expectedVersion:2,state:invalid}),/cambió sin incrementar su versión/);
  assert.equal(store.getWorkspace({branchId:first.branchId,branchName:first.branchName}).version,2);
  assert.equal(store.getDomainProjectionState(first.branchId).workspaceVersion,2);
 });
});

test('existing pre-normalization workspace is backfilled on first read without changing its snapshot version',async()=>{
 await withStore(store=>{
  const state=base();
  store.ensureBranch({id:state.branchId,name:state.branchName});
  store.db.prepare('INSERT INTO workspace_snapshots(branch_id,version,state_json,updated_at) VALUES(?,?,?,?)')
   .run(state.branchId,4,JSON.stringify(state),'2026-12-09T12:00:00.000Z');
  assert.equal(store.getDomainProjectionState(state.branchId),null);
  const loaded=store.getWorkspace({branchId:state.branchId,branchName:state.branchName});
  assert.equal(loaded.version,4);
  assert.deepEqual(loaded.state,state);
  assert.equal(store.getDomainProjectionState(state.branchId).workspaceVersion,4);
  assert.equal(Number(store.db.prepare('SELECT COUNT(*) AS count FROM menu_items').get().count),1);
  assert.equal(Number(store.db.prepare('SELECT COUNT(*) AS count FROM orders').get().count),1);
  assert.deepEqual(store.db.prepare('PRAGMA foreign_key_check').all(),[]);
 });
});
