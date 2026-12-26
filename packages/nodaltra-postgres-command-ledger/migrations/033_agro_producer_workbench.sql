-- NODALTRA Agro Producer Workbench v1
-- Unified cases, task checklists, document references and production-cost ledger.
-- File bytes stay outside PostgreSQL; this migration stores metadata and verified references only.

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_workflow_templates (
  workflow_code text NOT NULL CHECK (workflow_code ~ '^[a-z][a-z0-9._-]{2,100}$'),
  version integer NOT NULL CHECK (version > 0),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 180),
  description text NOT NULL DEFAULT '',
  authority text NOT NULL,
  jurisdiction text NOT NULL DEFAULT 'MX',
  state_code text CHECK (state_code IS NULL OR state_code ~ '^MX-[A-Z]{3}$'),
  product_categories text[] NOT NULL DEFAULT '{}',
  official_url text NOT NULL,
  source_published_at date,
  effective_from date,
  effective_until date,
  verified_at timestamptz,
  reviewed_by uuid,
  status text NOT NULL DEFAULT 'reference_only'
    CHECK (status IN ('draft','reference_only','active','archived')),
  rules jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(rules)='object'),
  tasks jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(tasks)='array'),
  limitations text NOT NULL DEFAULT '',
  content_sha256 char(64),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(workflow_code,version),
  CHECK (effective_until IS NULL OR effective_from IS NULL OR effective_until >= effective_from)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_workflow_templates_active
  ON public.nodaltra_agro_workflow_templates(jurisdiction,state_code,status,workflow_code,version DESC);

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_cases (
  tenant_id text NOT NULL, location_id text NOT NULL, case_id uuid NOT NULL,
  case_type text NOT NULL CHECK (case_type IN (
    'government_support','water_rights','energy','insurance','climate_loss','crop_health',
    'animal_health','movement_compliance','finance','commercial','input_supply',
    'labor','security','machinery','other'
  )),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 180),
  description text NOT NULL DEFAULT '',
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN (
    'open','in_progress','waiting_producer','waiting_authority','waiting_third_party',
    'resolved','cancelled'
  )),
  workflow_code text, workflow_version integer, due_at timestamptz, assigned_to uuid,
  linked_entity_type text CHECK (linked_entity_type IS NULL OR linked_entity_type IN (
    'production_unit','production_cycle','production_lot','supply_offer','demand','order','animal','document'
  )),
  linked_entity_id text, idempotency_key text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata)='object'),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz,
  PRIMARY KEY (tenant_id,location_id,case_id),
  FOREIGN KEY (tenant_id,location_id) REFERENCES public.nodaltra_locations(tenant_id,location_id),
  FOREIGN KEY (workflow_code,workflow_version)
    REFERENCES public.nodaltra_agro_workflow_templates(workflow_code,version),
  UNIQUE (tenant_id,location_id,idempotency_key),
  CHECK ((workflow_code IS NULL) = (workflow_version IS NULL)),
  CHECK ((linked_entity_type IS NULL) = (linked_entity_id IS NULL))
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_cases_workqueue
  ON public.nodaltra_agro_cases(tenant_id,location_id,status,priority,due_at,created_at DESC);
