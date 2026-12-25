-- NODALTRA Managed Supply buyer sourcing specification.
-- Quotes cannot be considered comparable without a confirmed, case-scoped buyer request.

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_sourcing_specifications (
 tenant_id text NOT NULL,
 location_id text NOT NULL,
 case_id uuid NOT NULL,
 product_category text NOT NULL CHECK(product_category IN ('crop','livestock','dairy','eggs','honey','aquaculture','processed','inputs','feed','other')),
 product_name text NOT NULL CHECK(length(trim(product_name)) BETWEEN 1 AND 180),
 product_code text,
 grade_or_standard text,
 variety text,
 requested_quantity numeric(20,6) NOT NULL CHECK(requested_quantity>0),
 quantity_unit text NOT NULL CHECK(length(trim(quantity_unit)) BETWEEN 1 AND 30),
 currency char(3) NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 packaging text,
 allow_partial boolean NOT NULL DEFAULT false,
 destination_state_code text NOT NULL CHECK(destination_state_code ~ '^MX-[A-Z]{3}$'),
 destination_description text NOT NULL CHECK(length(trim(destination_description)) BETWEEN 1 AND 240),
 delivery_from date NOT NULL,
 delivery_until date NOT NULL,
 target_unit_price_minor bigint CHECK(target_unit_price_minor IS NULL OR target_unit_price_minor>=0),
 quality_requirements text,
 document_requirements text,
 notes text,
 specification_status text NOT NULL DEFAULT 'confirmed' CHECK(specification_status='confirmed'),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 idempotency_key text NOT NULL CHECK(length(idempotency_key) BETWEEN 12 AND 180),
 request_sha256 char(64) NOT NULL CHECK(request_sha256 ~ '^[0-9a-f]{64}$'),
 confirmed_by uuid NOT NULL,
 confirmed_at timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,case_id),
 UNIQUE(tenant_id,location_id,case_id,idempotency_key),
 FOREIGN KEY(tenant_id,location_id,case_id)
  REFERENCES public.nodaltra_agro_cases(tenant_id,location_id,case_id) ON DELETE RESTRICT,
 CHECK(delivery_until>=delivery_from)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_sourcing_specifications_destination
 ON public.nodaltra_agro_sourcing_specifications(tenant_id,location_id,destination_state_code,delivery_from,delivery_until);

ALTER TABLE public.nodaltra_agro_sourcing_specifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_sourcing_specifications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_agro_sourcing_specifications_scope ON public.nodaltra_agro_sourcing_specifications;
CREATE POLICY nodaltra_agro_sourcing_specifications_scope ON public.nodaltra_agro_sourcing_specifications
 USING(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));
REVOKE ALL ON public.nodaltra_agro_sourcing_specifications FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON public.nodaltra_agro_sourcing_specifications TO nodaltra_app;

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_sourcing_specification_events (
 tenant_id text NOT NULL,
 location_id text NOT NULL,
 case_id uuid NOT NULL,
 event_id uuid NOT NULL,
 event_type text NOT NULL CHECK(event_type IN ('specification_confirmed','specification_updated')),
 specification_version integer NOT NULL CHECK(specification_version>0),
 request_sha256 char(64) NOT NULL CHECK(request_sha256 ~ '^[0-9a-f]{64}$'),
 details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(details)='object'),
 actor_id uuid NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,event_id),
 FOREIGN KEY(tenant_id,location_id,case_id)
  REFERENCES public.nodaltra_agro_sourcing_specifications(tenant_id,location_id,case_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_sourcing_specification_events_timeline
 ON public.nodaltra_agro_sourcing_specification_events(tenant_id,location_id,case_id,occurred_at DESC);
ALTER TABLE public.nodaltra_agro_sourcing_specification_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_sourcing_specification_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_agro_sourcing_specification_events_scope ON public.nodaltra_agro_sourcing_specification_events;
CREATE POLICY nodaltra_agro_sourcing_specification_events_scope ON public.nodaltra_agro_sourcing_specification_events
 USING(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));
REVOKE ALL ON public.nodaltra_agro_sourcing_specification_events FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON public.nodaltra_agro_sourcing_specification_events TO nodaltra_app;

CREATE OR REPLACE FUNCTION nodaltra_private.reject_agro_sourcing_specification_event_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $reject$
BEGIN
 RAISE EXCEPTION 'Sourcing specification history is append-only' USING ERRCODE='55000';
