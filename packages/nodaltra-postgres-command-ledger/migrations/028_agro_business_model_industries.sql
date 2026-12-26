-- Extend tenant business-profile industries for the producer/buyer network.
-- Preserve schema_version, JSON contract and organization structure checks.
ALTER TABLE public.nodaltra_business_model_profiles
  DROP CONSTRAINT IF EXISTS nodaltra_business_model_profiles_industry_code_check;

ALTER TABLE public.nodaltra_business_model_profiles
  ADD CONSTRAINT nodaltra_business_model_profiles_industry_code_check
  CHECK (industry_code IN (
    'cafe','restaurant','bakery','supplier_distributor','producer_manufacturer','hybrid_food_network',
    'crop_producer','livestock_producer','mixed_agro_producer','cooperative_aggregator',
    'packing_processor','wholesale_buyer','food_processor','agro_input_supplier',
    'logistics_operator','cold_storage_operator'
  ));