CREATE INDEX IF NOT EXISTS nodaltra_agro_cases_assignee
  ON public.nodaltra_agro_cases(tenant_id,location_id,assigned_to,status,due_at);

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_case_tasks (
  tenant_id text NOT NULL, location_id text NOT NULL, case_id uuid NOT NULL, task_id uuid NOT NULL,
  task_code text, title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 180),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','in_progress','blocked','completed','waived')),
  required boolean NOT NULL DEFAULT true, due_at timestamptz, assigned_to uuid,
  sort_order integer NOT NULL DEFAULT 100, depends_on uuid[] NOT NULL DEFAULT '{}',
  evidence_document_ids uuid[] NOT NULL DEFAULT '{}',
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  PRIMARY KEY (tenant_id,location_id,case_id,task_id),
  FOREIGN KEY (tenant_id,location_id,case_id)
    REFERENCES public.nodaltra_agro_cases(tenant_id,location_id,case_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_case_tasks_due
  ON public.nodaltra_agro_case_tasks(tenant_id,location_id,status,due_at,sort_order);

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_case_events (
  tenant_id text NOT NULL, location_id text NOT NULL, case_id uuid NOT NULL,
  event_id uuid NOT NULL, actor_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN (
    'case_created','case_updated','task_created','task_started','task_blocked',
    'task_completed','task_waived','document_linked','document_verified',
    'authority_contacted','case_resolved','case_cancelled','note_added'
  )),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload)='object'),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id,event_id),
  FOREIGN KEY (tenant_id,location_id,case_id)
    REFERENCES public.nodaltra_agro_cases(tenant_id,location_id,case_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_case_events_timeline
  ON public.nodaltra_agro_case_events(tenant_id,location_id,case_id,occurred_at DESC);

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_documents (
  tenant_id text NOT NULL, location_id text NOT NULL, document_id uuid NOT NULL,
  document_type text NOT NULL CHECK (length(trim(document_type)) BETWEEN 2 AND 80),
  file_name text NOT NULL CHECK (length(trim(file_name)) BETWEEN 1 AND 240),
  mime_type text, byte_size bigint CHECK (byte_size IS NULL OR byte_size >= 0),
  issuer text, document_number text, issued_at date, expires_at date,
  storage_mode text NOT NULL DEFAULT 'not_attached'
    CHECK (storage_mode IN ('not_attached','external_reference')),
  storage_ref text,
  sha256 char(64) CHECK (sha256 IS NULL OR sha256 ~ '^[0-9a-f]{64}$'),
  verification_status text NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified','verified','rejected','expired')),
  linked_entity_type text CHECK (linked_entity_type IS NULL OR linked_entity_type IN (
    'case','production_unit','production_cycle','production_lot','animal','supply_offer','order'
  )),
  linked_entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata)='object'),
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id,document_id),
  FOREIGN KEY (tenant_id,location_id) REFERENCES public.nodaltra_locations(tenant_id,location_id),
  CHECK ((storage_mode='external_reference') = (storage_ref IS NOT NULL)),
  CHECK ((linked_entity_type IS NULL) = (linked_entity_id IS NULL)),
  CHECK (expires_at IS NULL OR issued_at IS NULL OR expires_at >= issued_at)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_documents_expiry
  ON public.nodaltra_agro_documents(tenant_id,location_id,expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS nodaltra_agro_documents_type
  ON public.nodaltra_agro_documents(tenant_id,location_id,document_type,created_at DESC);

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_cost_entries (
  tenant_id text NOT NULL, location_id text NOT NULL, cost_entry_id uuid NOT NULL,
  production_unit_id uuid, production_cycle_id uuid, production_lot_id uuid,
  expense_type text NOT NULL CHECK (expense_type IN (
    'seed','fertilizer','crop_protection','feed','veterinary','labor','machinery',
    'fuel','electricity','water','irrigation','packaging','storage','transport',
    'rent','insurance','finance','repair','other'
  )),
  description text NOT NULL CHECK (length(trim(description)) BETWEEN 1 AND 240),
  quantity numeric(20,6) CHECK (quantity IS NULL OR quantity >= 0),
  quantity_unit text, amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL DEFAULT 'MXN' CHECK (currency ~ '^[A-Z]{3}$'),
  supplier_name text, invoice_reference text, occurred_at date NOT NULL,
  document_id uuid, idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 12 AND 180),
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id,cost_entry_id),
  UNIQUE (tenant_id,location_id,idempotency_key),
  FOREIGN KEY (tenant_id,location_id,production_unit_id)
    REFERENCES public.nodaltra_agro_production_units(tenant_id,location_id,production_unit_id),
  FOREIGN KEY (tenant_id,location_id,production_cycle_id)
    REFERENCES public.nodaltra_agro_production_cycles(tenant_id,location_id,production_cycle_id),
  FOREIGN KEY (tenant_id,location_id,production_lot_id)
    REFERENCES public.nodaltra_agro_lots(tenant_id,location_id,production_lot_id),
  FOREIGN KEY (tenant_id,location_id,document_id)
    REFERENCES public.nodaltra_agro_documents(tenant_id,location_id,document_id),
  CHECK (num_nonnulls(production_cycle_id,production_lot_id) <= 1)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_cost_entries_cycle
  ON public.nodaltra_agro_cost_entries(tenant_id,location_id,production_cycle_id,occurred_at DESC);
