-- Close public-schema RLS gaps and restrict privileged routines to the trusted API role.
-- The API role is provisioned separately and must remain NOSUPERUSER/NOBYPASSRLS.

ALTER TABLE public.nodaltra_platform_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_platform_state FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_platform_state_api_read ON public.nodaltra_platform_state;
CREATE POLICY nodaltra_platform_state_api_read
  ON public.nodaltra_platform_state
  FOR SELECT
  USING (current_user = 'nodaltra_app');

DROP POLICY IF EXISTS nodaltra_platform_state_one_time_bootstrap ON public.nodaltra_platform_state;
CREATE POLICY nodaltra_platform_state_one_time_bootstrap
  ON public.nodaltra_platform_state
  FOR UPDATE
  USING (current_user = 'nodaltra_app' AND bootstrapped_at IS NULL)
  WITH CHECK (current_user = 'nodaltra_app' AND bootstrapped_at IS NOT NULL);

ALTER TABLE public.nodaltra_schema_migrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_schema_migrations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_schema_migrations_api_read ON public.nodaltra_schema_migrations;
CREATE POLICY nodaltra_schema_migrations_api_read
  ON public.nodaltra_schema_migrations
  FOR SELECT
  USING (current_user = 'nodaltra_app');

REVOKE ALL ON TABLE public.nodaltra_platform_state
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.nodaltra_schema_migrations
  FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.nodaltra_list_dispatch_scopes(integer)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.nodaltra_list_members(text,text,uuid,boolean,integer)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.nodaltra_suspend_member(text,text,uuid,uuid)
  FROM PUBLIC, anon, authenticated, service_role;

ALTER FUNCTION public.nodaltra_guard_b2b_order_transition()
  SET search_path = pg_catalog, public;
ALTER FUNCTION public.nodaltra_reject_business_model_revision_mutation()
  SET search_path = pg_catalog, public;
ALTER FUNCTION public.nodaltra_reject_economic_event_mutation()
  SET search_path = pg_catalog, public;
ALTER FUNCTION public.nodaltra_reject_event_mutation()
  SET search_path = pg_catalog, public;
ALTER FUNCTION public.nodaltra_reject_inventory_movement_mutation()
  SET search_path = pg_catalog, public;
ALTER FUNCTION public.nodaltra_reject_kitchen_transition_mutation()
  SET search_path = pg_catalog, public;
