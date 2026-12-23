CREATE TABLE IF NOT EXISTS nodaltra_devices (
 tenant_id text NOT NULL, device_id text NOT NULL, location_id text NOT NULL,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')),
 registered_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz,
 PRIMARY KEY(tenant_id,device_id),
 CHECK((status='active' AND revoked_at IS NULL) OR status='revoked')
);
CREATE TABLE IF NOT EXISTS nodaltra_aggregate_versions (
 tenant_id text NOT NULL, location_id text NOT NULL, aggregate_type text NOT NULL,
 aggregate_id text NOT NULL, version bigint NOT NULL DEFAULT 0 CHECK(version>=0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,aggregate_type,aggregate_id)
);
CREATE TABLE IF NOT EXISTS nodaltra_command_receipts (
 tenant_id text NOT NULL, device_id text NOT NULL, request_id uuid NOT NULL,
 location_id text NOT NULL, aggregate_type text NOT NULL, aggregate_id text NOT NULL,
 request_hash char(64) NOT NULL,
 status text NOT NULL CHECK(status IN ('processing','accepted','rejected','conflict')),
 result jsonb, created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
 PRIMARY KEY(tenant_id,device_id,request_id),
 CHECK((status='processing' AND result IS NULL AND completed_at IS NULL) OR
       (status<>'processing' AND result IS NOT NULL AND completed_at IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS nodaltra_domain_events (
 event_id uuid PRIMARY KEY, tenant_id text NOT NULL, location_id text NOT NULL,
 aggregate_type text NOT NULL, aggregate_id text NOT NULL,
 aggregate_version bigint NOT NULL CHECK(aggregate_version>0),
 event_type text NOT NULL, actor_id text NOT NULL, request_id uuid NOT NULL,
 payload jsonb NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,location_id,aggregate_type,aggregate_id,aggregate_version)
 );
CREATE TABLE IF NOT EXISTS nodaltra_outbox (
 event_id uuid PRIMARY KEY REFERENCES nodaltra_domain_events(event_id),
 tenant_id text NOT NULL, location_id text NOT NULL, topic text NOT NULL,
 payload jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 published_at timestamptz, attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),
 available_at timestamptz NOT NULL DEFAULT now(), last_error_code text
);
CREATE INDEX IF NOT EXISTS nodaltra_outbox_pending ON nodaltra_outbox(available_at,created_at) WHERE published_at IS NULL;
CREATE INDEX IF NOT EXISTS nodaltra_events_scope ON nodaltra_domain_events(tenant_id,location_id,occurred_at DESC);
CREATE INDEX IF NOT EXISTS nodaltra_receipts_cleanup ON nodaltra_command_receipts(completed_at) WHERE status<>'processing';

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['nodaltra_devices','nodaltra_aggregate_versions','nodaltra_command_receipts','nodaltra_domain_events','nodaltra_outbox'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('DROP POLICY IF EXISTS nodaltra_scope ON %I',t);
  EXECUTE format('CREATE POLICY nodaltra_scope ON %I USING (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true)) WITH CHECK (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true))',t);
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION nodaltra_reject_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'nodaltra_domain_events is append-only' USING ERRCODE='55000';
END $$;
DROP TRIGGER IF EXISTS nodaltra_domain_events_immutable ON nodaltra_domain_events;
CREATE TRIGGER nodaltra_domain_events_immutable
 BEFORE UPDATE OR DELETE ON nodaltra_domain_events
 FOR EACH ROW EXECUTE FUNCTION nodaltra_reject_event_mutation();
