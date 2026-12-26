-- Public projections must not grant access to internal primary keys.
-- Add independent random references so security_invoker views never need to expose row IDs.

ALTER TABLE public.nodaltra_agro_supply_offers
  ADD COLUMN IF NOT EXISTS public_ref uuid;
ALTER TABLE public.nodaltra_agro_supply_offers
  ALTER COLUMN public_ref SET DEFAULT gen_random_uuid();
UPDATE public.nodaltra_agro_supply_offers
  SET public_ref=gen_random_uuid()
  WHERE public_ref IS NULL;
ALTER TABLE public.nodaltra_agro_supply_offers
  ALTER COLUMN public_ref SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS nodaltra_agro_supply_offers_public_ref_uidx
  ON public.nodaltra_agro_supply_offers(public_ref);

ALTER TABLE public.nodaltra_agro_demand_requests
  ADD COLUMN IF NOT EXISTS public_ref uuid;
ALTER TABLE public.nodaltra_agro_demand_requests
  ALTER COLUMN public_ref SET DEFAULT gen_random_uuid();
UPDATE public.nodaltra_agro_demand_requests
  SET public_ref=gen_random_uuid()
  WHERE public_ref IS NULL;
ALTER TABLE public.nodaltra_agro_demand_requests
  ALTER COLUMN public_ref SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS nodaltra_agro_demand_requests_public_ref_uidx
  ON public.nodaltra_agro_demand_requests(public_ref);

ALTER TABLE public.nodaltra_b2b_listings
  ADD COLUMN IF NOT EXISTS public_ref uuid;
ALTER TABLE public.nodaltra_b2b_listings
  ALTER COLUMN public_ref SET DEFAULT gen_random_uuid();
UPDATE public.nodaltra_b2b_listings
  SET public_ref=gen_random_uuid()
  WHERE public_ref IS NULL;
ALTER TABLE public.nodaltra_b2b_listings
  ALTER COLUMN public_ref SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS nodaltra_b2b_listings_public_ref_uidx
  ON public.nodaltra_b2b_listings(public_ref);

CREATE OR REPLACE VIEW public.nodaltra_agro_public_supply
WITH (security_barrier=true, security_invoker=true)
AS
SELECT
  public_ref::text AS public_ref,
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
WHERE status='published' AND quantity_available > 0;

CREATE OR REPLACE VIEW public.nodaltra_agro_public_demand
WITH (security_barrier=true, security_invoker=true)
AS
SELECT
  public_ref::text AS public_ref,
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
WITH (security_barrier=true, security_invoker=true)
AS
SELECT
  public_ref::text AS public_ref,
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

-- Remove the old internal ID privileges used only to calculate MD5 references.
REVOKE SELECT (supply_offer_id)
  ON TABLE public.nodaltra_agro_supply_offers FROM anon, authenticated;
REVOKE SELECT (demand_id)
  ON TABLE public.nodaltra_agro_demand_requests FROM anon, authenticated;
REVOKE SELECT (listing_id)
  ON TABLE public.nodaltra_b2b_listings FROM anon, authenticated;

-- Grant only the public reference and columns required by the projections.
GRANT SELECT (
  public_ref, status, quantity_available,
  product_category, product_code, product_name, minimum_quantity,
  quantity_unit, price_minor, currency, state_code, municipality_name,
  region_label, quality_status, delivery_from, delivery_until
) ON TABLE public.nodaltra_agro_supply_offers TO anon, authenticated;

GRANT SELECT (
  public_ref, visibility, status,
  product_category, product_code, product_name,
  quantity_requested, quantity_committed, quantity_fulfilled,
  quantity_unit, target_price_minor, currency,
  destination_state_code, destination_municipality_code, destination_municipality_name,
  delivery_from, delivery_until
) ON TABLE public.nodaltra_agro_demand_requests TO anon, authenticated;

GRANT SELECT (
  public_ref, published, status, title, category, unit,
  price_minor, currency, minimum_quantity, available_quantity,
  region, information_status
) ON TABLE public.nodaltra_b2b_listings TO anon, authenticated;

GRANT SELECT ON TABLE
  public.nodaltra_agro_public_supply,
  public.nodaltra_agro_public_demand,
  public.nodaltra_b2b_public_listings
TO anon, authenticated;
