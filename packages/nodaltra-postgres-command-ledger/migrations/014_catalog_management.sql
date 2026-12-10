-- Catalog ownership: legacy integrations remain external until an owner explicitly switches a location.
CREATE TABLE IF NOT EXISTS nodaltra_catalog_control (
 tenant_id text NOT NULL,
 location_id text NOT NULL,
 source_mode text NOT NULL DEFAULT 'external' CHECK (source_mode IN ('external','manual')),
 revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (tenant_id, location_id)
);
ALTER TABLE nodaltra_catalog_control ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_catalog_control FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_scope ON nodaltra_catalog_control;
CREATE POLICY nodaltra_scope ON nodaltra_catalog_control
 USING (tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK (tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));

-- Existing locations keep their integration-owned catalog; new bootstrap locations are manual.
INSERT INTO nodaltra_catalog_control(tenant_id,location_id,source_mode)
SELECT tenant_id,location_id,'external' FROM nodaltra_catalog_items
GROUP BY tenant_id,location_id
ON CONFLICT (tenant_id,location_id) DO NOTHING;

-- Catalog editing is deliberately separate from general order operations.
INSERT INTO nodaltra_role_permissions(tenant_id,role_id,permission_code)
SELECT r.tenant_id,r.role_id,'catalog.manage'
FROM nodaltra_roles r
WHERE r.code IN ('owner','manager')
ON CONFLICT (tenant_id,role_id,permission_code) DO NOTHING;
