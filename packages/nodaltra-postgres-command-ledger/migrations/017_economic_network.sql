-- NODALTRA economic network: procurement, fulfilment, payments and cross-tenant B2B commerce.
-- All private operational records are tenant/location scoped. Only published marketplace listings
-- and the two-party order envelope are cross-tenant readable; no internal supplier/customer data is exposed.

CREATE TABLE IF NOT EXISTS nodaltra_supplier_accounts (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  supplier_id uuid NOT NULL,
  partner_tenant_id text REFERENCES nodaltra_tenants(tenant_id) ON DELETE RESTRICT,
  display_name text NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 180),
  legal_name text CHECK (legal_name IS NULL OR length(trim(legal_name)) <= 240),
  tax_id text CHECK (tax_id IS NULL OR length(trim(tax_id)) BETWEEN 3 AND 24),
  email text CHECK (email IS NULL OR length(email) <= 254),
  phone text CHECK (phone IS NULL OR length(phone) <= 40),
  status text NOT NULL DEFAULT 'pending_review' CHECK (status IN ('active','inactive','blocked','pending_review')),
  verification_status text NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('verified','pending','conflict','unknown')),
  payment_terms_days integer NOT NULL DEFAULT 0 CHECK (payment_terms_days BETWEEN 0 AND 365),
  default_currency char(3) NOT NULL DEFAULT 'MXN' CHECK (default_currency ~ '^[A-Z]{3}$'),
  notes text CHECK (notes IS NULL OR length(notes) <= 2000),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id,supplier_id),
  FOREIGN KEY (tenant_id,location_id) REFERENCES nodaltra_locations(tenant_id,location_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS nodaltra_supplier_tax_id_unique
  ON nodaltra_supplier_accounts(tenant_id,location_id,upper(tax_id))
  WHERE tax_id IS NOT NULL AND length(trim(tax_id)) > 0;
CREATE INDEX IF NOT EXISTS nodaltra_supplier_accounts_recent
  ON nodaltra_supplier_accounts(tenant_id,location_id,status,display_name);

CREATE TABLE IF NOT EXISTS nodaltra_supplier_items (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  supplier_item_id uuid NOT NULL,
  supplier_id uuid NOT NULL,
  supplier_sku text CHECK (supplier_sku IS NULL OR length(supplier_sku) <= 80),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 180),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 1200),
  base_unit text NOT NULL CHECK (base_unit IN ('g','kg','ml','l','unit','box','case')),
  purchase_unit text NOT NULL CHECK (length(trim(purchase_unit)) BETWEEN 1 AND 40),
  inventory_quantity_per_purchase_unit numeric(18,6) NOT NULL DEFAULT 1 CHECK (inventory_quantity_per_purchase_unit > 0),
  unit_price_minor bigint NOT NULL CHECK (unit_price_minor >= 0),
  currency char(3) NOT NULL DEFAULT 'MXN' CHECK (currency ~ '^[A-Z]{3}$'),
  minimum_order_quantity numeric(18,6) NOT NULL DEFAULT 1 CHECK (minimum_order_quantity > 0),
  lead_time_days integer NOT NULL DEFAULT 0 CHECK (lead_time_days BETWEEN 0 AND 365),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id,supplier_item_id),
  FOREIGN KEY (tenant_id,location_id,supplier_id)
    REFERENCES nodaltra_supplier_accounts(tenant_id,location_id,supplier_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_supplier_items_search
  ON nodaltra_supplier_items(tenant_id,location_id,supplier_id,status,name);

CREATE TABLE IF NOT EXISTS nodaltra_purchase_orders (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  purchase_order_id uuid NOT NULL,
  supplier_id uuid NOT NULL,
  order_number text NOT NULL CHECK (length(trim(order_number)) BETWEEN 1 AND 64),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','submitted','approved','ordered','partially_received','received','cancelled')),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  subtotal_minor bigint NOT NULL DEFAULT 0 CHECK (subtotal_minor >= 0),
  tax_minor bigint NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  total_minor bigint NOT NULL DEFAULT 0 CHECK (total_minor = subtotal_minor + tax_minor),
  expected_at timestamptz,
  notes text CHECK (notes IS NULL OR length(notes) <= 2000),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 12 AND 180),
  created_by uuid NOT NULL,
  submitted_at timestamptz,
  approved_by uuid,
  approved_at timestamptz,
  ordered_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id,purchase_order_id),
  UNIQUE (tenant_id,location_id,idempotency_key),
  UNIQUE (tenant_id,location_id,order_number),
  FOREIGN KEY (tenant_id,location_id,supplier_id)
    REFERENCES nodaltra_supplier_accounts(tenant_id,location_id,supplier_id),
  FOREIGN KEY (tenant_id,location_id) REFERENCES nodaltra_locations(tenant_id,location_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_purchase_orders_recent
  ON nodaltra_purchase_orders(tenant_id,location_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS nodaltra_purchase_order_lines (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  purchase_order_id uuid NOT NULL,
  line_id uuid NOT NULL,
  line_number integer NOT NULL CHECK (line_number > 0),
  supplier_item_id uuid,
  sku_snapshot text CHECK (sku_snapshot IS NULL OR length(sku_snapshot) <= 80),
  name_snapshot text NOT NULL CHECK (length(trim(name_snapshot)) BETWEEN 1 AND 180),
  quantity_ordered numeric(18,6) NOT NULL CHECK (quantity_ordered > 0),
  quantity_received numeric(18,6) NOT NULL DEFAULT 0 CHECK (quantity_received >= 0 AND quantity_received <= quantity_ordered),
  purchase_unit text NOT NULL CHECK (length(trim(purchase_unit)) BETWEEN 1 AND 40),
  inventory_ingredient_id text,
  inventory_quantity_per_purchase_unit numeric(18,6) NOT NULL DEFAULT 1 CHECK (inventory_quantity_per_purchase_unit > 0),
  unit_price_minor bigint NOT NULL CHECK (unit_price_minor >= 0),
  line_total_minor bigint NOT NULL CHECK (line_total_minor >= 0),
  notes text CHECK (notes IS NULL OR length(notes) <= 500),
  PRIMARY KEY (tenant_id,location_id,purchase_order_id,line_id),
  UNIQUE (tenant_id,location_id,purchase_order_id,line_number),
  FOREIGN KEY (tenant_id,location_id,purchase_order_id)
    REFERENCES nodaltra_purchase_orders(tenant_id,location_id,purchase_order_id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id,location_id,supplier_item_id)
    REFERENCES nodaltra_supplier_items(tenant_id,location_id,supplier_item_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_purchase_order_lines_inventory
  ON nodaltra_purchase_order_lines(tenant_id,location_id,inventory_ingredient_id)
  WHERE inventory_ingredient_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS nodaltra_goods_receipts (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  receipt_id uuid NOT NULL,
  purchase_order_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'posted' CHECK (status IN ('posted')),
  reference text CHECK (reference IS NULL OR length(reference) <= 120),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 12 AND 180),
  received_by uuid NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id,receipt_id),
  UNIQUE (tenant_id,location_id,idempotency_key),
  FOREIGN KEY (tenant_id,location_id,purchase_order_id)
    REFERENCES nodaltra_purchase_orders(tenant_id,location_id,purchase_order_id)
);
CREATE TABLE IF NOT EXISTS nodaltra_goods_receipt_lines (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  receipt_id uuid NOT NULL,
  receipt_line_id uuid NOT NULL,
  purchase_order_id uuid NOT NULL,
  purchase_order_line_id uuid NOT NULL,
  accepted_quantity numeric(18,6) NOT NULL DEFAULT 0 CHECK (accepted_quantity >= 0),
  rejected_quantity numeric(18,6) NOT NULL DEFAULT 0 CHECK (rejected_quantity >= 0),
  rejection_reason text CHECK (rejection_reason IS NULL OR length(rejection_reason) <= 500),
  unit_cost_minor numeric(18,4) NOT NULL DEFAULT 0 CHECK (unit_cost_minor >= 0),
  PRIMARY KEY (tenant_id,location_id,receipt_id,receipt_line_id),
  FOREIGN KEY (tenant_id,location_id,receipt_id)
    REFERENCES nodaltra_goods_receipts(tenant_id,location_id,receipt_id),
  FOREIGN KEY (tenant_id,location_id,purchase_order_id,purchase_order_line_id)
    REFERENCES nodaltra_purchase_order_lines(tenant_id,location_id,purchase_order_id,line_id),
  CHECK (accepted_quantity + rejected_quantity > 0)
);

CREATE TABLE IF NOT EXISTS nodaltra_carriers (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  carrier_id uuid NOT NULL,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 180),
  carrier_type text NOT NULL DEFAULT 'third_party' CHECK (carrier_type IN ('third_party','own_fleet')),
  contact_name text CHECK (contact_name IS NULL OR length(contact_name) <= 120),
  phone text CHECK (phone IS NULL OR length(phone) <= 40),
  email text CHECK (email IS NULL OR length(email) <= 254),
  service_regions jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(service_regions)='array'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','blocked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id,carrier_id),
  FOREIGN KEY (tenant_id,location_id) REFERENCES nodaltra_locations(tenant_id,location_id)
);

