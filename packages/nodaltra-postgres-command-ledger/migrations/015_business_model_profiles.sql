-- Tenant-owned, versioned business profile configuration.
-- Profiles change business behavior through validated configuration, never per-tenant DDL.
CREATE TABLE IF NOT EXISTS nodaltra_business_model_profiles (
 tenant_id text PRIMARY KEY REFERENCES nodaltra_tenants(tenant_id) ON DELETE RESTRICT,
 schema_version smallint NOT NULL CHECK (schema_version = 1),
 industry_code text NOT NULL CHECK (industry_code IN (
  'cafe','restaurant','bakery','supplier_distributor','producer_manufacturer','hybrid_food_network'
 )),
 organization_structure text NOT NULL CHECK (organization_structure IN ('single_location','multi_location')),
 revision bigint NOT NULL DEFAULT 1 CHECK (revision >= 1),
 profile_json jsonb NOT NULL CHECK (
  jsonb_typeof(profile_json) = 'object'
  AND jsonb_typeof(profile_json->'enabledModules') = 'array'
  AND jsonb_typeof(profile_json->'settings') = 'object'
 ),
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (profile_json->>'industryCode' = industry_code),
 CHECK (profile_json->>'organizationStructure' = organization_structure),
 CHECK ((profile_json->>'schemaVersion')::integer = schema_version)
);
CREATE INDEX IF NOT EXISTS nodaltra_business_model_profiles_industry
 ON nodaltra_business_model_profiles(industry_code, organization_structure);

-- Preserve existing tenants by assigning the currently implemented restaurant
-- baseline. Owners can change this profile later through the versioned API.
INSERT INTO nodaltra_business_model_profiles(
 tenant_id,schema_version,industry_code,organization_structure,revision,profile_json,updated_by
)
SELECT
 t.tenant_id,
 1,
 'restaurant',
 'single_location',
 1,
 jsonb_build_object(
  'schemaVersion',1,
  'industryCode','restaurant',
  'industryName','Restaurante',
  'organizationStructure','single_location',
  'structureStatus','implemented',
  'structureLimitation',null,
  'enabledModules',jsonb_build_array(
   'identity_access','catalog_basic','orders_basic','kitchen_kds','inventory_ingredient_ledger'
  ),
  'modules',jsonb_build_array(
   jsonb_build_object('code','identity_access','status','implemented','name','Identidad y permisos','limitation',null),
   jsonb_build_object('code','catalog_basic','status','implemented','name','Catálogo básico','limitation','Categorías avanzadas, variantes, modificadores e historial completo siguen en desarrollo.'),
   jsonb_build_object('code','orders_basic','status','implemented','name','Pedidos básicos','limitation','No incluye todavía todos los estados comerciales, descuentos ni pagos.'),
   jsonb_build_object('code','kitchen_kds','status','implemented','name','Cocina y KDS','limitation','La experiencia KDS requiere validación en terminales físicas y estaciones reales.'),
   jsonb_build_object('code','inventory_ingredient_ledger','status','implemented','name','Inventario por ledger de ingredientes','limitation','Almacenes, lotes, caducidades, transferencias, conteos y valoración avanzada siguen pendientes.')
  ),
  'plannedModules',jsonb_build_array('procurement','finance_cash_payments','analytics_advanced','workforce'),
  'partialModules',jsonb_build_array(),
  'settings',jsonb_build_object(
   'currencyCode','MXN',
   'timeZone','America/Mexico_City',
   'channels',jsonb_build_array('counter','pickup'),
   'inventoryMode','ingredients'
  )
 ),
 membership.user_id
FROM nodaltra_tenants t
JOIN LATERAL (
 SELECT m.user_id
 FROM nodaltra_memberships m
 WHERE m.tenant_id=t.tenant_id AND m.status='active'
 ORDER BY m.membership_id
 LIMIT 1
) membership ON true
ON CONFLICT (tenant_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS nodaltra_business_model_profile_revisions (
 tenant_id text NOT NULL REFERENCES nodaltra_tenants(tenant_id) ON DELETE RESTRICT,
 revision bigint NOT NULL CHECK (revision >= 1),
 schema_version smallint NOT NULL CHECK (schema_version = 1),
 profile_json jsonb NOT NULL CHECK (jsonb_typeof(profile_json) = 'object'),
 changed_by uuid NOT NULL,
 changed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (tenant_id, revision)
);
CREATE INDEX IF NOT EXISTS nodaltra_business_model_profile_revisions_time
 ON nodaltra_business_model_profile_revisions(tenant_id, changed_at DESC);

ALTER TABLE nodaltra_business_model_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_business_model_profiles FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_scope ON nodaltra_business_model_profiles;
CREATE POLICY nodaltra_scope ON nodaltra_business_model_profiles
 USING (tenant_id = current_setting('app.tenant_id', true))
 WITH CHECK (tenant_id = current_setting('app.tenant_id', true));


INSERT INTO nodaltra_business_model_profile_revisions(
 tenant_id,revision,schema_version,profile_json,changed_by
)
SELECT p.tenant_id,p.revision,p.schema_version,p.profile_json,p.updated_by
FROM nodaltra_business_model_profiles p
ON CONFLICT (tenant_id,revision) DO NOTHING;

ALTER TABLE nodaltra_business_model_profile_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_business_model_profile_revisions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_scope ON nodaltra_business_model_profile_revisions;
CREATE POLICY nodaltra_scope ON nodaltra_business_model_profile_revisions
 USING (tenant_id = current_setting('app.tenant_id', true))
 WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

CREATE OR REPLACE FUNCTION nodaltra_reject_business_model_revision_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'nodaltra_business_model_profile_revisions is append-only'
  USING ERRCODE = '55000';
END $$;
DROP TRIGGER IF EXISTS nodaltra_business_model_profile_revisions_immutable
 ON nodaltra_business_model_profile_revisions;
CREATE TRIGGER nodaltra_business_model_profile_revisions_immutable
 BEFORE UPDATE OR DELETE ON nodaltra_business_model_profile_revisions
 FOR EACH ROW EXECUTE FUNCTION nodaltra_reject_business_model_revision_mutation();
