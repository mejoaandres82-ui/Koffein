-- Link each supplier quote to at most one sent RFQ and close its response atomically.
ALTER TABLE public.nodaltra_agro_supplier_quotes
 ADD COLUMN IF NOT EXISTS outreach_id uuid;

DO $constraint$
BEGIN
 IF NOT EXISTS (
  SELECT 1 FROM pg_constraint
  WHERE conname='nodaltra_agro_supplier_quotes_outreach_fk'
   AND conrelid='public.nodaltra_agro_supplier_quotes'::regclass
 ) THEN
  ALTER TABLE public.nodaltra_agro_supplier_quotes
   ADD CONSTRAINT nodaltra_agro_supplier_quotes_outreach_fk
   FOREIGN KEY(tenant_id,location_id,case_id,outreach_id)
   REFERENCES public.nodaltra_agro_supplier_outreach(tenant_id,location_id,case_id,outreach_id)
   ON UPDATE RESTRICT ON DELETE RESTRICT;
 END IF;
END;
$constraint$;

CREATE UNIQUE INDEX IF NOT EXISTS nodaltra_agro_supplier_quotes_one_per_outreach
 ON public.nodaltra_agro_supplier_quotes(tenant_id,location_id,case_id,outreach_id)
 WHERE outreach_id IS NOT NULL;

CREATE OR REPLACE FUNCTION nodaltra_private.enforce_agro_supplier_quote_outreach_link()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $quote_link$
DECLARE
 rfq_status text;
 rfq_version integer;
 rfq_supplier text;
 quote_supplier_normalized text;
 rfq_supplier_normalized text;
BEGIN
 IF TG_OP='UPDATE' AND OLD.outreach_id IS NOT NULL
    AND NEW.outreach_id IS DISTINCT FROM OLD.outreach_id THEN
  RAISE EXCEPTION 'Supplier quote RFQ link is immutable once assigned' USING ERRCODE='55000';
 END IF;
 IF NEW.outreach_id IS NULL THEN
  RETURN NEW;
 END IF;

 SELECT outreach_status,sourcing_spec_version,supplier_name
 INTO rfq_status,rfq_version,rfq_supplier
 FROM public.nodaltra_agro_supplier_outreach
 WHERE tenant_id=NEW.tenant_id AND location_id=NEW.location_id
  AND case_id=NEW.case_id AND outreach_id=NEW.outreach_id
 FOR UPDATE;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Supplier quote RFQ does not exist in the same tenant and case' USING ERRCODE='23503';
 END IF;
 IF rfq_status<>'sent' THEN
  RAISE EXCEPTION 'Supplier quote RFQ must be sent and awaiting a response' USING ERRCODE='23514';
 END IF;
 IF rfq_version<>NEW.sourcing_spec_version THEN
  RAISE EXCEPTION 'Supplier quote RFQ specification version does not match' USING ERRCODE='23514';
 END IF;

 rfq_supplier_normalized:=lower(regexp_replace(
  translate(btrim(rfq_supplier),'ÁÉÍÓÚÜÑáéíóúüñ','AEIOUUNaeiouun'),'\s+',' ','g'));
 quote_supplier_normalized:=lower(regexp_replace(
  translate(btrim(NEW.supplier_name),'ÁÉÍÓÚÜÑáéíóúüñ','AEIOUUNaeiouun'),'\s+',' ','g'));
 IF rfq_supplier_normalized IS DISTINCT FROM quote_supplier_normalized THEN
  RAISE EXCEPTION 'Supplier quote supplier does not match the originating RFQ' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$quote_link$;
REVOKE ALL ON FUNCTION nodaltra_private.enforce_agro_supplier_quote_outreach_link() FROM PUBLIC,anon,authenticated,service_role;

DROP TRIGGER IF EXISTS nodaltra_agro_supplier_quote_outreach_validate ON public.nodaltra_agro_supplier_quotes;
CREATE TRIGGER nodaltra_agro_supplier_quote_outreach_validate
 BEFORE INSERT OR UPDATE OF outreach_id ON public.nodaltra_agro_supplier_quotes
 FOR EACH ROW EXECUTE FUNCTION nodaltra_private.enforce_agro_supplier_quote_outreach_link();

CREATE OR REPLACE FUNCTION nodaltra_private.close_agro_supplier_outreach_on_quote()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $close_outreach$
DECLARE
 rfq_request_sha char(64);
BEGIN
 IF NEW.outreach_id IS NULL THEN
  RETURN NEW;
 END IF;
 IF TG_OP='UPDATE' AND NEW.outreach_id IS NOT DISTINCT FROM OLD.outreach_id THEN
  RETURN NEW;
 END IF;

 UPDATE public.nodaltra_agro_supplier_outreach
 SET outreach_status='responded',responded_at=now(),updated_by=NEW.created_by,
  updated_at=now(),version=version+1
 WHERE tenant_id=NEW.tenant_id AND location_id=NEW.location_id
  AND case_id=NEW.case_id AND outreach_id=NEW.outreach_id
  AND outreach_status='sent'
  AND sourcing_spec_version=NEW.sourcing_spec_version
 RETURNING request_sha256 INTO rfq_request_sha;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Linked RFQ is no longer awaiting a response' USING ERRCODE='23514';
 END IF;

 INSERT INTO public.nodaltra_agro_supplier_outreach_events(
  tenant_id,location_id,case_id,outreach_id,event_id,event_type,before_status,after_status,
  specification_version,request_sha256,details,actor_id
 ) VALUES(
  NEW.tenant_id,NEW.location_id,NEW.case_id,NEW.outreach_id,gen_random_uuid(),
  'outreach_responded','sent','responded',NEW.sourcing_spec_version,rfq_request_sha,
  jsonb_build_object('quoteId',NEW.quote_id::text),NEW.created_by
 );
 RETURN NEW;
END;
$close_outreach$;
REVOKE ALL ON FUNCTION nodaltra_private.close_agro_supplier_outreach_on_quote() FROM PUBLIC,anon,authenticated,service_role;

DROP TRIGGER IF EXISTS nodaltra_agro_supplier_quote_outreach_close ON public.nodaltra_agro_supplier_quotes;
CREATE TRIGGER nodaltra_agro_supplier_quote_outreach_close
 AFTER INSERT OR UPDATE OF outreach_id ON public.nodaltra_agro_supplier_quotes
 FOR EACH ROW EXECUTE FUNCTION nodaltra_private.close_agro_supplier_outreach_on_quote();
