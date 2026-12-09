import {createHash} from 'node:crypto';

const DOMAIN_TABLES = [
 'menu_categories','menu_items','ingredients','recipes','recipe_versions','recipe_components',
 'suppliers','purchase_orders','purchase_order_lines','orders','order_lines','payments',
 'stock_movements','waste_records','cash_shifts','cash_movements','audit_logs'
];
const sha=value=>createHash('sha256').update(value).digest('hex');
const json=value=>JSON.stringify(value);
const num=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
const integer=(value,fallback=0)=>Number.isSafeInteger(Number(value))?Number(value):fallback;
const demo=(state,item)=>state.demo===true||item?.demo===true?1:0;
const stamp=()=>new Date().toISOString();

export function ensureDomainSchema(db){
 db.exec(`
 CREATE TABLE IF NOT EXISTS menu_categories(
  id TEXT PRIMARY KEY,branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  name TEXT NOT NULL,is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN(0,1)),
  UNIQUE(branch_id,name)
 ) STRICT;
 CREATE TABLE IF NOT EXISTS menu_items(
  id TEXT PRIMARY KEY,branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES menu_categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,station TEXT NOT NULL DEFAULT 'bar',price_minor INTEGER NOT NULL CHECK(price_minor>=0),
  recipe_id TEXT,sort_order INTEGER NOT NULL DEFAULT 0,is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN(0,1)),
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN(0,1)),updated_at TEXT NOT NULL
 ) STRICT;
 CREATE INDEX IF NOT EXISTS menu_items_branch_category ON menu_items(branch_id,category_id,is_active);
 CREATE TABLE IF NOT EXISTS ingredients(
  id TEXT PRIMARY KEY,branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  name TEXT NOT NULL,category TEXT,base_unit TEXT NOT NULL,current_stock REAL NOT NULL DEFAULT 0,
  reorder_level REAL NOT NULL DEFAULT 0,unit_cost_minor INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN(0,1)),
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN(0,1)),updated_at TEXT NOT NULL,
  UNIQUE(branch_id,name)
 ) STRICT;
 CREATE INDEX IF NOT EXISTS ingredients_branch_stock ON ingredients(branch_id,current_stock,reorder_level);
 CREATE TABLE IF NOT EXISTS recipes(
  id TEXT PRIMARY KEY,branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES menu_items(id) ON DELETE SET NULL,name TEXT NOT NULL,
  current_version INTEGER NOT NULL CHECK(current_version>=1),is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN(0,1)),
  updated_at TEXT NOT NULL
 ) STRICT;
 CREATE TABLE IF NOT EXISTS recipe_versions(
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE RESTRICT,
  version INTEGER NOT NULL CHECK(version>=1),source_hash TEXT NOT NULL,is_current INTEGER NOT NULL DEFAULT 0 CHECK(is_current IN(0,1)),
  created_at TEXT NOT NULL,PRIMARY KEY(recipe_id,version)
 ) STRICT;
 CREATE UNIQUE INDEX IF NOT EXISTS recipe_one_current_version ON recipe_versions(recipe_id) WHERE is_current=1;
 CREATE TABLE IF NOT EXISTS recipe_components(
  recipe_id TEXT NOT NULL,version INTEGER NOT NULL,ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE RESTRICT,
  quantity REAL NOT NULL CHECK(quantity>0),
  PRIMARY KEY(recipe_id,version,ingredient_id),
  FOREIGN KEY(recipe_id,version) REFERENCES recipe_versions(recipe_id,version) ON DELETE RESTRICT
 ) STRICT;
 CREATE TABLE IF NOT EXISTS suppliers(
  id TEXT PRIMARY KEY,branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  name TEXT NOT NULL,contact_name TEXT,phone TEXT,notes TEXT,status TEXT NOT NULL DEFAULT 'active',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN(0,1)),is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN(0,1)),
  updated_at TEXT NOT NULL
 ) STRICT;
 CREATE INDEX IF NOT EXISTS suppliers_branch_name ON suppliers(branch_id,name);
 CREATE TABLE IF NOT EXISTS purchase_orders(
  id TEXT PRIMARY KEY,branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,status TEXT NOT NULL,
  created_at TEXT NOT NULL,expected_at TEXT,ordered_at TEXT,approved_at TEXT,approved_by TEXT,notes TEXT,
  total_minor INTEGER NOT NULL DEFAULT 0 CHECK(total_minor>=0),is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN(0,1))
 ) STRICT;
 CREATE INDEX IF NOT EXISTS purchase_orders_branch_status ON purchase_orders(branch_id,status,created_at);
 CREATE TABLE IF NOT EXISTS purchase_order_lines(
  id TEXT PRIMARY KEY,purchase_order_id TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE RESTRICT,description TEXT NOT NULL,
  quantity_ordered REAL NOT NULL CHECK(quantity_ordered>0),quantity_received REAL NOT NULL DEFAULT 0 CHECK(quantity_received>=0),
  quantity_rejected REAL NOT NULL DEFAULT 0 CHECK(quantity_rejected>=0),purchase_unit TEXT NOT NULL,
  unit_price_minor INTEGER NOT NULL CHECK(unit_price_minor>=0),line_total_minor INTEGER NOT NULL CHECK(line_total_minor>=0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN(0,1))
 ) STRICT;
 CREATE TABLE IF NOT EXISTS orders(
  id TEXT PRIMARY KEY,branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  table_label TEXT,order_type TEXT NOT NULL,channel TEXT NOT NULL,status TEXT NOT NULL,
  payment_status TEXT NOT NULL,ticket_status TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT,
  total_minor INTEGER NOT NULL CHECK(total_minor>=0),payment_method TEXT,payment_reference TEXT,paid_at TEXT,
  stock_consumed_at TEXT,is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN(0,1))
 ) STRICT;
 CREATE INDEX IF NOT EXISTS orders_branch_created ON orders(branch_id,created_at DESC);
 CREATE INDEX IF NOT EXISTS orders_branch_status ON orders(branch_id,status,payment_status);
 CREATE TABLE IF NOT EXISTS order_lines(
  id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES menu_items(id) ON DELETE SET NULL,recipe_id TEXT,recipe_version INTEGER,product_name TEXT NOT NULL,
  quantity REAL NOT NULL CHECK(quantity>0),unit_price_minor INTEGER NOT NULL CHECK(unit_price_minor>=0),
  line_total_minor INTEGER NOT NULL CHECK(line_total_minor>=0),station TEXT NOT NULL DEFAULT 'bar',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN(0,1)),
  FOREIGN KEY(recipe_id,recipe_version) REFERENCES recipe_versions(recipe_id,version) ON DELETE RESTRICT
 ) STRICT;
 CREATE INDEX IF NOT EXISTS order_lines_order ON order_lines(order_id,is_active);
 CREATE INDEX IF NOT EXISTS order_lines_recipe_version ON order_lines(recipe_id,recipe_version);
 CREATE TABLE IF NOT EXISTS payments(
  id TEXT PRIMARY KEY,branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
  method TEXT NOT NULL,amount_minor INTEGER NOT NULL CHECK(amount_minor>=0),reference TEXT,
  status TEXT NOT NULL CHECK(status IN('simulated_captured')),paid_at TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 1 CHECK(is_demo IN(0,1))
 ) STRICT;
 CREATE TABLE IF NOT EXISTS stock_movements(
  id TEXT PRIMARY KEY,branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE RESTRICT,
  direction TEXT NOT NULL CHECK(direction IN('in','out')),quantity REAL NOT NULL CHECK(quantity>0),
  movement_type TEXT NOT NULL,reason TEXT,source_id TEXT,occurred_at TEXT NOT NULL,actor TEXT,
  idempotency_key TEXT,is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN(0,1)),
  UNIQUE(branch_id,idempotency_key)
 ) STRICT;
 CREATE INDEX IF NOT EXISTS stock_movements_branch_ingredient ON stock_movements(branch_id,ingredient_id,occurred_at DESC);
 CREATE TABLE IF NOT EXISTS waste_records(
  id TEXT PRIMARY KEY,branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE RESTRICT,
  quantity REAL NOT NULL CHECK(quantity>0),reason TEXT NOT NULL,notes TEXT,occurred_at TEXT NOT NULL,actor TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN(0,1))
 ) STRICT;
 CREATE TABLE IF NOT EXISTS cash_shifts(
  id TEXT PRIMARY KEY,branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  opened_at TEXT NOT NULL,opened_by TEXT,opening_minor INTEGER NOT NULL CHECK(opening_minor>=0),notes TEXT,
  status TEXT NOT NULL CHECK(status IN('open','closed')),closed_at TEXT,closed_by TEXT,
  counted_minor INTEGER,expected_minor INTEGER,variance_minor INTEGER,
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN(0,1))
 ) STRICT;
 CREATE INDEX IF NOT EXISTS cash_shifts_branch_status ON cash_shifts(branch_id,status,opened_at DESC);
 CREATE TABLE IF NOT EXISTS cash_movements(
  id TEXT PRIMARY KEY,branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  shift_id TEXT NOT NULL REFERENCES cash_shifts(id) ON DELETE RESTRICT,
  direction TEXT NOT NULL CHECK(direction IN('in','out')),amount_minor INTEGER NOT NULL CHECK(amount_minor>0),
  reason TEXT NOT NULL,occurred_at TEXT NOT NULL,is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN(0,1))
 ) STRICT;
 CREATE TABLE IF NOT EXISTS audit_logs(
  id TEXT PRIMARY KEY,branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  actor TEXT,action TEXT NOT NULL,details TEXT,occurred_at TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN(0,1))
 ) STRICT;
 CREATE INDEX IF NOT EXISTS audit_logs_branch_time ON audit_logs(branch_id,occurred_at DESC);
 CREATE TABLE IF NOT EXISTS domain_projection_state(
  branch_id TEXT PRIMARY KEY REFERENCES branches(id) ON DELETE CASCADE,
  workspace_version INTEGER NOT NULL CHECK(workspace_version>=1),projected_at TEXT NOT NULL,
  projection_version INTEGER NOT NULL DEFAULT 1
 ) STRICT;
 `);
 db.exec(`
  CREATE INDEX IF NOT EXISTS menu_items_category_fk ON menu_items(category_id);
  CREATE INDEX IF NOT EXISTS recipes_branch_fk ON recipes(branch_id);
  CREATE INDEX IF NOT EXISTS recipes_product_fk ON recipes(product_id);
  CREATE INDEX IF NOT EXISTS recipe_components_ingredient_fk ON recipe_components(ingredient_id);
  CREATE INDEX IF NOT EXISTS purchase_orders_supplier_fk ON purchase_orders(supplier_id);
  CREATE INDEX IF NOT EXISTS purchase_order_lines_order_fk ON purchase_order_lines(purchase_order_id);
  CREATE INDEX IF NOT EXISTS purchase_order_lines_ingredient_fk ON purchase_order_lines(ingredient_id);
  CREATE INDEX IF NOT EXISTS order_lines_product_fk ON order_lines(product_id);
  CREATE INDEX IF NOT EXISTS payments_branch_fk ON payments(branch_id);
  CREATE INDEX IF NOT EXISTS waste_records_branch_fk ON waste_records(branch_id);
  CREATE INDEX IF NOT EXISTS waste_records_ingredient_fk ON waste_records(ingredient_id);
  CREATE INDEX IF NOT EXISTS cash_movements_branch_fk ON cash_movements(branch_id);
  CREATE INDEX IF NOT EXISTS cash_movements_shift_fk ON cash_movements(shift_id);
 `);
}

