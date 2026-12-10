ALTER TABLE nodaltra_outbox
 ADD COLUMN IF NOT EXISTS lease_token uuid,
 ADD COLUMN IF NOT EXISTS dead_lettered_at timestamptz;

CREATE INDEX IF NOT EXISTS nodaltra_outbox_dead_lettered
 ON nodaltra_outbox(tenant_id,location_id,dead_lettered_at)
 WHERE dead_lettered_at IS NOT NULL;
