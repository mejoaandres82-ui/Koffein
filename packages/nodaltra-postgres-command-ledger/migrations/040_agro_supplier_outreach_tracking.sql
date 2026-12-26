-- Managed Supply: private, version-pinned RFQ outreach tracking.
-- The system records operator-confirmed activity; it does not send emails or messages.
CREATE TABLE IF NOT EXISTS public.nodaltra_agro_supplier_outreach (
 tenant_id text NOT NULL,location_id text NOT NULL,case_id uuid NOT NULL,outreach_id uuid NOT NULL,
 supplier_name text NOT NULL CHECK(length(trim(supplier_name)) BETWEEN 1 AND 180),
 supplier_contact text NOT NULL CHECK(length(trim(supplier_contact)) BETWEEN 1 AND 240),
 contact_channel text NOT NULL CHECK(contact_channel IN ('email','phone','whatsapp','portal','in_person','other')),
 outreach_status text NOT NULL DEFAULT 'draft' CHECK(outreach_status IN ('draft','sent','responded','declined','no_response','cancelled')),
 sourcing_spec_version integer NOT NULL CHECK(sourcing_spec_version>0),
 specification_sha256 char(64) NOT NULL CHECK(specification_sha256 ~ '^[0-9a-f]{64}$'),
 specification_snapshot jsonb NOT NULL CHECK(jsonb_typeof(specification_snapshot)='object'),
 response_due_at timestamptz NOT NULL,sent_at timestamptz,responded_at timestamptz,
 message_reference text CHECK(message_reference IS NULL OR lower(message_reference) ~ '^https://'),
 notes text NOT NULL CHECK(length(trim(notes)) BETWEEN 1 AND 2000),
 idempotency_key text NOT NULL CHECK(length(idempotency_key) BETWEEN 12 AND 180),
 request_sha256 char(64) NOT NULL CHECK(request_sha256 ~ '^[0-9a-f]{64}$'),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),created_by uuid NOT NULL,updated_by uuid,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,outreach_id),UNIQUE(tenant_id,location_id,case_id,outreach_id),UNIQUE(tenant_id,location_id,case_id,idempotency_key),
 FOREIGN KEY(tenant_id,location_id,case_id) REFERENCES public.nodaltra_agro_cases(tenant_id,location_id,case_id) ON DELETE RESTRICT,
 FOREIGN KEY(tenant_id,location_id,case_id,sourcing_spec_version) REFERENCES public.nodaltra_agro_sourcing_specifications(tenant_id,location_id,case_id,version) ON UPDATE RESTRICT ON DELETE RESTRICT,
 CHECK(response_due_at>created_at),
 CHECK((outreach_status='draft' AND sent_at IS NULL AND responded_at IS NULL)
    OR (outreach_status='sent' AND sent_at IS NOT NULL AND responded_at IS NULL)
    OR (outreach_status IN ('responded','declined','no_response') AND sent_at IS NOT NULL AND responded_at IS NOT NULL AND responded_at>=sent_at)
    OR outreach_status='cancelled')
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_supplier_outreach_case_status ON public.nodaltra_agro_supplier_outreach(tenant_id,location_id,case_id,outreach_status,response_due_at);
CREATE INDEX IF NOT EXISTS nodaltra_agro_supplier_outreach_supplier ON public.nodaltra_agro_supplier_outreach(tenant_id,location_id,lower(supplier_name),created_at DESC);
ALTER TABLE public.nodaltra_agro_supplier_outreach ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_supplier_outreach FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_agro_supplier_outreach_scope ON public.nodaltra_agro_supplier_outreach;
CREATE POLICY nodaltra_agro_supplier_outreach_scope ON public.nodaltra_agro_supplier_outreach
 USING(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));
REVOKE ALL ON public.nodaltra_agro_supplier_outreach FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON public.nodaltra_agro_supplier_outreach TO nodaltra_app;
CREATE TABLE IF NOT EXISTS public.nodaltra_agro_supplier_outreach_events (
 tenant_id text NOT NULL,location_id text NOT NULL,case_id uuid NOT NULL,outreach_id uuid NOT NULL,event_id uuid NOT NULL,
 event_type text NOT NULL CHECK(event_type IN ('outreach_created','outreach_sent','outreach_responded','outreach_declined','outreach_no_response','outreach_cancelled')),
 before_status text,after_status text NOT NULL CHECK(after_status IN ('draft','sent','responded','declined','no_response','cancelled')),
 specification_version integer NOT NULL CHECK(specification_version>0),request_sha256 char(64) NOT NULL CHECK(request_sha256 ~ '^[0-9a-f]{64}$'),
 details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(details)='object' AND NOT(details ? 'supplierContact') AND NOT(details ? 'contact')),actor_id uuid NOT NULL,occurred_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,event_id),
 FOREIGN KEY(tenant_id,location_id,case_id,outreach_id) REFERENCES public.nodaltra_agro_supplier_outreach(tenant_id,location_id,case_id,outreach_id) ON DELETE RESTRICT,
 FOREIGN KEY(tenant_id,location_id,case_id) REFERENCES public.nodaltra_agro_cases(tenant_id,location_id,case_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_supplier_outreach_events_timeline ON public.nodaltra_agro_supplier_outreach_events(tenant_id,location_id,case_id,occurred_at DESC);
ALTER TABLE public.nodaltra_agro_supplier_outreach_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_supplier_outreach_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_agro_supplier_outreach_events_scope ON public.nodaltra_agro_supplier_outreach_events;
CREATE POLICY nodaltra_agro_supplier_outreach_events_scope ON public.nodaltra_agro_supplier_outreach_events
 USING(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));