CREATE TABLE IF NOT EXISTS nodaltra_logistics_routes (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  route_id uuid NOT NULL,
  carrier_id uuid,
  route_code text NOT NULL CHECK (length(trim(route_code)) BETWEEN 1 AND 64),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','planned','dispatched','in_progress','completed','cancelled')),
  planned_start timestamptz,
  actual_start timestamptz,
  actual_end timestamptz,
  driver_name text CHECK (driver_name IS NULL OR length(driver_name) <= 120),
  vehicle_reference text CHECK (vehicle_reference IS NULL OR length(vehicle_reference) <= 80),
  distance_meters integer CHECK (distance_meters IS NULL OR distance_meters >= 0),
  notes text CHECK (notes IS NULL OR length(notes) <= 1000),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id,route_id),
  UNIQUE (tenant_id,location_id,route_code),
  FOREIGN KEY (tenant_id,location_id,carrier_id)
    REFERENCES nodaltra_carriers(tenant_id,location_id,carrier_id),
  FOREIGN KEY (tenant_id,location_id) REFERENCES nodaltra_locations(tenant_id,location_id)
);

CREATE TABLE IF NOT EXISTS nodaltra_shipments (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  shipment_id uuid NOT NULL,
  carrier_id uuid,
  source_type text NOT NULL DEFAULT 'manual' CHECK (source_type IN ('purchase_order','b2b_order','manual')),
  source_id uuid,
  direction text NOT NULL DEFAULT 'outbound' CHECK (direction IN ('inbound','outbound')),
  status text NOT NULL DEFAULT 'ready'
    CHECK (status IN ('ready','dispatched','in_transit','delivered','failed','returned','cancelled')),
  tracking_number text CHECK (tracking_number IS NULL OR length(tracking_number) <= 120),
  recipient_name text NOT NULL CHECK (length(trim(recipient_name)) BETWEEN 1 AND 180),
  recipient_phone text CHECK (recipient_phone IS NULL OR length(recipient_phone) <= 40),
  address_snapshot jsonb NOT NULL CHECK (jsonb_typeof(address_snapshot)='object'),
  expected_delivery_at timestamptz,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 12 AND 180),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id,shipment_id),
  UNIQUE (tenant_id,location_id,idempotency_key),
  FOREIGN KEY (tenant_id,location_id,carrier_id)
    REFERENCES nodaltra_carriers(tenant_id,location_id,carrier_id),
  FOREIGN KEY (tenant_id,location_id) REFERENCES nodaltra_locations(tenant_id,location_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_shipments_recent
  ON nodaltra_shipments(tenant_id,location_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS nodaltra_route_stops (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  route_id uuid NOT NULL,
  stop_id uuid NOT NULL,
  sequence integer NOT NULL CHECK (sequence > 0),
  shipment_id uuid,
  stop_type text NOT NULL CHECK (stop_type IN ('pickup','dropoff','waypoint')),
  address_snapshot jsonb NOT NULL CHECK (jsonb_typeof(address_snapshot)='object'),
  contact_name text CHECK (contact_name IS NULL OR length(contact_name) <= 180),
  contact_phone text CHECK (contact_phone IS NULL OR length(contact_phone) <= 40),
  planned_arrival timestamptz,
  actual_arrival timestamptz,
  completed_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','arrived','completed','failed','skipped')),
  notes text CHECK (notes IS NULL OR length(notes) <= 500),
  PRIMARY KEY (tenant_id,location_id,route_id,stop_id),
  UNIQUE (tenant_id,location_id,route_id,sequence),
  FOREIGN KEY (tenant_id,location_id,route_id)
    REFERENCES nodaltra_logistics_routes(tenant_id,location_id,route_id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id,location_id,shipment_id)
    REFERENCES nodaltra_shipments(tenant_id,location_id,shipment_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_route_stops_ordered
  ON nodaltra_route_stops(tenant_id,location_id,route_id,sequence);

CREATE TABLE IF NOT EXISTS nodaltra_shipment_events (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  event_id uuid NOT NULL,
  shipment_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('created','assigned','dispatched','in_transit','delivered','failed','returned','cancelled','note')),
  actor_id uuid NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details)='object'),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id,event_id),
  FOREIGN KEY (tenant_id,location_id,shipment_id)
    REFERENCES nodaltra_shipments(tenant_id,location_id,shipment_id)
);

