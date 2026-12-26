-- Managed Supply: supplier identity and current availability are separate controls.
ALTER TABLE public.nodaltra_agro_supplier_quotes
 ADD COLUMN IF NOT EXISTS availability_status text NOT NULL DEFAULT 'unconfirmed',
 ADD COLUMN IF NOT EXISTS availability_quantity numeric(20,6),
 ADD COLUMN IF NOT EXISTS availability_checked_at timestamptz,
 ADD COLUMN IF NOT EXISTS availability_checked_by uuid,
 ADD COLUMN IF NOT EXISTS availability_notes text NOT NULL DEFAULT '',
 ADD COLUMN IF NOT EXISTS availability_evidence jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $constraints$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='nodaltra_agro_supplier_quotes_availability_status_check') THEN
  ALTER TABLE public.nodaltra_agro_supplier_quotes
   ADD CONSTRAINT nodaltra_agro_supplier_quotes_availability_status_check
   CHECK(availability_status IN ('unconfirmed','confirmed','unavailable'));
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='nodaltra_agro_supplier_quotes_availability_evidence_check') THEN
  ALTER TABLE public.nodaltra_agro_supplier_quotes
   ADD CONSTRAINT nodaltra_agro_supplier_quotes_availability_evidence_check
   CHECK(jsonb_typeof(availability_evidence)='array');
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='nodaltra_agro_supplier_quotes_availability_state_check') THEN
  ALTER TABLE public.nodaltra_agro_supplier_quotes
   ADD CONSTRAINT nodaltra_agro_supplier_quotes_availability_state_check
   CHECK(
    (availability_status='unconfirmed' AND availability_quantity IS NULL
      AND availability_checked_at IS NULL AND availability_checked_by IS NULL
      AND availability_notes='' AND availability_evidence='[]'::jsonb)
    OR
    (availability_status='confirmed' AND availability_quantity IS NOT NULL
      AND availability_quantity>=quantity AND availability_checked_at IS NOT NULL
      AND availability_checked_by IS NOT NULL AND length(trim(availability_notes))>0
      AND jsonb_array_length(availability_evidence)>0)
    OR
    (availability_status='unavailable' AND availability_quantity IS NULL
      AND availability_checked_at IS NOT NULL AND availability_checked_by IS NOT NULL
      AND length(trim(availability_notes))>0)
   );
 END IF;
END
$constraints$;

ALTER TABLE public.nodaltra_agro_supplier_quote_events
 DROP CONSTRAINT IF EXISTS nodaltra_agro_supplier_quote_events_event_type_check;
ALTER TABLE public.nodaltra_agro_supplier_quote_events
 ADD CONSTRAINT nodaltra_agro_supplier_quote_events_event_type_check
 CHECK(event_type IN ('quote_received','supplier_verification_changed','comparison_status_changed','availability_changed'));

-- Existing "selected" quotes had no current availability evidence. Revoke them, preserve history.
WITH deselected AS (
 UPDATE public.nodaltra_agro_supplier_quotes
 SET comparison_status='shortlisted',buyer_approval_reference=NULL,buyer_approved_by=NULL,
  buyer_approved_at=NULL,updated_by=COALESCE(updated_by,created_by),updated_at=now(),version=version+1
 WHERE comparison_status='selected'
 RETURNING tenant_id,location_id,case_id,quote_id,version,COALESCE(updated_by,created_by) AS event_actor
)
INSERT INTO public.nodaltra_agro_supplier_quote_events
 (tenant_id,location_id,case_id,quote_id,event_id,event_type,before_status,after_status,details,actor_id)
SELECT tenant_id,location_id,case_id,quote_id,gen_random_uuid(),'comparison_status_changed',
 'selected','shortlisted',
 jsonb_build_object('reason','availability_confirmation_gate_introduced','migration','039'),
 event_actor FROM deselected;

CREATE INDEX IF NOT EXISTS nodaltra_agro_supplier_quotes_availability
 ON public.nodaltra_agro_supplier_quotes(tenant_id,location_id,case_id,availability_status,availability_checked_at DESC);

