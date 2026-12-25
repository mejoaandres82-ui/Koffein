-- NODALTRA Agro integrity hardening.
-- All changes are additive and must be applied only after ledger 022-033 is reconciled.

-- 1. Private database functions. SECURITY DEFINER routines are never exposed
-- through Supabase's public Data API schema.
CREATE SCHEMA IF NOT EXISTS nodaltra_private;
ALTER SCHEMA nodaltra_private OWNER TO postgres;
REVOKE ALL ON SCHEMA nodaltra_private FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA nodaltra_private TO nodaltra_app;

-- 2. Generic, transaction-scoped idempotency. The caller writes the result
-- before COMMIT; concurrent retries wait on the unique key and receive the
-- exact prior result. Reusing a key with a different payload is rejected.
CREATE TABLE IF NOT EXISTS public.nodaltra_agro_idempotency (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  operation_code text NOT NULL CHECK (operation_code ~ '^[a-z][a-z0-9._-]{2,80}$'),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 12 AND 180),
  request_sha256 char(64) NOT NULL CHECK (request_sha256 ~ '^[0-9a-f]{64}$'),
  response jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(response)='object'),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,location_id,operation_code,idempotency_key),
  FOREIGN KEY (tenant_id,location_id)
    REFERENCES public.nodaltra_locations(tenant_id,location_id)
);
ALTER TABLE public.nodaltra_agro_idempotency ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_idempotency FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_agro_idempotency_scope ON public.nodaltra_agro_idempotency;
CREATE POLICY nodaltra_agro_idempotency_scope ON public.nodaltra_agro_idempotency
  USING (tenant_id=current_setting('app.tenant_id',true)
     AND location_id=current_setting('app.location_id',true))
  WITH CHECK (tenant_id=current_setting('app.tenant_id',true)
     AND location_id=current_setting('app.location_id',true));
REVOKE ALL ON public.nodaltra_agro_idempotency FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON public.nodaltra_agro_idempotency TO nodaltra_app;

-- 2b. Intelligence rule catalogue and append-only assessments.
CREATE TABLE IF NOT EXISTS public.nodaltra_agro_rule_catalog (
 rule_code text PRIMARY KEY CHECK(rule_code ~ '^[A-Z][A-Z0-9]{1,7}-[0-9]{3}$'),
 domain text NOT NULL,description text NOT NULL,
 default_severity text NOT NULL CHECK(default_severity IN ('block','review','warning','info')),
 rule_version text NOT NULL,
 execution_status text NOT NULL DEFAULT 'planned' CHECK(execution_status IN ('enforced','advisory','planned')),
 active boolean NOT NULL DEFAULT true,updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.nodaltra_agro_rule_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_rule_catalog FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_agro_rule_catalog_read ON public.nodaltra_agro_rule_catalog;
CREATE POLICY nodaltra_agro_rule_catalog_read ON public.nodaltra_agro_rule_catalog
 FOR SELECT TO nodaltra_app USING(true);
REVOKE ALL ON public.nodaltra_agro_rule_catalog FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.nodaltra_agro_rule_catalog TO nodaltra_app;

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_intelligence_runs (
 tenant_id text NOT NULL,location_id text NOT NULL,run_id uuid NOT NULL,
 operation_code text NOT NULL,input_sha256 char(64) NOT NULL CHECK(input_sha256 ~ '^[0-9a-f]{64}$'),
 capture_mode text NOT NULL DEFAULT 'structured_form' CHECK(capture_mode IN ('structured_form','natural_language','official_import','sensor_ingest')),
 engine_version text NOT NULL,rule_set_version text NOT NULL,
 status text NOT NULL CHECK(status IN ('blocked','needs_completion','requires_review','ready_for_confirmation','registered')),
 findings jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(findings)='array'),
 proposed_record jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(proposed_record)='object'),
 resulting_record_id uuid,actor_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,run_id),
 FOREIGN KEY(tenant_id,location_id) REFERENCES public.nodaltra_locations(tenant_id,location_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_intelligence_recent
 ON public.nodaltra_agro_intelligence_runs(tenant_id,location_id,created_at DESC);
ALTER TABLE public.nodaltra_agro_intelligence_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_intelligence_runs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_agro_intelligence_scope ON public.nodaltra_agro_intelligence_runs;
CREATE POLICY nodaltra_agro_intelligence_scope ON public.nodaltra_agro_intelligence_runs
 USING(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));
REVOKE ALL ON public.nodaltra_agro_intelligence_runs FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON public.nodaltra_agro_intelligence_runs TO nodaltra_app;

CREATE OR REPLACE FUNCTION nodaltra_private.reject_agro_intelligence_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $reject$
BEGIN
 RAISE EXCEPTION 'Agro intelligence history is append-only' USING ERRCODE='55000';
END;
$reject$;
REVOKE ALL ON FUNCTION nodaltra_private.reject_agro_intelligence_mutation() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS nodaltra_agro_intelligence_append_only ON public.nodaltra_agro_intelligence_runs;
CREATE TRIGGER nodaltra_agro_intelligence_append_only BEFORE UPDATE OR DELETE
 ON public.nodaltra_agro_intelligence_runs FOR EACH ROW
 EXECUTE FUNCTION nodaltra_private.reject_agro_intelligence_mutation();

INSERT INTO public.nodaltra_agro_rule_catalog(rule_code,domain,description,default_severity,rule_version,execution_status)
VALUES
('ID-001','Identidad','Cada registro se vincula a organización, ubicación y autor autenticados.','block','agro-rules-1.0.0','enforced'),
('ID-002','Identidad','Los códigos de unidad productiva y lote no pueden duplicarse dentro de su organización y ubicación.','block','agro-rules-1.0.0','enforced'),
('SRC-001','Procedencia','Cada captura conserva quién la registró, cuándo y mediante qué canal.','block','agro-rules-1.0.0','enforced'),
('SRC-002','Procedencia','Una declaración del productor no equivale a un documento oficial verificado.','review','agro-rules-1.0.0','advisory'),
('QTY-001','Cantidades','Las cantidades deben ser numéricas y positivas, salvo operaciones que admitan cero.','block','agro-rules-1.0.0','enforced'),
('QTY-002','Cantidades','Los decimales no pueden superar la precisión realmente almacenada.','block','agro-rules-1.0.0','enforced'),
('QTY-003','Cantidades','La unidad debe ser explícita y homogénea entre ciclo, lote, oferta, demanda y pedido.','block','agro-rules-1.0.0','enforced'),
('QTY-004','Cantidades','No se convierten costales, cajas, bultos o pacas sin definir su equivalencia.','review','agro-rules-1.0.0','advisory'),
('STK-001','Inventario','Disponible + reservado + vendido + perdido nunca supera lo producido.','block','agro-rules-1.0.0','enforced'),
('STK-002','Inventario','Una merma descuenta el inventario disponible en la misma transacción.','block','agro-rules-1.0.0','enforced'),
('STK-003','Inventario','Una oferta no puede exceder el inventario no reservado del lote.','block','agro-rules-1.0.0','enforced'),
('STK-004','Inventario','Una reserva concurrente no puede vender dos veces la misma cantidad.','block','agro-rules-1.0.0','enforced'),
('DATE-001','Fechas','Las fechas deben existir y usar formatos admitidos.','block','agro-rules-1.0.0','enforced'),
('DATE-002','Fechas','Producción, cosecha, caducidad y entrega deben respetar su secuencia.','block','agro-rules-1.0.0','enforced'),
('DATE-003','Fechas','Una observación ocurrida no puede fecharse en el futuro.','block','agro-rules-1.0.0','enforced'),
('GEO-001','Geografía','El estado debe pertenecer al catálogo de las 32 entidades federativas.','block','agro-rules-1.0.0','enforced'),
('GEO-002','Geografía','Código y nombre de estado/municipio no pueden contradecirse.','block','agro-rules-1.0.0','enforced'),
('GEO-003','Geografía','El origen del lote se hereda de la unidad productiva, no del texto libre.','block','agro-rules-1.0.0','enforced'),
('PROD-001','Producción','La categoría debe ser compatible con el sistema productivo.','block','agro-rules-1.0.0','enforced'),
('PROD-002','Producción','Un ciclo y su lote deben pertenecer a la misma unidad productiva.','block','agro-rules-1.0.0','enforced'),
('PROD-003','Producción','Unidades, ciclos y lotes inactivos no reciben operaciones nuevas.','block','agro-rules-1.0.0','enforced'),
('LOSS-001','Mermas','La cantidad perdida no puede exceder la existencia disponible.','block','agro-rules-1.0.0','enforced'),
('LOSS-002','Mermas','Una clave de idempotencia no puede generar dos eventos de pérdida.','block','agro-rules-1.0.0','enforced'),
('COST-001','Costos','Los importes se almacenan en unidades monetarias menores enteras.','block','agro-rules-1.0.0','enforced'),
('COST-002','Costos','Un costo vinculado a ciclo/lote también identifica su unidad productiva.','block','agro-rules-1.0.0','enforced'),
('COST-003','Costos','Reintentar una captura no duplica un gasto.','block','agro-rules-1.0.0','enforced'),
('DOC-001','Documentos','Un metadato o URL no demuestra que un archivo exista, sea privado o auténtico.','review','agro-rules-1.0.0','advisory'),
('DOC-002','Documentos','Un documento requiere archivo, hash y emisor comprobables para marcarse verificado.','block','agro-rules-1.0.0','planned'),
('QUAL-001','Calidad','No se publica una oferta sin inspección aprobada, evidencia y lote vigente.','block','agro-rules-1.0.0','advisory'),
('QUAL-002','Calidad','Una inspección fallida o condicional no se transforma en aprobada por texto libre.','block','agro-rules-1.0.0','enforced'),
('B2B-001','Comercial','Una coincidencia requiere producto y unidad compatibles; categoría sola no basta.','block','agro-rules-1.0.0','enforced'),
('B2B-002','Comercial','No se permite auto-compraventa dentro de la misma organización.','block','agro-rules-1.0.0','enforced'),
('B2B-003','Comercial','Precio, moneda, cantidad, mínimo y vigencia se comprueban al reservar.','block','agro-rules-1.0.0','enforced'),
('B2B-004','Comercial','Pedido, reserva e inventario se actualizan atómicamente.','block','agro-rules-1.0.0','enforced'),
('B2B-005','Comercial','Rechazo libera reserva y recepción confirma venta una sola vez.','block','agro-rules-1.0.0','enforced'),
('ANM-001','Pecuaria','Cada animal requiere identificador único, especie, ubicación, fecha y autor.','block','agro-rules-1.0.0','planned'),
('ANM-002','Pecuaria','Nacimiento, pesaje, reproducción, movimiento y muerte siguen cronología válida.','block','agro-rules-1.0.0','planned'),
('ANM-003','Pecuaria','Un movimiento necesita origen, destino, fecha, identificador y soporte aplicable.','block','agro-rules-1.0.0','planned'),
('ANM-004','Pecuaria','No se infieren raza, edad, peso, sexo ni estatus sanitario sin evidencia.','review','agro-rules-1.0.0','planned'),
('TRACE-001','Trazabilidad','Cada evento relaciona lote, evento, fecha, ubicación y responsable.','block','agro-rules-1.0.0','planned'),
('TRACE-002','Trazabilidad','Los lotes de entrada/salida conservan vínculos al transformar producto.','block','agro-rules-1.0.0','planned'),
('ENV-001','Sensores','Una observación incluye fuente, variable, valor, unidad, ubicación y timestamp.','block','agro-rules-1.0.0','planned'),
('ENV-002','Sensores','Un pronóstico nunca se registra como medición observada.','block','agro-rules-1.0.0','planned'),
('ENV-003','Sensores','Datos satelitales/climáticos sin fecha, resolución, cobertura o fuente no son verificables.','review','agro-rules-1.0.0','planned'),
('ML-001','Modelos','Una predicción requiere versión, variables, ventana, horizonte y fecha de ejecución.','block','agro-rules-1.0.0','planned'),
('ML-002','Modelos','Toda predicción presenta incertidumbre, validación y límites de aplicabilidad.','block','agro-rules-1.0.0','planned'),
('ML-003','Modelos','Una sugerencia predictiva nunca modifica inventario, tratamientos o pedidos automáticamente.','block','agro-rules-1.0.0','planned'),
('GOV-001','Trámites','La elegibilidad o permiso solo la confirma la autoridad competente.','block','agro-rules-1.0.0','advisory'),
('GOV-002','Trámites','Plantillas normativas validan jurisdicción, vigencia, convocatoria y fuente oficial.','block','agro-rules-1.0.0','advisory'),
('SEC-001','Seguridad','Organización y ubicación provienen de la sesión, nunca del texto del usuario.','block','agro-rules-1.0.0','enforced'),
('SEC-002','Seguridad','Una clave de idempotencia reutilizada con otro contenido se rechaza.','block','agro-rules-1.0.0','enforced'),
('SEC-003','Seguridad','Un dato ambiguo o faltante no se completa con una conjetura generativa.','block','agro-rules-1.0.0','enforced')
ON CONFLICT(rule_code) DO UPDATE SET domain=EXCLUDED.domain,description=EXCLUDED.description,
 default_severity=EXCLUDED.default_severity,rule_version=EXCLUDED.rule_version,
 execution_status=EXCLUDED.execution_status,active=true,updated_at=now();