export function projectWorkspaceToDomainTables(db,{branchId,state,workspaceVersion}){
 const at=stamp(),isDemo=state.demo===true?1:0;
 const upsert=(sql,values)=>db.prepare(sql).run(...values);
 db.prepare('UPDATE menu_categories SET is_active=0 WHERE branch_id=?').run(branchId);
 db.prepare('UPDATE menu_items SET is_active=0 WHERE branch_id=?').run(branchId);
 db.prepare('UPDATE ingredients SET is_active=0 WHERE branch_id=?').run(branchId);
 db.prepare('UPDATE recipes SET is_active=0 WHERE branch_id=?').run(branchId);
 db.prepare('UPDATE suppliers SET is_active=0 WHERE branch_id=?').run(branchId);

 const categoryIds=new Map();
 for(const product of state.products){
  const name=String(product.category||'Sin categoría').trim()||'Sin categoría';
  const categoryId='cat_'+sha(branchId+':'+name).slice(0,24);
  categoryIds.set(name,categoryId);
  upsert(`INSERT INTO menu_categories(id,branch_id,name,is_active) VALUES(?,?,?,1)
   ON CONFLICT(id) DO UPDATE SET name=excluded.name,is_active=1`,[categoryId,branchId,name]);
 }
 for(const product of state.products){
  const category=String(product.category||'Sin categoría').trim()||'Sin categoría';
  upsert(`INSERT INTO menu_items(id,branch_id,category_id,name,station,price_minor,recipe_id,sort_order,is_active,is_demo,updated_at)
   VALUES(?,?,?,?,?,?,?,?,1,?,?)
   ON CONFLICT(id) DO UPDATE SET category_id=excluded.category_id,name=excluded.name,station=excluded.station,
   price_minor=excluded.price_minor,recipe_id=excluded.recipe_id,sort_order=excluded.sort_order,is_active=1,
   is_demo=excluded.is_demo,updated_at=excluded.updated_at`,
   [String(product.id),branchId,categoryIds.get(category),String(product.name),String(product.station||'bar'),
    Math.max(0,integer(product.priceMinor)),product.recipeId||null,integer(product.sortOrder),demo(state,product),at]);
 }
 for(const ingredient of state.ingredients){
  upsert(`INSERT INTO ingredients(id,branch_id,name,category,base_unit,current_stock,reorder_level,unit_cost_minor,status,is_active,is_demo,updated_at)
   VALUES(?,?,?,?,?,?,?,?,?,1,?,?)
   ON CONFLICT(id) DO UPDATE SET name=excluded.name,category=excluded.category,base_unit=excluded.base_unit,
   current_stock=excluded.current_stock,reorder_level=excluded.reorder_level,unit_cost_minor=excluded.unit_cost_minor,
   status=excluded.status,is_active=1,is_demo=excluded.is_demo,updated_at=excluded.updated_at`,
   [String(ingredient.id),branchId,String(ingredient.name),ingredient.category||null,String(ingredient.unit||'unit'),
    num(ingredient.stock),num(ingredient.minimum),Math.max(0,integer(ingredient.unitCostMinor)),
    String(ingredient.status||'active'),demo(state,ingredient),at]);
 }
 for(const recipe of state.recipes){
  const version=Math.max(1,integer(recipe.version,1));
  const lines=(Array.isArray(recipe.lines)?recipe.lines:[]).map(([ingredientId,quantity])=>[String(ingredientId),num(quantity)]).filter(([,quantity])=>quantity>0);
  const recipeHash=sha(json({productId:recipe.productId||null,name:recipe.name,lines}));
  upsert(`INSERT INTO recipes(id,branch_id,product_id,name,current_version,is_active,updated_at)
   VALUES(?,?,?,?,?,1,?) ON CONFLICT(id) DO UPDATE SET product_id=excluded.product_id,name=excluded.name,
   current_version=excluded.current_version,is_active=1,updated_at=excluded.updated_at`,
   [String(recipe.id),branchId,recipe.productId||null,String(recipe.name),version,at]);
  const existing=db.prepare('SELECT source_hash FROM recipe_versions WHERE recipe_id=? AND version=?').get(String(recipe.id),version);
  if(existing&&existing.source_hash!==recipeHash)throw new Error(`La receta ${recipe.id} cambió sin incrementar su versión ${version}; se rechazó sobrescribir el historial.`);
  upsert('INSERT OR IGNORE INTO recipe_versions(recipe_id,version,source_hash,is_current,created_at) VALUES(?,?,?,0,?)',[String(recipe.id),version,recipeHash,at]);
  db.prepare('UPDATE recipe_versions SET is_current=0 WHERE recipe_id=?').run(String(recipe.id));
  db.prepare('UPDATE recipe_versions SET is_current=1 WHERE recipe_id=? AND version=?').run(String(recipe.id),version);
  for(const [ingredientId,quantity] of lines){
   upsert(`INSERT INTO recipe_components(recipe_id,version,ingredient_id,quantity) VALUES(?,?,?,?)
    ON CONFLICT(recipe_id,version,ingredient_id) DO UPDATE SET quantity=excluded.quantity`,
    [String(recipe.id),version,ingredientId,quantity]);
  }
 }
 for(const supplier of state.suppliers){
  upsert(`INSERT INTO suppliers(id,branch_id,name,contact_name,phone,notes,status,is_active,is_demo,updated_at)
   VALUES(?,?,?,?,?,?,?,1,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,contact_name=excluded.contact_name,
   phone=excluded.phone,notes=excluded.notes,status=excluded.status,is_active=1,is_demo=excluded.is_demo,updated_at=excluded.updated_at`,
   [String(supplier.id),branchId,String(supplier.name),supplier.contact||null,supplier.phone||null,supplier.notes||null,
    String(supplier.status||'active'),demo(state,supplier),at]);
 }
 db.prepare('UPDATE purchase_order_lines SET is_active=0 WHERE purchase_order_id IN (SELECT id FROM purchase_orders WHERE branch_id=?)').run(branchId);
 for(const po of state.purchaseOrders){
  upsert(`INSERT INTO purchase_orders(id,branch_id,supplier_id,status,created_at,expected_at,ordered_at,approved_at,approved_by,notes,total_minor,is_demo)
   VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET supplier_id=excluded.supplier_id,status=excluded.status,
   expected_at=excluded.expected_at,ordered_at=excluded.ordered_at,approved_at=excluded.approved_at,
   approved_by=excluded.approved_by,notes=excluded.notes,total_minor=excluded.total_minor,is_demo=excluded.is_demo`,
   [String(po.id),branchId,String(po.supplierId),String(po.status||'draft'),String(po.createdAt||at),po.expectedAt||null,
    po.orderedAt||null,po.approvedAt||null,po.approvedBy||null,po.notes||null,Math.max(0,integer(po.totalMinor)),demo(state,po)]);
  for(const line of po.lines||[]){
   upsert(`INSERT INTO purchase_order_lines(id,purchase_order_id,ingredient_id,description,quantity_ordered,quantity_received,
    quantity_rejected,purchase_unit,unit_price_minor,line_total_minor,is_active)
    VALUES(?,?,?,?,?,?,?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET ingredient_id=excluded.ingredient_id,
    description=excluded.description,quantity_ordered=excluded.quantity_ordered,quantity_received=excluded.quantity_received,
    quantity_rejected=excluded.quantity_rejected,purchase_unit=excluded.purchase_unit,unit_price_minor=excluded.unit_price_minor,
    line_total_minor=excluded.line_total_minor,is_active=1`,
    [String(line.id),String(po.id),String(line.ingredientId),String(line.description||''),num(line.orderedQuantity),
     num(line.receivedQuantity),num(line.rejectedQuantity),String(line.purchaseUnitId||''),Math.max(0,integer(line.unitPriceMinor)),
     Math.max(0,integer(line.lineTotalMinor))]);
  }
 }
 for(const order of state.orders){
  upsert(`INSERT INTO orders(id,branch_id,table_label,order_type,channel,status,payment_status,ticket_status,created_at,updated_at,
   total_minor,payment_method,payment_reference,paid_at,stock_consumed_at,is_demo)
   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET table_label=excluded.table_label,
   order_type=excluded.order_type,channel=excluded.channel,status=excluded.status,payment_status=excluded.payment_status,
   ticket_status=excluded.ticket_status,updated_at=excluded.updated_at,total_minor=excluded.total_minor,
   payment_method=excluded.payment_method,payment_reference=excluded.payment_reference,paid_at=excluded.paid_at,
   stock_consumed_at=excluded.stock_consumed_at,is_demo=excluded.is_demo`,
   [String(order.id),branchId,order.table||null,String(order.orderType||'counter'),String(order.channel||'pos'),
    String(order.state||'open'),String(order.paymentState||'pending'),String(order.ticketState||'queued'),
    String(order.createdAt||at),order.updatedAt||null,Math.max(0,integer(order.totalMinor)),
    order.paymentMethod||null,order.paymentReference||null,order.paidAt||null,order.stockConsumedAt||null,demo(state,order)]);
  db.prepare('UPDATE order_lines SET is_active=0 WHERE order_id=?').run(String(order.id));
  for(const line of order.lines||[]){
   upsert(`INSERT INTO order_lines(id,order_id,product_id,recipe_id,recipe_version,product_name,quantity,unit_price_minor,line_total_minor,station,is_active)
    VALUES(?,?,?,?,?,?,?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET product_id=excluded.product_id,recipe_id=excluded.recipe_id,recipe_version=excluded.recipe_version,product_name=excluded.product_name,
    quantity=excluded.quantity,unit_price_minor=excluded.unit_price_minor,line_total_minor=excluded.line_total_minor,
    station=excluded.station,is_active=1`,
    [String(line.id),String(order.id),line.productId||null,line.recipeId||null,line.recipeVersion==null?null:integer(line.recipeVersion),String(line.name),num(line.quantity,1),
     Math.max(0,integer(line.unitPriceMinor)),Math.max(0,integer(line.lineTotalMinor)),String(line.station||'bar')]);
  }
  if(order.paymentState==='captured'&&order.paidAt){
   upsert(`INSERT INTO payments(id,branch_id,order_id,method,amount_minor,reference,status,paid_at,is_demo)
    VALUES(?,?,?,?,?,?,'simulated_captured',?,1)
    ON CONFLICT(order_id) DO UPDATE SET method=excluded.method,amount_minor=excluded.amount_minor,
    reference=excluded.reference,status=excluded.status,paid_at=excluded.paid_at,is_demo=1`,
    ['payment_'+sha(String(order.id)).slice(0,24),branchId,String(order.id),String(order.paymentMethod||'demo'),
     Math.max(0,integer(order.totalMinor)),order.paymentReference||null,String(order.paidAt)]);
  }
 }
 for(const movement of state.stockMovements){
  upsert(`INSERT OR IGNORE INTO stock_movements(id,branch_id,ingredient_id,direction,quantity,movement_type,reason,source_id,
   occurred_at,actor,idempotency_key,is_demo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
   [String(movement.id),branchId,String(movement.ingredientId),String(movement.direction),num(movement.quantity),
    String(movement.type||'manual'),movement.reason||null,movement.sourceId||null,String(movement.occurredAt||at),
    movement.actor||null,movement.idempotencyKey||null,demo(state,movement)]);
 }
 for(const waste of state.wasteRecords){
  upsert(`INSERT OR IGNORE INTO waste_records(id,branch_id,ingredient_id,quantity,reason,notes,occurred_at,actor,is_demo)
   VALUES(?,?,?,?,?,?,?,?,?)`,
   [String(waste.id),branchId,String(waste.ingredientId),num(waste.quantity),String(waste.reason||'unspecified'),
    waste.notes||null,String(waste.at||at),waste.actor||null,demo(state,waste)]);
 }
 const shifts=[...(state.cashShifts||[])];if(state.cashShift)shifts.push(state.cashShift);
 for(const shift of shifts){
  upsert(`INSERT INTO cash_shifts(id,branch_id,opened_at,opened_by,opening_minor,notes,status,closed_at,closed_by,
   counted_minor,expected_minor,variance_minor,is_demo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET status=excluded.status,closed_at=excluded.closed_at,closed_by=excluded.closed_by,
   counted_minor=excluded.counted_minor,expected_minor=excluded.expected_minor,variance_minor=excluded.variance_minor,
   notes=excluded.notes`,
   [String(shift.id),branchId,String(shift.openedAt||at),shift.openedBy||null,Math.max(0,integer(shift.openingMinor)),
    shift.notes||null,String(shift.status||'open'),shift.closedAt||null,shift.closedBy||null,
    shift.countedMinor==null?null:integer(shift.countedMinor),shift.expectedMinor==null?null:integer(shift.expectedMinor),
    shift.varianceMinor==null?null:integer(shift.varianceMinor),isDemo]);
 }
 for(const movement of state.cashMovements){
  upsert(`INSERT OR IGNORE INTO cash_movements(id,branch_id,shift_id,direction,amount_minor,reason,occurred_at,is_demo)
   VALUES(?,?,?,?,?,?,?,?)`,
   [String(movement.id),branchId,String(movement.shiftId),String(movement.direction),Math.max(0,integer(movement.amountMinor)),
    String(movement.reason||''),String(movement.at||at),isDemo]);
 }
 for(const entry of state.audit){
  upsert(`INSERT OR IGNORE INTO audit_logs(id,branch_id,actor,action,details,occurred_at,is_demo)
   VALUES(?,?,?,?,?,?,?)`,
   [String(entry.id),branchId,entry.actor||null,String(entry.action||'activity'),entry.details||null,String(entry.at||at),isDemo]);
 }
 upsert(`INSERT INTO domain_projection_state(branch_id,workspace_version,projected_at,projection_version)
  VALUES(?,?,?,1) ON CONFLICT(branch_id) DO UPDATE SET workspace_version=excluded.workspace_version,
  projected_at=excluded.projected_at,projection_version=excluded.projection_version`,
  [branchId,workspaceVersion,at]);
 return {branchId,workspaceVersion,projectedAt:at,projectedTables:DOMAIN_TABLES.length};
}

export const NORMALIZED_DOMAIN_TABLES=Object.freeze([...DOMAIN_TABLES]);