CREATE OR REPLACE FUNCTION nodaltra_private.enforce_supplier_quote_availability_integrity()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $availability$
BEGIN
 IF NEW.availability_status='confirmed' THEN
  IF NEW.availability_quantity IS NULL OR NEW.availability_quantity<NEW.quantity
     OR NEW.availability_checked_at IS NULL OR NEW.availability_checked_at>now()
     OR NEW.availability_checked_by IS NULL OR length(trim(NEW.availability_notes))=0 THEN
   RAISE EXCEPTION 'Confirmed availability requires sufficient volume, actor, timestamp and notes' USING ERRCODE='23514';
  END IF;
  IF jsonb_array_length(NEW.availability_evidence)=0 OR EXISTS(
   SELECT 1 FROM jsonb_array_elements(NEW.availability_evidence) AS evidence_item(value)
   WHERE COALESCE(evidence_item.value->>'kind','')=''
      OR lower(COALESCE(evidence_item.value->>'reference','')) !~ '^https://'
      OR COALESCE(evidence_item.value->>'sha256','') !~ '^[0-9a-f]{64}
  ) THEN
   RAISE EXCEPTION 'Availability confirmation requires HTTPS evidence with SHA-256' USING ERRCODE='23514';
  END IF;
 ELSIF NEW.availability_status='unavailable' THEN
  IF NEW.availability_quantity IS NOT NULL OR NEW.availability_checked_at IS NULL
     OR NEW.availability_checked_by IS NULL OR length(trim(NEW.availability_notes))=0 THEN
   RAISE EXCEPTION 'Unavailable status requires timestamp, actor and notes, and no available quantity' USING ERRCODE='23514';
  END IF;
 ELSE
  IF NEW.availability_quantity IS NOT NULL OR NEW.availability_checked_at IS NOT NULL
     OR NEW.availability_checked_by IS NOT NULL OR NEW.availability_notes<>''
     OR NEW.availability_evidence<>'[]'::jsonb THEN
   RAISE EXCEPTION 'Unconfirmed status cannot retain a previous confirmation' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END;
$availability$;
REVOKE ALL ON FUNCTION nodaltra_private.enforce_supplier_quote_availability_integrity() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS nodaltra_agro_supplier_quote_availability_integrity ON public.nodaltra_agro_supplier_quotes;
CREATE TRIGGER nodaltra_agro_supplier_quote_availability_integrity
 BEFORE INSERT OR UPDATE ON public.nodaltra_agro_supplier_quotes
 FOR EACH ROW EXECUTE FUNCTION nodaltra_private.enforce_supplier_quote_availability_integrity();

CREATE OR REPLACE FUNCTION nodaltra_private.enforce_supplier_quote_selection_readiness()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $selection$
BEGIN
 IF NEW.comparison_status='selected' THEN
  IF NEW.supplier_verification_status<>'verified' THEN
   RAISE EXCEPTION 'Supplier identity must be verified before selection' USING ERRCODE='23514';
  END IF;
  IF NEW.availability_status<>'confirmed'
     OR NEW.availability_checked_at IS NULL
     OR NEW.availability_checked_at<now()-interval '24 hours'
     OR NEW.availability_quantity IS NULL OR NEW.availability_quantity<NEW.quantity THEN
   RAISE EXCEPTION 'Supplier availability must be confirmed for the quoted volume within the last 24 hours before buyer selection' USING ERRCODE='23514';
  END IF;
  IF NEW.quote_valid_until IS NULL OR NEW.quote_valid_until<current_date THEN
   RAISE EXCEPTION 'Supplier quote must have a current explicit validity date before buyer selection' USING ERRCODE='23514';
  END IF;
  IF NEW.buyer_approval_reference IS NULL OR NEW.buyer_approved_by IS NULL OR NEW.buyer_approved_at IS NULL THEN
   RAISE EXCEPTION 'Buyer approval is required before selection' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END;