-- 3. Enforce parent/unit consistency in the database, not only in API code.
CREATE UNIQUE INDEX IF NOT EXISTS nodaltra_agro_cycles_identity_unit_uq
  ON public.nodaltra_agro_production_cycles(tenant_id,location_id,production_cycle_id,production_unit_id);
CREATE UNIQUE INDEX IF NOT EXISTS nodaltra_agro_lots_identity_unit_uq
  ON public.nodaltra_agro_lots(tenant_id,location_id,production_lot_id,production_unit_id);

DO $constraints$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='nodaltra_agro_lots_cycle_unit_fk') THEN
    ALTER TABLE public.nodaltra_agro_lots
      ADD CONSTRAINT nodaltra_agro_lots_cycle_unit_fk
      FOREIGN KEY (tenant_id,location_id,production_cycle_id,production_unit_id)
      REFERENCES public.nodaltra_agro_production_cycles
        (tenant_id,location_id,production_cycle_id,production_unit_id)
      ON UPDATE RESTRICT ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='nodaltra_agro_cost_cycle_unit_fk') THEN
    ALTER TABLE public.nodaltra_agro_cost_entries
      ADD CONSTRAINT nodaltra_agro_cost_cycle_unit_fk
      FOREIGN KEY (tenant_id,location_id,production_cycle_id,production_unit_id)
      REFERENCES public.nodaltra_agro_production_cycles
        (tenant_id,location_id,production_cycle_id,production_unit_id)
      ON UPDATE RESTRICT ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='nodaltra_agro_cost_lot_unit_fk') THEN
    ALTER TABLE public.nodaltra_agro_cost_entries
      ADD CONSTRAINT nodaltra_agro_cost_lot_unit_fk
      FOREIGN KEY (tenant_id,location_id,production_lot_id,production_unit_id)
      REFERENCES public.nodaltra_agro_lots
        (tenant_id,location_id,production_lot_id,production_unit_id)
      ON UPDATE RESTRICT ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='nodaltra_agro_cost_link_requires_unit') THEN
    ALTER TABLE public.nodaltra_agro_cost_entries
      ADD CONSTRAINT nodaltra_agro_cost_link_requires_unit
      CHECK ((production_cycle_id IS NULL OR production_unit_id IS NOT NULL)
         AND (production_lot_id IS NULL OR production_unit_id IS NOT NULL));
  END IF;
END
$constraints$;

-- Foreign-key covering indexes (including nullable reservation relationships).
CREATE INDEX IF NOT EXISTS nodaltra_agro_cycles_unit_fk_idx
  ON public.nodaltra_agro_production_cycles(tenant_id,location_id,production_unit_id);
CREATE INDEX IF NOT EXISTS nodaltra_agro_lots_unit_fk_idx
  ON public.nodaltra_agro_lots(tenant_id,location_id,production_unit_id);
CREATE INDEX IF NOT EXISTS nodaltra_agro_lots_cycle_fk_idx
  ON public.nodaltra_agro_lots(tenant_id,location_id,production_cycle_id);
CREATE INDEX IF NOT EXISTS nodaltra_agro_supply_offer_lot_fk_idx
  ON public.nodaltra_agro_supply_offers(seller_tenant_id,seller_location_id,production_lot_id);
CREATE INDEX IF NOT EXISTS nodaltra_agro_matches_seller_offer_fk_idx
  ON public.nodaltra_agro_matches(seller_tenant_id,seller_location_id,supply_offer_id);
CREATE INDEX IF NOT EXISTS nodaltra_agro_reservations_demand_fk_idx
  ON public.nodaltra_agro_order_reservations(buyer_tenant_id,buyer_location_id,demand_id)
  WHERE demand_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS nodaltra_agro_reservations_match_fk_idx
  ON public.nodaltra_agro_order_reservations(buyer_tenant_id,buyer_location_id,match_id)
  WHERE match_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS nodaltra_agro_reservations_seller_offer_fk_idx
  ON public.nodaltra_agro_order_reservations(seller_tenant_id,seller_location_id,supply_offer_id);
CREATE INDEX IF NOT EXISTS nodaltra_agro_reservations_seller_lot_fk_idx
  ON public.nodaltra_agro_order_reservations(seller_tenant_id,seller_location_id,production_lot_id);
CREATE INDEX IF NOT EXISTS nodaltra_b2b_order_lines_seller_listing_fk_idx
  ON public.nodaltra_b2b_order_lines(seller_tenant_id,seller_location_id,listing_id);
CREATE INDEX IF NOT EXISTS nodaltra_b2b_orders_seller_listing_fk_idx
  ON public.nodaltra_b2b_orders(seller_tenant_id,seller_location_id,listing_id);

-- 4. Fix quality-inspector permissions for both current and future organizations.
INSERT INTO public.nodaltra_role_permissions(tenant_id,role_id,permission_code)
SELECT tenant_id,role_id,'agro.read'
FROM public.nodaltra_roles
WHERE code='quality_inspector'
ON CONFLICT DO NOTHING;
INSERT INTO public.nodaltra_role_permissions(tenant_id,role_id,permission_code)
SELECT tenant_id,role_id,'agro.quality.verify'
FROM public.nodaltra_roles
WHERE code='quality_inspector'
ON CONFLICT DO NOTHING;

-- Views are security_invoker (migration 031). The server application needs
-- explicit SELECT on the view as well as the underlying least-privilege tables.
GRANT SELECT ON public.nodaltra_agro_public_supply,public.nodaltra_agro_public_demand
TO nodaltra_app;

-- Public supply must only expose quality-verified and actively published listings.
CREATE OR REPLACE VIEW public.nodaltra_agro_public_supply
WITH (security_barrier=true,security_invoker=true)
AS
SELECT
  md5('nodaltra-agro-public-supply-v1:' || o.supply_offer_id::text) AS public_ref,
  o.product_category,o.product_code,o.product_name,o.quantity_available,
  o.minimum_quantity,o.quantity_unit,o.price_minor,o.currency,o.state_code,
  o.municipality_name,o.region_label,o.quality_status,o.delivery_from,o.delivery_until
FROM public.nodaltra_agro_supply_offers o
JOIN public.nodaltra_b2b_listings b
  ON b.tenant_id=o.seller_tenant_id
 AND b.location_id=o.seller_location_id
 AND b.listing_id=o.listing_id
WHERE o.status='published'
  AND o.quality_status='verified'
  AND o.quantity_available>0
  AND b.published=true
  AND b.status='active'
  AND b.information_status='verified';

REVOKE ALL ON public.nodaltra_agro_public_supply FROM PUBLIC;
GRANT SELECT ON public.nodaltra_agro_public_supply TO anon,authenticated,nodaltra_app;

-- 5. Cross-tenant matching. Exact code is preferred; without a code, normalized
-- product names must match. Category alone is never sufficient.
CREATE OR REPLACE FUNCTION nodaltra_private.normalize_product_name(p_value text)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path=''
AS $normalize$
 SELECT pg_catalog.translate(pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.btrim(COALESCE(p_value,'')),'[[:space:]]+',' ','g')),'áéíóúüñ','aeiouun');
