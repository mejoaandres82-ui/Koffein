-- NODALTRA Agro producer/buyer network: production lots, quality, losses,
-- append-only traceability, public supply/demand and atomic B2B reservations.

CREATE TABLE IF NOT EXISTS nodaltra_agro_production_units (
 tenant_id text NOT NULL, location_id text NOT NULL, production_unit_id uuid NOT NULL,
 code text NOT NULL CHECK(length(trim(code)) BETWEEN 1 AND 64),
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 180),
 unit_type text NOT NULL CHECK(unit_type IN ('farm','ranch','greenhouse','orchard','apiary','dairy','poultry_house','feedlot','aquaculture_farm','packing_house','processing_plant','cold_storage','cooperative_center','warehouse','other')),
 state_code text NOT NULL CHECK(state_code ~ '^MX-[A-Z]{3}$'), state_name text NOT NULL,
 municipality_code text CHECK(municipality_code IS NULL OR municipality_code ~ '^[0-9]{2}-[0-9]{3}$'),
 municipality_name text, locality text,
 address_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(address_snapshot)='object'),
 latitude numeric(10,7) CHECK(latitude IS NULL OR latitude BETWEEN -90 AND 90),
 longitude numeric(10,7) CHECK(longitude IS NULL OR longitude BETWEEN -180 AND 180),
 productive_area numeric(18,6) CHECK(productive_area IS NULL OR productive_area>=0),
 area_unit text CHECK(area_unit IS NULL OR area_unit IN ('ha','m2','acre')),
 verification_status text NOT NULL DEFAULT 'pending' CHECK(verification_status IN ('pending','verified','conflict','rejected')),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive','suspended')),
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),
 created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,production_unit_id), UNIQUE(tenant_id,location_id,code),
 FOREIGN KEY(tenant_id,location_id) REFERENCES nodaltra_locations(tenant_id,location_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_production_units_geo ON nodaltra_agro_production_units(state_code,municipality_code,unit_type,status);

CREATE TABLE IF NOT EXISTS nodaltra_agro_production_cycles (
 tenant_id text NOT NULL, location_id text NOT NULL, production_cycle_id uuid NOT NULL,
 production_unit_id uuid NOT NULL,
 cycle_type text NOT NULL CHECK(cycle_type IN ('crop','livestock','apiculture','aquaculture','mixed','processing')),
 product_category text NOT NULL CHECK(product_category IN ('crop','livestock','dairy','eggs','honey','aquaculture','processed','inputs','feed','other')),
 product_code text, product_name text NOT NULL, species_code text, species_name text, variety_or_breed text,
 production_system text CHECK(production_system IS NULL OR production_system IN ('conventional','organic','regenerative','integrated','other')),
 cycle_label text, starts_on date NOT NULL, expected_ends_on date, closed_on date,
 planned_quantity numeric(20,6) CHECK(planned_quantity IS NULL OR planned_quantity>=0),
 actual_quantity numeric(20,6) CHECK(actual_quantity IS NULL OR actual_quantity>=0),
 quantity_unit text NOT NULL, area_planted numeric(18,6), area_harvested numeric(18,6),
 status text NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','active','completed','cancelled')),
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),
 created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,production_cycle_id),
 FOREIGN KEY(tenant_id,location_id,production_unit_id) REFERENCES nodaltra_agro_production_units(tenant_id,location_id,production_unit_id),
 CHECK(expected_ends_on IS NULL OR expected_ends_on>=starts_on),
 CHECK(closed_on IS NULL OR closed_on>=starts_on),
 CHECK(area_planted IS NULL OR area_planted>=0),
 CHECK(area_harvested IS NULL OR area_harvested>=0),
 CHECK(area_harvested IS NULL OR area_planted IS NULL OR area_harvested<=area_planted)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_cycles_product ON nodaltra_agro_production_cycles(product_category,product_code,starts_on DESC);

