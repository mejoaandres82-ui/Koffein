-- Supabase default privileges can add broad grants to newly created views.
-- Public projection views must be read-only for API-facing roles.
REVOKE ALL PRIVILEGES ON TABLE
  public.nodaltra_agro_public_supply,
  public.nodaltra_agro_public_demand,
  public.nodaltra_b2b_public_listings
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON TABLE
  public.nodaltra_agro_public_supply,
  public.nodaltra_agro_public_demand,
  public.nodaltra_b2b_public_listings
TO anon, authenticated;
