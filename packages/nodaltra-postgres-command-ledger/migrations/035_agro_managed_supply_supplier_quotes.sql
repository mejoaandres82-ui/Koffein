-- NODALTRA Managed Supply supplier quote ledger.
-- Additive schema; case-scoped, tenant/location isolated, human verification required.

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_supplier_quotes (
 tenant_id text NOT NULL,
 location_id text NOT NULL,
 case_id uuid NOT NULL,
 quote_id uuid NOT NULL,
 supplier_name text NOT NULL CHECK(length(trim(supplier_name)) BETWEEN 1 AND 180),
 source_type text NOT NULL CHECK(source_type IN ('producer_network','referral','direct_outreach','supplier_submission','other')),
 supplier_contact text,
 supplier_verification_status text NOT NULL DEFAULT 'declared'
  CHECK(supplier_verification_status IN ('declared','under_review','verified','rejected')),
 verification_notes text,
 verification_evidence jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(verification_evidence)='array'),
 verified_by uuid,
 verified_at timestamptz,
 product_name text NOT NULL CHECK(length(trim(product_name)) BETWEEN 1 AND 180),
 product_code text,
 quantity numeric(20,6) NOT NULL CHECK(quantity>0),
 quantity_unit text NOT NULL CHECK(length(trim(quantity_unit)) BETWEEN 1 AND 30),
 unit_price_minor bigint NOT NULL CHECK(unit_price_minor>0),
 currency char(3) NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 packaging text,
 minimum_quantity numeric(20,6) CHECK(minimum_quantity IS NULL OR minimum_quantity>0),
 freight_minor bigint CHECK(freight_minor IS NULL OR freight_minor>=0),
 other_costs_minor bigint CHECK(other_costs_minor IS NULL OR other_costs_minor>=0),
 lead_time_days integer CHECK(lead_time_days IS NULL OR lead_time_days BETWEEN 0 AND 3650),
 delivery_from date,
 delivery_until date,
 quote_valid_until date,
 comparison_status text NOT NULL DEFAULT 'received'
  CHECK(comparison_status IN ('received','shortlisted','selected','rejected')),
 buyer_approval_reference text,
 buyer_approved_by uuid,
 buyer_approved_at timestamptz,
 notes text,
 evidence jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(evidence)='array'),
 idempotency_key text NOT NULL CHECK(length(idempotency_key) BETWEEN 12 AND 180),
 request_sha256 char(64) NOT NULL CHECK(request_sha256 ~ '^[0-9a-f]{64}$'),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_by uuid NOT NULL,
 updated_by uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,quote_id),
 UNIQUE(tenant_id,location_id,case_id,idempotency_key),
 FOREIGN KEY(tenant_id,location_id,case_id)
  REFERENCES public.nodaltra_agro_cases(tenant_id,location_id,case_id) ON DELETE RESTRICT,
 CHECK(delivery_until IS NULL OR delivery_from IS NULL OR delivery_until>=delivery_from),
 CHECK(
  (supplier_verification_status='verified' AND verified_by IS NOT NULL AND verified_at IS NOT NULL)
  OR (supplier_verification_status<>'verified' AND verified_by IS NULL AND verified_at IS NULL)
 ),
 CHECK(
  (comparison_status='selected' AND supplier_verification_status='verified'
   AND buyer_approval_reference IS NOT NULL AND buyer_approved_by IS NOT NULL AND buyer_approved_at IS NOT NULL)
  OR (comparison_status<>'selected' AND buyer_approval_reference IS NULL
   AND buyer_approved_by IS NULL AND buyer_approved_at IS NULL)
 ),
 CHECK(buyer_approval_reference IS NULL OR buyer_approval_reference ~ '^https://')
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_supplier_quotes_case_status
 ON public.nodaltra_agro_supplier_quotes(tenant_id,location_id,case_id,comparison_status,created_at DESC);
CREATE INDEX IF NOT EXISTS nodaltra_agro_supplier_quotes_supplier
 ON public.nodaltra_agro_supplier_quotes(tenant_id,location_id,lower(supplier_name),created_at DESC);

ALTER TABLE public.nodaltra_agro_supplier_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_supplier_quotes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_agro_supplier_quotes_scope ON public.nodaltra_agro_supplier_quotes;
CREATE POLICY nodaltra_agro_supplier_quotes_scope ON public.nodaltra_agro_supplier_quotes
 USING(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));
REVOKE ALL ON public.nodaltra_agro_supplier_quotes FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON public.nodaltra_agro_supplier_quotes TO nodaltra_app;

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_supplier_quote_events (
 tenant_id text NOT NULL,
 location_id text NOT NULL,
 case_id uuid NOT NULL,
 quote_id uuid NOT NULL,
 event_id uuid NOT NULL,
 event_type text NOT NULL CHECK(event_type IN ('quote_received','supplier_verification_changed','comparison_status_changed')),
 before_status text,
 after_status text,
 details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(details)='object'),
 actor_id uuid NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,event_id),
 FOREIGN KEY(tenant_id,location_id,quote_id)
  REFERENCES public.nodaltra_agro_supplier_quotes(tenant_id,location_id,quote_id) ON DELETE RESTRICT,
 FOREIGN KEY(tenant_id,location_id,case_id)
  REFERENCES public.nodaltra_agro_cases(tenant_id,location_id,case_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_supplier_quote_events_timeline
 ON public.nodaltra_agro_supplier_quote_events(tenant_id,location_id,case_id,quote_id,occurred_at DESC);
ALTER TABLE public.nodaltra_agro_supplier_quote_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_supplier_quote_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_agro_supplier_quote_events_scope ON public.nodaltra_agro_supplier_quote_events;
CREATE POLICY nodaltra_agro_supplier_quote_events_scope ON public.nodaltra_agro_supplier_quote_events
 USING(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));
REVOKE ALL ON public.nodaltra_agro_supplier_quote_events FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON public.nodaltra_agro_supplier_quote_events TO nodaltra_app;

CREATE OR REPLACE FUNCTION nodaltra_private.reject_agro_supplier_quote_event_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $reject$
BEGIN
 RAISE EXCEPTION 'Supplier quote history is append-only' USING ERRCODE='55000';
END;
$reject$;
REVOKE ALL ON FUNCTION nodaltra_private.reject_agro_supplier_quote_event_mutation() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS nodaltra_agro_supplier_quote_events_append_only ON public.nodaltra_agro_supplier_quote_events;
CREATE TRIGGER nodaltra_agro_supplier_quote_events_append_only
 BEFORE UPDATE OR DELETE ON public.nodaltra_agro_supplier_quote_events
 FOR EACH ROW EXECUTE FUNCTION nodaltra_private.reject_agro_supplier_quote_event_mutation();
