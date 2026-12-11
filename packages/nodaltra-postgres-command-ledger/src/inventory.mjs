import { createHash, randomUUID } from 'node:crypto';

const SCALE = 1_000_000n;
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function fail(code, message, status = 422) {
  return Object.assign(new Error(message), { code, status });
}

function micros(value, field = 'quantity', allowZero = false) {
  const text = typeof value === 'number' && Number.isFinite(value) ? String(value) : value;
  if (typeof text !== 'string' && typeof text !== 'number') throw fail('INVALID_QUANTITY', field + ' debe ser un decimal positivo.');
  const match = /^(\d{1,12})(?:\.(\d{1,6}))?$/.exec(String(text));
  if (!match) throw fail('INVALID_QUANTITY', field + ' admite hasta seis decimales y no puede ser negativo.');
  const result = BigInt(match[1]) * SCALE + BigInt((match[2] || '').padEnd(6, '0') || '0');
  if (allowZero ? result < 0n : result <= 0n) throw fail('INVALID_QUANTITY', field + (allowZero ? ' no puede ser negativo.' : ' debe ser mayor que cero.'));
  return result;
}

function decimal(value) {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = absolute / SCALE;
  const fraction = String(absolute % SCALE).padStart(6, '0').replace(/0+$/, '');
  return (negative ? '-' : '') + (fraction ? whole + '.' + fraction : String(whole));
}

function multiplyQuantity(quantity, count) {
  const result = quantity * BigInt(count);
  if (result > 999999999999999999n) throw fail('QUANTITY_OVERFLOW', 'La cantidad calculada excede el límite permitido.');
  return result;
}

/** Appends an immutable stock movement and updates the locked balance atomically. */
export async function recordInventoryMovement(tx, input) {
  const allowedTypes = new Set(['receipt','adjustment','waste','order_consumption','reversal']);
  if (!allowedTypes.has(input.movementType) || !['in','out'].includes(input.direction)) throw fail('INVALID_MOVEMENT', 'Tipo o dirección de movimiento no permitidos.');
  if (input.movementType === 'receipt' && input.direction !== 'in') throw fail('INVALID_MOVEMENT', 'Una recepción debe ser una entrada.');
  if (['waste','order_consumption'].includes(input.movementType) && input.direction !== 'out') throw fail('INVALID_MOVEMENT', 'La merma y el consumo deben ser salidas.');
  if (typeof input.ingredientId !== 'string' || !input.ingredientId.trim() || typeof input.actorId !== 'string' || !input.actorId.trim()) throw fail('INVALID_MOVEMENT', 'Ingrediente y actor son obligatorios.');
  const quantity = micros(input.quantity, 'quantity');
  const delta = input.direction === 'out' ? -quantity : quantity;
  const key = input.idempotencyKey;
  if (typeof key !== 'string' || key.length < 1 || key.length > 180) throw fail('INVALID_IDEMPOTENCY_KEY', 'Se requiere una clave de idempotencia válida.');
  const request = {
    ingredientId: input.ingredientId, movementType: input.movementType,
    quantityDelta: decimal(delta), unitCostMinor: String(input.unitCostMinor ?? 0),
    referenceType: input.referenceType ?? null, referenceId: input.referenceId ?? null,
    sourceProductId: input.sourceProductId ?? null, sourceRecipeVersion: input.sourceRecipeVersion ?? null,
    actorId: input.actorId, note: input.note ?? null
  };
  const requestHash = hash(request);
  const prior = await tx.query(
    'SELECT request_hash,movement_id FROM nodaltra_inventory_movements WHERE tenant_id=$1 AND location_id=$2 AND idempotency_key=$3',
    [input.tenantId, input.locationId, key]
  );
  if (prior.rowCount) {
    if (prior.rows[0].request_hash !== requestHash) throw fail('INVENTORY_IDEMPOTENCY_CONFLICT', 'La clave de movimiento ya fue utilizada con otros datos.', 409);
    return { movementId: prior.rows[0].movement_id, replayed: true };
  }

  const balance = await tx.query(
    'SELECT quantity,average_unit_cost_minor FROM nodaltra_inventory_balances WHERE tenant_id=$1 AND location_id=$2 AND ingredient_id=$3 FOR UPDATE',
    [input.tenantId, input.locationId, input.ingredientId]
  );
  if (!balance.rowCount) throw fail('INVENTORY_ITEM_NOT_FOUND', 'No existe el ingrediente o su saldo inicial.', 404);
  // Recheck after acquiring the balance lock: concurrent retries may have
  // committed the same idempotency key while this transaction was waiting.
  const concurrentPrior = await tx.query(
    'SELECT request_hash,movement_id FROM nodaltra_inventory_movements WHERE tenant_id=$1 AND location_id=$2 AND idempotency_key=$3',
    [input.tenantId, input.locationId, key]
  );
  if (concurrentPrior.rowCount) {
    if (concurrentPrior.rows[0].request_hash !== requestHash) throw fail('INVENTORY_IDEMPOTENCY_CONFLICT', 'La clave de movimiento ya fue utilizada con otros datos.', 409);
    return { movementId: concurrentPrior.rows[0].movement_id, replayed: true };
  }
  const current = micros(String(balance.rows[0].quantity), 'stock', true);
  const next = current + delta;
  if (next < 0n) throw fail('INSUFFICIENT_STOCK', 'Existencia insuficiente para completar el movimiento.', 409);

  const cost = String(input.unitCostMinor ?? 0);
  if (!/^\d{1,12}(?:\.\d{1,4})?$/.test(cost)) throw fail('INVALID_UNIT_COST', 'El costo unitario no es válido.');
  const movementId = randomUUID();
  await tx.query(
    'INSERT INTO nodaltra_inventory_movements(tenant_id,location_id,movement_id,ingredient_id,movement_type,quantity_delta,unit_cost_minor,idempotency_key,request_hash,reference_type,reference_id,source_product_id,source_recipe_version,actor_id,note) VALUES($1,$2,$3,$4,$5,$6::numeric,$7::numeric,$8,$9,$10,$11,$12,$13,$14,$15)',
    [input.tenantId,input.locationId,movementId,input.ingredientId,input.movementType,decimal(delta),cost,key,requestHash,input.referenceType ?? null,input.referenceId ?? null,input.sourceProductId ?? null,input.sourceRecipeVersion ?? null,input.actorId,input.note ?? null]
  );

  if (input.direction === 'in' && Number(cost) > 0) {
    await tx.query(
      'UPDATE nodaltra_inventory_balances SET average_unit_cost_minor=CASE WHEN quantity=0 THEN $4::numeric ELSE ((quantity*average_unit_cost_minor)+($3::numeric*$4::numeric))/(quantity+$3::numeric) END,quantity=quantity+$3::numeric,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND ingredient_id=$5',
      [input.tenantId,input.locationId,decimal(quantity),cost,input.ingredientId]
    );
  } else {
    await tx.query(
      'UPDATE nodaltra_inventory_balances SET quantity=quantity+$3::numeric,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND ingredient_id=$4',
      [input.tenantId,input.locationId,decimal(delta),input.ingredientId]
    );
  }
  return { movementId, replayed: false };
}