CREATE TABLE IF NOT EXISTS nodaltra_payment_records (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  payment_id uuid NOT NULL,
  direction text NOT NULL CHECK (direction IN ('payable','receivable')),
  source_type text NOT NULL DEFAULT 'manual' CHECK (source_type IN ('purchase_order','b2b_order','manual')),
  source_id uuid,
  counterparty_tenant_id text REFERENCES nodaltra_tenants(tenant_id),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  method text NOT NULL CHECK (method IN ('cash','bank_transfer','card_terminal','external_processor','other')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','settled','failed','voided','reversed')),
  external_reference text CHECK (external_reference IS NULL OR length(external_reference) <= 180),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 12 AND 180),
  notes text CHECK (notes IS NULL OR length(notes) <= 1000),
  recorded_by uuid NOT NULL,
  settled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id,payment_id),
  UNIQUE (tenant_id,location_id,idempotency_key),
  FOREIGN KEY (tenant_id,location_id) REFERENCES nodaltra_locations(tenant_id,location_id),
  CHECK ((status='settled' AND settled_at IS NOT NULL) OR status<>'settled')
);
CREATE INDEX IF NOT EXISTS nodaltra_payment_records_recent
  ON nodaltra_payment_records(tenant_id,location_id,direction,status,created_at DESC);

