-- Permit the fulfillment guard to lock and validate buyer-owned reservations
-- without granting seller application sessions UPDATE access to reservation rows.
-- The trigger remains narrowly constrained to the scoped seller and exact bilateral
-- order/reservation/lot/shipment snapshot checks in its body.
ALTER FUNCTION public.nodaltra_agro_guard_fulfillment()
  SECURITY DEFINER;

ALTER FUNCTION public.nodaltra_agro_guard_fulfillment()
  SET search_path = pg_catalog, public;

REVOKE ALL ON FUNCTION public.nodaltra_agro_guard_fulfillment() FROM PUBLIC;