CREATE INDEX IF NOT EXISTS nodaltra_agro_cost_entries_date
  ON public.nodaltra_agro_cost_entries(tenant_id,location_id,occurred_at DESC);

DO $policies$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'nodaltra_agro_cases','nodaltra_agro_case_tasks','nodaltra_agro_case_events',
    'nodaltra_agro_documents','nodaltra_agro_cost_entries'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format('DROP POLICY IF EXISTS nodaltra_agro_workbench_scope ON public.%I',t);
    EXECUTE format(
      'CREATE POLICY nodaltra_agro_workbench_scope ON public.%I USING (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true)) WITH CHECK (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true))',
      t
    );
  END LOOP;
END
$policies$;

ALTER TABLE public.nodaltra_agro_workflow_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_workflow_templates FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_agro_workflow_template_read ON public.nodaltra_agro_workflow_templates;
CREATE POLICY nodaltra_agro_workflow_template_read ON public.nodaltra_agro_workflow_templates
  FOR SELECT USING (status IN ('reference_only','active','archived'));
REVOKE ALL ON public.nodaltra_agro_workflow_templates FROM PUBLIC;
GRANT SELECT ON public.nodaltra_agro_workflow_templates TO nodaltra_app;

GRANT SELECT,INSERT,UPDATE ON
  public.nodaltra_agro_cases, public.nodaltra_agro_case_tasks,
  public.nodaltra_agro_documents, public.nodaltra_agro_cost_entries
TO nodaltra_app;
GRANT SELECT,INSERT ON public.nodaltra_agro_case_events TO nodaltra_app;

INSERT INTO public.nodaltra_role_permissions(tenant_id,role_id,permission_code)
SELECT tenant_id,role_id,'agro.read' FROM public.nodaltra_roles
WHERE code IN ('owner','manager','operator','viewer','quality_inspector') ON CONFLICT DO NOTHING;
INSERT INTO public.nodaltra_role_permissions(tenant_id,role_id,permission_code)
SELECT tenant_id,role_id,'agro.manage' FROM public.nodaltra_roles
WHERE code IN ('owner','manager','operator') ON CONFLICT DO NOTHING;

INSERT INTO public.nodaltra_roles(tenant_id,role_id,code,name,is_system)
SELECT t.tenant_id,gen_random_uuid(),'quality_inspector','Inspector de calidad',true
FROM public.nodaltra_tenants t
WHERE NOT EXISTS (SELECT 1 FROM public.nodaltra_roles r WHERE r.tenant_id=t.tenant_id AND r.code='quality_inspector')
ON CONFLICT DO NOTHING;
INSERT INTO public.nodaltra_role_permissions(tenant_id,role_id,permission_code)
SELECT tenant_id,role_id,'agro.quality.verify' FROM public.nodaltra_roles
WHERE code='quality_inspector' ON CONFLICT DO NOTHING;