/** Consumes configured recipe ingredients inside the exact order-acceptance transaction. */
export async function consumeOrderInventory(tx, { tenantId, locationId, userId, orderId, lines }) {
  for (const line of lines) {
    const product = await tx.query(
      'SELECT inventory_tracked FROM nodaltra_catalog_items WHERE tenant_id=$1 AND location_id=$2 AND item_id=$3',
      [tenantId,locationId,line.itemId]
    );
    if (!product.rowCount || !product.rows[0].inventory_tracked) continue;
    const recipe = await tx.query(
      'SELECT l.ingredient_id,l.quantity_per_product,r.recipe_version FROM nodaltra_product_recipe_lines l JOIN nodaltra_product_recipes r USING(tenant_id,location_id,product_id) WHERE l.tenant_id=$1 AND l.location_id=$2 AND l.product_id=$3 ORDER BY l.ingredient_id',
      [tenantId,locationId,line.itemId]
    );
    if (!recipe.rowCount) throw fail('INVENTORY_RECIPE_REQUIRED', 'El producto ' + line.itemName + ' controla inventario, pero no tiene receta configurada.', 409);
    for (const component of recipe.rows) {
      const required = multiplyQuantity(micros(String(component.quantity_per_product), 'recipe quantity'), line.quantity);
      await recordInventoryMovement(tx, {
        tenantId,locationId,actorId:userId,ingredientId:component.ingredient_id,
        movementType:'order_consumption',direction:'out',quantity:decimal(required),
        idempotencyKey:'order:'+orderId+':line:'+line.lineNumber+':ingredient:'+component.ingredient_id,
        referenceType:'order',referenceId:orderId,sourceProductId:line.itemId,sourceRecipeVersion:component.recipe_version,note:'Consumo automático por orden aceptada'
      });
    }
  }
}

/** Reverses every immutable consumption movement when an accepted order is cancelled. */
export async function reverseOrderInventory(tx, { tenantId, locationId, userId, orderId }) {
  const consumed = await tx.query(
    "SELECT movement_id AS \"movementId\",ingredient_id AS \"ingredientId\",quantity_delta::text AS \"quantityDelta\",unit_cost_minor::text AS \"unitCostMinor\",source_product_id AS \"sourceProductId\",source_recipe_version AS \"sourceRecipeVersion\" FROM nodaltra_inventory_movements WHERE tenant_id=$1 AND location_id=$2 AND movement_type='order_consumption' AND reference_type='order' AND reference_id=$3 ORDER BY occurred_at,movement_id FOR UPDATE",
    [tenantId,locationId,orderId]
  );
  let reversed = 0;
  for (const movement of consumed.rows) {
    const delta = String(movement.quantityDelta);
    if (!delta.startsWith('-')) throw fail('INVENTORY_LEDGER_CORRUPT', 'Un consumo de orden tiene una cantidad no negativa.', 409);
    const quantity = delta.slice(1);
    await recordInventoryMovement(tx, {
      tenantId,locationId,actorId:userId,ingredientId:movement.ingredientId,
      movementType:'reversal',direction:'in',quantity,
      unitCostMinor:movement.unitCostMinor,
      idempotencyKey:'order-cancel:'+orderId+':movement:'+movement.movementId,
      referenceType:'order_cancel',referenceId:orderId,
      sourceProductId:movement.sourceProductId,
      sourceRecipeVersion:movement.sourceRecipeVersion,
      note:'Reversión automática por cancelación de orden'
    });
    reversed += 1;
  }
  return { reversed };
}

