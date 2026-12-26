CREATE TABLE IF NOT EXISTS public.nodaltra_agro_forecast_runs (
 tenant_id text NOT NULL,location_id text NOT NULL,forecast_id uuid NOT NULL,
 source_code text NOT NULL REFERENCES public.nodaltra_agro_ref_sources(source_code) ON DELETE RESTRICT,
 state_code text NOT NULL CHECK(state_code ~ '^MX-[A-Z]{3}$'),market_code text NOT NULL,product_code text NOT NULL,
 product_origin text NOT NULL,quality_grade text NOT NULL,horizon smallint NOT NULL CHECK(horizon BETWEEN 1 AND 12),
 series_start date,series_end date,observation_months integer NOT NULL CHECK(observation_months>=0),
 engine_version text NOT NULL,model_code text,
 forecast_status text NOT NULL CHECK(forecast_status IN ('insufficient_data','data_gap','experimental')),
 request_sha256 char(64) NOT NULL CHECK(request_sha256 ~ '^[0-9a-f]{64}$'),
 series_snapshot jsonb NOT NULL CHECK(jsonb_typeof(series_snapshot)='array'),
 evaluation jsonb NOT NULL CHECK(jsonb_typeof(evaluation)='object'),created_by uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,forecast_id),
 FOREIGN KEY(tenant_id,location_id) REFERENCES public.nodaltra_locations(tenant_id,location_id),
 CHECK((series_start IS NULL AND series_end IS NULL) OR (series_start IS NOT NULL AND series_end>=series_start))
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_forecast_runs_timeline ON public.nodaltra_agro_forecast_runs(tenant_id,location_id,created_at DESC);
ALTER TABLE public.nodaltra_agro_forecast_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_forecast_runs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_agro_forecast_runs_scope ON public.nodaltra_agro_forecast_runs;
CREATE POLICY nodaltra_agro_forecast_runs_scope ON public.nodaltra_agro_forecast_runs
 USING(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));
REVOKE ALL ON public.nodaltra_agro_forecast_runs FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON public.nodaltra_agro_forecast_runs TO nodaltra_app;
CREATE OR REPLACE FUNCTION nodaltra_private.reject_agro_forecast_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $reject$
BEGIN RAISE EXCEPTION 'Agro forecast history is append-only' USING ERRCODE='55000'; END;
$reject$;
REVOKE ALL ON FUNCTION nodaltra_private.reject_agro_forecast_mutation() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS nodaltra_agro_forecast_runs_append_only ON public.nodaltra_agro_forecast_runs;
CREATE TRIGGER nodaltra_agro_forecast_runs_append_only BEFORE UPDATE OR DELETE ON public.nodaltra_agro_forecast_runs
 FOR EACH ROW EXECUTE FUNCTION nodaltra_private.reject_agro_forecast_mutation();