INSERT INTO public.nodaltra_agro_workflow_templates
(workflow_code,version,title,description,authority,jurisdiction,official_url,source_published_at,effective_from,effective_until,status,rules,tasks,limitations)
VALUES
('mx.programa_produccion_bienestar',1,'Producción para el Bienestar — expediente de incorporación',
 'Checklist documental de referencia para preparar una consulta o incorporación. Los avisos regionales y la suficiencia presupuestaria determinan la atención.',
 'Secretaría de Agricultura y Desarrollo Rural','MX',
 'https://www.gob.mx/agricultura/documentos/procedimiento-operativo-para-la-incorporacion-de-personas-productoras-al-padron-del-programa-produccion-para-el-bienestar-2026',
 DATE '2026-01-27',DATE '2026-01-01',DATE '2026-12-31','reference_only',
 '{"requires_current_notice":true,"eligibility_is_official_decision":true,"program_year":2026}'::jsonb,
 '[{"code":"verify_current_notice","title":"Verificar aviso de incorporación vigente","required":true},{"code":"prepare_identity","title":"Preparar identificación y CURP","required":true},{"code":"prepare_production_proof","title":"Preparar evidencia de actividad productiva","required":true},{"code":"confirm_window","title":"Confirmar ventanilla, región y periodo con la autoridad","required":true},{"code":"save_receipt","title":"Guardar acuse oficial de recepción","required":true}]'::jsonb,
 'Referencia 2026. No garantiza elegibilidad, apertura de ventanilla ni suficiencia presupuestaria. Revalidar reglas, aviso, cultivo, región y periodo antes de usar.'),
('mx.peua.electricidad_agricola_2027',1,'PEUA 2027 — inscripción y continuidad del subsidio eléctrico',
 'Checklist histórico para conservar evidencia del trámite de inscripción, reinscripción o reincorporación.',
 'AGRICULTURA / CONAGUA / CFE','MX',
 'https://www.gob.mx/agricultura/prensa/llama-agricultura-a-realizar-tramites-del-peua-a-mas-tardar-el-18-de-diciembre?idiom=es',
 DATE '2026-12-09',DATE '2026-11-03',DATE '2026-12-18','archived',
 '{"program_year":2027,"deadline_passed":true,"retroactive_effect_after_deadline":false}'::jsonb,
 '[{"code":"check_padron","title":"Verificar estado en padrón PEUA 2026","required":true},{"code":"check_water_right","title":"Verificar título o constancia de trámite aplicable","required":true},{"code":"keep_receipt","title":"Conservar comprobante de inscripción o reincorporación","required":true}]'::jsonb,
 'Plazo publicado hasta el 18-12-2026; al 25-12-2026 esa fecha ya transcurrió. No anunciar el trámite como abierto ni prometer retroactividad. Confirmar nueva disposición oficial.'),
('mx.conagua.derechos_agua',1,'Derechos de agua — expediente y seguimiento documental',
 'Organiza títulos, volúmenes, vigencias, solicitudes, prórrogas y evidencias para seguimiento con CONAGUA.',
 'Comisión Nacional del Agua','MX',
 'https://app.conagua.gob.mx/consultarepda.aspx',NULL,NULL,NULL,'reference_only',
 '{"official_resolution_required":true,"repda_is_reference_not_certificate":true}'::jsonb,
 '[{"code":"capture_title","title":"Registrar datos del título o concesión","required":true},{"code":"check_repda","title":"Consultar coincidencia en REPDA","required":true},{"code":"check_expiry","title":"Revisar vigencia y plazos aplicables","required":true},{"code":"prepare_submission","title":"Preparar expediente y confirmar trámite oficial","required":true},{"code":"save_receipt","title":"Guardar acuse y resolución cuando exista","required":true}]'::jsonb,
 'La consulta pública no sustituye título, constancia ni resolución oficial. No calcular ni garantizar derechos de extracción.'),
