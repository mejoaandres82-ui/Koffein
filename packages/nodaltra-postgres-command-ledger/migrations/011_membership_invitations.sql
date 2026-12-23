CREATE TABLE IF NOT EXISTS nodaltra_invitations (
  tenant_id text NOT NULL,
  invitation_id uuid NOT NULL,
  email text NOT NULL CHECK(length(trim(email)) BETWEEN 3 AND 254),
  token_hash char(64) NOT NULL CHECK(token_hash ~ '^[a-f0-9]{64}$'),
  role_id uuid NOT NULL,
  scope_type text NOT NULL CHECK(scope_type IN ('tenant','location')),
  scope_id text NOT NULL,
  invited_by uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  accepted_by uuid,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,invitation_id),
  UNIQUE(tenant_id,token_hash),
  FOREIGN KEY(tenant_id,role_id) REFERENCES nodaltra_roles(tenant_id,role_id) ON DELETE RESTRICT,
  CHECK((scope_type='tenant' AND scope_id='*') OR (scope_type='location' AND scope_id<>'*')),
  CHECK(expires_at>created_at),
  CHECK(NOT (accepted_at IS NOT NULL AND revoked_at IS NOT NULL)),
  CHECK((accepted_at IS NULL AND accepted_by IS NULL) OR (accepted_at IS NOT NULL AND accepted_by IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS nodaltra_invitations_pending
 ON nodaltra_invitations(tenant_id,lower(email),expires_at)
 WHERE accepted_at IS NULL AND revoked_at IS NULL;

ALTER TABLE nodaltra_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_invitations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_scope ON nodaltra_invitations;
CREATE POLICY nodaltra_scope ON nodaltra_invitations
 USING(tenant_id=current_setting('app.tenant_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true));