END;
$reject$;
REVOKE ALL ON FUNCTION nodaltra_private.reject_agro_sourcing_specification_event_mutation() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS nodaltra_agro_sourcing_specification_events_append_only ON public.nodaltra_agro_sourcing_specification_events;
CREATE TRIGGER nodaltra_agro_sourcing_specification_events_append_only
 BEFORE UPDATE OR DELETE ON public.nodaltra_agro_sourcing_specification_events
 FOR EACH ROW EXECUTE FUNCTION nodaltra_private.reject_agro_sourcing_specification_event_mutation();

ALTER TABLE public.nodaltra_agro_supplier_quotes
 ADD COLUMN IF NOT EXISTS product_category text CHECK(product_category IS NULL OR product_category IN ('crop','livestock','dairy','eggs','honey','aquaculture','processed','inputs','feed','other')),
 ADD COLUMN IF NOT EXISTS grade_or_standard text,
 ADD COLUMN IF NOT EXISTS variety text,
 ADD COLUMN IF NOT EXISTS delivery_destination_confirmed boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS sourcing_spec_version integer CHECK(sourcing_spec_version IS NULL OR sourcing_spec_version>0),
 ADD COLUMN IF NOT EXISTS specification_match_status text NOT NULL DEFAULT 'requires_review'
  CHECK(specification_match_status IN ('compatible','partial','requires_review','blocked')),
 ADD COLUMN IF NOT EXISTS specification_findings jsonb NOT NULL DEFAULT '[]'::jsonb
  CHECK(jsonb_typeof(specification_findings)='array');


CREATE UNIQUE INDEX IF NOT EXISTS nodaltra_agro_sourcing_spec_case_version_uq
 ON public.nodaltra_agro_sourcing_specifications(tenant_id,location_id,case_id,version);

DO $constraints$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='nodaltra_agro_supplier_quotes_sourcing_spec_fk') THEN
  ALTER TABLE public.nodaltra_agro_supplier_quotes
   ADD CONSTRAINT nodaltra_agro_supplier_quotes_sourcing_spec_fk
   FOREIGN KEY(tenant_id,location_id,case_id,sourcing_spec_version)
   REFERENCES public.nodaltra_agro_sourcing_specifications(tenant_id,location_id,case_id,version)
   ON UPDATE RESTRICT ON DELETE RESTRICT;
 END IF;
END
$constraints$;

-- The database independently enforces the critical quote/specification contract.
GRANT EXECUTE ON FUNCTION nodaltra_private.normalize_product_name(text) TO nodaltra_app;