$selection$;
REVOKE ALL ON FUNCTION nodaltra_private.enforce_supplier_quote_selection_readiness() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS nodaltra_agro_supplier_quote_selection_readiness ON public.nodaltra_agro_supplier_quotes;
CREATE TRIGGER nodaltra_agro_supplier_quote_selection_readiness
 BEFORE UPDATE OF comparison_status,availability_status,availability_checked_at,availability_quantity,quantity,quote_valid_until
 ON public.nodaltra_agro_supplier_quotes
 FOR EACH ROW EXECUTE FUNCTION nodaltra_private.enforce_supplier_quote_selection_readiness();

  ) THEN
   RAISE EXCEPTION 'Availability confirmation requires HTTPS evidence with SHA-256' USING ERRCODE='23514';
  END IF;
 ELSIF NEW.availability_status='unavailable' THEN
  IF NEW.availability_quantity IS NOT NULL OR NEW.availability_checked_at IS NULL
     OR NEW.availability_checked_by IS NULL OR length(trim(NEW.availability_notes))=0 THEN
   RAISE EXCEPTION 'Unavailable status requires timestamp, actor and notes, and no available quantity' USING ERRCODE='23514';
  END IF;
 ELSE
  IF NEW.availability_quantity IS NOT NULL OR NEW.availability_checked_at IS NOT NULL
     OR NEW.availability_checked_by IS NOT NULL OR NEW.availability_notes<>''
     OR NEW.availability_evidence<>'[]'::jsonb THEN
   RAISE EXCEPTION 'Unconfirmed status cannot retain a previous confirmation' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END;
$availability$;
REVOKE ALL ON FUNCTION nodaltra_private.enforce_supplier_quote_availability_integrity() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS nodaltra_agro_supplier_quote_availability_integrity ON public.nodaltra_agro_supplier_quotes;
CREATE TRIGGER nodaltra_agro_supplier_quote_availability_integrity
 BEFORE INSERT OR UPDATE ON public.nodaltra_agro_supplier_quotes
 FOR EACH ROW EXECUTE FUNCTION nodaltra_private.enforce_supplier_quote_availability_integrity();

CREATE OR REPLACE FUNCTION nodaltra_private.enforce_supplier_quote_selection_readiness()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $selection$
BEGIN
 IF NEW.comparison_status='selected' THEN
  IF NEW.supplier_verification_status<>'verified' THEN
   RAISE EXCEPTION 'Supplier identity must be verified before selection' USING ERRCODE='23514';
  END IF;
  IF NEW.availability_status<>'confirmed'
     OR NEW.availability_checked_at IS NULL
     OR NEW.availability_checked_at<now()-interval '24 hours'
     OR NEW.availability_quantity IS NULL OR NEW.availability_quantity<NEW.quantity THEN
   RAISE EXCEPTION 'Supplier availability must be confirmed for the quoted volume within the last 24 hours before buyer selection' USING ERRCODE='23514';
  END IF;
  IF NEW.quote_valid_until IS NULL OR NEW.quote_valid_until<current_date THEN
   RAISE EXCEPTION 'Supplier quote must have a current explicit validity date before buyer selection' USING ERRCODE='23514';
  END IF;
  IF NEW.buyer_approval_reference IS NULL OR NEW.buyer_approved_by IS NULL OR NEW.buyer_approved_at IS NULL THEN
   RAISE EXCEPTION 'Buyer approval is required before selection' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END;
$selection$;
REVOKE ALL ON FUNCTION nodaltra_private.enforce_supplier_quote_selection_readiness() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS nodaltra_agro_supplier_quote_selection_readiness ON public.nodaltra_agro_supplier_quotes;
CREATE TRIGGER nodaltra_agro_supplier_quote_selection_readiness
 BEFORE UPDATE OF comparison_status,availability_status,availability_checked_at,availability_quantity,quantity,quote_valid_until
 ON public.nodaltra_agro_supplier_quotes
 FOR EACH ROW EXECUTE FUNCTION nodaltra_private.enforce_supplier_quote_selection_readiness();
