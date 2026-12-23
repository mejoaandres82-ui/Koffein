-- NODALTRA Agro: least-privilege grants and command-specific ingestion policies.
-- The application runtime can read reference data; only the dedicated ingest role can write it.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nodaltra_agro_ingest') THEN
    CREATE ROLE nodaltra_agro_ingest
      NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO nodaltra_app;
GRANT SELECT ON TABLE
  public.nodaltra_agro_ref_sources,
  public.nodaltra_agro_ref_indicators,
  public.nodaltra_agro_ref_market_quotes,
  public.nodaltra_agro_ref_livestock_production,
  public.nodaltra_agro_ref_ingestion_runs
TO nodaltra_app;

GRANT USAGE ON SCHEMA public TO nodaltra_agro_ingest;
GRANT SELECT ON TABLE public.nodaltra_agro_ref_sources TO nodaltra_agro_ingest;
GRANT SELECT,INSERT,UPDATE ON TABLE
  public.nodaltra_agro_ref_livestock_production,
  public.nodaltra_agro_ref_ingestion_runs
TO nodaltra_agro_ingest;

DROP POLICY IF EXISTS nodaltra_agro_ingestion_write ON nodaltra_agro_ref_ingestion_runs;
CREATE POLICY nodaltra_agro_ingestion_insert ON nodaltra_agro_ref_ingestion_runs
  FOR INSERT WITH CHECK (current_user='nodaltra_agro_ingest');
CREATE POLICY nodaltra_agro_ingestion_update ON nodaltra_agro_ref_ingestion_runs
  FOR UPDATE USING (current_user='nodaltra_agro_ingest')
  WITH CHECK (current_user='nodaltra_agro_ingest');

DROP POLICY IF EXISTS nodaltra_agro_livestock_ingest_write ON nodaltra_agro_ref_livestock_production;
CREATE POLICY nodaltra_agro_livestock_ingest_insert ON nodaltra_agro_ref_livestock_production
  FOR INSERT WITH CHECK (current_user='nodaltra_agro_ingest');
CREATE POLICY nodaltra_agro_livestock_ingest_update ON nodaltra_agro_ref_livestock_production
  FOR UPDATE USING (current_user='nodaltra_agro_ingest')
  WITH CHECK (current_user='nodaltra_agro_ingest');