REVOKE ALL ON public.nodaltra_agro_supplier_outreach_events FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON public.nodaltra_agro_supplier_outreach_events TO nodaltra_app;
CREATE OR REPLACE FUNCTION nodaltra_private.reject_agro_supplier_outreach_event_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $reject$
BEGIN RAISE EXCEPTION 'Supplier outreach history is append-only' USING ERRCODE='55000'; END;
$reject$;
REVOKE ALL ON FUNCTION nodaltra_private.reject_agro_supplier_outreach_event_mutation() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS nodaltra_agro_supplier_outreach_events_append_only ON public.nodaltra_agro_supplier_outreach_events;
CREATE TRIGGER nodaltra_agro_supplier_outreach_events_append_only BEFORE UPDATE OR DELETE ON public.nodaltra_agro_supplier_outreach_events
 FOR EACH ROW EXECUTE FUNCTION nodaltra_private.reject_agro_supplier_outreach_event_mutation();
CREATE OR REPLACE FUNCTION nodaltra_private.enforce_agro_supplier_outreach_event_integrity()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $event$
DECLARE current_status text; current_version integer; current_sha char(64);
BEGIN
 SELECT outreach_status,sourcing_spec_version,request_sha256
 INTO current_status,current_version,current_sha
 FROM public.nodaltra_agro_supplier_outreach
 WHERE tenant_id=NEW.tenant_id AND location_id=NEW.location_id
   AND case_id=NEW.case_id AND outreach_id=NEW.outreach_id;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Supplier outreach event has no matching RFQ' USING ERRCODE='23503';
 END IF;
 IF current_version<>NEW.specification_version OR current_sha<>NEW.request_sha256 THEN
  RAISE EXCEPTION 'Supplier outreach event does not match the RFQ version/hash' USING ERRCODE='23514';
 END IF;
 IF NOT (
  (NEW.event_type='outreach_created' AND NEW.before_status IS NULL AND NEW.after_status='draft' AND current_status='draft')
  OR (NEW.event_type='outreach_sent' AND NEW.before_status='draft' AND NEW.after_status='sent' AND current_status='sent')
  OR (NEW.event_type='outreach_responded' AND NEW.before_status='sent' AND NEW.after_status='responded' AND current_status='responded')
  OR (NEW.event_type='outreach_declined' AND NEW.before_status='sent' AND NEW.after_status='declined' AND current_status='declined')
  OR (NEW.event_type='outreach_no_response' AND NEW.before_status='sent' AND NEW.after_status='no_response' AND current_status='no_response')
  OR (NEW.event_type='outreach_cancelled' AND NEW.before_status IN ('draft','sent') AND NEW.after_status='cancelled' AND current_status='cancelled')
 ) THEN
  RAISE EXCEPTION 'Supplier outreach event does not match the RFQ state transition' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$event$;
REVOKE ALL ON FUNCTION nodaltra_private.enforce_agro_supplier_outreach_event_integrity() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS nodaltra_agro_supplier_outreach_event_integrity ON public.nodaltra_agro_supplier_outreach_events;
CREATE TRIGGER nodaltra_agro_supplier_outreach_event_integrity
 BEFORE INSERT ON public.nodaltra_agro_supplier_outreach_events
 FOR EACH ROW EXECUTE FUNCTION nodaltra_private.enforce_agro_supplier_outreach_event_integrity();

