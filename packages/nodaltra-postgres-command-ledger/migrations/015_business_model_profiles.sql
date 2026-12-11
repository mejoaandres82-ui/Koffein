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
