-- Operational catalog metadata, order fulfillment context and scoped public QR ordering.
ALTER TABLE nodaltra_catalog_items
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'Otros'
    CHECK (length(trim(category)) BETWEEN 1 AND 80),
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT ''
    CHECK (length(description) <= 1200),
  ADD COLUMN IF NOT EXISTS station text NOT NULL DEFAULT 'bar'
    CHECK (station IN ('bar','kitchen','none'));

ALTER TABLE nodaltra_catalog_items
  DROP CONSTRAINT IF EXISTS nodaltra_catalog_items_status_check;
ALTER TABLE nodaltra_catalog_items
  ADD CONSTRAINT nodaltra_catalog_items_status_check
  CHECK (status IN ('draft','active','inactive'));

ALTER TABLE nodaltra_orders
  ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'pos'
    CHECK (channel IN ('pos','menu_qr','waiter')),
  ADD COLUMN IF NOT EXISTS order_type text NOT NULL DEFAULT 'dine_in'
    CHECK (order_type IN ('dine_in','pickup','delivery')),
  ADD COLUMN IF NOT EXISTS table_reference text
    CHECK (table_reference IS NULL OR length(table_reference) <= 80),
  ADD COLUMN IF NOT EXISTS customer_note text
    CHECK (customer_note IS NULL OR length(customer_note) <= 500);

ALTER TABLE nodaltra_order_lines
  ADD COLUMN IF NOT EXISTS station text NOT NULL DEFAULT 'bar'
    CHECK (station IN ('bar','kitchen','none'));
ALTER TABLE nodaltra_kitchen_ticket_lines
  ADD COLUMN IF NOT EXISTS station text NOT NULL DEFAULT 'bar'
    CHECK (station IN ('bar','kitchen','none'));

CREATE TABLE IF NOT EXISTS nodaltra_public_menu_access (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  public_slug text NOT NULL CHECK (public_slug ~ '^[a-z0-9][a-z0-9-]{2,47}$'),
  access_token_hash char(64) NOT NULL CHECK (access_token_hash ~ '^[a-f0-9]{64}$'),
  device_id text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id),
  UNIQUE (public_slug),
  FOREIGN KEY (tenant_id,device_id)
    REFERENCES nodaltra_devices(tenant_id,device_id)
);

ALTER TABLE nodaltra_public_menu_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_public_menu_access FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_scope ON nodaltra_public_menu_access;
CREATE POLICY nodaltra_scope ON nodaltra_public_menu_access
  USING (tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
  WITH CHECK (tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));
-- Public reads disclose only enabled menu locators plus a one-way token hash.
DROP POLICY IF EXISTS nodaltra_public_menu_lookup ON nodaltra_public_menu_access;
CREATE POLICY nodaltra_public_menu_lookup ON nodaltra_public_menu_access
  FOR SELECT USING (enabled=true);

CREATE INDEX IF NOT EXISTS nodaltra_public_menu_slug
  ON nodaltra_public_menu_access(public_slug) WHERE enabled=true;
CREATE INDEX IF NOT EXISTS nodaltra_orders_channel_recent
  ON nodaltra_orders(tenant_id,location_id,channel,created_at DESC);