CREATE TABLE IF NOT EXISTS nodaltra_payment_events (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  event_id uuid NOT NULL,
  payment_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('created','settled','failed','voided','reversed','reconciled')),
  actor_id uuid NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details)='object'),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id,event_id),
  FOREIGN KEY (tenant_id,location_id,payment_id)
    REFERENCES nodaltra_payment_records(tenant_id,location_id,payment_id)
);

CREATE TABLE IF NOT EXISTS nodaltra_reconciliation_batches (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  batch_id uuid NOT NULL,
  source text NOT NULL CHECK (source IN ('bank_statement','cash_closure','processor_report','manual')),
  statement_reference text CHECK (statement_reference IS NULL OR length(statement_reference) <= 180),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','partial','reconciled')),
  total_statement_minor bigint NOT NULL DEFAULT 0 CHECK (total_statement_minor >= 0),
  total_matched_minor bigint NOT NULL DEFAULT 0 CHECK (total_matched_minor >= 0),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  reconciled_at timestamptz,
  PRIMARY KEY (tenant_id,location_id,batch_id),
  FOREIGN KEY (tenant_id,location_id) REFERENCES nodaltra_locations(tenant_id,location_id)
);
CREATE TABLE IF NOT EXISTS nodaltra_reconciliation_lines (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  batch_id uuid NOT NULL,
  line_id uuid NOT NULL,
  payment_id uuid,
  external_reference text CHECK (external_reference IS NULL OR length(external_reference) <= 180),
  statement_amount_minor bigint NOT NULL CHECK (statement_amount_minor >= 0),
  payment_amount_minor bigint,
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  match_status text NOT NULL CHECK (match_status IN ('matched','difference','unmatched')),
  notes text CHECK (notes IS NULL OR length(notes) <= 500),
  PRIMARY KEY (tenant_id,location_id,batch_id,line_id),
  FOREIGN KEY (tenant_id,location_id,batch_id)
    REFERENCES nodaltra_reconciliation_batches(tenant_id,location_id,batch_id),
  FOREIGN KEY (tenant_id,location_id,payment_id)
    REFERENCES nodaltra_payment_records(tenant_id,location_id,payment_id),
  CHECK ((match_status='unmatched' AND payment_id IS NULL) OR (match_status<>'unmatched' AND payment_id IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS nodaltra_b2b_listings (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  listing_id uuid NOT NULL,
  catalog_item_id text,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 180),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 2000),
  category text NOT NULL CHECK (length(trim(category)) BETWEEN 1 AND 100),
  unit text NOT NULL CHECK (length(trim(unit)) BETWEEN 1 AND 40),
  price_minor bigint NOT NULL CHECK (price_minor >= 0),
  currency char(3) NOT NULL DEFAULT 'MXN' CHECK (currency ~ '^[A-Z]{3}$'),
  minimum_quantity numeric(18,6) NOT NULL DEFAULT 1 CHECK (minimum_quantity > 0),
  available_quantity numeric(18,6),
  region text CHECK (region IS NULL OR length(region) <= 120),
  information_status text NOT NULL DEFAULT 'pending' CHECK (information_status IN ('verified','pending','conflict')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','paused','archived')),
  published boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id,listing_id),
  FOREIGN KEY (tenant_id,location_id) REFERENCES nodaltra_locations(tenant_id,location_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_b2b_marketplace_search
  ON nodaltra_b2b_listings(category,region,updated_at DESC)
  WHERE published=true AND status='active';

CREATE TABLE IF NOT EXISTS nodaltra_b2b_orders (
  buyer_tenant_id text NOT NULL,
  buyer_location_id text NOT NULL,
  seller_tenant_id text NOT NULL,
  seller_location_id text NOT NULL,
  order_id uuid NOT NULL,
  listing_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted','accepted','rejected','processing','ready','dispatched','delivered','completed','cancelled')),
  item_snapshot jsonb NOT NULL CHECK (jsonb_typeof(item_snapshot)='object'),
  quantity numeric(18,6) NOT NULL CHECK (quantity > 0),
  unit_price_minor bigint NOT NULL CHECK (unit_price_minor >= 0),
  total_minor bigint NOT NULL CHECK (total_minor >= 0),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 12 AND 180),
  buyer_note text CHECK (buyer_note IS NULL OR length(buyer_note) <= 1000),
  seller_note text CHECK (seller_note IS NULL OR length(seller_note) <= 1000),
  created_by uuid NOT NULL,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (buyer_tenant_id,buyer_location_id,order_id),
  UNIQUE (buyer_tenant_id,buyer_location_id,idempotency_key),
  FOREIGN KEY (buyer_tenant_id,buyer_location_id) REFERENCES nodaltra_locations(tenant_id,location_id),
  FOREIGN KEY (seller_tenant_id,seller_location_id) REFERENCES nodaltra_locations(tenant_id,location_id),
  CHECK (buyer_tenant_id <> seller_tenant_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_b2b_orders_buyer_recent
  ON nodaltra_b2b_orders(buyer_tenant_id,buyer_location_id,created_at DESC);
CREATE INDEX IF NOT EXISTS nodaltra_b2b_orders_seller_recent
  ON nodaltra_b2b_orders(seller_tenant_id,seller_location_id,created_at DESC);

CREATE TABLE IF NOT EXISTS nodaltra_b2b_order_events (
  actor_tenant_id text NOT NULL,
  actor_location_id text NOT NULL,
  event_id uuid NOT NULL,
  order_id uuid NOT NULL,
  buyer_tenant_id text NOT NULL,
  buyer_location_id text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('submitted','accepted','rejected','processing','ready','dispatched','delivered','completed','cancelled','note')),
  actor_id uuid NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details)='object'),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (actor_tenant_id,actor_location_id,event_id),
  FOREIGN KEY (buyer_tenant_id,buyer_location_id,order_id)
    REFERENCES nodaltra_b2b_orders(buyer_tenant_id,buyer_location_id,order_id)
);

-- Private operational tables never leave their owning tenant and active location.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'nodaltra_supplier_accounts','nodaltra_supplier_items','nodaltra_purchase_orders',
    'nodaltra_purchase_order_lines','nodaltra_goods_receipts','nodaltra_goods_receipt_lines',
    'nodaltra_carriers','nodaltra_logistics_routes','nodaltra_shipments','nodaltra_route_stops',
    'nodaltra_shipment_events','nodaltra_payment_records','nodaltra_payment_events',
    'nodaltra_reconciliation_batches','nodaltra_reconciliation_lines'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format('DROP POLICY IF EXISTS nodaltra_scope ON %I',t);
    EXECUTE format(
      'CREATE POLICY nodaltra_scope ON %I USING (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true)) WITH CHECK (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true))',
      t
    );
  END LOOP;
END $$;

ALTER TABLE nodaltra_b2b_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_b2b_listings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_b2b_listing_owner ON nodaltra_b2b_listings;
CREATE POLICY nodaltra_b2b_listing_owner ON nodaltra_b2b_listings
  USING (tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
  WITH CHECK (tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));
DROP POLICY IF EXISTS nodaltra_b2b_listing_public_read ON nodaltra_b2b_listings;
CREATE POLICY nodaltra_b2b_listing_public_read ON nodaltra_b2b_listings
  FOR SELECT USING (published=true AND status='active');

ALTER TABLE nodaltra_b2b_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_b2b_orders FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_b2b_order_participant_read ON nodaltra_b2b_orders;
CREATE POLICY nodaltra_b2b_order_participant_read ON nodaltra_b2b_orders
  FOR SELECT USING (
    (buyer_tenant_id=current_setting('app.tenant_id',true) AND buyer_location_id=current_setting('app.location_id',true))
    OR (seller_tenant_id=current_setting('app.tenant_id',true) AND seller_location_id=current_setting('app.location_id',true))
  );
DROP POLICY IF EXISTS nodaltra_b2b_order_buyer_insert ON nodaltra_b2b_orders;
CREATE POLICY nodaltra_b2b_order_buyer_insert ON nodaltra_b2b_orders
  FOR INSERT WITH CHECK (
    buyer_tenant_id=current_setting('app.tenant_id',true)
    AND buyer_location_id=current_setting('app.location_id',true)
  );
DROP POLICY IF EXISTS nodaltra_b2b_order_participant_update ON nodaltra_b2b_orders;
CREATE POLICY nodaltra_b2b_order_participant_update ON nodaltra_b2b_orders
  FOR UPDATE USING (
    (buyer_tenant_id=current_setting('app.tenant_id',true) AND buyer_location_id=current_setting('app.location_id',true))
    OR (seller_tenant_id=current_setting('app.tenant_id',true) AND seller_location_id=current_setting('app.location_id',true))
  ) WITH CHECK (
    (buyer_tenant_id=current_setting('app.tenant_id',true) AND buyer_location_id=current_setting('app.location_id',true))
    OR (seller_tenant_id=current_setting('app.tenant_id',true) AND seller_location_id=current_setting('app.location_id',true))
  );

ALTER TABLE nodaltra_b2b_order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_b2b_order_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_b2b_order_event_scope ON nodaltra_b2b_order_events;
CREATE POLICY nodaltra_b2b_order_event_scope ON nodaltra_b2b_order_events
  USING (actor_tenant_id=current_setting('app.tenant_id',true) AND actor_location_id=current_setting('app.location_id',true))
  WITH CHECK (actor_tenant_id=current_setting('app.tenant_id',true) AND actor_location_id=current_setting('app.location_id',true));

CREATE OR REPLACE FUNCTION nodaltra_reject_economic_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'NODALTRA economic events are append-only' USING ERRCODE='55000';
END $$;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['nodaltra_shipment_events','nodaltra_payment_events','nodaltra_b2b_order_events'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I',t || '_immutable',t);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION nodaltra_reject_economic_event_mutation()',
      t || '_immutable',t
    );
  END LOOP;
END $$;

-- Fine-grained economic permissions are added to existing system roles and inherited by future invitations.
INSERT INTO nodaltra_role_permissions(tenant_id,role_id,permission_code)
SELECT r.tenant_id,r.role_id,p.permission_code
FROM nodaltra_roles r
CROSS JOIN (VALUES
  ('procurement.read'),('procurement.manage'),
  ('logistics.read'),('logistics.manage'),
  ('finance.read'),('finance.manage'),
  ('b2b.read'),('b2b.manage')
) AS p(permission_code)
WHERE r.code IN ('owner','manager')
ON CONFLICT DO NOTHING;

INSERT INTO nodaltra_role_permissions(tenant_id,role_id,permission_code)
SELECT r.tenant_id,r.role_id,p.permission_code
FROM nodaltra_roles r
CROSS JOIN (VALUES
  ('procurement.read'),('logistics.read'),('finance.read'),('b2b.read')
) AS p(permission_code)
WHERE r.code IN ('operator','viewer')
ON CONFLICT DO NOTHING;
