ALTER TABLE nodaltra_outbox
 ADD COLUMN IF NOT EXISTS locked_until timestamptz,
 ADD COLUMN IF NOT EXISTS locked_by text,
 ADD COLUMN IF NOT EXISTS published_at timestamptz;

CREATE INDEX IF NOT EXISTS nodaltra_outbox_claimable
 ON nodaltra_outbox(available_at,created_at)
 WHERE published_at IS NULL;