('mx.senasica.movilizacion_nacional',1,'Movilización nacional — requisitos fitozoosanitarios',
 'Guía de preparación del expediente de movilización según producto, origen, destino y disposiciones vigentes.',
 'SENASICA','MX',
 'https://sistemasssl.senasica.gob.mx/SINACAMWeb/pages/consulta/requisitos/inicio.xhtml',NULL,NULL,NULL,'reference_only',
 '{"route_and_product_specific":true,"certificate_may_be_required":true}'::jsonb,
 '[{"code":"identify_product","title":"Identificar producto, especie y presentación","required":true},{"code":"identify_route","title":"Indicar origen y destino","required":true},{"code":"check_requirements","title":"Consultar requisitos oficiales en SINACAM","required":true},{"code":"prepare_certificate","title":"Preparar documentos para el certificado o aviso aplicable","required":true},{"code":"save_document","title":"Registrar certificado o aviso autorizado","required":true}]'::jsonb,
 'Los requisitos dependen de origen, destino, mercancía y situación sanitaria. NODALTRA prepara y da seguimiento; SENASICA determina y emite el documento oficial.')
ON CONFLICT (workflow_code,version) DO NOTHING;



-- Cross-tenant matching and order creation run only inside constrained,
-- security-definer functions. Application queries must not bypass RLS by
-- reading another tenant's supply tables directly.
CREATE OR REPLACE FUNCTION public.nodaltra_agro_match_demand(
  p_buyer_tenant_id text,
  p_buyer_location_id text,
  p_demand_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_matches integer := 0;
BEGIN
  IF current_setting('app.tenant_id', true) IS DISTINCT FROM p_buyer_tenant_id
     OR current_setting('app.location_id', true) IS DISTINCT FROM p_buyer_location_id THEN
    RAISE EXCEPTION 'Agro matching scope mismatch' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.nodaltra_agro_demand_requests d
    WHERE d.buyer_tenant_id=p_buyer_tenant_id
      AND d.buyer_location_id=p_buyer_location_id
      AND d.demand_id=p_demand_id
      AND d.status IN ('open','partially_fulfilled')
  ) THEN
    RAISE EXCEPTION 'Demand not found or not open' USING ERRCODE = 'P0002';
  END IF;

  WITH d AS (
    SELECT * FROM public.nodaltra_agro_demand_requests
    WHERE buyer_tenant_id=p_buyer_tenant_id
      AND buyer_location_id=p_buyer_location_id
      AND demand_id=p_demand_id
  ), candidates AS (
    SELECT o.seller_tenant_id,o.seller_location_id,o.supply_offer_id,
      LEAST(100,(
        CASE WHEN d.product_code IS NOT NULL AND o.product_code=d.product_code THEN 45 ELSE 35 END
        + CASE WHEN o.quantity_available >= d.quantity_requested-d.quantity_committed-d.quantity_fulfilled THEN 20 ELSE 10 END
        + CASE WHEN d.target_price_minor IS NULL THEN 5 WHEN o.price_minor<=d.target_price_minor THEN 20 ELSE 0 END
        + CASE WHEN o.quality_status='verified' THEN 10 WHEN o.quality_status='conditional' THEN 5 ELSE 0 END
        + CASE WHEN o.state_code=d.destination_state_code THEN 5 ELSE 0 END
      ))::numeric(5,2) AS score,
      jsonb_build_object(
        'productMatch',CASE WHEN d.product_code IS NOT NULL AND o.product_code=d.product_code THEN 'exact_code' ELSE 'category_and_name' END,
        'volumeAvailable',o.quantity_available,
        'targetPriceMinor',d.target_price_minor,
        'offerPriceMinor',o.price_minor,
        'qualityStatus',o.quality_status,
        'sameState',o.state_code=d.destination_state_code
      ) AS breakdown
    FROM d
    JOIN public.nodaltra_agro_supply_offers o
      ON o.product_category=d.product_category
      AND o.quantity_unit=d.quantity_unit
      AND o.currency=d.currency
      AND (d.product_code IS NULL OR o.product_code=d.product_code)
      AND o.status='published'
      AND o.quantity_available>=o.minimum_quantity
      AND (o.delivery_until IS NULL OR d.delivery_from IS NULL OR o.delivery_until>=d.delivery_from)
      AND (o.delivery_from IS NULL OR d.delivery_until IS NULL OR o.delivery_from<=d.delivery_until)
  )
  INSERT INTO public.nodaltra_agro_matches
    (buyer_tenant_id,buyer_location_id,match_id,demand_id,seller_tenant_id,seller_location_id,
     supply_offer_id,match_score,score_breakdown,status)
  SELECT p_buyer_tenant_id,p_buyer_location_id,gen_random_uuid(),p_demand_id,
    seller_tenant_id,seller_location_id,supply_offer_id,score,breakdown,'suggested'
  FROM candidates
  ON CONFLICT (buyer_tenant_id,buyer_location_id,demand_id,supply_offer_id)
  DO UPDATE SET match_score=EXCLUDED.match_score,
    score_breakdown=EXCLUDED.score_breakdown,updated_at=now()
  WHERE public.nodaltra_agro_matches.status='suggested';

  GET DIAGNOSTICS v_matches = ROW_COUNT;
  RETURN jsonb_build_object('demandId',p_demand_id,'matchesCreated',v_matches);
