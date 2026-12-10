CREATE TABLE IF NOT EXISTS nodaltra_catalog_items (
 tenant_id text NOT NULL, location_id text NOT NULL, item_id text NOT NULL,
 name text NOT NULL, price_minor bigint NOT NULL CHECK(price_minor>=0),
 currency char(3) NOT NULL DEFAULT 'MXN', status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
 catalog_version text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,item_id)
);
CREATE TABLE IF NOT EXISTS nodaltra_orders (
 tenant_id text NOT NULL, location_id text NOT NULL, order_id text NOT NULL,
 status text NOT NULL CHECK(status IN ('received','accepted','preparing','ready','completed','cancelled')),
 currency char(3) NOT NULL, subtotal_minor bigint NOT NULL CHECK(subtotal_minor>=0),
 total_minor bigint NOT NULL CHECK(total_minor>=0), catalog_snapshot jsonb NOT NULL,
 created_by text NOT NULL, device_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,order_id)
);
CREATE TABLE IF NOT EXISTS nodaltra_order_lines (
 tenant_id text NOT NULL, location_id text NOT NULL, order_id text NOT NULL,
 line_number integer NOT NULL CHECK(line_number>0), item_id text NOT NULL,
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 99),
 item_name_snapshot text NOT NULL, unit_price_minor bigint NOT NULL CHECK(unit_price_minor>=0),
 line_total_minor bigint NOT NULL CHECK(line_total_minor>=0), currency char(3) NOT NULL,
 catalog_version text NOT NULL,
 PRIMARY KEY(tenant_id,location_id,order_id,line_number),
 FOREIGN KEY(tenant_id,location_id,order_id) REFERENCES nodaltra_orders(tenant_id,location_id,order_id)
);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['nodaltra_catalog_items','nodaltra_orders','nodaltra_order_lines'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('DROP POLICY IF EXISTS nodaltra_scope ON %I',t);
  EXECUTE format('CREATE POLICY nodaltra_scope ON %I USING (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true)) WITH CHECK (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true))',t);
 END LOOP;
END $$;
CREATE INDEX IF NOT EXISTS nodaltra_orders_recent ON nodaltra_orders(tenant_id,location_id,created_at DESC);
