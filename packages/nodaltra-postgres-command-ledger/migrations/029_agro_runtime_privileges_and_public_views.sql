-- Agro runtime hardening: deny direct client access to tenant-owned records,
-- grant the application role least-privilege DML, and expose sanitized public projections.
-- nodaltra_app remains NOLOGIN; the deployment must provide a separate login role
-- that is a member of nodaltra_app and does not own protected tables.

DO $$
DECLARE
  table_name text;
  append_only boolean;
  is_reference boolean;
BEGIN
  FOR table_name IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname='public'
      AND (
        tablename LIKE 'nodaltra_agro_%'
        OR tablename LIKE 'nodaltra_b2b_%'
        OR tablename LIKE 'nodaltra_logistics_%'
      )
  LOOP
    EXECUTE format(
      'REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC, anon, authenticated',
      table_name
    );

    is_reference := table_name LIKE 'nodaltra_agro_ref_%';
    append_only := table_name = ANY(ARRAY[
      'nodaltra_agro_loss_events',
      'nodaltra_agro_traceability_events',
      'nodaltra_b2b_order_events'
    ]);

    IF is_reference THEN
      EXECUTE format('GRANT SELECT ON TABLE public.%I TO nodaltra_app', table_name);
    ELSIF append_only THEN
      EXECUTE format('GRANT SELECT, INSERT ON TABLE public.%I TO nodaltra_app', table_name);
    ELSE
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON TABLE public.%I TO nodaltra_app', table_name);
    END IF;
  END LOOP;
END $$;

GRANT USAGE ON SCHEMA public TO nodaltra_app;
GRANT USAGE ON SCHEMA public TO nodaltra_agro_ingest;

-- Official reference data is public source material; ingestion logs are not.
GRANT SELECT ON TABLE
  public.nodaltra_agro_ref_sources,
  public.nodaltra_agro_ref_indicators,
  public.nodaltra_agro_ref_market_quotes,
  public.nodaltra_agro_ref_livestock_production
TO anon, authenticated;

GRANT SELECT ON TABLE
  public.nodaltra_agro_ref_sources,
  public.nodaltra_agro_ref_indicators,
  public.nodaltra_agro_ref_market_quotes,
  public.nodaltra_agro_ref_livestock_production,
  public.nodaltra_agro_ref_ingestion_runs
TO nodaltra_agro_ingest;

GRANT INSERT, UPDATE, SELECT ON TABLE
  public.nodaltra_agro_ref_ingestion_runs,
  public.nodaltra_agro_ref_livestock_production
TO nodaltra_agro_ingest;

-- The public market projections intentionally omit tenant/location IDs,
-- private lot IDs, internal offer/demand IDs, authors and free-text notes.
CREATE OR REPLACE VIEW public.nodaltra_agro_public_supply
WITH (security_barrier = true)
AS
SELECT
  md5('nodaltra-agro-public-supply-v1:' || supply_offer_id::text) AS public_ref,
  product_category,
  product_code,
  product_name,
  quantity_available,
  minimum_quantity,
  quantity_unit,
  price_minor,
  currency,
  state_code,
  municipality_name,
  region_label,
  quality_status,
  delivery_from,
  delivery_until
FROM public.nodaltra_agro_supply_offers
WHERE status='published'
  AND quantity_available > 0;

CREATE OR REPLACE VIEW public.nodaltra_agro_public_demand
WITH (security_barrier = true)
AS
SELECT
  md5('nodaltra-agro-public-demand-v1:' || demand_id::text) AS public_ref,
  product_category,
  product_code,
  product_name,
  GREATEST(quantity_requested - quantity_committed - quantity_fulfilled, 0) AS quantity_open,
  quantity_unit,
  target_price_minor,
  currency,
  destination_state_code,
  destination_municipality_code,
  destination_municipality_name,
  delivery_from,
  delivery_until
FROM public.nodaltra_agro_demand_requests
WHERE visibility='public'
  AND status IN ('open','partially_fulfilled')
  AND quantity_requested > quantity_committed + quantity_fulfilled;

CREATE OR REPLACE VIEW public.nodaltra_b2b_public_listings
WITH (security_barrier = true)
AS
SELECT
  md5('nodaltra-b2b-public-listing-v1:' || listing_id::text) AS public_ref,
  title,
  category,
  unit,
  price_minor,
  currency,
  minimum_quantity,
  available_quantity,
  region,
  information_status
FROM public.nodaltra_b2b_listings
WHERE published=true
  AND status='active'
  AND (available_quantity IS NULL OR available_quantity > 0);

REVOKE ALL ON TABLE
  public.nodaltra_agro_public_supply,
  public.nodaltra_agro_public_demand,
  public.nodaltra_b2b_public_listings
FROM PUBLIC;

GRANT SELECT ON TABLE
  public.nodaltra_agro_public_supply,
  public.nodaltra_agro_public_demand,
  public.nodaltra_b2b_public_listings
TO anon, authenticated;

-- The trigger raises only a fixed error; pin its search_path to a trusted schema.
ALTER FUNCTION public.nodaltra_agro_reject_event_mutation()
  SET search_path = pg_catalog;

-- App role may consume generated IDs but never owns or truncates these tables.
DO $$
DECLARE
  sequence_name text;
BEGIN
  FOR sequence_name IN
    SELECT sequencename
    FROM pg_sequences
    WHERE schemaname='public'
      AND (
        sequencename LIKE 'nodaltra_agro_%'
        OR sequencename LIKE 'nodaltra_b2b_%'
        OR sequencename LIKE 'nodaltra_logistics_%'
      )
  LOOP
    EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE public.%I TO nodaltra_app', sequence_name);
  END LOOP;
END $$;