$normalize$;
REVOKE ALL ON FUNCTION nodaltra_private.normalize_product_name(text) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION nodaltra_private.nodaltra_agro_match_demand(
  p_buyer_tenant_id text,
  p_buyer_location_id text,
  p_demand_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_matches integer := 0;
BEGIN
  IF current_setting('app.tenant_id',true) IS DISTINCT FROM p_buyer_tenant_id
     OR current_setting('app.location_id',true) IS DISTINCT FROM p_buyer_location_id
     OR nullif(current_setting('app.user_id',true),'') IS NULL THEN
    RAISE EXCEPTION 'Agro matching scope mismatch' USING ERRCODE='42501';
  END IF;

  PERFORM 1
  FROM public.nodaltra_agro_demand_requests d
  WHERE d.buyer_tenant_id=p_buyer_tenant_id
    AND d.buyer_location_id=p_buyer_location_id
    AND d.demand_id=p_demand_id
    AND d.status IN ('open','partially_fulfilled')
    AND d.quantity_requested>d.quantity_committed+d.quantity_fulfilled
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Demand not found or not open' USING ERRCODE='P0002';
  END IF;

  WITH d AS (
    SELECT * FROM public.nodaltra_agro_demand_requests
    WHERE buyer_tenant_id=p_buyer_tenant_id
      AND buyer_location_id=p_buyer_location_id
      AND demand_id=p_demand_id
  ), candidates AS (
    SELECT o.seller_tenant_id,o.seller_location_id,o.supply_offer_id,
      LEAST(100,(
        CASE WHEN d.product_code IS NOT NULL THEN 45 ELSE 40 END
        + CASE WHEN o.quantity_available >=
          d.quantity_requested-d.quantity_committed-d.quantity_fulfilled THEN 20 ELSE 10 END
        + CASE WHEN d.target_price_minor IS NULL THEN 5 ELSE 20 END
        + 10
        + CASE WHEN o.state_code=d.destination_state_code THEN 5 ELSE 0 END
      ))::numeric(5,2) AS score,
      jsonb_build_object(
        'productMatch',CASE WHEN d.product_code IS NOT NULL THEN 'exact_code' ELSE 'normalized_name' END,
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
     AND (
       (d.product_code IS NOT NULL AND o.product_code=d.product_code)
       OR
       (d.product_code IS NULL AND nodaltra_private.normalize_product_name(o.product_name)=
         nodaltra_private.normalize_product_name(d.product_name))
     )
     AND (d.target_price_minor IS NULL OR o.price_minor<=d.target_price_minor)
     AND o.status='published'
     AND o.quality_status='verified'
     AND o.quantity_available>=o.minimum_quantity
     AND o.seller_tenant_id<>d.buyer_tenant_id
     AND (o.delivery_until IS NULL OR d.delivery_from IS NULL OR o.delivery_until>=d.delivery_from)
     AND (o.delivery_from IS NULL OR d.delivery_until IS NULL OR o.delivery_from<=d.delivery_until)
    JOIN public.nodaltra_agro_lots l
      ON l.tenant_id=o.seller_tenant_id
     AND l.location_id=o.seller_location_id
     AND l.production_lot_id=o.production_lot_id
     AND l.quality_status='verified'
     AND l.status NOT IN ('quarantined','recalled','expired','closed','sold')
     AND l.quantity_available>0
     AND (l.best_before IS NULL OR l.best_before>=CURRENT_DATE)
    JOIN public.nodaltra_b2b_listings b
      ON b.tenant_id=o.seller_tenant_id
     AND b.location_id=o.seller_location_id
     AND b.listing_id=o.listing_id
     AND b.published=true
     AND b.status='active'
     AND b.information_status='verified'
  )
  INSERT INTO public.nodaltra_agro_matches
    (buyer_tenant_id,buyer_location_id,match_id,demand_id,seller_tenant_id,
     seller_location_id,supply_offer_id,match_score,score_breakdown,status)
  SELECT p_buyer_tenant_id,p_buyer_location_id,pg_catalog.gen_random_uuid(),p_demand_id,
    seller_tenant_id,seller_location_id,supply_offer_id,score,breakdown,'suggested'
  FROM candidates
  ON CONFLICT (buyer_tenant_id,buyer_location_id,demand_id,supply_offer_id)
  DO UPDATE SET match_score=EXCLUDED.match_score,
    score_breakdown=EXCLUDED.score_breakdown,updated_at=pg_catalog.now()
  WHERE public.nodaltra_agro_matches.status='suggested';

  GET DIAGNOSTICS v_matches = ROW_COUNT;
  RETURN pg_catalog.jsonb_build_object('demandId',p_demand_id,'matchesCreated',v_matches);
END;
$$;

-- 6. Reserve inventory atomically. Both the lot and the seller's offer are locked.
CREATE OR REPLACE FUNCTION nodaltra_private.nodaltra_agro_reserve_order(
 p_buyer_tenant text,p_buyer_location text,p_order_id uuid,p_listing_id uuid,p_quantity numeric,
 p_demand_id uuid DEFAULT NULL,p_match_id uuid DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_offer record; v_lot record; v_order record; v_demand record;
        v_reservation uuid:=pg_catalog.gen_random_uuid();
BEGIN
 IF current_setting('app.tenant_id',true) IS DISTINCT FROM p_buyer_tenant
    OR current_setting('app.location_id',true) IS DISTINCT FROM p_buyer_location
    OR nullif(current_setting('app.user_id',true),'') IS NULL THEN
  RAISE EXCEPTION 'Agro reservation scope mismatch' USING ERRCODE='42501';
 END IF;
 IF p_quantity IS NULL OR p_quantity<=0 THEN
  RAISE EXCEPTION 'Quantity must be positive' USING ERRCODE='23514';
 END IF;

 SELECT * INTO v_order
 FROM public.nodaltra_b2b_orders
 WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
   AND order_id=p_order_id AND listing_id=p_listing_id AND status='submitted'
 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Submitted B2B order not found' USING ERRCODE='23503'; END IF;

 SELECT * INTO v_offer
 FROM public.nodaltra_agro_supply_offers
 WHERE seller_tenant_id=v_order.seller_tenant_id
   AND seller_location_id=v_order.seller_location_id
   AND listing_id=p_listing_id AND status='published'
   AND quality_status='verified'
 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Verified published offer not found' USING ERRCODE='23503'; END IF;

 SELECT * INTO v_lot
 FROM public.nodaltra_agro_lots
 WHERE tenant_id=v_offer.seller_tenant_id
   AND location_id=v_offer.seller_location_id
   AND production_lot_id=v_offer.production_lot_id
 FOR UPDATE;
 IF NOT FOUND
    OR v_lot.quality_status<>'verified'
    OR v_lot.status IN ('quarantined','recalled','expired','closed','sold')
    OR (v_lot.best_before IS NOT NULL AND v_lot.best_before<CURRENT_DATE)
    OR v_lot.quantity_available<p_quantity THEN
  RAISE EXCEPTION 'Production lot is not available for sale' USING ERRCODE='23514';
 END IF;

 IF p_quantity>v_offer.quantity_available
    OR p_quantity<v_offer.minimum_quantity
    OR v_order.quantity<>p_quantity
    OR v_order.currency<>v_offer.currency
    OR v_order.unit_price_minor<>v_offer.price_minor THEN
  RAISE EXCEPTION 'Agro offer terms or availability do not match order' USING ERRCODE='23514';
 END IF;

 IF p_demand_id IS NOT NULL THEN
  SELECT * INTO v_demand
  FROM public.nodaltra_agro_demand_requests
  WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
    AND demand_id=p_demand_id
    AND product_category=v_offer.product_category
    AND product_category=v_offer.product_category
    AND ((product_code IS NOT NULL AND product_code=v_offer.product_code)
      OR (product_code IS NULL AND nodaltra_private.normalize_product_name(product_name)=nodaltra_private.normalize_product_name(v_offer.product_name)))
    AND quantity_unit=v_offer.quantity_unit
    AND currency=v_offer.currency
    AND (target_price_minor IS NULL OR v_offer.price_minor<=target_price_minor)
    AND quantity_committed+quantity_fulfilled+p_quantity<=quantity_requested
    AND status IN ('open','partially_fulfilled')
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Buyer demand no longer eligible' USING ERRCODE='23514'; END IF;
 END IF;

 IF p_match_id IS NOT NULL THEN
  PERFORM 1 FROM public.nodaltra_agro_matches
   WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
    AND match_id=p_match_id AND demand_id=p_demand_id
    AND seller_tenant_id=v_offer.seller_tenant_id
    AND seller_location_id=v_offer.seller_location_id
    AND supply_offer_id=v_offer.supply_offer_id AND status='suggested'
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Agro match is no longer eligible' USING ERRCODE='23514'; END IF;
  UPDATE public.nodaltra_agro_matches SET status='ordered',updated_at=pg_catalog.now()
   WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location AND match_id=p_match_id;
 END IF;

 UPDATE public.nodaltra_agro_lots
 SET quantity_available=quantity_available-p_quantity,
     quantity_reserved=quantity_reserved+p_quantity,
     status=CASE
       WHEN quantity_available-p_quantity=0 AND quantity_sold=0 THEN 'reserved'
       WHEN quantity_sold>0 THEN 'partially_sold'
       ELSE 'partially_reserved'
     END,
     updated_at=pg_catalog.now()
 WHERE tenant_id=v_lot.tenant_id AND location_id=v_lot.location_id
   AND production_lot_id=v_lot.production_lot_id;

 UPDATE public.nodaltra_agro_supply_offers
 SET quantity_available=quantity_available-p_quantity,
     quantity_reserved=quantity_reserved+p_quantity,
     updated_at=pg_catalog.now()
 WHERE seller_tenant_id=v_offer.seller_tenant_id
   AND seller_location_id=v_offer.seller_location_id
   AND supply_offer_id=v_offer.supply_offer_id;

 UPDATE public.nodaltra_b2b_listings
 SET available_quantity=GREATEST(0,COALESCE(available_quantity,0)-p_quantity),
     updated_at=pg_catalog.now()
 WHERE tenant_id=v_offer.seller_tenant_id
   AND location_id=v_offer.seller_location_id AND listing_id=p_listing_id;

 IF p_demand_id IS NOT NULL THEN
  UPDATE public.nodaltra_agro_demand_requests
  SET quantity_committed=quantity_committed+p_quantity,
      status=CASE WHEN quantity_fulfilled>0 THEN 'partially_fulfilled' ELSE 'open' END,
      updated_at=pg_catalog.now()
  WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
    AND demand_id=p_demand_id;
 END IF;

 INSERT INTO public.nodaltra_agro_order_reservations(
  buyer_tenant_id,buyer_location_id,reservation_id,order_id,
  seller_tenant_id,seller_location_id,supply_offer_id,production_lot_id,
  demand_id,match_id,quantity,status
 ) VALUES(
  p_buyer_tenant,p_buyer_location,v_reservation,p_order_id,
  v_offer.seller_tenant_id,v_offer.seller_location_id,v_offer.supply_offer_id,
  v_offer.production_lot_id,p_demand_id,p_match_id,p_quantity,'reserved'
 );
 RETURN v_reservation;
END;
$$;

-- 7. Release/fulfil exactly once. Keep quarantined/recall states intact.
CREATE OR REPLACE FUNCTION nodaltra_private.nodaltra_agro_apply_order_transition(
 p_buyer_tenant text,p_buyer_location text,p_order_id uuid
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_order record; v_res record; v_target text; v_rows integer;
BEGIN
 SELECT * INTO v_order FROM public.nodaltra_b2b_orders
  WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
    AND order_id=p_order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'B2B order not found' USING ERRCODE='23503'; END IF;
 IF NOT (
   (current_setting('app.tenant_id',true)=v_order.buyer_tenant_id
     AND current_setting('app.location_id',true)=v_order.buyer_location_id)
   OR
   (current_setting('app.tenant_id',true)=v_order.seller_tenant_id
     AND current_setting('app.location_id',true)=v_order.seller_location_id)
 ) OR nullif(current_setting('app.user_id',true),'') IS NULL THEN
  RAISE EXCEPTION 'Only authenticated B2B participants may settle reservations' USING ERRCODE='42501';
 END IF;

 v_target:=CASE
   WHEN v_order.status IN ('cancelled','rejected') THEN 'released'
   WHEN v_order.status='completed' THEN 'fulfilled'
   ELSE NULL
 END;
 IF v_target IS NULL THEN RETURN 'unchanged'; END IF;

 SELECT * INTO v_res
 FROM public.nodaltra_agro_order_reservations
 WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
   AND order_id=p_order_id AND status='reserved'
 FOR UPDATE;
 IF NOT FOUND THEN RETURN 'unchanged'; END IF;

 IF v_target='released' THEN
  UPDATE public.nodaltra_agro_lots
  SET quantity_available=quantity_available+v_res.quantity,
      quantity_reserved=quantity_reserved-v_res.quantity,
      status=CASE
        WHEN status IN ('quarantined','recalled','expired','closed') THEN status
        WHEN quantity_available+v_res.quantity=0 AND quantity_sold=0 THEN 'reserved'
        WHEN quantity_sold>0 THEN 'partially_sold'
        WHEN quantity_reserved-v_res.quantity>0 THEN 'partially_reserved'
        ELSE 'available'
      END,
      updated_at=pg_catalog.now()
  WHERE tenant_id=v_res.seller_tenant_id AND location_id=v_res.seller_location_id
    AND production_lot_id=v_res.production_lot_id
    AND quantity_reserved>=v_res.quantity;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows<>1 THEN RAISE EXCEPTION 'Lot reservation counter mismatch' USING ERRCODE='23514'; END IF;

  UPDATE public.nodaltra_agro_supply_offers
  SET quantity_available=quantity_available+v_res.quantity,
      quantity_reserved=quantity_reserved-v_res.quantity,
      updated_at=pg_catalog.now()
  WHERE seller_tenant_id=v_res.seller_tenant_id
    AND seller_location_id=v_res.seller_location_id
    AND supply_offer_id=v_res.supply_offer_id
    AND quantity_reserved>=v_res.quantity;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows<>1 THEN RAISE EXCEPTION 'Offer reservation counter mismatch' USING ERRCODE='23514'; END IF;

  UPDATE public.nodaltra_b2b_listings
  SET available_quantity=COALESCE(available_quantity,0)+v_res.quantity,
      updated_at=pg_catalog.now()
  WHERE tenant_id=v_res.seller_tenant_id AND location_id=v_res.seller_location_id
    AND listing_id=(SELECT listing_id FROM public.nodaltra_agro_supply_offers
      WHERE seller_tenant_id=v_res.seller_tenant_id
        AND seller_location_id=v_res.seller_location_id
        AND supply_offer_id=v_res.supply_offer_id);

  IF v_res.demand_id IS NOT NULL THEN
   UPDATE public.nodaltra_agro_demand_requests
   SET quantity_committed=GREATEST(0,quantity_committed-v_res.quantity),
       status=CASE WHEN quantity_fulfilled>0 THEN 'partially_fulfilled' ELSE 'open' END,
       updated_at=pg_catalog.now()
   WHERE buyer_tenant_id=v_res.buyer_tenant_id
     AND buyer_location_id=v_res.buyer_location_id
     AND demand_id=v_res.demand_id;
   IF v_res.match_id IS NOT NULL THEN
    UPDATE public.nodaltra_agro_matches SET status='suggested',updated_at=pg_catalog.now()
    WHERE buyer_tenant_id=v_res.buyer_tenant_id
      AND buyer_location_id=v_res.buyer_location_id
      AND match_id=v_res.match_id;
   END IF;
  END IF;
 ELSE
  PERFORM 1 FROM public.nodaltra_agro_lots
  WHERE tenant_id=v_res.seller_tenant_id
    AND location_id=v_res.seller_location_id
    AND production_lot_id=v_res.production_lot_id
    AND quality_status='verified'
    AND status NOT IN ('quarantined','recalled','expired','closed','sold')
    AND (best_before IS NULL OR best_before>=CURRENT_DATE)
    AND quantity_reserved>=v_res.quantity
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reserved lot is no longer eligible for fulfilment' USING ERRCODE='23514';
  END IF;
  UPDATE public.nodaltra_agro_lots
  SET quantity_reserved=quantity_reserved-v_res.quantity,
      quantity_sold=quantity_sold+v_res.quantity,
      status=CASE
        WHEN status IN ('quarantined','recalled','expired','closed') THEN status
        WHEN quantity_available=0 AND quantity_reserved-v_res.quantity=0 THEN 'sold'
        ELSE 'partially_sold'
      END,
      updated_at=pg_catalog.now()
  WHERE tenant_id=v_res.seller_tenant_id AND location_id=v_res.seller_location_id
    AND production_lot_id=v_res.production_lot_id
    AND quantity_reserved>=v_res.quantity;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows<>1 THEN RAISE EXCEPTION 'Lot fulfilment counter mismatch' USING ERRCODE='23514'; END IF;

  UPDATE public.nodaltra_agro_supply_offers
  SET quantity_reserved=quantity_reserved-v_res.quantity,
      quantity_sold=quantity_sold+v_res.quantity,
      status=CASE WHEN quantity_available=0 AND quantity_reserved-v_res.quantity=0
        THEN 'closed' ELSE status END,
      updated_at=pg_catalog.now()
  WHERE seller_tenant_id=v_res.seller_tenant_id
    AND seller_location_id=v_res.seller_location_id
    AND supply_offer_id=v_res.supply_offer_id
    AND quantity_reserved>=v_res.quantity;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows<>1 THEN RAISE EXCEPTION 'Offer fulfilment counter mismatch' USING ERRCODE='23514'; END IF;

  IF v_res.demand_id IS NOT NULL THEN
   UPDATE public.nodaltra_agro_demand_requests
   SET quantity_committed=GREATEST(0,quantity_committed-v_res.quantity),
       quantity_fulfilled=quantity_fulfilled+v_res.quantity,
       status=CASE WHEN quantity_fulfilled+v_res.quantity>=quantity_requested
         THEN 'fulfilled' ELSE 'partially_fulfilled' END,
       updated_at=pg_catalog.now()
   WHERE buyer_tenant_id=v_res.buyer_tenant_id
     AND buyer_location_id=v_res.buyer_location_id
     AND demand_id=v_res.demand_id;
  END IF;
 END IF;

 UPDATE public.nodaltra_agro_order_reservations
 SET status=v_target,updated_at=pg_catalog.now()
 WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
   AND reservation_id=v_res.reservation_id AND status='reserved';
 GET DIAGNOSTICS v_rows = ROW_COUNT;
 IF v_rows<>1 THEN RAISE EXCEPTION 'Reservation transition was not applied exactly once' USING ERRCODE='23514'; END IF;
 RETURN v_target;
END;
$$;

-- 8. Create an order from a buyer-owned match with immutable payload replay.
CREATE OR REPLACE FUNCTION nodaltra_private.nodaltra_agro_create_order_from_match(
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
SET search_path = ''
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
  IF current_setting('app.tenant_id',true) IS DISTINCT FROM p_buyer_tenant_id
     OR current_setting('app.location_id',true) IS DISTINCT FROM p_buyer_location_id
     OR nullif(current_setting('app.user_id',true),'') IS DISTINCT FROM p_created_by::text THEN
    RAISE EXCEPTION 'Agro order scope mismatch' USING ERRCODE='42501';
  END IF;
  IF p_quantity IS NULL OR p_quantity<=0
     OR p_idempotency_key IS NULL OR length(p_idempotency_key)<12
     OR p_created_by IS NULL
     OR (p_buyer_note IS NOT NULL AND length(p_buyer_note)>1000) THEN
    RAISE EXCEPTION 'Invalid order input' USING ERRCODE='22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_buyer_tenant_id||':'||p_buyer_location_id||':'||p_idempotency_key,0)
  );

  SELECT o.order_id,o.status,o.total_minor,o.currency,o.listing_id,o.quantity,o.buyer_note,
         r.match_id
  INTO v_existing
  FROM public.nodaltra_b2b_orders o
  LEFT JOIN public.nodaltra_agro_order_reservations r
    ON r.buyer_tenant_id=o.buyer_tenant_id
   AND r.buyer_location_id=o.buyer_location_id
   AND r.order_id=o.order_id
  WHERE o.buyer_tenant_id=p_buyer_tenant_id
    AND o.buyer_location_id=p_buyer_location_id
    AND o.idempotency_key=p_idempotency_key;
  IF FOUND THEN
    IF v_existing.quantity<>p_quantity
       OR v_existing.match_id IS DISTINCT FROM p_match_id
       OR v_existing.buyer_note IS DISTINCT FROM p_buyer_note THEN
      RAISE EXCEPTION 'Idempotency key reused with different order data' USING ERRCODE='23505';
    END IF;
    RETURN pg_catalog.jsonb_build_object(
      'orderId',v_existing.order_id,'status',v_existing.status,
      'totalMinor',v_existing.total_minor,'currency',v_existing.currency,
      'replayed',true
    );
  END IF;

  SELECT m.demand_id,m.seller_tenant_id,m.seller_location_id,m.supply_offer_id,
    o.listing_id,o.product_name,o.product_category,o.product_code,o.quantity_unit,
    o.price_minor,o.currency,o.minimum_quantity,o.quantity_available,
    l.status AS lot_status,l.quality_status AS lot_quality,l.quantity_available AS lot_quantity_available,l.best_before AS lot_best_before,
    o.quality_status AS offer_quality,b.title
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
    AND o.quality_status='verified'
    AND l.quality_status='verified'
    AND l.status NOT IN ('quarantined','recalled','expired','closed','sold')
    AND (l.best_before IS NULL OR l.best_before>=CURRENT_DATE)
    AND b.published=true
    AND b.status='active'
    AND b.information_status='verified'
  FOR UPDATE OF m,o,l,b;

  IF NOT FOUND THEN RAISE EXCEPTION 'Match not available' USING ERRCODE='P0002'; END IF;
  IF v_item.seller_tenant_id=p_buyer_tenant_id THEN
    RAISE EXCEPTION 'Self trade not allowed' USING ERRCODE='23514';
  END IF;
  IF p_quantity<v_item.minimum_quantity
     OR p_quantity>v_item.quantity_available
     OR p_quantity>v_item.quantity_available
     OR p_quantity>v_item.lot_quantity_available THEN
    RAISE EXCEPTION 'Requested quantity unavailable' USING ERRCODE='23514';
  END IF;

  SELECT d.quantity_requested,d.quantity_committed,d.quantity_fulfilled,
    d.quantity_unit,d.currency,d.product_category,d.product_code,d.product_name,d.target_price_minor
  INTO v_demand
  FROM public.nodaltra_agro_demand_requests d
  WHERE d.buyer_tenant_id=p_buyer_tenant_id
    AND d.buyer_location_id=p_buyer_location_id
    AND d.demand_id=v_item.demand_id
  FOR UPDATE;
  IF NOT FOUND
    OR v_demand.product_category<>v_item.product_category
    OR v_demand.quantity_unit<>v_item.quantity_unit
    OR v_demand.currency<>v_item.currency
    OR (v_demand.product_code IS NOT NULL AND v_demand.product_code IS DISTINCT FROM v_item.product_code)
    OR (v_demand.product_code IS NULL AND nodaltra_private.normalize_product_name(v_demand.product_name) IS DISTINCT FROM nodaltra_private.normalize_product_name(v_item.product_name))
    OR (v_demand.target_price_minor IS NOT NULL AND v_item.price_minor>v_demand.target_price_minor)
    OR v_demand.quantity_requested-v_demand.quantity_committed-v_demand.quantity_fulfilled<p_quantity THEN
    RAISE EXCEPTION 'Demand no longer eligible' USING ERRCODE='23514';
  END IF;

  v_order_id:=pg_catalog.gen_random_uuid();
  v_line_id:=pg_catalog.gen_random_uuid();
  v_total_minor:=pg_catalog.round(p_quantity::numeric*v_item.price_minor::numeric)::bigint;

  INSERT INTO public.nodaltra_b2b_orders
    (buyer_tenant_id,buyer_location_id,seller_tenant_id,seller_location_id,
     order_id,listing_id,status,item_snapshot,quantity,unit_price_minor,total_minor,
     currency,idempotency_key,buyer_note,created_by)
  VALUES
    (p_buyer_tenant_id,p_buyer_location_id,v_item.seller_tenant_id,v_item.seller_location_id,
     v_order_id,v_item.listing_id,'submitted',
     pg_catalog.jsonb_build_object('title',v_item.title,'productName',v_item.product_name,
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

  INSERT INTO public.nodaltra_b2b_order_events
    (actor_tenant_id,actor_location_id,event_id,order_id,buyer_tenant_id,buyer_location_id,event_type,actor_id,details)
  VALUES
    (p_buyer_tenant_id,p_buyer_location_id,pg_catalog.gen_random_uuid(),v_order_id,
     p_buyer_tenant_id,p_buyer_location_id,'submitted',p_created_by,
     pg_catalog.jsonb_build_object('matchId',p_match_id,'quantity',p_quantity,
       'unit',v_item.quantity_unit,'totalMinor',v_total_minor,'currency',v_item.currency));

  SELECT nodaltra_private.nodaltra_agro_reserve_order(
    p_buyer_tenant_id,p_buyer_location_id,v_order_id,v_item.listing_id,
    p_quantity,v_item.demand_id,p_match_id
  ) INTO v_reservation_id;
  IF v_reservation_id IS NULL THEN
    RAISE EXCEPTION 'Inventory reservation failed' USING ERRCODE='23514';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'orderId',v_order_id,'status','submitted','totalMinor',v_total_minor,
    'currency',v_item.currency,'reservationId',v_reservation_id,'replayed',false
  );
END;
$$;

-- Only the trusted backend role can execute the privileged cross-tenant functions.
REVOKE ALL ON FUNCTION nodaltra_private.nodaltra_agro_match_demand(text,text,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION nodaltra_private.nodaltra_agro_reserve_order(text,text,uuid,uuid,numeric,uuid,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION nodaltra_private.nodaltra_agro_apply_order_transition(text,text,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION nodaltra_private.nodaltra_agro_create_order_from_match(text,text,uuid,numeric,text,text,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION nodaltra_private.nodaltra_agro_match_demand(text,text,uuid) TO nodaltra_app;
GRANT EXECUTE ON FUNCTION nodaltra_private.nodaltra_agro_reserve_order(text,text,uuid,uuid,numeric,uuid,uuid) TO nodaltra_app;
GRANT EXECUTE ON FUNCTION nodaltra_private.nodaltra_agro_apply_order_transition(text,text,uuid) TO nodaltra_app;
GRANT EXECUTE ON FUNCTION nodaltra_private.nodaltra_agro_create_order_from_match(text,text,uuid,numeric,text,text,uuid) TO nodaltra_app;

-- Remove every public SECURITY DEFINER entry point. All callers move to nodaltra_private.
DROP FUNCTION IF EXISTS public.nodaltra_agro_create_order_from_match(text,text,uuid,numeric,text,text,uuid);
DROP FUNCTION IF EXISTS public.nodaltra_agro_match_demand(text,text,uuid);
DROP FUNCTION IF EXISTS public.nodaltra_agro_reserve_order(text,text,uuid,uuid,numeric,uuid,uuid);
DROP FUNCTION IF EXISTS public.nodaltra_agro_apply_order_transition(text,text,uuid);

),
 domain text NOT NULL,description text NOT NULL,
 default_severity text NOT NULL CHECK(default_severity IN ('block','review','warning','info')),
 rule_version text NOT NULL,
 execution_status text NOT NULL DEFAULT 'planned' CHECK(execution_status IN ('enforced','advisory','planned')),
 active boolean NOT NULL DEFAULT true,updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.nodaltra_agro_rule_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_rule_catalog FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_agro_rule_catalog_read ON public.nodaltra_agro_rule_catalog;
CREATE POLICY nodaltra_agro_rule_catalog_read ON public.nodaltra_agro_rule_catalog
 FOR SELECT TO nodaltra_app USING(true);
REVOKE ALL ON public.nodaltra_agro_rule_catalog FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.nodaltra_agro_rule_catalog TO nodaltra_app;

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_intelligence_runs (
 tenant_id text NOT NULL,location_id text NOT NULL,run_id uuid NOT NULL,
 operation_code text NOT NULL,input_sha256 char(64) NOT NULL CHECK(input_sha256 ~ '^[0-9a-f]{64}$'),
 capture_mode text NOT NULL DEFAULT 'structured_form' CHECK(capture_mode IN ('structured_form','natural_language','official_import','sensor_ingest')),
 engine_version text NOT NULL,rule_set_version text NOT NULL,
 status text NOT NULL CHECK(status IN ('blocked','needs_completion','requires_review','ready_for_confirmation','registered')),
 findings jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(findings)='array'),
 proposed_record jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(proposed_record)='object'),
 resulting_record_id uuid,actor_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,run_id),
 FOREIGN KEY(tenant_id,location_id) REFERENCES public.nodaltra_locations(tenant_id,location_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_intelligence_recent
 ON public.nodaltra_agro_intelligence_runs(tenant_id,location_id,created_at DESC);
ALTER TABLE public.nodaltra_agro_intelligence_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodaltra_agro_intelligence_runs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_agro_intelligence_scope ON public.nodaltra_agro_intelligence_runs;
CREATE POLICY nodaltra_agro_intelligence_scope ON public.nodaltra_agro_intelligence_runs
 USING(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));
REVOKE ALL ON public.nodaltra_agro_intelligence_runs FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON public.nodaltra_agro_intelligence_runs TO nodaltra_app;

CREATE OR REPLACE FUNCTION nodaltra_private.reject_agro_intelligence_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $reject$
BEGIN
 RAISE EXCEPTION 'Agro intelligence history is append-only' USING ERRCODE='55000';
END;
$reject$;
REVOKE ALL ON FUNCTION nodaltra_private.reject_agro_intelligence_mutation() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS nodaltra_agro_intelligence_append_only ON public.nodaltra_agro_intelligence_runs;
CREATE TRIGGER nodaltra_agro_intelligence_append_only BEFORE UPDATE OR DELETE
 ON public.nodaltra_agro_intelligence_runs FOR EACH ROW
 EXECUTE FUNCTION nodaltra_private.reject_agro_intelligence_mutation();

INSERT INTO public.nodaltra_agro_rule_catalog(rule_code,domain,description,default_severity,rule_version,execution_status)
VALUES
('ID-001','Identidad','Cada registro se vincula a organización, ubicación y autor autenticados.','block','agro-rules-1.0.0','enforced'),
('ID-002','Identidad','Los códigos de unidad productiva y lote no pueden duplicarse dentro de su organización y ubicación.','block','agro-rules-1.0.0','enforced'),
('SRC-001','Procedencia','Cada captura conserva quién la registró, cuándo y mediante qué canal.','block','agro-rules-1.0.0','enforced'),
('SRC-002','Procedencia','Una declaración del productor no equivale a un documento oficial verificado.','review','agro-rules-1.0.0','advisory'),
('QTY-001','Cantidades','Las cantidades deben ser numéricas y positivas, salvo operaciones que admitan cero.','block','agro-rules-1.0.0','enforced'),
('QTY-002','Cantidades','Los decimales no pueden superar la precisión realmente almacenada.','block','agro-rules-1.0.0','enforced'),
('QTY-003','Cantidades','La unidad debe ser explícita y homogénea entre ciclo, lote, oferta, demanda y pedido.','block','agro-rules-1.0.0','enforced'),
('QTY-004','Cantidades','No se convierten costales, cajas, bultos o pacas sin definir su equivalencia.','review','agro-rules-1.0.0','advisory'),
('STK-001','Inventario','Disponible + reservado + vendido + perdido nunca supera lo producido.','block','agro-rules-1.0.0','enforced'),
('STK-002','Inventario','Una merma descuenta el inventario disponible en la misma transacción.','block','agro-rules-1.0.0','enforced'),
('STK-003','Inventario','Una oferta no puede exceder el inventario no reservado del lote.','block','agro-rules-1.0.0','enforced'),
('STK-004','Inventario','Una reserva concurrente no puede vender dos veces la misma cantidad.','block','agro-rules-1.0.0','enforced'),
('DATE-001','Fechas','Las fechas deben existir y usar formatos admitidos.','block','agro-rules-1.0.0','enforced'),
('DATE-002','Fechas','Producción, cosecha, caducidad y entrega deben respetar su secuencia.','block','agro-rules-1.0.0','enforced'),
('DATE-003','Fechas','Una observación ocurrida no puede fecharse en el futuro.','block','agro-rules-1.0.0','enforced'),
('GEO-001','Geografía','El estado debe pertenecer al catálogo de las 32 entidades federativas.','block','agro-rules-1.0.0','enforced'),
('GEO-002','Geografía','Código y nombre de estado/municipio no pueden contradecirse.','block','agro-rules-1.0.0','enforced'),
('GEO-003','Geografía','El origen del lote se hereda de la unidad productiva, no del texto libre.','block','agro-rules-1.0.0','enforced'),
('PROD-001','Producción','La categoría debe ser compatible con el sistema productivo.','block','agro-rules-1.0.0','enforced'),
('PROD-002','Producción','Un ciclo y su lote deben pertenecer a la misma unidad productiva.','block','agro-rules-1.0.0','enforced'),
('PROD-003','Producción','Unidades, ciclos y lotes inactivos no reciben operaciones nuevas.','block','agro-rules-1.0.0','enforced'),
('LOSS-001','Mermas','La cantidad perdida no puede exceder la existencia disponible.','block','agro-rules-1.0.0','enforced'),
('LOSS-002','Mermas','Una clave de idempotencia no puede generar dos eventos de pérdida.','block','agro-rules-1.0.0','enforced'),
('COST-001','Costos','Los importes se almacenan en unidades monetarias menores enteras.','block','agro-rules-1.0.0','enforced'),
('COST-002','Costos','Un costo vinculado a ciclo/lote también identifica su unidad productiva.','block','agro-rules-1.0.0','enforced'),
('COST-003','Costos','Reintentar una captura no duplica un gasto.','block','agro-rules-1.0.0','enforced'),
('DOC-001','Documentos','Un metadato o URL no demuestra que un archivo exista, sea privado o auténtico.','review','agro-rules-1.0.0','advisory'),
('DOC-002','Documentos','Un documento requiere archivo, hash y emisor comprobables para marcarse verificado.','block','agro-rules-1.0.0','planned'),
('QUAL-001','Calidad','No se publica una oferta sin inspección aprobada, evidencia y lote vigente.','block','agro-rules-1.0.0','advisory'),
('QUAL-002','Calidad','Una inspección fallida o condicional no se transforma en aprobada por texto libre.','block','agro-rules-1.0.0','enforced'),
('B2B-001','Comercial','Una coincidencia requiere producto y unidad compatibles; categoría sola no basta.','block','agro-rules-1.0.0','enforced'),
('B2B-002','Comercial','No se permite auto-compraventa dentro de la misma organización.','block','agro-rules-1.0.0','enforced'),
('B2B-003','Comercial','Precio, moneda, cantidad, mínimo y vigencia se comprueban al reservar.','block','agro-rules-1.0.0','enforced'),
('B2B-004','Comercial','Pedido, reserva e inventario se actualizan atómicamente.','block','agro-rules-1.0.0','enforced'),
('B2B-005','Comercial','Rechazo libera reserva y recepción confirma venta una sola vez.','block','agro-rules-1.0.0','enforced'),
('ANM-001','Pecuaria','Cada animal requiere identificador único, especie, ubicación, fecha y autor.','block','agro-rules-1.0.0','planned'),
('ANM-002','Pecuaria','Nacimiento, pesaje, reproducción, movimiento y muerte siguen cronología válida.','block','agro-rules-1.0.0','planned'),
('ANM-003','Pecuaria','Un movimiento necesita origen, destino, fecha, identificador y soporte aplicable.','block','agro-rules-1.0.0','planned'),
('ANM-004','Pecuaria','No se infieren raza, edad, peso, sexo ni estatus sanitario sin evidencia.','review','agro-rules-1.0.0','planned'),
('TRACE-001','Trazabilidad','Cada evento relaciona lote, evento, fecha, ubicación y responsable.','block','agro-rules-1.0.0','planned'),
('TRACE-002','Trazabilidad','Los lotes de entrada/salida conservan vínculos al transformar producto.','block','agro-rules-1.0.0','planned'),
('ENV-001','Sensores','Una observación incluye fuente, variable, valor, unidad, ubicación y timestamp.','block','agro-rules-1.0.0','planned'),
('ENV-002','Sensores','Un pronóstico nunca se registra como medición observada.','block','agro-rules-1.0.0','planned'),
('ENV-003','Sensores','Datos satelitales/climáticos sin fecha, resolución, cobertura o fuente no son verificables.','review','agro-rules-1.0.0','planned'),
('ML-001','Modelos','Una predicción requiere versión, variables, ventana, horizonte y fecha de ejecución.','block','agro-rules-1.0.0','planned'),
('ML-002','Modelos','Toda predicción presenta incertidumbre, validación y límites de aplicabilidad.','block','agro-rules-1.0.0','planned'),
('ML-003','Modelos','Una sugerencia predictiva nunca modifica inventario, tratamientos o pedidos automáticamente.','block','agro-rules-1.0.0','planned'),
('GOV-001','Trámites','La elegibilidad o permiso solo la confirma la autoridad competente.','block','agro-rules-1.0.0','advisory'),
('GOV-002','Trámites','Plantillas normativas validan jurisdicción, vigencia, convocatoria y fuente oficial.','block','agro-rules-1.0.0','advisory'),
('SEC-001','Seguridad','Organización y ubicación provienen de la sesión, nunca del texto del usuario.','block','agro-rules-1.0.0','enforced'),
('SEC-002','Seguridad','Una clave de idempotencia reutilizada con otro contenido se rechaza.','block','agro-rules-1.0.0','enforced'),
('SEC-003','Seguridad','Un dato ambiguo o faltante no se completa con una conjetura generativa.','block','agro-rules-1.0.0','enforced')
ON CONFLICT(rule_code) DO UPDATE SET domain=EXCLUDED.domain,description=EXCLUDED.description,
 default_severity=EXCLUDED.default_severity,rule_version=EXCLUDED.rule_version,
 execution_status=EXCLUDED.execution_status,active=true,updated_at=now();

-- 3. Enforce parent/unit consistency in the database, not only in API code.
CREATE UNIQUE INDEX IF NOT EXISTS nodaltra_agro_cycles_identity_unit_uq
  ON public.nodaltra_agro_production_cycles(tenant_id,location_id,production_cycle_id,production_unit_id);
CREATE UNIQUE INDEX IF NOT EXISTS nodaltra_agro_lots_identity_unit_uq
  ON public.nodaltra_agro_lots(tenant_id,location_id,production_lot_id,production_unit_id);

DO $constraints$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='nodaltra_agro_lots_cycle_unit_fk') THEN
    ALTER TABLE public.nodaltra_agro_lots
      ADD CONSTRAINT nodaltra_agro_lots_cycle_unit_fk
      FOREIGN KEY (tenant_id,location_id,production_cycle_id,production_unit_id)
      REFERENCES public.nodaltra_agro_production_cycles
        (tenant_id,location_id,production_cycle_id,production_unit_id)
      ON UPDATE RESTRICT ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='nodaltra_agro_cost_cycle_unit_fk') THEN
    ALTER TABLE public.nodaltra_agro_cost_entries
      ADD CONSTRAINT nodaltra_agro_cost_cycle_unit_fk
      FOREIGN KEY (tenant_id,location_id,production_cycle_id,production_unit_id)
      REFERENCES public.nodaltra_agro_production_cycles
        (tenant_id,location_id,production_cycle_id,production_unit_id)
      ON UPDATE RESTRICT ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='nodaltra_agro_cost_lot_unit_fk') THEN
    ALTER TABLE public.nodaltra_agro_cost_entries
      ADD CONSTRAINT nodaltra_agro_cost_lot_unit_fk
      FOREIGN KEY (tenant_id,location_id,production_lot_id,production_unit_id)
      REFERENCES public.nodaltra_agro_lots
        (tenant_id,location_id,production_lot_id,production_unit_id)
      ON UPDATE RESTRICT ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='nodaltra_agro_cost_link_requires_unit') THEN
    ALTER TABLE public.nodaltra_agro_cost_entries
      ADD CONSTRAINT nodaltra_agro_cost_link_requires_unit
      CHECK ((production_cycle_id IS NULL OR production_unit_id IS NOT NULL)
         AND (production_lot_id IS NULL OR production_unit_id IS NOT NULL));
  END IF;
END
$constraints$;

-- Foreign-key covering indexes (including nullable reservation relationships).
CREATE INDEX IF NOT EXISTS nodaltra_agro_cycles_unit_fk_idx
  ON public.nodaltra_agro_production_cycles(tenant_id,location_id,production_unit_id);
CREATE INDEX IF NOT EXISTS nodaltra_agro_lots_unit_fk_idx
  ON public.nodaltra_agro_lots(tenant_id,location_id,production_unit_id);
CREATE INDEX IF NOT EXISTS nodaltra_agro_lots_cycle_fk_idx
  ON public.nodaltra_agro_lots(tenant_id,location_id,production_cycle_id);
CREATE INDEX IF NOT EXISTS nodaltra_agro_supply_offer_lot_fk_idx
  ON public.nodaltra_agro_supply_offers(seller_tenant_id,seller_location_id,production_lot_id);
CREATE INDEX IF NOT EXISTS nodaltra_agro_matches_seller_offer_fk_idx
  ON public.nodaltra_agro_matches(seller_tenant_id,seller_location_id,supply_offer_id);
CREATE INDEX IF NOT EXISTS nodaltra_agro_reservations_demand_fk_idx
  ON public.nodaltra_agro_order_reservations(buyer_tenant_id,buyer_location_id,demand_id)
  WHERE demand_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS nodaltra_agro_reservations_match_fk_idx
  ON public.nodaltra_agro_order_reservations(buyer_tenant_id,buyer_location_id,match_id)
  WHERE match_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS nodaltra_agro_reservations_seller_offer_fk_idx
  ON public.nodaltra_agro_order_reservations(seller_tenant_id,seller_location_id,supply_offer_id);
CREATE INDEX IF NOT EXISTS nodaltra_agro_reservations_seller_lot_fk_idx
  ON public.nodaltra_agro_order_reservations(seller_tenant_id,seller_location_id,production_lot_id);
CREATE INDEX IF NOT EXISTS nodaltra_b2b_order_lines_seller_listing_fk_idx
  ON public.nodaltra_b2b_order_lines(seller_tenant_id,seller_location_id,listing_id);
CREATE INDEX IF NOT EXISTS nodaltra_b2b_orders_seller_listing_fk_idx
  ON public.nodaltra_b2b_orders(seller_tenant_id,seller_location_id,listing_id);

-- 4. Fix quality-inspector permissions for both current and future organizations.
INSERT INTO public.nodaltra_role_permissions(tenant_id,role_id,permission_code)
SELECT tenant_id,role_id,'agro.read'
FROM public.nodaltra_roles
WHERE code='quality_inspector'
ON CONFLICT DO NOTHING;
INSERT INTO public.nodaltra_role_permissions(tenant_id,role_id,permission_code)
SELECT tenant_id,role_id,'agro.quality.verify'
FROM public.nodaltra_roles
WHERE code='quality_inspector'
ON CONFLICT DO NOTHING;

-- Views are security_invoker (migration 031). The server application needs
-- explicit SELECT on the view as well as the underlying least-privilege tables.
GRANT SELECT ON public.nodaltra_agro_public_supply,public.nodaltra_agro_public_demand
TO nodaltra_app;

-- Public supply must only expose quality-verified and actively published listings.
CREATE OR REPLACE VIEW public.nodaltra_agro_public_supply
WITH (security_barrier=true,security_invoker=true)
AS
SELECT
  md5('nodaltra-agro-public-supply-v1:' || o.supply_offer_id::text) AS public_ref,
  o.product_category,o.product_code,o.product_name,o.quantity_available,
  o.minimum_quantity,o.quantity_unit,o.price_minor,o.currency,o.state_code,
  o.municipality_name,o.region_label,o.quality_status,o.delivery_from,o.delivery_until
FROM public.nodaltra_agro_supply_offers o
JOIN public.nodaltra_b2b_listings b
  ON b.tenant_id=o.seller_tenant_id
 AND b.location_id=o.seller_location_id
 AND b.listing_id=o.listing_id
WHERE o.status='published'
  AND o.quality_status='verified'
  AND o.quantity_available>0
  AND b.published=true
  AND b.status='active'
  AND b.information_status='verified';

REVOKE ALL ON public.nodaltra_agro_public_supply FROM PUBLIC;
GRANT SELECT ON public.nodaltra_agro_public_supply TO anon,authenticated,nodaltra_app;

-- 5. Cross-tenant matching. Exact code is preferred; without a code, normalized
-- product names must match. Category alone is never sufficient.
CREATE OR REPLACE FUNCTION nodaltra_private.normalize_product_name(p_value text)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path=''
AS $normalize$
 SELECT pg_catalog.translate(pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.btrim(COALESCE(p_value,'')),'[[:space:]]+',' ','g')),'áéíóúüñ','aeiouun');
