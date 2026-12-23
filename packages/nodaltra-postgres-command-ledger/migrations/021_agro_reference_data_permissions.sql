-- Preserve the public read model for official agricultural reference data,
-- while restricting writes to the dedicated, non-login ingestion role.
DO $hardening$
DECLARE
  table_name text;
  reference_tables text[] := ARRAY[
    'nodaltra_agro_ref_sources',
    'nodaltra_agro_ref_indicators',
    'nodaltra_agro_ref_market_quotes',
    'nodaltra_agro_ref_livestock_production',
    'nodaltra_agro_ref_ingestion_runs'
  ];
  grantee text;
BEGIN
  -- This reference-data subsystem is optional for deployments that have not
  -- provisioned it. A partially provisioned subsystem is a migration error.
  IF to_regclass('public.nodaltra_agro_ref_sources') IS NULL
     AND to_regclass('public.nodaltra_agro_ref_indicators') IS NULL
     AND to_regclass('public.nodaltra_agro_ref_market_quotes') IS NULL
     AND to_regclass('public.nodaltra_agro_ref_livestock_production') IS NULL
     AND to_regclass('public.nodaltra_agro_ref_ingestion_runs') IS NULL THEN
    RETURN;
  END IF;

  FOREACH table_name IN ARRAY reference_tables LOOP
    IF to_regclass(format('public.%I', table_name)) IS NULL THEN
      RAISE EXCEPTION 'Incomplete NODALTRA agro reference schema: missing public.%', table_name
        USING ERRCODE = '42P01';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = table_name
        AND cmd = 'SELECT'
        AND qual = 'true'
        AND 'public'::name = ANY(roles)
    ) THEN
      RAISE EXCEPTION 'Expected public read policy missing on public.%', table_name
        USING ERRCODE = '55000';
    END IF;
  END LOOP;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nodaltra_agro_ingest') THEN
    EXECUTE 'CREATE ROLE nodaltra_agro_ingest NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT';
  ELSIF EXISTS (
    SELECT 1 FROM pg_roles
    WHERE rolname = 'nodaltra_agro_ingest'
      AND (rolsuper OR rolbypassrls OR rolcanlogin)
  ) THEN
    RAISE EXCEPTION 'Existing nodaltra_agro_ingest role must be NOLOGIN, NOSUPERUSER and NOBYPASSRLS'
      USING ERRCODE = '55000';
  END IF;
  GRANT USAGE ON SCHEMA public TO nodaltra_agro_ingest;

  FOREACH table_name IN ARRAY reference_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', table_name);

    FOREACH grantee IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'nodaltra_app'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = grantee) THEN
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', table_name, grantee);
        EXECUTE format('GRANT SELECT ON TABLE public.%I TO %I', table_name, grantee);
      END IF;
    END LOOP;

    EXECUTE format('GRANT SELECT ON TABLE public.%I TO nodaltra_agro_ingest', table_name);
  END LOOP;

  -- Only the two append/ingestion workflow tables accept writes from the
  -- dedicated ingestion role. Public clients and the API runtime are read-only.
  GRANT INSERT, UPDATE ON TABLE
    public.nodaltra_agro_ref_ingestion_runs,
    public.nodaltra_agro_ref_livestock_production
  TO nodaltra_agro_ingest;
END
$hardening$;