END;
$$;

CREATE OR REPLACE FUNCTION public.nodaltra_agro_create_order_from_match(
  p_buyer_tenant_id text,
  p_buyer_location_id text,
  p_match_id uuid,
  p_quantity numeric,
  p_idempotency_key text,
  p_buyer_note text,
  p_created_by uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_existing record;
  v_item record;
  v_demand record;
  v_order_id uuid;
  v_line_id uuid;
  v_reservation_id uuid;
  v_total_minor bigint;
BEGIN
  IF current_setting('app.tenant_id', true) IS DISTINCT FROM p_buyer_tenant_id
     OR current_setting('app.location_id', true) IS DISTINCT FROM p_buyer_location_id THEN
    RAISE EXCEPTION 'Agro order scope mismatch' USING ERRCODE = '42501';
  END IF;
  IF p_quantity IS NULL OR p_quantity<=0
     OR p_idempotency_key IS NULL OR length(p_idempotency_key)<12
     OR p_created_by IS NULL THEN
    RAISE EXCEPTION 'Invalid order input' USING ERRCODE = '22023';
  END IF;

  SELECT o.order_id,o.status,o.total_minor,o.currency
  INTO v_existing
  FROM public.nodaltra_b2b_orders o
  WHERE o.buyer_tenant_id=p_buyer_tenant_id
    AND o.buyer_location_id=p_buyer_location_id
    AND o.idempotency_key=p_idempotency_key;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'orderId',v_existing.order_id,'status',v_existing.status,
      'totalMinor',v_existing.total_minor,'currency',v_existing.currency,
      'replayed',true
    );
  END IF;

  SELECT m.demand_id,m.seller_tenant_id,m.seller_location_id,m.supply_offer_id,
    o.listing_id,o.product_name,o.product_category,o.product_code,o.quantity_unit,
    o.price_minor,o.currency,o.minimum_quantity,o.quantity_available,
    l.status AS lot_status,b.title
  INTO v_item
  FROM public.nodaltra_agro_matches m
  JOIN public.nodaltra_agro_supply_offers o
    ON o.seller_tenant_id=m.seller_tenant_id
    AND o.seller_location_id=m.seller_location_id
    AND o.supply_offer_id=m.supply_offer_id
  JOIN public.nodaltra_agro_lots l
    ON l.tenant_id=o.seller_tenant_id
    AND l.location_id=o.seller_location_id
    AND l.production_lot_id=o.production_lot_id
  JOIN public.nodaltra_b2b_listings b
    ON b.tenant_id=o.seller_tenant_id
    AND b.location_id=o.seller_location_id
    AND b.listing_id=o.listing_id
  WHERE m.buyer_tenant_id=p_buyer_tenant_id
    AND m.buyer_location_id=p_buyer_location_id
    AND m.match_id=p_match_id
    AND m.status='suggested'
    AND o.status='published'
    AND b.published=true
    AND b.status='active'
  FOR UPDATE OF m,o,l,b;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match not available' USING ERRCODE = 'P0002';
  END IF;
  IF v_item.seller_tenant_id=p_buyer_tenant_id THEN
    RAISE EXCEPTION 'Self trade not allowed' USING ERRCODE = '23514';
  END IF;
  IF p_quantity<v_item.minimum_quantity OR p_quantity>v_item.quantity_available THEN
    RAISE EXCEPTION 'Requested quantity unavailable' USING ERRCODE = '23514';
  END IF;
  IF v_item.lot_status IN ('quarantined','recalled','expired','closed') THEN
    RAISE EXCEPTION 'Lot not sellable' USING ERRCODE = '23514';
  END IF;

  SELECT d.quantity_requested,d.quantity_committed,d.quantity_fulfilled,
    d.quantity_unit,d.currency
  INTO v_demand
  FROM public.nodaltra_agro_demand_requests d
  WHERE d.buyer_tenant_id=p_buyer_tenant_id
    AND d.buyer_location_id=p_buyer_location_id
    AND d.demand_id=v_item.demand_id
  FOR UPDATE;

  IF NOT FOUND
    OR v_demand.quantity_unit<>v_item.quantity_unit
    OR v_demand.currency<>v_item.currency
    OR v_demand.quantity_requested-v_demand.quantity_committed-v_demand.quantity_fulfilled<p_quantity THEN
    RAISE EXCEPTION 'Demand no longer eligible' USING ERRCODE = '23514';
  END IF;

  v_order_id:=gen_random_uuid();
  v_line_id:=gen_random_uuid();
  v_total_minor:=round(p_quantity::numeric*v_item.price_minor::numeric)::bigint;

  INSERT INTO public.nodaltra_b2b_orders
    (buyer_tenant_id,buyer_location_id,seller_tenant_id,seller_location_id,
     order_id,listing_id,status,item_snapshot,quantity,unit_price_minor,total_minor,
     currency,idempotency_key,buyer_note,created_by)
  VALUES
    (p_buyer_tenant_id,p_buyer_location_id,v_item.seller_tenant_id,v_item.seller_location_id,
     v_order_id,v_item.listing_id,'submitted',
     jsonb_build_object('title',v_item.title,'productName',v_item.product_name,
       'productCategory',v_item.product_category,'productCode',v_item.product_code,
       'unit',v_item.quantity_unit,'priceMinor',v_item.price_minor,'currency',v_item.currency),
     p_quantity,v_item.price_minor,v_total_minor,v_item.currency,
     p_idempotency_key,p_buyer_note,p_created_by);

  INSERT INTO public.nodaltra_b2b_order_lines
    (buyer_tenant_id,buyer_location_id,seller_tenant_id,seller_location_id,
     order_id,line_id,listing_id,title_snapshot,quantity,unit,unit_price_minor,line_total_minor,currency)
  VALUES
    (p_buyer_tenant_id,p_buyer_location_id,v_item.seller_tenant_id,v_item.seller_location_id,
     v_order_id,v_line_id,v_item.listing_id,v_item.product_name,p_quantity,
     v_item.quantity_unit,v_item.price_minor,v_total_minor,v_item.currency);

  SELECT public.nodaltra_agro_reserve_order(
    p_buyer_tenant_id,p_buyer_location_id,v_order_id,v_item.listing_id,
    p_quantity,v_item.demand_id,p_match_id
  ) INTO v_reservation_id;
  IF v_reservation_id IS NULL THEN
    RAISE EXCEPTION 'Inventory reservation failed' USING ERRCODE = '23514';
  END IF;

  RETURN jsonb_build_object(
    'orderId',v_order_id,'status','submitted','totalMinor',v_total_minor,
    'currency',v_item.currency,'reservationId',v_reservation_id,'replayed',false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.nodaltra_agro_match_demand(text,text,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.nodaltra_agro_create_order_from_match(text,text,uuid,numeric,text,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.nodaltra_agro_match_demand(text,text,uuid) TO nodaltra_app;
GRANT EXECUTE ON FUNCTION public.nodaltra_agro_create_order_from_match(text,text,uuid,numeric,text,text,uuid) TO nodaltra_app;
