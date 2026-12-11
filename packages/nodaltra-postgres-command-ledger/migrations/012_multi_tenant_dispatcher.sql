-- Cross-tenant dispatcher can discover only active scopes with due order.accept work.
-- Migration owner must bypass RLS; the runtime role never receives that attribute.
DO $nodaltra$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname=current_user AND rolbypassrls) THEN
    RAISE EXCEPTION 'migration role must have BYPASSRLS to own the bounded dispatcher function'
      USING ERRCODE='42501';
  END IF;
END $nodaltra$;
-- SECURITY DEFINER is deliberately narrow and returns identifiers, never event payloads.
CREATE OR REPLACE FUNCTION nodaltra_list_dispatch_scopes(p_limit integer DEFAULT 1000)
RETURNS TABLE(tenant_id text, location_id text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
SET row_security = off
AS $$
BEGIN
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 5000 THEN
    RAISE EXCEPTION 'dispatcher page size must be between 1 and 5000'
      USING ERRCODE='22023';
  END IF;
  RETURN QUERY
    SELECT t.tenant_id, l.location_id
    FROM public.nodaltra_tenants t
    JOIN public.nodaltra_locations l ON l.tenant_id=t.tenant_id
    WHERE t.status='active' AND l.status='active'
      AND EXISTS (
        SELECT 1 FROM public.nodaltra_outbox o
        WHERE o.tenant_id=t.tenant_id
          AND o.location_id=l.location_id
          AND o.topic='order.accept'
          AND o.published_at IS NULL
          AND o.dead_lettered_at IS NULL
          AND o.available_at <= now()
          AND (o.locked_until IS NULL OR o.locked_until <= now())
      )
    ORDER BY t.tenant_id,l.location_id
    LIMIT p_limit;
END;
$$;

REVOKE ALL ON FUNCTION nodaltra_list_dispatch_scopes(integer) FROM PUBLIC;