CREATE OR REPLACE FUNCTION nodaltra_private.enforce_supplier_quote_specification()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $enforce$
DECLARE v_spec record;
BEGIN
 IF NEW.sourcing_spec_version IS NULL THEN
  RAISE EXCEPTION 'A confirmed buyer sourcing specification is required' USING ERRCODE='23514';
 END IF;
 SELECT * INTO v_spec
 FROM public.nodaltra_agro_sourcing_specifications
 WHERE tenant_id=NEW.tenant_id AND location_id=NEW.location_id
   AND case_id=NEW.case_id AND version=NEW.sourcing_spec_version
 FOR SHARE;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Confirmed buyer sourcing specification/version not found' USING ERRCODE='23503';
 END IF;
 IF NEW.product_category IS DISTINCT FROM v_spec.product_category
    OR NEW.quantity_unit IS DISTINCT FROM v_spec.quantity_unit
    OR NEW.currency IS DISTINCT FROM v_spec.currency THEN
  RAISE EXCEPTION 'Supplier quote category, unit or currency conflicts with buyer specification' USING ERRCODE='23514';
 END IF;
 IF v_spec.product_code IS NOT NULL THEN
  IF NEW.product_code IS DISTINCT FROM v_spec.product_code THEN
   RAISE EXCEPTION 'Supplier quote product code conflicts with buyer specification' USING ERRCODE='23514';
  END IF;
 ELSIF nodaltra_private.normalize_product_name(NEW.product_name)
       IS DISTINCT FROM nodaltra_private.normalize_product_name(v_spec.product_name) THEN
  RAISE EXCEPTION 'Supplier quote product name conflicts with buyer specification' USING ERRCODE='23514';
 END IF;
 IF v_spec.grade_or_standard IS NOT NULL AND
    nodaltra_private.normalize_product_name(NEW.grade_or_standard)
    IS DISTINCT FROM nodaltra_private.normalize_product_name(v_spec.grade_or_standard) THEN
  RAISE EXCEPTION 'Supplier quote grade/standard conflicts with buyer specification' USING ERRCODE='23514';
 END IF;
 IF v_spec.variety IS NOT NULL AND
    nodaltra_private.normalize_product_name(NEW.variety)
    IS DISTINCT FROM nodaltra_private.normalize_product_name(v_spec.variety) THEN
  RAISE EXCEPTION 'Supplier quote variety conflicts with buyer specification' USING ERRCODE='23514';
 END IF;
 IF v_spec.packaging IS NOT NULL AND
    nodaltra_private.normalize_product_name(NEW.packaging)
    IS DISTINCT FROM nodaltra_private.normalize_product_name(v_spec.packaging) THEN
  RAISE EXCEPTION 'Supplier quote packaging conflicts with buyer specification' USING ERRCODE='23514';
 END IF;
 IF NEW.delivery_destination_confirmed IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Supplier has not confirmed delivery to the buyer destination' USING ERRCODE='23514';
 END IF;
 IF NEW.quantity<v_spec.requested_quantity AND NOT v_spec.allow_partial THEN
  RAISE EXCEPTION 'Supplier quote volume is below requested volume' USING ERRCODE='23514';
 END IF;
 IF NEW.minimum_quantity IS NOT NULL AND NEW.minimum_quantity>NEW.quantity THEN
  RAISE EXCEPTION 'Supplier quote minimum exceeds the quoted volume' USING ERRCODE='23514';
 END IF;
 IF NEW.delivery_from IS NOT NULL AND NEW.delivery_until IS NOT NULL
    AND (NEW.delivery_from>v_spec.delivery_until OR NEW.delivery_until<v_spec.delivery_from) THEN
  RAISE EXCEPTION 'Supplier quote delivery window conflicts with buyer specification' USING ERRCODE='23514';
 END IF;
 IF v_spec.target_unit_price_minor IS NOT NULL
    AND NEW.unit_price_minor>v_spec.target_unit_price_minor
    AND NEW.specification_match_status NOT IN ('requires_review','partial') THEN
  RAISE EXCEPTION 'Supplier quote above target price must remain under review' USING ERRCODE='23514';
 END IF;
 IF NEW.quantity<v_spec.requested_quantity AND v_spec.allow_partial
    AND NEW.specification_match_status NOT IN ('partial','requires_review') THEN
  RAISE EXCEPTION 'Partial supplier volume must remain under review' USING ERRCODE='23514';
 END IF;
 IF (NEW.delivery_from IS NULL OR NEW.delivery_until IS NULL)
    AND NEW.specification_match_status='compatible' THEN
  RAISE EXCEPTION 'Incomplete delivery window cannot be marked compatible' USING ERRCODE='23514';
 END IF;
 IF NEW.specification_match_status='blocked' THEN
  RAISE EXCEPTION 'Blocked supplier quote cannot be persisted' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$enforce$;
REVOKE ALL ON FUNCTION nodaltra_private.enforce_supplier_quote_specification() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS nodaltra_agro_supplier_quote_specification_guard ON public.nodaltra_agro_supplier_quotes;
CREATE TRIGGER nodaltra_agro_supplier_quote_specification_guard
 BEFORE INSERT ON public.nodaltra_agro_supplier_quotes
 FOR EACH ROW EXECUTE FUNCTION nodaltra_private.enforce_supplier_quote_specification();

CREATE OR REPLACE FUNCTION nodaltra_private.freeze_sourcing_specification_after_quote()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $freeze$
BEGIN
 IF EXISTS(
  SELECT 1 FROM public.nodaltra_agro_supplier_quotes
  WHERE tenant_id=OLD.tenant_id AND location_id=OLD.location_id AND case_id=OLD.case_id
 ) THEN
  RAISE EXCEPTION 'Sourcing specification is frozen after first supplier quote' USING ERRCODE='55000';
 END IF;
 RETURN NEW;
END;
$freeze$;
REVOKE ALL ON FUNCTION nodaltra_private.freeze_sourcing_specification_after_quote() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS nodaltra_agro_sourcing_specification_freeze ON public.nodaltra_agro_sourcing_specifications;
CREATE TRIGGER nodaltra_agro_sourcing_specification_freeze
 BEFORE UPDATE ON public.nodaltra_agro_sourcing_specifications
 FOR EACH ROW EXECUTE FUNCTION nodaltra_private.freeze_sourcing_specification_after_quote();