export async function createInventoryItem(tx, { tenantId, locationId, ingredientId, sku, name, baseUnit, reorderPoint = '0' }) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(sku || '') || !['g','ml','unit'].includes(baseUnit) || typeof name !== 'string' || !name.trim() || name.trim().length > 160) {
    throw fail('INVALID_INVENTORY_ITEM', 'SKU, nombre o unidad base no válidos.');
  }
  const threshold = decimal(micros(String(reorderPoint), 'reorderPoint', true));
  await tx.query(
    'INSERT INTO nodaltra_inventory_items(tenant_id,location_id,ingredient_id,sku,name,base_unit) VALUES($1,$2,$3,$4,$5,$6)',
    [tenantId,locationId,ingredientId,sku,name.trim(),baseUnit]
  );
  await tx.query(
    'INSERT INTO nodaltra_inventory_balances(tenant_id,location_id,ingredient_id,quantity,average_unit_cost_minor,reorder_point) VALUES($1,$2,$3,0,0,$4::numeric)',
    [tenantId,locationId,ingredientId,threshold]
  );
  return { ingredientId, sku, name: name.trim(), baseUnit, quantity: '0' };
}

export async function setProductRecipe(tx, { tenantId, locationId, productId, components }) {
  if (!Array.isArray(components) || components.length < 1 || components.length > 100) throw fail('INVALID_RECIPE', 'La receta debe incluir entre 1 y 100 ingredientes.');
  const seen = new Set();
  const normalized = components.map(component => {
    if (!component || typeof component.ingredientId !== 'string' || seen.has(component.ingredientId)) throw fail('INVALID_RECIPE', 'Cada ingrediente debe ser único.');
    seen.add(component.ingredientId);
    return { ingredientId: component.ingredientId, quantity: decimal(micros(component.quantity, 'recipe quantity')) };
  });
  await tx.query(
    'INSERT INTO nodaltra_product_recipes(tenant_id,location_id,product_id,recipe_version) VALUES($1,$2,$3,1) ON CONFLICT(tenant_id,location_id,product_id) DO UPDATE SET recipe_version=nodaltra_product_recipes.recipe_version+1,updated_at=now()',
    [tenantId,locationId,productId]
  );
  await tx.query('DELETE FROM nodaltra_product_recipe_lines WHERE tenant_id=$1 AND location_id=$2 AND product_id=$3',[tenantId,locationId,productId]);
  for (const component of normalized) {
    await tx.query(
      'INSERT INTO nodaltra_product_recipe_lines(tenant_id,location_id,product_id,ingredient_id,quantity_per_product) VALUES($1,$2,$3,$4,$5::numeric)',
      [tenantId,locationId,productId,component.ingredientId,component.quantity]
    );
  }
  await tx.query('UPDATE nodaltra_catalog_items SET inventory_tracked=true,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND item_id=$3',[tenantId,locationId,productId]);
  return { productId, ingredientCount: normalized.length };
}

export async function readInventoryOverview(tx, { tenantId, locationId }) {
  const [items, movements] = await Promise.all([
    tx.query(
      'SELECT i.ingredient_id AS "ingredientId",i.sku,i.name,i.base_unit AS "baseUnit",b.quantity::text AS quantity,b.average_unit_cost_minor::text AS "averageUnitCostMinor",b.reorder_point::text AS "reorderPoint",(b.reorder_point>0 AND b.quantity<=b.reorder_point) AS "lowStock",b.updated_at AS "updatedAt" FROM nodaltra_inventory_items i JOIN nodaltra_inventory_balances b USING(tenant_id,location_id,ingredient_id) WHERE i.tenant_id=$1 AND i.location_id=$2 AND i.status=\'active\' ORDER BY i.name LIMIT 500',
      [tenantId,locationId]
    ),
    tx.query(
      'SELECT m.movement_id AS "movementId",m.ingredient_id AS "ingredientId",i.name AS "ingredientName",m.movement_type AS "movementType",m.quantity_delta::text AS "quantityDelta",m.idempotency_key AS "idempotencyKey",m.reference_type AS "referenceType",m.reference_id AS "referenceId",m.occurred_at AS "occurredAt" FROM nodaltra_inventory_movements m JOIN nodaltra_inventory_items i USING(tenant_id,location_id,ingredient_id) WHERE m.tenant_id=$1 AND m.location_id=$2 ORDER BY m.occurred_at DESC LIMIT 100',
      [tenantId,locationId]
    )
  ]);
  return { items: items.rows, recentMovements: movements.rows };
}