CREATE TABLE IF NOT EXISTS nodaltra_agro_lots (
 tenant_id text NOT NULL, location_id text NOT NULL, production_lot_id uuid NOT NULL,
 production_unit_id uuid NOT NULL, production_cycle_id uuid,
 lot_code text NOT NULL CHECK(length(trim(lot_code)) BETWEEN 1 AND 100),
 product_category text NOT NULL CHECK(product_category IN ('crop','livestock','dairy','eggs','honey','aquaculture','processed','inputs','feed','other')),
 product_code text, product_name text NOT NULL, species_name text, variety_or_breed text,
 quantity_produced numeric(20,6) NOT NULL CHECK(quantity_produced>0),
 quantity_available numeric(20,6) NOT NULL CHECK(quantity_available>=0),
 quantity_reserved numeric(20,6) NOT NULL DEFAULT 0 CHECK(quantity_reserved>=0),
 quantity_sold numeric(20,6) NOT NULL DEFAULT 0 CHECK(quantity_sold>=0),
 quantity_lost numeric(20,6) NOT NULL DEFAULT 0 CHECK(quantity_lost>=0),
 quantity_unit text NOT NULL, indicative_price_minor bigint CHECK(indicative_price_minor IS NULL OR indicative_price_minor>=0),
 currency char(3) NOT NULL DEFAULT 'MXN' CHECK(currency ~ '^[A-Z]{3}$'),
 produced_on date, harvest_on date, best_before date,
 quality_status text NOT NULL DEFAULT 'pending' CHECK(quality_status IN ('pending','verified','conditional','rejected','unknown')),
 status text NOT NULL DEFAULT 'available' CHECK(status IN ('available','partially_reserved','reserved','partially_sold','sold','quarantined','recalled','expired','closed')),
 state_code text NOT NULL CHECK(state_code ~ '^MX-[A-Z]{3}$'), municipality_code text, municipality_name text,
 attributes jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(attributes)='object'),
 certifications jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(certifications)='array'),
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),
 created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,production_lot_id), UNIQUE(tenant_id,location_id,lot_code),
 FOREIGN KEY(tenant_id,location_id,production_unit_id) REFERENCES nodaltra_agro_production_units(tenant_id,location_id,production_unit_id),
 FOREIGN KEY(tenant_id,location_id,production_cycle_id) REFERENCES nodaltra_agro_production_cycles(tenant_id,location_id,production_cycle_id),
 CHECK(quantity_available+quantity_reserved+quantity_sold+quantity_lost<=quantity_produced),
 CHECK(best_before IS NULL OR harvest_on IS NULL OR best_before>=harvest_on)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_lots_owner ON nodaltra_agro_lots(tenant_id,location_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS nodaltra_agro_lots_product ON nodaltra_agro_lots(product_category,product_code,state_code,municipality_code,status);

CREATE TABLE IF NOT EXISTS nodaltra_agro_loss_events (
 tenant_id text NOT NULL, location_id text NOT NULL, loss_event_id uuid NOT NULL, production_lot_id uuid NOT NULL,
 event_type text NOT NULL CHECK(event_type IN ('weather','drought','flood','pest','disease','mortality','spoilage','storage','transport','quality_rejection','theft','handling','other')),
 quantity numeric(20,6) NOT NULL CHECK(quantity>0), quantity_unit text NOT NULL,
 estimated_value_minor bigint CHECK(estimated_value_minor IS NULL OR estimated_value_minor>=0),
 currency char(3) NOT NULL DEFAULT 'MXN' CHECK(currency ~ '^[A-Z]{3}$'),
 root_cause text, corrective_action text, occurred_at timestamptz NOT NULL,
 evidence jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(evidence)='array'),
 idempotency_key text NOT NULL CHECK(length(idempotency_key) BETWEEN 12 AND 180),
 created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,loss_event_id), UNIQUE(tenant_id,location_id,idempotency_key),
 FOREIGN KEY(tenant_id,location_id,production_lot_id) REFERENCES nodaltra_agro_lots(tenant_id,location_id,production_lot_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_loss_lot ON nodaltra_agro_loss_events(tenant_id,location_id,production_lot_id,occurred_at DESC);

CREATE TABLE IF NOT EXISTS nodaltra_agro_quality_checks (
 tenant_id text NOT NULL, location_id text NOT NULL, quality_check_id uuid NOT NULL, production_lot_id uuid NOT NULL,
 check_type text NOT NULL CHECK(length(trim(check_type)) BETWEEN 1 AND 80),
 status text NOT NULL CHECK(status IN ('passed','failed','conditional','pending')),
 checked_at timestamptz NOT NULL DEFAULT now(), checked_by uuid NOT NULL, method text,
 results jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(results)='object'),
 evidence jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(evidence)='array'), notes text,
 PRIMARY KEY(tenant_id,location_id,quality_check_id),
 FOREIGN KEY(tenant_id,location_id,production_lot_id) REFERENCES nodaltra_agro_lots(tenant_id,location_id,production_lot_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_quality_lot ON nodaltra_agro_quality_checks(tenant_id,location_id,production_lot_id,checked_at DESC);

CREATE TABLE IF NOT EXISTS nodaltra_agro_traceability_events (
 tenant_id text NOT NULL, location_id text NOT NULL, traceability_event_id uuid NOT NULL, production_lot_id uuid NOT NULL,
 sequence bigint NOT NULL CHECK(sequence>0),
 event_type text NOT NULL CHECK(event_type IN ('created','harvested','processed','packed','quality_checked','stored','temperature_recorded','shipped','received','transferred','loss_recorded','recalled','note')),
 occurred_at timestamptz NOT NULL, actor_id uuid NOT NULL,
 details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(details)='object'),
 previous_hash char(64), event_hash char(64) NOT NULL CHECK(event_hash ~ '^[0-9a-f]{64}$'),
 PRIMARY KEY(tenant_id,location_id,traceability_event_id), UNIQUE(tenant_id,location_id,production_lot_id,sequence),
 FOREIGN KEY(tenant_id,location_id,production_lot_id) REFERENCES nodaltra_agro_lots(tenant_id,location_id,production_lot_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_trace_lot ON nodaltra_agro_traceability_events(tenant_id,location_id,production_lot_id,sequence);

CREATE TABLE IF NOT EXISTS nodaltra_agro_supply_offers (
 seller_tenant_id text NOT NULL, seller_location_id text NOT NULL, supply_offer_id uuid NOT NULL,
 production_lot_id uuid NOT NULL, listing_id uuid NOT NULL,
 product_category text NOT NULL, product_code text, product_name text NOT NULL,
 quantity_offered numeric(20,6) NOT NULL CHECK(quantity_offered>0),
 quantity_available numeric(20,6) NOT NULL CHECK(quantity_available>=0),
 quantity_reserved numeric(20,6) NOT NULL DEFAULT 0 CHECK(quantity_reserved>=0),
 quantity_sold numeric(20,6) NOT NULL DEFAULT 0 CHECK(quantity_sold>=0),
 minimum_quantity numeric(20,6) NOT NULL CHECK(minimum_quantity>0), quantity_unit text NOT NULL,
 price_minor bigint NOT NULL CHECK(price_minor>=0), currency char(3) NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 state_code text NOT NULL CHECK(state_code ~ '^MX-[A-Z]{3}$'), municipality_code text, municipality_name text, region_label text,
 quality_status text NOT NULL DEFAULT 'pending' CHECK(quality_status IN ('pending','verified','conditional','rejected','unknown')),
 delivery_from date, delivery_until date,
 certifications jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(certifications)='array'),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','paused','closed')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(seller_tenant_id,seller_location_id,supply_offer_id),
 UNIQUE(seller_tenant_id,seller_location_id,listing_id),
 FOREIGN KEY(seller_tenant_id,seller_location_id,production_lot_id) REFERENCES nodaltra_agro_lots(tenant_id,location_id,production_lot_id),
 FOREIGN KEY(seller_tenant_id,seller_location_id,listing_id) REFERENCES nodaltra_b2b_listings(tenant_id,location_id,listing_id),
 CHECK(quantity_available+quantity_reserved+quantity_sold<=quantity_offered),
 CHECK(delivery_until IS NULL OR delivery_from IS NULL OR delivery_until>=delivery_from)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_supply_search ON nodaltra_agro_supply_offers(product_category,product_code,state_code,municipality_code,price_minor)
 WHERE status='published' AND quantity_available>0;

CREATE TABLE IF NOT EXISTS nodaltra_agro_demand_requests (
 buyer_tenant_id text NOT NULL, buyer_location_id text NOT NULL, demand_id uuid NOT NULL,
 product_category text NOT NULL, product_code text, product_name text NOT NULL,
 quantity_requested numeric(20,6) NOT NULL CHECK(quantity_requested>0),
 quantity_committed numeric(20,6) NOT NULL DEFAULT 0 CHECK(quantity_committed>=0),
 quantity_fulfilled numeric(20,6) NOT NULL DEFAULT 0 CHECK(quantity_fulfilled>=0),
 quantity_unit text NOT NULL, target_price_minor bigint CHECK(target_price_minor IS NULL OR target_price_minor>=0),
 currency char(3) NOT NULL DEFAULT 'MXN' CHECK(currency ~ '^[A-Z]{3}$'),
 destination_state_code text NOT NULL CHECK(destination_state_code ~ '^MX-[A-Z]{3}$'),
 destination_municipality_code text, destination_municipality_name text,
 delivery_from date, delivery_until date,
 quality_requirements jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(quality_requirements)='object'),
 visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','public')),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','partially_fulfilled','fulfilled','cancelled','expired')),
 notes text, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(buyer_tenant_id,buyer_location_id,demand_id),
 FOREIGN KEY(buyer_tenant_id,buyer_location_id) REFERENCES nodaltra_locations(tenant_id,location_id),
 CHECK(quantity_committed+quantity_fulfilled<=quantity_requested),
 CHECK(delivery_until IS NULL OR delivery_from IS NULL OR delivery_until>=delivery_from)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_demand_board ON nodaltra_agro_demand_requests(product_category,product_code,destination_state_code,status,created_at DESC)
 WHERE visibility='public' AND status IN ('open','partially_fulfilled');

