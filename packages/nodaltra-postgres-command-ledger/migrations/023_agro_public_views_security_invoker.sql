-- Make public projections execute with the caller's privileges and RLS.
-- Column-level grants expose only the fields selected by the sanitized views.
ALTER VIEW public.nodaltra_agro_public_supply SET (security_invoker = true);
ALTER VIEW public.nodaltra_agro_public_demand SET (security_invoker = true);
ALTER VIEW public.nodaltra_b2b_public_listings SET (security_invoker = true);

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
