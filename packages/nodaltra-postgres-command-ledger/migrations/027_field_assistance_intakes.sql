-- NODALTRA Acompaña: producer-submitted requests and guided workflow outcomes.
-- Producers see their own submissions; team managers may review requests within their authorized scope.

CREATE TABLE IF NOT EXISTS public.nodaltra_field_intakes (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  intake_id uuid NOT NULL,
  created_by uuid NOT NULL,
  created_by_email text NOT NULL CHECK (length(created_by_email) BETWEEN 3 AND 254),
  created_by_name text NOT NULL DEFAULT '' CHECK (length(created_by_name) <= 160),
  intake_type text NOT NULL CHECK (
    intake_type IN ('sale_request','production_record','transport_request','support_request')
  ),
  payload jsonb NOT NULL CHECK (
    jsonb_typeof(payload) = 'object'
    AND octet_length(payload::text) <= 12000
  ),
  status text NOT NULL DEFAULT 'received' CHECK (
    status IN ('received','reviewed','contacted','completed')
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, location_id, intake_id),
  FOREIGN KEY (tenant_id, location_id)
    REFERENCES public.nodaltra_locations(tenant_id, location_id)
    ON DELETE RESTRICT
);
 
 -- Give existing owner and manager roles the producer intake capability without
 -- expanding their current permissions. Add a dedicated least-privilege producer role.
 INSERT INTO public.nodaltra_roles (tenant_id, role_id, code, name, is_system)
 SELECT t.tenant_id, gen_random_uuid(), 'producer', 'Productor', true
 FROM public.nodaltra_tenants t
 ON CONFLICT (tenant_id, code) DO NOTHING;

 INSERT INTO public.nodaltra_role_permissions (tenant_id, role_id, permission_code)
 SELECT r.tenant_id, r.role_id, 'field.intake.submit'
 FROM public.nodaltra_roles r
 WHERE r.code = 'producer'
    OR r.code IN ('owner', 'manager')
 ON CONFLICT (tenant_id, role_id, permission_code) DO NOTHING;

 CREATE INDEX IF NOT EXISTS nodaltra_field_intakes_scope_recent
  ON public.nodaltra_field_intakes(tenant_id, location_id, created_at DESC);

CREATE INDEX IF NOT EXISTS nodaltra_field_intakes_creator_recent
  ON public.nodaltra_field_intakes(tenant_id, location_id, created_by, created_at DESC);

ALTER TABLE public.nodaltra_field_intakes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_field_intakes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_field_intakes_owner_scope ON public.nodaltra_field_intakes;
DROP POLICY IF EXISTS nodaltra_field_intakes_read ON public.nodaltra_field_intakes;
DROP POLICY IF EXISTS nodaltra_field_intakes_insert ON public.nodaltra_field_intakes;

-- Producers can read their own requests. Only users with team.manage can read
-- all requests in the authorized tenant/location, enabling the organization to respond.
CREATE POLICY nodaltra_field_intakes_read
  ON public.nodaltra_field_intakes
  FOR SELECT
  USING (
    tenant_id = current_setting('app.tenant_id', true)
    AND location_id = current_setting('app.location_id', true)
    AND (
      created_by::text = current_setting('app.user_id', true)
      OR EXISTS (
        SELECT 1
        FROM public.nodaltra_memberships m
        JOIN public.nodaltra_membership_role_bindings b
          ON b.tenant_id = m.tenant_id AND b.membership_id = m.membership_id
        JOIN public.nodaltra_role_permissions rp
          ON rp.tenant_id = b.tenant_id AND rp.role_id = b.role_id
        WHERE m.tenant_id = nodaltra_field_intakes.tenant_id
          AND m.user_id::text = current_setting('app.user_id', true)
          AND m.status = 'active'
          AND ((b.scope_type = 'tenant' AND b.scope_id = '*')
            OR (b.scope_type = 'location' AND b.scope_id = nodaltra_field_intakes.location_id))
          AND rp.permission_code = 'team.manage'
      )
    )
  );

-- A producer can only create a request as the authenticated user in the current scope.
CREATE POLICY nodaltra_field_intakes_insert
  ON public.nodaltra_field_intakes
  FOR INSERT
  WITH CHECK (
    tenant_id = current_setting('app.tenant_id', true)
    AND location_id = current_setting('app.location_id', true)
    AND created_by::text = current_setting('app.user_id', true)
    AND EXISTS (
      SELECT 1
      FROM public.nodaltra_memberships m
      JOIN public.nodaltra_membership_role_bindings b
        ON b.tenant_id = m.tenant_id AND b.membership_id = m.membership_id
      JOIN public.nodaltra_role_permissions rp
        ON rp.tenant_id = b.tenant_id AND rp.role_id = b.role_id
      WHERE m.tenant_id = nodaltra_field_intakes.tenant_id
        AND m.user_id::text = current_setting('app.user_id', true)
        AND m.status = 'active'
        AND ((b.scope_type = 'tenant' AND b.scope_id = '*')
          OR (b.scope_type = 'location' AND b.scope_id = nodaltra_field_intakes.location_id))
        AND rp.permission_code = 'field.intake.submit'
    )
  );

REVOKE ALL ON TABLE public.nodaltra_field_intakes
  FROM PUBLIC, anon, authenticated, service_role, nodaltra_app;

GRANT USAGE ON SCHEMA public TO nodaltra_app;
GRANT SELECT, INSERT ON TABLE public.nodaltra_field_intakes TO nodaltra_app;

COMMENT ON TABLE public.nodaltra_field_intakes IS
  'Producer intake submitted through NODALTRA Acompaña; RLS permits creator reads and scoped operations.manage staff reads.';
COMMENT ON COLUMN public.nodaltra_field_intakes.payload IS
  'Validated, bounded JSON object. No credentials, payment data, government IDs or unrestricted attachments.';
