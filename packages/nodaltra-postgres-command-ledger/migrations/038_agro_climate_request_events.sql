CREATE TABLE IF NOT EXISTS public.nodaltra_agro_climate_request_events (
 tenant_id text NOT NULL,
 location_id text NOT NULL,
 event_id uuid NOT NULL,
 request_id uuid NOT NULL,
 production_unit_id uuid NOT NULL,
 provider_code text NOT NULL CHECK(provider_code='NASA_POWER'),
 event_type text NOT NULL CHECK(event_type IN ('consent_granted','succeeded','provider_error','invalid_response')),
 consent_policy_version text NOT NULL,
 requested_parameters jsonb NOT NULL CHECK(jsonb_typeof(requested_parameters)='array'),
 provider_http_status smallint CHECK(provider_http_status BETWEEN 100 AND 599),
 response_sha256 char(64) CHECK(response_sha256 IS NULL OR response_sha256 ~ '^[0-9a-f]{64}$'),
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,event_id),
 FOREIGN KEY(tenant_id,location_id) REFERENCES public.nodaltra_locations(tenant_id,location_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_climate_request_timeline
 ON public.nodaltra_agro_climate_request_events(tenant_id,location_id,request_id,created_at);
ALTER TABLE public.nodaltra_agro_climate_request_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_climate_request_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_agro_climate_request_scope ON public.nodaltra_agro_climate_request_events;
CREATE POLICY nodaltra_agro_climate_request_scope ON public.nodaltra_agro_climate_request_events
 USING(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));
REVOKE ALL ON public.nodaltra_agro_climate_request_events FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON public.nodaltra_agro_climate_request_events TO nodaltra_app;
CREATE OR REPLACE FUNCTION nodaltra_private.reject_agro_climate_request_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $reject$
BEGIN RAISE EXCEPTION 'Agro climate request history is append-only' USING ERRCODE='55000'; END;
$reject$;
REVOKE ALL ON FUNCTION nodaltra_private.reject_agro_climate_request_mutation() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS nodaltra_agro_climate_request_events_append_only ON public.nodaltra_agro_climate_request_events;
CREATE TRIGGER nodaltra_agro_climate_request_events_append_only
 BEFORE UPDATE OR DELETE ON public.nodaltra_agro_climate_request_events
 FOR EACH ROW EXECUTE FUNCTION nodaltra_private.reject_agro_climate_request_mutation();
