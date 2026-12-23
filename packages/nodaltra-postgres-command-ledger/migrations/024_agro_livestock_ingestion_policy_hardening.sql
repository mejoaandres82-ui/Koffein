-- NODALTRA Agro: least-privilege grants and command-specific ingestion policies.
-- The application runtime can read reference data; only the dedicated ingest role can write it.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nodaltra_agro_ingest') THEN
    CREATE ROLE nodaltra_agro_ingest
      NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END $$;

-- The runtime application role is provisioned by deployment bootstrap. On a clean CI
-- database it may not exist yet; runMigrations grants its read-only ACL afterwards.
DO $role$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nodaltra_app') THEN
    GRANT USAGE ON SCHEMA public TO nodaltra_app;
    GRANT SELECT ON TABLE
      public.nodaltra_agro_ref_sources,
      public.nodaltra_agro_ref_indicators,
      public.nodaltra_agro_ref_market_quotes,
      public.nodaltra_agro_ref_livestock_production,
      public.nodaltra_agro_ref_ingestion_runs
    TO nodaltra_app;
  END IF;
END $role$;

-- Reference data is public-read, never public-write. The privileged loader is
-- separate from the web runtime and cannot delete source observations.
REVOKE ALL ON TABLE
  public.nodaltra_agro_ref_sources,
  public.nodaltra_agro_ref_indicators,
  public.nodaltra_agro_ref_market_quotes,
  public.nodaltra_agro_ref_livestock_production,
  public.nodaltra_agro_ref_ingestion_runs
FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE
  public.nodaltra_agro_ref_sources,
  public.nodaltra_agro_ref_indicators,
  public.nodaltra_agro_ref_market_quotes,
  public.nodaltra_agro_ref_livestock_production,
  public.nodaltra_agro_ref_ingestion_runs
TO anon, authenticated;

GRANT USAGE ON SCHEMA public TO nodaltra_agro_ingest;
GRANT SELECT ON TABLE public.nodaltra_agro_ref_sources TO nodaltra_agro_ingest;
GRANT SELECT,INSERT,UPDATE ON TABLE
  public.nodaltra_agro_ref_livestock_production,
  public.nodaltra_agro_ref_ingestion_runs
TO nodaltra_agro_ingest;

DROP POLICY IF EXISTS nodaltra_agro_ingestion_write ON nodaltra_agro_ref_ingestion_runs;
DROP POLICY IF EXISTS nodaltra_agro_ingestion_insert ON nodaltra_agro_ref_ingestion_runs;
DROP POLICY IF EXISTS nodaltra_agro_ingestion_update ON nodaltra_agro_ref_ingestion_runs;
CREATE POLICY nodaltra_agro_ingestion_insert ON nodaltra_agro_ref_ingestion_runs
  FOR INSERT WITH CHECK (current_user='nodaltra_agro_ingest');
CREATE POLICY nodaltra_agro_ingestion_update ON nodaltra_agro_ref_ingestion_runs
  FOR UPDATE USING (current_user='nodaltra_agro_ingest')
  WITH CHECK (current_user='nodaltra_agro_ingest');

DROP POLICY IF EXISTS nodaltra_agro_livestock_ingest_write ON nodaltra_agro_ref_livestock_production;
DROP POLICY IF EXISTS nodaltra_agro_livestock_ingest_insert ON nodaltra_agro_ref_livestock_production;
DROP POLICY IF EXISTS nodaltra_agro_livestock_ingest_update ON nodaltra_agro_ref_livestock_production;
CREATE POLICY nodaltra_agro_livestock_ingest_insert ON nodaltra_agro_ref_livestock_production
  FOR INSERT WITH CHECK (current_user='nodaltra_agro_ingest');
CREATE POLICY nodaltra_agro_livestock_ingest_update ON nodaltra_agro_ref_livestock_production
  FOR UPDATE USING (current_user='nodaltra_agro_ingest')
  WITH CHECK (current_user='nodaltra_agro_ingest');


-- Enforce RLS even for table owners; only the migration/bootstrap owner may bypass it.
ALTER TABLE public.nodaltra_agro_ref_sources FORCE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_ref_indicators FORCE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_ref_market_quotes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_ref_livestock_production FORCE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_ref_ingestion_runs FORCE ROW LEVEL SECURITY;