CREATE TABLE IF NOT EXISTS nodaltra_agro_matches (
 buyer_tenant_id text NOT NULL, buyer_location_id text NOT NULL, match_id uuid NOT NULL,
 demand_id uuid NOT NULL, seller_tenant_id text NOT NULL, seller_location_id text NOT NULL, supply_offer_id uuid NOT NULL,
 match_score numeric(5,2) NOT NULL CHECK(match_score BETWEEN 0 AND 100),
 score_breakdown jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(score_breakdown)='object'),
 status text NOT NULL DEFAULT 'suggested' CHECK(status IN ('suggested','ordered','rejected','expired')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(buyer_tenant_id,buyer_location_id,match_id),
 UNIQUE(buyer_tenant_id,buyer_location_id,demand_id,supply_offer_id),
 FOREIGN KEY(buyer_tenant_id,buyer_location_id,demand_id) REFERENCES nodaltra_agro_demand_requests(buyer_tenant_id,buyer_location_id,demand_id),
 FOREIGN KEY(seller_tenant_id,seller_location_id,supply_offer_id) REFERENCES nodaltra_agro_supply_offers(seller_tenant_id,seller_location_id,supply_offer_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_matches_demand ON nodaltra_agro_matches(buyer_tenant_id,buyer_location_id,demand_id,match_score DESC);

CREATE TABLE IF NOT EXISTS nodaltra_agro_order_reservations (
 buyer_tenant_id text NOT NULL, buyer_location_id text NOT NULL, reservation_id uuid NOT NULL,
 order_id uuid NOT NULL, seller_tenant_id text NOT NULL, seller_location_id text NOT NULL,
 supply_offer_id uuid NOT NULL, production_lot_id uuid NOT NULL, demand_id uuid, match_id uuid,
 quantity numeric(20,6) NOT NULL CHECK(quantity>0),
 status text NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','released','fulfilled')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(buyer_tenant_id,buyer_location_id,reservation_id),
 UNIQUE(buyer_tenant_id,buyer_location_id,order_id),
 FOREIGN KEY(buyer_tenant_id,buyer_location_id,order_id) REFERENCES nodaltra_b2b_orders(buyer_tenant_id,buyer_location_id,order_id),
 FOREIGN KEY(seller_tenant_id,seller_location_id,supply_offer_id) REFERENCES nodaltra_agro_supply_offers(seller_tenant_id,seller_location_id,supply_offer_id),
 FOREIGN KEY(seller_tenant_id,seller_location_id,production_lot_id) REFERENCES nodaltra_agro_lots(tenant_id,location_id,production_lot_id),
 FOREIGN KEY(buyer_tenant_id,buyer_location_id,demand_id) REFERENCES nodaltra_agro_demand_requests(buyer_tenant_id,buyer_location_id,demand_id),
 FOREIGN KEY(buyer_tenant_id,buyer_location_id,match_id) REFERENCES nodaltra_agro_matches(buyer_tenant_id,buyer_location_id,match_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_reservations_seller ON nodaltra_agro_order_reservations(seller_tenant_id,seller_location_id,status,created_at DESC);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['nodaltra_agro_production_units','nodaltra_agro_production_cycles','nodaltra_agro_lots'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY nodaltra_agro_owner_scope ON public.%I USING (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true)) WITH CHECK (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true))',t);
 END LOOP;
END $$;

ALTER TABLE nodaltra_agro_loss_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_agro_loss_events FORCE ROW LEVEL SECURITY;
CREATE POLICY nodaltra_agro_loss_owner ON nodaltra_agro_loss_events
 USING(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));

ALTER TABLE nodaltra_agro_quality_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_agro_quality_checks FORCE ROW LEVEL SECURITY;
CREATE POLICY nodaltra_agro_quality_owner ON nodaltra_agro_quality_checks
 USING(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));

ALTER TABLE nodaltra_agro_traceability_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_agro_traceability_events FORCE ROW LEVEL SECURITY;
CREATE POLICY nodaltra_agro_trace_owner ON nodaltra_agro_traceability_events
 USING(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));