CREATE OR REPLACE FUNCTION nodaltra_private.enforce_agro_supplier_outreach_transition()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $outreach$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.outreach_status<>'draft' OR NEW.version<>1 OR NEW.sent_at IS NOT NULL OR NEW.responded_at IS NOT NULL THEN
   RAISE EXCEPTION 'Supplier outreach must begin as draft version 1' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
 END IF;
 IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.location_id IS DISTINCT FROM OLD.location_id
    OR NEW.case_id IS DISTINCT FROM OLD.case_id OR NEW.outreach_id IS DISTINCT FROM OLD.outreach_id
    OR NEW.supplier_name IS DISTINCT FROM OLD.supplier_name OR NEW.supplier_contact IS DISTINCT FROM OLD.supplier_contact
    OR NEW.contact_channel IS DISTINCT FROM OLD.contact_channel OR NEW.sourcing_spec_version IS DISTINCT FROM OLD.sourcing_spec_version
    OR NEW.specification_sha256 IS DISTINCT FROM OLD.specification_sha256 OR NEW.specification_snapshot IS DISTINCT FROM OLD.specification_snapshot
    OR NEW.response_due_at IS DISTINCT FROM OLD.response_due_at OR NEW.notes IS DISTINCT FROM OLD.notes
    OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key OR NEW.request_sha256 IS DISTINCT FROM OLD.request_sha256
    OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
  RAISE EXCEPTION 'Supplier outreach request and specification snapshot are immutable' USING ERRCODE='55000';
 END IF;
 IF NEW.version<>OLD.version+1 OR NEW.updated_by IS NULL OR NEW.updated_at<OLD.updated_at THEN
  RAISE EXCEPTION 'Supplier outreach transition requires version increment and actor' USING ERRCODE='23514';
 END IF;
 IF NOT ((OLD.outreach_status='draft' AND NEW.outreach_status IN ('sent','cancelled'))
     OR (OLD.outreach_status='sent' AND NEW.outreach_status IN ('responded','declined','no_response','cancelled'))) THEN
  RAISE EXCEPTION 'Invalid supplier outreach state transition' USING ERRCODE='23514';
 END IF;
 IF OLD.outreach_status='draft' AND NEW.outreach_status='sent' THEN
  IF NEW.sent_at IS NULL OR NEW.sent_at<OLD.created_at OR NEW.sent_at>now() OR NEW.responded_at IS NOT NULL OR OLD.response_due_at<=now() THEN
   RAISE EXCEPTION 'Sent outreach requires a real send timestamp before the response deadline' USING ERRCODE='23514';
  END IF;
 ELSIF OLD.outreach_status='sent' AND NEW.outreach_status IN ('responded','declined') THEN
  IF NEW.sent_at IS DISTINCT FROM OLD.sent_at OR NEW.responded_at IS NULL OR NEW.responded_at<OLD.sent_at OR NEW.responded_at>now() THEN
   RAISE EXCEPTION 'Supplier response requires a timestamp after the send' USING ERRCODE='23514';
  END IF;
 ELSIF OLD.outreach_status='sent' AND NEW.outreach_status='no_response' THEN
  IF OLD.response_due_at>now() OR NEW.responded_at IS NULL OR NEW.responded_at<OLD.response_due_at OR NEW.responded_at>now() THEN
   RAISE EXCEPTION 'No response cannot be recorded before the response deadline' USING ERRCODE='23514';
  END IF;
 ELSIF NEW.outreach_status='cancelled' AND NEW.responded_at IS NOT NULL THEN
  RAISE EXCEPTION 'Cancelled outreach cannot have a response timestamp' USING ERRCODE='23514';
 END IF;
 IF NEW.message_reference IS DISTINCT FROM OLD.message_reference AND NOT (OLD.outreach_status='draft' AND NEW.outreach_status='sent') THEN
  RAISE EXCEPTION 'Outreach message reference is immutable after send' USING ERRCODE='55000';
 END IF;
 RETURN NEW;
END;
$outreach$;
REVOKE ALL ON FUNCTION nodaltra_private.enforce_agro_supplier_outreach_transition() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS nodaltra_agro_supplier_outreach_transition ON public.nodaltra_agro_supplier_outreach;
CREATE TRIGGER nodaltra_agro_supplier_outreach_transition BEFORE INSERT OR UPDATE ON public.nodaltra_agro_supplier_outreach
 FOR EACH ROW EXECUTE FUNCTION nodaltra_private.enforce_agro_supplier_outreach_transition();

CREATE OR REPLACE FUNCTION nodaltra_private.freeze_sourcing_specification_after_quote()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $freeze$
BEGIN
 IF EXISTS(
  SELECT 1 FROM public.nodaltra_agro_supplier_quotes
  WHERE tenant_id=OLD.tenant_id AND location_id=OLD.location_id AND case_id=OLD.case_id
 ) OR EXISTS(
  SELECT 1 FROM public.nodaltra_agro_supplier_outreach
  WHERE tenant_id=OLD.tenant_id AND location_id=OLD.location_id AND case_id=OLD.case_id
 ) THEN
  RAISE EXCEPTION 'Sourcing specification is frozen after first supplier quote or RFQ outreach' USING ERRCODE='55000';
 END IF;
 RETURN NEW;
END;
$freeze$;
REVOKE ALL ON FUNCTION nodaltra_private.freeze_sourcing_specification_after_quote() FROM PUBLIC,anon,authenticated,service_role;
