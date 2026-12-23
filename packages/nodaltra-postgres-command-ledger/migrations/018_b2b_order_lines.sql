-- Marketplace purchase order lines are visible only to the two participating tenants.
CREATE TABLE IF NOT EXISTS nodaltra_b2b_order_lines (
  buyer_tenant_id text NOT NULL,
  buyer_location_id text NOT NULL,
  seller_tenant_id text NOT NULL,
  seller_location_id text NOT NULL,
  order_id uuid NOT NULL,
  line_id uuid NOT NULL,
  listing_id uuid NOT NULL,
  title_snapshot text NOT NULL CHECK (length(trim(title_snapshot)) BETWEEN 1 AND 180),
  quantity numeric(18,6) NOT NULL CHECK (quantity > 0),
  unit text NOT NULL CHECK (length(trim(unit)) BETWEEN 1 AND 40),
  unit_price_minor bigint NOT NULL CHECK (unit_price_minor >= 0),
  line_total_minor bigint NOT NULL CHECK (line_total_minor >= 0),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  PRIMARY KEY (buyer_tenant_id,buyer_location_id,order_id,line_id),
  FOREIGN KEY (buyer_tenant_id,buyer_location_id,order_id)
    REFERENCES nodaltra_b2b_orders(buyer_tenant_id,buyer_location_id,order_id) ON DELETE RESTRICT,
  FOREIGN KEY (seller_tenant_id,seller_location_id)
    REFERENCES nodaltra_locations(tenant_id,location_id),
  CHECK (buyer_tenant_id <> seller_tenant_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_b2b_order_lines_seller
  ON nodaltra_b2b_order_lines(seller_tenant_id,seller_location_id,order_id);

ALTER TABLE nodaltra_b2b_order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_b2b_order_lines FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_b2b_order_line_participant_read ON nodaltra_b2b_order_lines;
CREATE POLICY nodaltra_b2b_order_line_participant_read ON nodaltra_b2b_order_lines
  FOR SELECT USING (
    (buyer_tenant_id=current_setting('app.tenant_id',true) AND buyer_location_id=current_setting('app.location_id',true))
    OR (seller_tenant_id=current_setting('app.tenant_id',true) AND seller_location_id=current_setting('app.location_id',true))
  );
DROP POLICY IF EXISTS nodaltra_b2b_order_line_buyer_insert ON nodaltra_b2b_order_lines;
CREATE POLICY nodaltra_b2b_order_line_buyer_insert ON nodaltra_b2b_order_lines
  FOR INSERT WITH CHECK (
    buyer_tenant_id=current_setting('app.tenant_id',true)
    AND buyer_location_id=current_setting('app.location_id',true)
  );