ALTER TABLE nodaltra_agro_supply_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_agro_supply_offers FORCE ROW LEVEL SECURITY;
CREATE POLICY nodaltra_agro_supply_owner ON nodaltra_agro_supply_offers
 USING(seller_tenant_id=current_setting('app.tenant_id',true) AND seller_location_id=current_setting('app.location_id',true))
 WITH CHECK(seller_tenant_id=current_setting('app.tenant_id',true) AND seller_location_id=current_setting('app.location_id',true));
CREATE POLICY nodaltra_agro_supply_public_read ON nodaltra_agro_supply_offers
 FOR SELECT USING(status='published' AND quantity_available>0);

ALTER TABLE nodaltra_agro_demand_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_agro_demand_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY nodaltra_agro_demand_owner ON nodaltra_agro_demand_requests
 USING(buyer_tenant_id=current_setting('app.tenant_id',true) AND buyer_location_id=current_setting('app.location_id',true))
 WITH CHECK(buyer_tenant_id=current_setting('app.tenant_id',true) AND buyer_location_id=current_setting('app.location_id',true));
CREATE POLICY nodaltra_agro_demand_public_read ON nodaltra_agro_demand_requests
 FOR SELECT USING(visibility='public' AND status IN ('open','partially_fulfilled'));

ALTER TABLE nodaltra_agro_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_agro_matches FORCE ROW LEVEL SECURITY;
CREATE POLICY nodaltra_agro_matches_owner ON nodaltra_agro_matches
 USING(buyer_tenant_id=current_setting('app.tenant_id',true) AND buyer_location_id=current_setting('app.location_id',true))
 WITH CHECK(buyer_tenant_id=current_setting('app.tenant_id',true) AND buyer_location_id=current_setting('app.location_id',true));

