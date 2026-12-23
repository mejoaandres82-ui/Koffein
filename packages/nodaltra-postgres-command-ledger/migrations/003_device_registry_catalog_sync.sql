CREATE TABLE IF NOT EXISTS nodaltra_catalog_sync_state (
 tenant_id text NOT NULL, location_id text NOT NULL, catalog_version text NOT NULL,
 item_count integer NOT NULL CHECK(item_count>=0), applied_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id)
);
ALTER TABLE nodaltra_catalog_sync_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_catalog_sync_state FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_scope ON nodaltra_catalog_sync_state;
CREATE POLICY nodaltra_scope ON nodaltra_catalog_sync_state
 USING (tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK (tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));
