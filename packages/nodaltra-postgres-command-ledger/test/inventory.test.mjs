import test from 'node:test';
import assert from 'node:assert/strict';
import { consumeOrderInventory, createInventoryItem, recordInventoryMovement, reverseOrderInventory, setProductRecipe } from '../src/inventory.mjs';

const scope = { tenantId: 'tenant-a', locationId: 'location-a', userId: 'user-a' };

function inventoryClient({ tracked = true, recipe = [{ ingredient_id: 'beans', quantity_per_product: '1.500000', recipe_version: 3 }], stock = '4.000000', prior = null } = {}) {
  const calls = [];
  return {
    calls,
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (sql.includes('SELECT inventory_tracked')) return { rowCount: 1, rows: [{ inventory_tracked: tracked }] };
      if (sql.includes('SELECT l.ingredient_id,l.quantity_per_product')) return { rowCount: recipe.length, rows: recipe };
      if (sql.includes('SELECT request_hash,movement_id')) return prior ? { rowCount: 1, rows: [prior] } : { rowCount: 0, rows: [] };
      if (sql.includes('SELECT quantity,average_unit_cost_minor')) return { rowCount: 1, rows: [{ quantity: stock, average_unit_cost_minor: '0' }] };
      return { rowCount: 1, rows: [] };
    }
  };
}

const order = { ...scope, orderId: 'order-01', lines: [{ lineNumber: 1, itemId: 'espresso', itemName: 'Espresso', quantity: 2 }] };

test('order consumption calculates decimal recipe quantities and writes a negative immutable movement', async () => {
  const tx = inventoryClient();
  await consumeOrderInventory(tx, order);
  const insert = tx.calls.find(call => call.sql.includes('INSERT INTO nodaltra_inventory_movements'));
  assert.ok(insert);
  assert.equal(insert.params[5], '-3');
  assert.equal(insert.params[6], '0');
  const update = tx.calls.find(call => call.sql.includes('UPDATE nodaltra_inventory_balances SET quantity=quantity+$3'));
  assert.equal(update.params[2], '-3');
  assert.equal(insert.params[7], 'order:order-01:line:1:ingredient:beans');
  assert.equal(insert.params[11], 'espresso');
  assert.equal(insert.params[12], 3);
});

test('untracked products do not touch stock', async () => {
  const tx = inventoryClient({ tracked: false });
  await consumeOrderInventory(tx, order);
  assert.equal(tx.calls.some(call => call.sql.includes('nodaltra_inventory_movements')), false);
});

test('tracked products without a recipe reject the order', async () => {
  const tx = inventoryClient({ recipe: [] });
  await assert.rejects(() => consumeOrderInventory(tx, order), { code: 'INVENTORY_RECIPE_REQUIRED', status: 409 });
  assert.equal(tx.calls.some(call => call.sql.includes('INSERT INTO nodaltra_inventory_movements')), false);
});

test('insufficient stock rejects before writing a movement', async () => {
  const tx = inventoryClient({ stock: '2.000000' });
  await assert.rejects(() => consumeOrderInventory(tx, order), { code: 'INSUFFICIENT_STOCK', status: 409 });
  assert.equal(tx.calls.some(call => call.sql.includes('INSERT INTO nodaltra_inventory_movements')), false);
});

test('reusing an idempotency key with a different payload is rejected', async () => {
  const tx = inventoryClient({ prior: { request_hash: 'a'.repeat(64), movement_id: 'movement-old' } });
  await assert.rejects(() => recordInventoryMovement(tx, {
    ...scope, actorId: 'user-a', ingredientId: 'beans', movementType: 'receipt',
    direction: 'in', quantity: '1', unitCostMinor: '100', idempotencyKey: 'receipt-01'
  }), { code: 'INVENTORY_IDEMPOTENCY_CONFLICT', status: 409 });
  assert.equal(tx.calls.some(call => call.sql.includes('UPDATE nodaltra_inventory_balances')), false);
});

test('recipe quantities reject excessive decimal precision', async () => {
  const tx = inventoryClient();
  await assert.rejects(() => setProductRecipe(tx, {
    ...scope, productId: 'espresso', components: [{ ingredientId: 'beans', quantity: '0.0000001' }]
  }), { code: 'INVALID_QUANTITY' });
});


test('inventory items persist a validated low-stock reorder point',async()=>{
 const calls=[];
 const tx={async query(sql,params=[]){calls.push({sql,params});return {rowCount:1,rows:[]};}};
 const item=await createInventoryItem(tx,{...scope,ingredientId:'beans',sku:'BEANS',name:'Coffee beans',baseUnit:'g',reorderPoint:'250.500000'});
 assert.equal(item.ingredientId,'beans');
 const balance=calls.find(call=>call.sql.includes('INSERT INTO nodaltra_inventory_balances'));
 assert.equal(balance.params[3],'250.5');
 await assert.rejects(()=>createInventoryItem(tx,{...scope,ingredientId:'salt',sku:'SALT',name:'Salt',baseUnit:'g',reorderPoint:'-1'}),{code:'INVALID_QUANTITY'});
});


test('order cancellation reverses prior recipe consumption exactly once',async()=>{
 const calls=[];
 const tx={async query(sql,params=[]){
  calls.push({sql,params});
  if(sql.includes('SELECT movement_id AS'))return {rowCount:1,rows:[{
   movementId:'movement-consume',ingredientId:'beans',quantityDelta:'-3.000000',
   unitCostMinor:'20.0000',sourceProductId:'espresso',sourceRecipeVersion:4
  }]};
  if(sql.includes('SELECT request_hash,movement_id'))return {rowCount:0,rows:[]};
  if(sql.includes('SELECT quantity,average_unit_cost_minor'))return {rowCount:1,rows:[{quantity:'1.000000',average_unit_cost_minor:'20'}]};
  return {rowCount:1,rows:[]};
 }};
 const result=await reverseOrderInventory(tx,{...scope,orderId:'order-01'});
 assert.deepEqual(result,{reversed:1});
 const insert=calls.find(call=>call.sql.includes('INSERT INTO nodaltra_inventory_movements'));
 assert.ok(insert);
 assert.equal(insert.params[4],'reversal');
 assert.equal(insert.params[5],'3');
 assert.equal(insert.params[7],'order-cancel:order-01:movement:movement-consume');
 assert.equal(insert.params[12],'espresso');
 assert.equal(insert.params[13],4);
 assert.ok(calls.some(call=>call.sql.includes('UPDATE nodaltra_inventory_balances SET average_unit_cost_minor')));
});