ALTER TABLE nodaltra_agro_order_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_agro_order_reservations FORCE ROW LEVEL SECURITY;
CREATE POLICY nodaltra_agro_reservations_participant_read ON nodaltra_agro_order_reservations
 FOR SELECT USING(
  (buyer_tenant_id=current_setting('app.tenant_id',true) AND buyer_location_id=current_setting('app.location_id',true))
  OR (seller_tenant_id=current_setting('app.tenant_id',true) AND seller_location_id=current_setting('app.location_id',true))
);

CREATE OR REPLACE FUNCTION nodaltra_agro_reject_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Agro evidence and event history is append-only' USING ERRCODE='55000'; END $$;
CREATE TRIGGER nodaltra_agro_loss_immutable BEFORE UPDATE OR DELETE ON nodaltra_agro_loss_events
 FOR EACH ROW EXECUTE FUNCTION nodaltra_agro_reject_event_mutation();
CREATE TRIGGER nodaltra_agro_quality_immutable BEFORE UPDATE OR DELETE ON nodaltra_agro_quality_checks
 FOR EACH ROW EXECUTE FUNCTION nodaltra_agro_reject_event_mutation();
CREATE TRIGGER nodaltra_agro_trace_immutable BEFORE UPDATE OR DELETE ON nodaltra_agro_traceability_events
 FOR EACH ROW EXECUTE FUNCTION nodaltra_agro_reject_event_mutation();

