CREATE TABLE IF NOT EXISTS nodaltra_kitchen_tickets (
 tenant_id text NOT NULL, location_id text NOT NULL, ticket_id uuid NOT NULL,
 source_order_id text NOT NULL, status text NOT NULL DEFAULT 'queued'
   CHECK(status IN ('queued','preparing','ready','served','cancelled')),
 accepted_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,ticket_id),
 UNIQUE(tenant_id,location_id,source_order_id),
 FOREIGN KEY(tenant_id,location_id,source_order_id)
   REFERENCES nodaltra_orders(tenant_id,location_id,order_id)
);
CREATE TABLE IF NOT EXISTS nodaltra_kitchen_ticket_lines (
 tenant_id text NOT NULL, location_id text NOT NULL, ticket_id uuid NOT NULL,
 line_number integer NOT NULL CHECK(line_number>0), item_id text NOT NULL,
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 99),
 item_name_snapshot text NOT NULL,
 PRIMARY KEY(tenant_id,location_id,ticket_id,line_number),
 FOREIGN KEY(tenant_id,location_id,ticket_id)
   REFERENCES nodaltra_kitchen_tickets(tenant_id,location_id,ticket_id)
);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['nodaltra_kitchen_tickets','nodaltra_kitchen_ticket_lines'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('DROP POLICY IF EXISTS nodaltra_scope ON %I',t);
  EXECUTE format('CREATE POLICY nodaltra_scope ON %I USING (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true)) WITH CHECK (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true))',t);
 END LOOP;
END $$;
CREATE INDEX IF NOT EXISTS nodaltra_kitchen_queue
 ON nodaltra_kitchen_tickets(tenant_id,location_id,status,accepted_at);
