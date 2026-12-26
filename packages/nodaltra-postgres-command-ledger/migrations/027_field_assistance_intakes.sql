-- NODALTRA Acompaña: producer-submitted requests and guided workflow outcomes.
-- Runtime writes are append-only; users can only see their own submissions in their active scope.

CREATE TABLE IF NOT EXISTS public.nodaltra_field_intakes (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  intake_id uuid NOT NULL,
  created_by uuid NOT NULL,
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

CREATE INDEX IF NOT EXISTS nodaltra_field_intakes_scope_recent
  ON public.nodaltra_field_intakes(tenant_id, location_id, created_at DESC);

CREATE INDEX IF NOT EXISTS nodaltra_field_intakes_creator_recent
  ON public.nodaltra_field_intakes(tenant_id, location_id, created_by, created_at DESC);

ALTER TABLE public.nodaltra_field_intakes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_field_intakes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_field_intakes_owner_scope ON public.nodaltra_field_intakes;
CREATE POLICY nodaltra_field_intakes_owner_scope
  ON public.nodaltra_field_intakes
  FOR ALL
  USING (
    tenant_id = current_setting('app.tenant_id', true)
    AND location_id = current_setting('app.location_id', true)
    AND created_by::text = current_setting('app.user_id', true)
  )
  WITH CHECK (
    tenant_id = current_setting('app.tenant_id', true)
    AND location_id = current_setting('app.location_id', true)
    AND created_by::text = current_setting('app.user_id', true)
  );

REVOKE ALL ON TABLE public.nodaltra_field_intakes
  FROM PUBLIC, anon, authenticated, service_role;

GRANT USAGE ON SCHEMA public TO nodaltra_app;
GRANT SELECT, INSERT ON TABLE public.nodaltra_field_intakes TO nodaltra_app;

COMMENT ON TABLE public.nodaltra_field_intakes IS
  'Append-only producer intake submitted through NODALTRA Acompaña; RLS binds tenant, location and creator.';
COMMENT ON COLUMN public.nodaltra_field_intakes.payload IS
  'Validated, bounded JSON object. No credentials, payment data, government IDs or unrestricted attachments.';