CREATE OR REPLACE FUNCTION public.nodaltra_agro_reserve_order(
 p_buyer_tenant text,p_buyer_location text,p_order_id uuid,p_listing_id uuid,p_quantity numeric,
 p_demand_id uuid DEFAULT NULL,p_match_id uuid DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_offer record; v_lot record; v_order record; v_reservation uuid:=gen_random_uuid();
BEGIN
 IF current_setting('app.tenant_id',true) IS DISTINCT FROM p_buyer_tenant
 OR current_setting('app.location_id',true) IS DISTINCT FROM p_buyer_location THEN
  RAISE EXCEPTION 'Agro reservation must be created by the scoped buyer' USING ERRCODE='42501';
 END IF;
 IF p_quantity IS NULL OR p_quantity<=0 THEN RAISE EXCEPTION 'Quantity must be positive' USING ERRCODE='23514'; END IF;
 SELECT * INTO v_order FROM nodaltra_b2b_orders
  WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
   AND order_id=p_order_id AND listing_id=p_listing_id AND status='submitted' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Submitted B2B order not found' USING ERRCODE='23503'; END IF;
 SELECT * INTO v_offer FROM nodaltra_agro_supply_offers
  WHERE seller_tenant_id=v_order.seller_tenant_id AND seller_location_id=v_order.seller_location_id
   AND listing_id=p_listing_id AND status='published' FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO v_lot FROM nodaltra_agro_lots
  WHERE tenant_id=v_offer.seller_tenant_id AND location_id=v_offer.seller_location_id
   AND production_lot_id=v_offer.production_lot_id FOR UPDATE;
 IF NOT FOUND OR v_lot.status IN ('quarantined','recalled','expired','closed') THEN
  RAISE EXCEPTION 'Production lot is not available for sale' USING ERRCODE='23514';
 END IF;
 IF p_quantity>v_offer.quantity_available OR p_quantity>v_lot.quantity_available
  OR p_quantity<v_offer.minimum_quantity OR v_order.quantity<>p_quantity OR v_order.currency<>v_offer.currency THEN
  RAISE EXCEPTION 'Agro offer terms or availability do not match order' USING ERRCODE='23514';
 END IF;
 IF p_demand_id IS NOT NULL THEN
  PERFORM 1 FROM nodaltra_agro_demand_requests
   WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
    AND demand_id=p_demand_id AND product_code IS NOT DISTINCT FROM v_offer.product_code
    AND quantity_unit=v_offer.quantity_unit
    AND quantity_committed+quantity_fulfilled+p_quantity<=quantity_requested
    AND status IN ('open','partially_fulfilled') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Buyer demand no longer eligible' USING ERRCODE='23514'; END IF;
 END IF;
 IF p_match_id IS NOT NULL THEN
  PERFORM 1 FROM nodaltra_agro_matches
   WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location
    AND match_id=p_match_id AND demand_id=p_demand_id
    AND seller_tenant_id=v_offer.seller_tenant_id AND seller_location_id=v_offer.seller_location_id
    AND supply_offer_id=v_offer.supply_offer_id AND status='suggested' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Agro match is no longer eligible' USING ERRCODE='23514'; END IF;
  UPDATE nodaltra_agro_matches SET status='ordered',updated_at=now()
   WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location AND match_id=p_match_id;
 END IF;
 UPDATE nodaltra_agro_lots SET quantity_available=quantity_available-p_quantity,
  quantity_reserved=quantity_reserved+p_quantity,
  status=CASE WHEN quantity_available-p_quantity=0 THEN 'reserved' WHEN quantity_sold>0 THEN 'partially_sold' ELSE 'partially_reserved' END,
  updated_at=now()
  WHERE tenant_id=v_lot.tenant_id AND location_id=v_lot.location_id AND production_lot_id=v_lot.production_lot_id;
 UPDATE nodaltra_agro_supply_offers SET quantity_available=quantity_available-p_quantity,
  quantity_reserved=quantity_reserved+p_quantity,updated_at=now()
  WHERE seller_tenant_id=v_offer.seller_tenant_id AND seller_location_id=v_offer.seller_location_id AND supply_offer_id=v_offer.supply_offer_id;
 UPDATE nodaltra_b2b_listings SET available_quantity=GREATEST(0,COALESCE(available_quantity,0)-p_quantity),updated_at=now()
  WHERE tenant_id=v_offer.seller_tenant_id AND location_id=v_offer.seller_location_id AND listing_id=p_listing_id;
 IF p_demand_id IS NOT NULL THEN
  UPDATE nodaltra_agro_demand_requests SET quantity_committed=quantity_committed+p_quantity,
   status='partially_fulfilled',updated_at=now()
   WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location AND demand_id=p_demand_id;
 END IF;
 INSERT INTO nodaltra_agro_order_reservations(
  buyer_tenant_id,buyer_location_id,reservation_id,order_id,seller_tenant_id,seller_location_id,
  supply_offer_id,production_lot_id,demand_id,match_id,quantity,status
 ) VALUES(p_buyer_tenant,p_buyer_location,v_reservation,p_order_id,v_offer.seller_tenant_id,v_offer.seller_location_id,
  v_offer.supply_offer_id,v_offer.production_lot_id,p_demand_id,p_match_id,p_quantity,'reserved');
 RETURN v_reservation;
END $$;

CREATE OR REPLACE FUNCTION public.nodaltra_agro_apply_order_transition(
 p_buyer_tenant text,p_buyer_location text,p_order_id uuid
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_order record; v_res record; v_target text;
BEGIN
 SELECT * INTO v_order FROM nodaltra_b2b_orders
  WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location AND order_id=p_order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'B2B order not found' USING ERRCODE='23503'; END IF;
 IF NOT (
  (current_setting('app.tenant_id',true)=v_order.buyer_tenant_id AND current_setting('app.location_id',true)=v_order.buyer_location_id)
  OR (current_setting('app.tenant_id',true)=v_order.seller_tenant_id AND current_setting('app.location_id',true)=v_order.seller_location_id)
 ) THEN RAISE EXCEPTION 'Only B2B participants can settle Agro reservations' USING ERRCODE='42501'; END IF;
 v_target:=CASE WHEN v_order.status IN ('cancelled','rejected') THEN 'released' WHEN v_order.status='completed' THEN 'fulfilled' ELSE NULL END;
 IF v_target IS NULL THEN RETURN 'unchanged'; END IF;
 SELECT * INTO v_res FROM nodaltra_agro_order_reservations
  WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location AND order_id=p_order_id AND status='reserved' FOR UPDATE;
 IF NOT FOUND THEN RETURN 'unchanged'; END IF;
 IF v_target='released' THEN
  UPDATE nodaltra_agro_lots SET quantity_available=quantity_available+v_res.quantity,
   quantity_reserved=quantity_reserved-v_res.quantity,status='available',updated_at=now()
   WHERE tenant_id=v_res.seller_tenant_id AND location_id=v_res.seller_location_id AND production_lot_id=v_res.production_lot_id;
  UPDATE nodaltra_agro_supply_offers SET quantity_available=quantity_available+v_res.quantity,
   quantity_reserved=quantity_reserved-v_res.quantity,updated_at=now()
   WHERE seller_tenant_id=v_res.seller_tenant_id AND seller_location_id=v_res.seller_location_id AND supply_offer_id=v_res.supply_offer_id;
  UPDATE nodaltra_b2b_listings SET available_quantity=COALESCE(available_quantity,0)+v_res.quantity,updated_at=now()
   WHERE tenant_id=v_res.seller_tenant_id AND location_id=v_res.seller_location_id
    AND listing_id=(SELECT listing_id FROM nodaltra_agro_supply_offers WHERE seller_tenant_id=v_res.seller_tenant_id AND seller_location_id=v_res.seller_location_id AND supply_offer_id=v_res.supply_offer_id);
  IF v_res.demand_id IS NOT NULL THEN
   UPDATE nodaltra_agro_demand_requests SET quantity_committed=GREATEST(0,quantity_committed-v_res.quantity),
    status=CASE WHEN quantity_fulfilled>0 THEN 'partially_fulfilled' ELSE 'open' END,updated_at=now()
    WHERE buyer_tenant_id=v_res.buyer_tenant_id AND buyer_location_id=v_res.buyer_location_id AND demand_id=v_res.demand_id;
   IF v_res.match_id IS NOT NULL THEN
    UPDATE nodaltra_agro_matches SET status='suggested',updated_at=now()
     WHERE buyer_tenant_id=v_res.buyer_tenant_id AND buyer_location_id=v_res.buyer_location_id AND match_id=v_res.match_id;
   END IF;
  END IF;
 ELSE
  UPDATE nodaltra_agro_lots SET quantity_reserved=quantity_reserved-v_res.quantity,
   quantity_sold=quantity_sold+v_res.quantity,
   status=CASE WHEN quantity_available=0 AND quantity_reserved-v_res.quantity=0 THEN 'sold' ELSE 'partially_sold' END,
   updated_at=now()
   WHERE tenant_id=v_res.seller_tenant_id AND location_id=v_res.seller_location_id AND production_lot_id=v_res.production_lot_id;
  UPDATE nodaltra_agro_supply_offers SET quantity_reserved=quantity_reserved-v_res.quantity,
   quantity_sold=quantity_sold+v_res.quantity,
   status=CASE WHEN quantity_available=0 AND quantity_reserved-v_res.quantity=0 THEN 'closed' ELSE status END,
   updated_at=now()
   WHERE seller_tenant_id=v_res.seller_tenant_id AND seller_location_id=v_res.seller_location_id AND supply_offer_id=v_res.supply_offer_id;
  IF v_res.demand_id IS NOT NULL THEN
   UPDATE nodaltra_agro_demand_requests SET quantity_committed=GREATEST(0,quantity_committed-v_res.quantity),
    quantity_fulfilled=quantity_fulfilled+v_res.quantity,
    status=CASE WHEN quantity_fulfilled+v_res.quantity>=quantity_requested THEN 'fulfilled' ELSE 'partially_fulfilled' END,updated_at=now()
    WHERE buyer_tenant_id=v_res.buyer_tenant_id AND buyer_location_id=v_res.buyer_location_id AND demand_id=v_res.demand_id;
  END IF;
 END IF;
 UPDATE nodaltra_agro_order_reservations SET status=v_target,updated_at=now()
  WHERE buyer_tenant_id=p_buyer_tenant AND buyer_location_id=p_buyer_location AND reservation_id=v_res.reservation_id;
 RETURN v_target;
END $$;

REVOKE ALL ON FUNCTION public.nodaltra_agro_reserve_order(text,text,uuid,uuid,numeric,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.nodaltra_agro_apply_order_transition(text,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='nodaltra_app') THEN
  GRANT EXECUTE ON FUNCTION public.nodaltra_agro_reserve_order(text,text,uuid,uuid,numeric,uuid,uuid) TO nodaltra_app;
  GRANT EXECUTE ON FUNCTION public.nodaltra_agro_apply_order_transition(text,text,uuid) TO nodaltra_app;
 END IF;
END $$;
