-- Transactional inventory ledger. All quantities use a canonical base unit per ingredient.
ALTER TABLE nodaltra_catalog_items
  ADD COLUMN IF NOT EXISTS inventory_tracked boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS nodaltra_inventory_items (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  ingredient_id text NOT NULL,
  sku text NOT NULL CHECK(length(trim(sku)) BETWEEN 1 AND 80),
  name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 160),
  base_unit text NOT NULL CHECK(base_unit IN ('g','ml','unit')),
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,location_id,ingredient_id),
  UNIQUE(tenant_id,location_id,sku)
);

CREATE TABLE IF NOT EXISTS nodaltra_inventory_balances (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  ingredient_id text NOT NULL,
  quantity numeric(18,6) NOT NULL DEFAULT 0 CHECK(quantity >= 0),
  average_unit_cost_minor numeric(18,4) NOT NULL DEFAULT 0 CHECK(average_unit_cost_minor >= 0),
  reorder_point numeric(18,6) NOT NULL DEFAULT 0 CHECK(reorder_point >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,location_id,ingredient_id),
  FOREIGN KEY(tenant_id,location_id,ingredient_id)
    REFERENCES nodaltra_inventory_items(tenant_id,location_id,ingredient_id)
);

CREATE TABLE IF NOT EXISTS nodaltra_product_recipes (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  product_id text NOT NULL,
  recipe_version integer NOT NULL DEFAULT 1 CHECK(recipe_version > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,location_id,product_id),
  FOREIGN KEY(tenant_id,location_id,product_id)
    REFERENCES nodaltra_catalog_items(tenant_id,location_id,item_id)
);

CREATE TABLE IF NOT EXISTS nodaltra_product_recipe_lines (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  product_id text NOT NULL,
  ingredient_id text NOT NULL,
  quantity_per_product numeric(18,6) NOT NULL CHECK(quantity_per_product > 0),
  PRIMARY KEY(tenant_id,location_id,product_id,ingredient_id),
  FOREIGN KEY(tenant_id,location_id,product_id)
    REFERENCES nodaltra_product_recipes(tenant_id,location_id,product_id) ON DELETE CASCADE,
  FOREIGN KEY(tenant_id,location_id,ingredient_id)
    REFERENCES nodaltra_inventory_items(tenant_id,location_id,ingredient_id)
);

CREATE TABLE IF NOT EXISTS nodaltra_inventory_movements (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  movement_id uuid NOT NULL,
  ingredient_id text NOT NULL,
  movement_type text NOT NULL CHECK(movement_type IN ('receipt','adjustment','waste','order_consumption','reversal')),
  quantity_delta numeric(18,6) NOT NULL CHECK(quantity_delta <> 0),
  unit_cost_minor numeric(18,4) NOT NULL DEFAULT 0 CHECK(unit_cost_minor >= 0),
  idempotency_key text NOT NULL CHECK(length(idempotency_key) BETWEEN 1 AND 180),
  request_hash char(64) NOT NULL CHECK(request_hash ~ '^[a-f0-9]{64}$'),
  reference_type text,
  reference_id text,
  source_product_id text,
  source_recipe_version integer CHECK(source_recipe_version IS NULL OR source_recipe_version > 0),
  actor_id text NOT NULL,
  note text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,location_id,movement_id),
  UNIQUE(tenant_id,location_id,idempotency_key),
  FOREIGN KEY(tenant_id,location_id,ingredient_id)
    REFERENCES nodaltra_inventory_items(tenant_id,location_id,ingredient_id)
);

CREATE INDEX IF NOT EXISTS nodaltra_inventory_movements_recent
 ON nodaltra_inventory_movements(tenant_id,location_id,ingredient_id,occurred_at DESC);
CREATE INDEX IF NOT EXISTS nodaltra_inventory_low_stock
 ON nodaltra_inventory_balances(tenant_id,location_id,quantity);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY[
  'nodaltra_inventory_items','nodaltra_inventory_balances',
  'nodaltra_product_recipes','nodaltra_product_recipe_lines',
  'nodaltra_inventory_movements'
 ] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('DROP POLICY IF EXISTS nodaltra_scope ON %I',t);
  EXECUTE format('CREATE POLICY nodaltra_scope ON %I USING (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true)) WITH CHECK (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true))',t);
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION nodaltra_reject_inventory_movement_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'nodaltra_inventory_movements is append-only' USING ERRCODE='55000';
END $$;
DROP TRIGGER IF EXISTS nodaltra_inventory_movements_immutable ON nodaltra_inventory_movements;
CREATE TRIGGER nodaltra_inventory_movements_immutable
 BEFORE UPDATE OR DELETE ON nodaltra_inventory_movements
 FOR EACH ROW EXECUTE FUNCTION nodaltra_reject_inventory_movement_mutation();
