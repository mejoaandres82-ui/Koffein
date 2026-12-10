CREATE TABLE IF NOT EXISTS nodaltra_tenants (
 tenant_id text PRIMARY KEY,
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 160),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS nodaltra_locations (
 tenant_id text NOT NULL REFERENCES nodaltra_tenants(tenant_id) ON DELETE RESTRICT,
 location_id text NOT NULL,
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 160),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id)
);

CREATE TABLE IF NOT EXISTS nodaltra_memberships (
 tenant_id text NOT NULL REFERENCES nodaltra_tenants(tenant_id) ON DELETE RESTRICT,
 membership_id uuid NOT NULL,
 user_id uuid NOT NULL,
 email text,
 display_name text NOT NULL,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','revoked')),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,membership_id),
 UNIQUE(tenant_id,user_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_memberships_user_active
 ON nodaltra_memberships(user_id,tenant_id) WHERE status='active';

CREATE TABLE IF NOT EXISTS nodaltra_roles (
 tenant_id text NOT NULL REFERENCES nodaltra_tenants(tenant_id) ON DELETE RESTRICT,
 role_id uuid NOT NULL,
 code text NOT NULL,
 name text NOT NULL,
 is_system boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,role_id),
 UNIQUE(tenant_id,code)
);

CREATE TABLE IF NOT EXISTS nodaltra_role_permissions (
 tenant_id text NOT NULL,
 role_id uuid NOT NULL,
 permission_code text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,role_id,permission_code),
 FOREIGN KEY(tenant_id,role_id) REFERENCES nodaltra_roles(tenant_id,role_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS nodaltra_membership_role_bindings (
 tenant_id text NOT NULL,
 binding_id uuid NOT NULL,
 membership_id uuid NOT NULL,
 role_id uuid NOT NULL,
 scope_type text NOT NULL CHECK(scope_type IN ('tenant','location')),
 scope_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,binding_id),
 UNIQUE(tenant_id,membership_id,role_id,scope_type,scope_id),
 FOREIGN KEY(tenant_id,membership_id) REFERENCES nodaltra_memberships(tenant_id,membership_id) ON DELETE CASCADE,
 FOREIGN KEY(tenant_id,role_id) REFERENCES nodaltra_roles(tenant_id,role_id) ON DELETE CASCADE,
 CHECK((scope_type='tenant' AND scope_id='*') OR (scope_type='location' AND scope_id<>'*'))
);
CREATE INDEX IF NOT EXISTS nodaltra_role_bindings_membership
 ON nodaltra_membership_role_bindings(tenant_id,membership_id,scope_type,scope_id);

CREATE TABLE IF NOT EXISTS nodaltra_platform_state (
 singleton_id smallint PRIMARY KEY CHECK(singleton_id=1),
 bootstrapped_at timestamptz,
 tenant_id text,
 created_by uuid
);
INSERT INTO nodaltra_platform_state(singleton_id,bootstrapped_at,tenant_id,created_by)
 VALUES(1,NULL,NULL,NULL) ON CONFLICT(singleton_id) DO NOTHING;

ALTER TABLE nodaltra_tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_tenants FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_scope ON nodaltra_tenants;
CREATE POLICY nodaltra_scope ON nodaltra_tenants
 USING(tenant_id=current_setting('app.tenant_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true));

ALTER TABLE nodaltra_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_locations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_scope ON nodaltra_locations;
CREATE POLICY nodaltra_scope ON nodaltra_locations
 USING(tenant_id=current_setting('app.tenant_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true));

ALTER TABLE nodaltra_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_memberships FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_scope ON nodaltra_memberships;
CREATE POLICY nodaltra_scope ON nodaltra_memberships
 USING(user_id::text=current_setting('app.user_id',true))
 WITH CHECK(user_id::text=current_setting('app.user_id',true));

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['nodaltra_roles','nodaltra_role_permissions','nodaltra_membership_role_bindings'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('DROP POLICY IF EXISTS nodaltra_scope ON %I',t);
  EXECUTE format('CREATE POLICY nodaltra_scope ON %I USING(tenant_id=current_setting(''app.tenant_id'',true)) WITH CHECK(tenant_id=current_setting(''app.tenant_id'',true))',t);
 END LOOP;
END $$;