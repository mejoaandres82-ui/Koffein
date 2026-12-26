-- NODALTRA Agro: public API grants must be an allowlist, not the database default.
-- This preserves the three explicitly sanitized public views and official reference data.
-- Private tenant, commercial, identity, inventory and prediction tables remain Worker-only.

-- Prevent future migrations run as postgres from silently granting broad API privileges.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;

-- Remove direct table/sequence access for browser-facing roles across the exposed schema.
-- Column-level SELECT grants on the three public-view backing tables are intentionally
-- retained so their security_invoker projections continue to work.
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public
  FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public
  FROM PUBLIC, anon, authenticated;

-- Explicit public allowlist: published reference datasets only.
GRANT SELECT ON TABLE
  public.nodaltra_agro_ref_sources,
  public.nodaltra_agro_ref_indicators,
  public.nodaltra_agro_ref_market_quotes,
  public.nodaltra_agro_ref_livestock_production
TO anon, authenticated;

-- Explicit public allowlist: sanitized read-only projections only.
GRANT SELECT ON TABLE
  public.nodaltra_agro_public_supply,
  public.nodaltra_agro_public_demand,
  public.nodaltra_b2b_public_listings
TO anon, authenticated;


-- security_invoker views require narrowly scoped column privileges on their base tables.
-- These do not grant whole-table SELECT and are limited to the projection's source columns.
GRANT SELECT (
  supply_offer_id, status, quantity_available,
  product_category, product_code, product_name, minimum_quantity,
  quantity_unit, price_minor, currency, state_code, municipality_name,
  region_label, quality_status, delivery_from, delivery_until
) ON TABLE public.nodaltra_agro_supply_offers TO anon, authenticated;

GRANT SELECT (
  demand_id, visibility, status,
  product_category, product_code, product_name,
  quantity_requested, quantity_committed, quantity_fulfilled,
  quantity_unit, target_price_minor, currency,
  destination_state_code, destination_municipality_code, destination_municipality_name,
  delivery_from, delivery_until
) ON TABLE public.nodaltra_agro_demand_requests TO anon, authenticated;

GRANT SELECT (
  listing_id, published, status, title, category, unit,
  price_minor, currency, minimum_quantity, available_quantity,
  region, information_status
) ON TABLE public.nodaltra_b2b_listings TO anon, authenticated;

-- Ingestion run metadata is operational data, not a public reference dataset.
DROP POLICY IF EXISTS nodaltra_agro_ingestion_read
  ON public.nodaltra_agro_ref_ingestion_runs;
CREATE POLICY nodaltra_agro_ingestion_read
  ON public.nodaltra_agro_ref_ingestion_runs
  FOR SELECT TO nodaltra_agro_ingest
  USING (true);

DROP POLICY IF EXISTS nodaltra_agro_ingestion_insert
  ON public.nodaltra_agro_ref_ingestion_runs;
CREATE POLICY nodaltra_agro_ingestion_insert
  ON public.nodaltra_agro_ref_ingestion_runs
  FOR INSERT TO nodaltra_agro_ingest
  WITH CHECK (true);

DROP POLICY IF EXISTS nodaltra_agro_ingestion_update
  ON public.nodaltra_agro_ref_ingestion_runs;
CREATE POLICY nodaltra_agro_ingestion_update
  ON public.nodaltra_agro_ref_ingestion_runs
  FOR UPDATE TO nodaltra_agro_ingest
  USING (true)
  WITH CHECK (true);

-- Restrict reference-data writes to the dedicated ingestion role.
DROP POLICY IF EXISTS nodaltra_agro_livestock_ingest_insert
  ON public.nodaltra_agro_ref_livestock_production;
CREATE POLICY nodaltra_agro_livestock_ingest_insert
  ON public.nodaltra_agro_ref_livestock_production
  FOR INSERT TO nodaltra_agro_ingest
  WITH CHECK (true);

DROP POLICY IF EXISTS nodaltra_agro_livestock_ingest_update
  ON public.nodaltra_agro_ref_livestock_production;
CREATE POLICY nodaltra_agro_livestock_ingest_update
  ON public.nodaltra_agro_ref_livestock_production
  FOR UPDATE TO nodaltra_agro_ingest
  USING (true)
  WITH CHECK (true);