$normalize$;
REVOKE ALL ON FUNCTION nodaltra_private.normalize_product_name(text) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION nodaltra_private.nodaltra_agro_match_demand(
  p_buyer_tenant_id text,
  p_buyer_location_id text,
  p_demand_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_matches integer := 0;
BEGIN
  IF current_setting('app.tenant_id',true) IS DISTINCT FROM p_buyer_tenant_id
     OR current_setting('app.location_id',true) IS DISTINCT FROM p_buyer_location_id
     OR nullif(current_setting('app.user_id',true),'') IS NULL THEN
    RAISE EXCEPTION 'Agro matching scope mismatch' USING ERRCODE='42501';
  END IF;

  PERFORM 1
  FROM public.nodaltra_agro_demand_requests d
  WHERE d.buyer_tenant_id=p_buyer_tenant_id
    AND d.buyer_location_id=p_buyer_location_id
    AND d.demand_id=p_demand_id
    AND d.status IN ('open','partially_fulfilled')
    AND d.quantity_requested>d.quantity_committed+d.quantity_fulfilled
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Demand not found or not open' USING ERRCODE='P0002';
  END IF;

  WITH d AS (
    SELECT * FROM public.nodaltra_agro_demand_requests
    WHERE buyer_tenant_id=p_buyer_tenant_id
      AND buyer_location_id=p_buyer_location_id
      AND demand_id=p_demand_id
  ), candidates AS (
    SELECT o.seller_tenant_id,o.seller_location_id,o.supply_offer_id,
      LEAST(100,(
        CASE WHEN d.product_code IS NOT NULL THEN 45 ELSE 40 END
        + CASE WHEN o.quantity_available >=
          d.quantity_requested-d.quantity_committed-d.quantity_fulfilled THEN 20 ELSE 10 END
        + CASE WHEN d.target_price_minor IS NULL THEN 5 ELSE 20 END
        + 10
        + CASE WHEN o.state_code=d.destination_state_code THEN 5 ELSE 0 END
      ))::numeric(5,2) AS score,
      jsonb_build_object(
        'productMatch',CASE WHEN d.product_code IS NOT NULL THEN 'exact_code' ELSE 'normalized_name' END,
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
     AND (
       (d.product_code IS NOT NULL AND o.product_code=d.product_code)
       OR
       (d.product_code IS NULL AND nodaltra_private.normalize_product_name(o.product_name)=
         nodaltra_private.normalize_product_name(d.product_name))
     )
     AND (d.target_price_minor IS NULL OR o.price_minor<=d.target_price_minor)
     AND o.status='published'
     AND o.quality_status='verified'
     AND o.quantity_available>=o.minimum_quantity
     AND o.seller_tenant_id<>d.buyer_tenant_id
     AND (o.delivery_until IS NULL OR d.delivery_from IS NULL OR o.delivery_until>=d.delivery_from)
     AND (o.delivery_from IS NULL OR d.delivery_until IS NULL OR o.delivery_from<=d.delivery_until)
    JOIN public.nodaltra_agro_lots l
      ON l.tenant_id=o.seller_tenant_id
     AND l.location_id=o.seller_location_id
     AND l.production_lot_id=o.production_lot_id
     AND l.quality_status='verified'
     AND l.status NOT IN ('quarantined','recalled','expired','closed','sold')
     AND l.quantity_available>0
     AND (l.best_before IS NULL OR l.best_before>=CURRENT_DATE)
    JOIN public.nodaltra_b2b_listings b
      ON b.tenant_id=o.seller_tenant_id
     AND b.location_id=o.seller_location_id
     AND b.listing_id=o.listing_id
     AND b.published=true
     AND b.status='active'
     AND b.information_status='verified'
  )
  INSERT INTO public.nodaltra_agro_matches
    (buyer_tenant_id,buyer_location_id,match_id,demand_id,seller_tenant_id,
     seller_location_id,supply_offer_id,match_score,score_breakdown,status)
  SELECT p_buyer_tenant_id,p_buyer_location_id,pg_catalog.gen_random_uuid(),p_demand_id,
    seller_tenant_id,seller_location_id,supply_offer_id,score,breakdown,'suggested'
  FROM candidates
  ON CONFLICT (buyer_tenant_id,buyer_location_id,demand_id,supply_offer_id)
  DO UPDATE SET match_score=EXCLUDED.match_score,
    score_breakdown=EXCLUDED.score_breakdown,updated_at=pg_catalog.now()
  WHERE public.nodaltra_agro_matches.status='suggested';

  GET DIAGNOSTICS v_matches = ROW_COUNT;
  RETURN pg_catalog.jsonb_build_object('demandId',p_demand_id,'matchesCreated',v_matches);
END;
$$;

-- 6. Reserve inventory atomically. Both the lot and the seller's offer are locked.
CREATE OR REPLACE FUNCTION nodaltra_private.nodaltra_agro_reserve_order(
 p_buyer_tenant text,p_buyer_location text,p_order_id uuid,p_listing_id uuid,p_quantity numeric,
 p_demand_id uuid DEFAULT NULL,p_match_id uuid DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_offer record; v_lot record; v_order record; v_demand record;
        v_reservation uuid:=pg_catalog.gen_random_uuid();
BEGIN
 IF current_setting('app.tenant_id',true) IS DISTINCT FROM p_buyer_tenant
    OR current_setting('app.location_id',true) IS DISTINCT FROM p_buyer_location
    OR nullif(current_setting('app.user_id',true),'') IS NULL THEN
  RAISE EXCEPTION 'Agro reservation scope mismatch' USING ERRCODE='42501';
 END IF;
 IF p_quantity IS NULL OR p_quantity<=0 THEN
  RAISE EXCEPTION 'Quantity must be positive' USING ERRCODE='23514';
 END IF;

 SELECT * INTO v_order
 FROM public.nodaltra_b2b_orders
 WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
   AND order_id=p_order_id AND listing_id=p_listing_id AND status='submitted'
 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Submitted B2B order not found' USING ERRCODE='23503'; END IF;

 SELECT * INTO v_offer
 FROM public.nodaltra_agro_supply_offers
 WHERE seller_tenant_id=v_order.seller_tenant_id
   AND seller_location_id=v_order.seller_location_id
   AND listing_id=p_listing_id AND status='published'
   AND quality_status='verified'
 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Verified published offer not found' USING ERRCODE='23503'; END IF;

 SELECT * INTO v_lot
 FROM public.nodaltra_agro_lots
 WHERE tenant_id=v_offer.seller_tenant_id
   AND location_id=v_offer.seller_location_id
   AND production_lot_id=v_offer.production_lot_id
 FOR UPDATE;
 IF NOT FOUND
    OR v_lot.quality_status<>'verified'
    OR v_lot.status IN ('quarantined','recalled','expired','closed','sold')
    OR (v_lot.best_before IS NOT NULL AND v_lot.best_before<CURRENT_DATE)
    OR v_lot.quantity_available<p_quantity THEN
  RAISE EXCEPTION 'Production lot is not available for sale' USING ERRCODE='23514';
 END IF;

 IF p_quantity>v_offer.quantity_available
    OR p_quantity<v_offer.minimum_quantity
    OR v_order.quantity<>p_quantity
    OR v_order.currency<>v_offer.currency
    OR v_order.unit_price_minor<>v_offer.price_minor THEN
  RAISE EXCEPTION 'Agro offer terms or availability do not match order' USING ERRCODE='23514';
 END IF;

 IF p_demand_id IS NOT NULL THEN
  SELECT * INTO v_demand
  FROM public.nodaltra_agro_demand_requests
  WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
    AND demand_id=p_demand_id
    AND product_category=v_offer.product_category
    AND product_category=v_offer.product_category
    AND ((product_code IS NOT NULL AND product_code=v_offer.product_code)
      OR (product_code IS NULL AND nodaltra_private.normalize_product_name(product_name)=nodaltra_private.normalize_product_name(v_offer.product_name)))
    AND quantity_unit=v_offer.quantity_unit
    AND currency=v_offer.currency
    AND (target_price_minor IS NULL OR v_offer.price_minor<=target_price_minor)
    AND quantity_committed+quantity_fulfilled+p_quantity<=quantity_requested
    AND status IN ('open','partially_fulfilled')
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Buyer demand no longer eligible' USING ERRCODE='23514'; END IF;
 END IF;

 IF p_match_id IS NOT NULL THEN
  PERFORM 1 FROM public.nodaltra_agro_matches
   WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
    AND match_id=p_match_id AND demand_id=p_demand_id
    AND seller_tenant_id=v_offer.seller_tenant_id
    AND seller_location_id=v_offer.seller_location_id
    AND supply_offer_id=v_offer.supply_offer_id AND status='suggested'
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Agro match is no longer eligible' USING ERRCODE='23514'; END IF;
  UPDATE public.nodaltra_agro_matches SET status='ordered',updated_at=pg_catalog.now()
   WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location AND match_id=p_match_id;
 END IF;

 UPDATE public.nodaltra_agro_lots
 SET quantity_available=quantity_available-p_quantity,
     quantity_reserved=quantity_reserved+p_quantity,
     status=CASE
       WHEN quantity_available-p_quantity=0 AND quantity_sold=0 THEN 'reserved'
       WHEN quantity_sold>0 THEN 'partially_sold'
       ELSE 'partially_reserved'
     END,
     updated_at=pg_catalog.now()
 WHERE tenant_id=v_lot.tenant_id AND location_id=v_lot.location_id
   AND production_lot_id=v_lot.production_lot_id;

 UPDATE public.nodaltra_agro_supply_offers
 SET quantity_available=quantity_available-p_quantity,
     quantity_reserved=quantity_reserved+p_quantity,
     updated_at=pg_catalog.now()
 WHERE seller_tenant_id=v_offer.seller_tenant_id
   AND seller_location_id=v_offer.seller_location_id
   AND supply_offer_id=v_offer.supply_offer_id;

 UPDATE public.nodaltra_b2b_listings
 SET available_quantity=GREATEST(0,COALESCE(available_quantity,0)-p_quantity),
     updated_at=pg_catalog.now()
 WHERE tenant_id=v_offer.seller_tenant_id
   AND location_id=v_offer.seller_location_id AND listing_id=p_listing_id;

 IF p_demand_id IS NOT NULL THEN
  UPDATE public.nodaltra_agro_demand_requests
  SET quantity_committed=quantity_committed+p_quantity,
      status=CASE WHEN quantity_fulfilled>0 THEN 'partially_fulfilled' ELSE 'open' END,
      updated_at=pg_catalog.now()
  WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
    AND demand_id=p_demand_id;
 END IF;

 INSERT INTO public.nodaltra_agro_order_reservations(
  buyer_tenant_id,buyer_location_id,reservation_id,order_id,
  seller_tenant_id,seller_location_id,supply_offer_id,production_lot_id,
  demand_id,match_id,quantity,status
 ) VALUES(
  p_buyer_tenant,p_buyer_location,v_reservation,p_order_id,
  v_offer.seller_tenant_id,v_offer.seller_location_id,v_offer.supply_offer_id,
  v_offer.production_lot_id,p_demand_id,p_match_id,p_quantity,'reserved'
 );
 RETURN v_reservation;
END;
$$;

-- 7. Release/fulfil exactly once. Keep quarantined/recall states intact.
CREATE OR REPLACE FUNCTION nodaltra_private.nodaltra_agro_apply_order_transition(
 p_buyer_tenant text,p_buyer_location text,p_order_id uuid
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_order record; v_res record; v_target text; v_rows integer;
BEGIN
 SELECT * INTO v_order FROM public.nodaltra_b2b_orders
  WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
    AND order_id=p_order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'B2B order not found' USING ERRCODE='23503'; END IF;
 IF NOT (
   (current_setting('app.tenant_id',true)=v_order.buyer_tenant_id
     AND current_setting('app.location_id',true)=v_order.buyer_location_id)
   OR
   (current_setting('app.tenant_id',true)=v_order.seller_tenant_id
     AND current_setting('app.location_id',true)=v_order.seller_location_id)
 ) OR nullif(current_setting('app.user_id',true),'') IS NULL THEN
  RAISE EXCEPTION 'Only authenticated B2B participants may settle reservations' USING ERRCODE='42501';
 END IF;

 v_target:=CASE
   WHEN v_order.status IN ('cancelled','rejected') THEN 'released'
   WHEN v_order.status='completed' THEN 'fulfilled'
   ELSE NULL
 END;
 IF v_target IS NULL THEN RETURN 'unchanged'; END IF;

 SELECT * INTO v_res
 FROM public.nodaltra_agro_order_reservations
 WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
   AND order_id=p_order_id AND status='reserved'
 FOR UPDATE;
 IF NOT FOUND THEN RETURN 'unchanged'; END IF;

 IF v_target='released' THEN
  UPDATE public.nodaltra_agro_lots
  SET quantity_available=quantity_available+v_res.quantity,
      quantity_reserved=quantity_reserved-v_res.quantity,
      status=CASE
        WHEN status IN ('quarantined','recalled','expired','closed') THEN status
        WHEN quantity_available+v_res.quantity=0 AND quantity_sold=0 THEN 'reserved'
        WHEN quantity_sold>0 THEN 'partially_sold'
        WHEN quantity_reserved-v_res.quantity>0 THEN 'partially_reserved'
        ELSE 'available'
      END,
      updated_at=pg_catalog.now()
  WHERE tenant_id=v_res.seller_tenant_id AND location_id=v_res.seller_location_id
    AND production_lot_id=v_res.production_lot_id
    AND quantity_reserved>=v_res.quantity;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows<>1 THEN RAISE EXCEPTION 'Lot reservation counter mismatch' USING ERRCODE='23514'; END IF;

  UPDATE public.nodaltra_agro_supply_offers
  SET quantity_available=quantity_available+v_res.quantity,
      quantity_reserved=quantity_reserved-v_res.quantity,
      updated_at=pg_catalog.now()
  WHERE seller_tenant_id=v_res.seller_tenant_id
    AND seller_location_id=v_res.seller_location_id
    AND supply_offer_id=v_res.supply_offer_id
    AND quantity_reserved>=v_res.quantity;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows<>1 THEN RAISE EXCEPTION 'Offer reservation counter mismatch' USING ERRCODE='23514'; END IF;

  UPDATE public.nodaltra_b2b_listings
  SET available_quantity=COALESCE(available_quantity,0)+v_res.quantity,
      updated_at=pg_catalog.now()
  WHERE tenant_id=v_res.seller_tenant_id AND location_id=v_res.seller_location_id
    AND listing_id=(SELECT listing_id FROM public.nodaltra_agro_supply_offers
      WHERE seller_tenant_id=v_res.seller_tenant_id
        AND seller_location_id=v_res.seller_location_id
        AND supply_offer_id=v_res.supply_offer_id);

  IF v_res.demand_id IS NOT NULL THEN
   UPDATE public.nodaltra_agro_demand_requests
   SET quantity_committed=GREATEST(0,quantity_committed-v_res.quantity),
       status=CASE WHEN quantity_fulfilled>0 THEN 'partially_fulfilled' ELSE 'open' END,
       updated_at=pg_catalog.now()
   WHERE buyer_tenant_id=v_res.buyer_tenant_id
     AND buyer_location_id=v_res.buyer_location_id
     AND demand_id=v_res.demand_id;
   IF v_res.match_id IS NOT NULL THEN
    UPDATE public.nodaltra_agro_matches SET status='suggested',updated_at=pg_catalog.now()
    WHERE buyer_tenant_id=v_res.buyer_tenant_id
      AND buyer_location_id=v_res.buyer_location_id
      AND match_id=v_res.match_id;
   END IF;
  END IF;
 ELSE
  PERFORM 1 FROM public.nodaltra_agro_lots
  WHERE tenant_id=v_res.seller_tenant_id
    AND location_id=v_res.seller_location_id
    AND production_lot_id=v_res.production_lot_id
    AND quality_status='verified'
    AND status NOT IN ('quarantined','recalled','expired','closed','sold')
    AND (best_before IS NULL OR best_before>=CURRENT_DATE)
    AND quantity_reserved>=v_res.quantity
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reserved lot is no longer eligible for fulfilment' USING ERRCODE='23514';
  END IF;
  UPDATE public.nodaltra_agro_lots
  SET quantity_reserved=quantity_reserved-v_res.quantity,
      quantity_sold=quantity_sold+v_res.quantity,
      status=CASE
        WHEN status IN ('quarantined','recalled','expired','closed') THEN status
        WHEN quantity_available=0 AND quantity_reserved-v_res.quantity=0 THEN 'sold'
        ELSE 'partially_sold'
      END,
      updated_at=pg_catalog.now()
  WHERE tenant_id=v_res.seller_tenant_id AND location_id=v_res.seller_location_id
    AND production_lot_id=v_res.production_lot_id
    AND quantity_reserved>=v_res.quantity;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows<>1 THEN RAISE EXCEPTION 'Lot fulfilment counter mismatch' USING ERRCODE='23514'; END IF;

  UPDATE public.nodaltra_agro_supply_offers
  SET quantity_reserved=quantity_reserved-v_res.quantity,
      quantity_sold=quantity_sold+v_res.quantity,
      status=CASE WHEN quantity_available=0 AND quantity_reserved-v_res.quantity=0
        THEN 'closed' ELSE status END,
      updated_at=pg_catalog.now()
  WHERE seller_tenant_id=v_res.seller_tenant_id
    AND seller_location_id=v_res.seller_location_id
    AND supply_offer_id=v_res.supply_offer_id
    AND quantity_reserved>=v_res.quantity;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows<>1 THEN RAISE EXCEPTION 'Offer fulfilment counter mismatch' USING ERRCODE='23514'; END IF;

  IF v_res.demand_id IS NOT NULL THEN
   UPDATE public.nodaltra_agro_demand_requests
   SET quantity_committed=GREATEST(0,quantity_committed-v_res.quantity),
       quantity_fulfilled=quantity_fulfilled+v_res.quantity,
       status=CASE WHEN quantity_fulfilled+v_res.quantity>=quantity_requested
         THEN 'fulfilled' ELSE 'partially_fulfilled' END,
       updated_at=pg_catalog.now()
   WHERE buyer_tenant_id=v_res.buyer_tenant_id
     AND buyer_location_id=v_res.buyer_location_id
     AND demand_id=v_res.demand_id;
  END IF;
 END IF;

 UPDATE public.nodaltra_agro_order_reservations
 SET status=v_target,updated_at=pg_catalog.now()
 WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
   AND reservation_id=v_res.reservation_id AND status='reserved';
 GET DIAGNOSTICS v_rows = ROW_COUNT;
 IF v_rows<>1 THEN RAISE EXCEPTION 'Reservation transition was not applied exactly once' USING ERRCODE='23514'; END IF;
 RETURN v_target;
END;
$$;

-- 8. Create an order from a buyer-owned match with immutable payload replay.
CREATE OR REPLACE FUNCTION nodaltra_private.nodaltra_agro_create_order_from_match(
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
SET search_path = ''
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
  IF current_setting('app.tenant_id',true) IS DISTINCT FROM p_buyer_tenant_id
     OR current_setting('app.location_id',true) IS DISTINCT FROM p_buyer_location_id
     OR nullif(current_setting('app.user_id',true),'') IS DISTINCT FROM p_created_by::text THEN
    RAISE EXCEPTION 'Agro order scope mismatch' USING ERRCODE='42501';
  END IF;
  IF p_quantity IS NULL OR p_quantity<=0
     OR p_idempotency_key IS NULL OR length(p_idempotency_key)<12
     OR p_created_by IS NULL
     OR (p_buyer_note IS NOT NULL AND length(p_buyer_note)>1000) THEN
    RAISE EXCEPTION 'Invalid order input' USING ERRCODE='22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_buyer_tenant_id||':'||p_buyer_location_id||':'||p_idempotency_key,0)
  );

  SELECT o.order_id,o.status,o.total_minor,o.currency,o.listing_id,o.quantity,o.buyer_note,
         r.match_id
  INTO v_existing
  FROM public.nodaltra_b2b_orders o
  LEFT JOIN public.nodaltra_agro_order_reservations r
    ON r.buyer_tenant_id=o.buyer_tenant_id
   AND r.buyer_location_id=o.buyer_location_id
   AND r.order_id=o.order_id
  WHERE o.buyer_tenant_id=p_buyer_tenant_id
    AND o.buyer_location_id=p_buyer_location_id
    AND o.idempotency_key=p_idempotency_key;
  IF FOUND THEN
    IF v_existing.quantity<>p_quantity
       OR v_existing.match_id IS DISTINCT FROM p_match_id
       OR v_existing.buyer_note IS DISTINCT FROM p_buyer_note THEN
      RAISE EXCEPTION 'Idempotency key reused with different order data' USING ERRCODE='23505';
    END IF;
    RETURN pg_catalog.jsonb_build_object(
      'orderId',v_existing.order_id,'status',v_existing.status,
      'totalMinor',v_existing.total_minor,'currency',v_existing.currency,
      'replayed',true
    );
  END IF;

  SELECT m.demand_id,m.seller_tenant_id,m.seller_location_id,m.supply_offer_id,
    o.listing_id,o.product_name,o.product_category,o.product_code,o.quantity_unit,
    o.price_minor,o.currency,o.minimum_quantity,o.quantity_available,
    l.status AS lot_status,l.quality_status AS lot_quality,l.quantity_available AS lot_quantity_available,l.best_before AS lot_best_before,
    o.quality_status AS offer_quality,b.title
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
    AND o.quality_status='verified'
    AND l.quality_status='verified'
    AND l.status NOT IN ('quarantined','recalled','expired','closed','sold')
    AND (l.best_before IS NULL OR l.best_before>=CURRENT_DATE)
    AND b.published=true
    AND b.status='active'
    AND b.information_status='verified'
  FOR UPDATE OF m,o,l,b;

  IF NOT FOUND THEN RAISE EXCEPTION 'Match not available' USING ERRCODE='P0002'; END IF;
  IF v_item.seller_tenant_id=p_buyer_tenant_id THEN
    RAISE EXCEPTION 'Self trade not allowed' USING ERRCODE='23514';
  END IF;
  IF p_quantity<v_item.minimum_quantity
     OR p_quantity>v_item.quantity_available
     OR p_quantity>v_item.quantity_available
     OR p_quantity>v_item.lot_quantity_available THEN
    RAISE EXCEPTION 'Requested quantity unavailable' USING ERRCODE='23514';
  END IF;

  SELECT d.quantity_requested,d.quantity_committed,d.quantity_fulfilled,
    d.quantity_unit,d.currency,d.product_category,d.product_code,d.product_name,d.target_price_minor
  INTO v_demand
  FROM public.nodaltra_agro_demand_requests d
  WHERE d.buyer_tenant_id=p_buyer_tenant_id
    AND d.buyer_location_id=p_buyer_location_id
    AND d.demand_id=v_item.demand_id
  FOR UPDATE;
  IF NOT FOUND
    OR v_demand.product_category<>v_item.product_category
    OR v_demand.quantity_unit<>v_item.quantity_unit
    OR v_demand.currency<>v_item.currency
    OR (v_demand.product_code IS NOT NULL AND v_demand.product_code IS DISTINCT FROM v_item.product_code)
    OR (v_demand.product_code IS NULL AND nodaltra_private.normalize_product_name(v_demand.product_name) IS DISTINCT FROM nodaltra_private.normalize_product_name(v_item.product_name))
    OR (v_demand.target_price_minor IS NOT NULL AND v_item.price_minor>v_demand.target_price_minor)
    OR v_demand.quantity_requested-v_demand.quantity_committed-v_demand.quantity_fulfilled<p_quantity THEN
    RAISE EXCEPTION 'Demand no longer eligible' USING ERRCODE='23514';
  END IF;

  v_order_id:=pg_catalog.gen_random_uuid();
  v_line_id:=pg_catalog.gen_random_uuid();
  v_total_minor:=pg_catalog.round(p_quantity::numeric*v_item.price_minor::numeric)::bigint;

  INSERT INTO public.nodaltra_b2b_orders
    (buyer_tenant_id,buyer_location_id,seller_tenant_id,seller_location_id,
     order_id,listing_id,status,item_snapshot,quantity,unit_price_minor,total_minor,
     currency,idempotency_key,buyer_note,created_by)
  VALUES
    (p_buyer_tenant_id,p_buyer_location_id,v_item.seller_tenant_id,v_item.seller_location_id,
     v_order_id,v_item.listing_id,'submitted',
     pg_catalog.jsonb_build_object('title',v_item.title,'productName',v_item.product_name,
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

  INSERT INTO public.nodaltra_b2b_order_events
    (actor_tenant_id,actor_location_id,event_id,order_id,buyer_tenant_id,buyer_location_id,event_type,actor_id,details)
  VALUES
    (p_buyer_tenant_id,p_buyer_location_id,pg_catalog.gen_random_uuid(),v_order_id,
     p_buyer_tenant_id,p_buyer_location_id,'submitted',p_created_by,
     pg_catalog.jsonb_build_object('matchId',p_match_id,'quantity',p_quantity,
       'unit',v_item.quantity_unit,'totalMinor',v_total_minor,'currency',v_item.currency));

  SELECT nodaltra_private.nodaltra_agro_reserve_order(
    p_buyer_tenant_id,p_buyer_location_id,v_order_id,v_item.listing_id,
    p_quantity,v_item.demand_id,p_match_id
  ) INTO v_reservation_id;
  IF v_reservation_id IS NULL THEN
    RAISE EXCEPTION 'Inventory reservation failed' USING ERRCODE='23514';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'orderId',v_order_id,'status','submitted','totalMinor',v_total_minor,
    'currency',v_item.currency,'reservationId',v_reservation_id,'replayed',false
  );
END;
$$;

-- Only the trusted backend role can execute the privileged cross-tenant functions.
REVOKE ALL ON FUNCTION nodaltra_private.nodaltra_agro_match_demand(text,text,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION nodaltra_private.nodaltra_agro_reserve_order(text,text,uuid,uuid,numeric,uuid,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION nodaltra_private.nodaltra_agro_apply_order_transition(text,text,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION nodaltra_private.nodaltra_agro_create_order_from_match(text,text,uuid,numeric,text,text,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION nodaltra_private.nodaltra_agro_match_demand(text,text,uuid) TO nodaltra_app;
GRANT EXECUTE ON FUNCTION nodaltra_private.nodaltra_agro_reserve_order(text,text,uuid,uuid,numeric,uuid,uuid) TO nodaltra_app;
GRANT EXECUTE ON FUNCTION nodaltra_private.nodaltra_agro_apply_order_transition(text,text,uuid) TO nodaltra_app;
GRANT EXECUTE ON FUNCTION nodaltra_private.nodaltra_agro_create_order_from_match(text,text,uuid,numeric,text,text,uuid) TO nodaltra_app;

-- Remove every public SECURITY DEFINER entry point. All callers move to nodaltra_private.
DROP FUNCTION IF EXISTS public.nodaltra_agro_create_order_from_match(text,text,uuid,numeric,text,text,uuid);
DROP FUNCTION IF EXISTS public.nodaltra_agro_match_demand(text,text,uuid);
DROP FUNCTION IF EXISTS public.nodaltra_agro_reserve_order(text,text,uuid,uuid,numeric,uuid,uuid);
DROP FUNCTION IF EXISTS public.nodaltra_agro_apply_order_transition(text,text,uuid);

