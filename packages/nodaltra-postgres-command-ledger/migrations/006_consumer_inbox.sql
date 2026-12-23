CREATE TABLE IF NOT EXISTS nodaltra_consumer_inbox (
 tenant_id text NOT NULL,
 location_id text NOT NULL,
 consumer_name text NOT NULL CHECK(consumer_name ~ '^[a-z][a-z0-9._-]{1,79}$'),
 event_id uuid NOT NULL,
 event_hash char(64) NOT NULL CHECK(event_hash ~ '^[a-f0-9]{64}$'),
 received_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,consumer_name,event_id)
);

CREATE INDEX IF NOT EXISTS nodaltra_consumer_inbox_cleanup
 ON nodaltra_consumer_inbox(received_at);

ALTER TABLE nodaltra_consumer_inbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_consumer_inbox FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_scope ON nodaltra_consumer_inbox;
CREATE POLICY nodaltra_scope ON nodaltra_consumer_inbox
 USING (tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK (tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));
