-- Link an Agro reservation/lote/pedido to the existing shipment lifecycle.
CREATE TABLE IF NOT EXISTS nodaltra_agro_fulfillments (
 seller_tenant_id text NOT NULL, seller_location_id text NOT NULL, fulfillment_id uuid NOT NULL,
 buyer_tenant_id text NOT NULL, buyer_location_id text NOT NULL, order_id uuid NOT NULL,
 reservation_id uuid NOT NULL, production_lot_id uuid NOT NULL, shipment_id uuid NOT NULL,
 product_name text NOT NULL CHECK(length(trim(product_name)) BETWEEN 1 AND 180),
 lot_code text NOT NULL CHECK(length(trim(lot_code)) BETWEEN 1 AND 100),
 quantity numeric(20,6) NOT NULL CHECK(quantity>0),
 quantity_unit text NOT NULL CHECK(length(trim(quantity_unit)) BETWEEN 1 AND 40),
 tracking_number text CHECK(tracking_number IS NULL OR length(tracking_number)<=120),
 expected_delivery_at timestamptz,
 status text NOT NULL DEFAULT 'ready' CHECK(status IN ('ready','dispatched','in_transit','delivered','failed','returned','cancelled')),
 idempotency_key text NOT NULL CHECK(length(idempotency_key) BETWEEN 12 AND 180),
 created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(seller_tenant_id,seller_location_id,fulfillment_id),
 UNIQUE(seller_tenant_id,seller_location_id,shipment_id),
 UNIQUE(seller_tenant_id,seller_location_id,idempotency_key),
 FOREIGN KEY(buyer_tenant_id,buyer_location_id,order_id)
  REFERENCES nodaltra_b2b_orders(buyer_tenant_id,buyer_location_id,order_id) ON DELETE RESTRICT,
 FOREIGN KEY(buyer_tenant_id,buyer_location_id,reservation_id)
  REFERENCES nodaltra_agro_order_reservations(buyer_tenant_id,buyer_location_id,reservation_id) ON DELETE RESTRICT,
 FOREIGN KEY(seller_tenant_id,seller_location_id,production_lot_id)
  REFERENCES nodaltra_agro_lots(tenant_id,location_id,production_lot_id) ON DELETE RESTRICT,
 FOREIGN KEY(seller_tenant_id,seller_location_id,shipment_id)
  REFERENCES nodaltra_shipments(tenant_id,location_id,shipment_id) ON DELETE RESTRICT,
 FOREIGN KEY(seller_tenant_id,seller_location_id)
  REFERENCES nodaltra_locations(tenant_id,location_id),
 CHECK(seller_tenant_id<>buyer_tenant_id)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_fulfillments_buyer_recent
 ON nodaltra_agro_fulfillments(buyer_tenant_id,buyer_location_id,status,created_at DESC);

ALTER TABLE nodaltra_agro_fulfillments ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_agro_fulfillments FORCE ROW LEVEL SECURITY;
CREATE POLICY nodaltra_agro_fulfillments_participant_read ON nodaltra_agro_fulfillments
 FOR SELECT USING (
  (seller_tenant_id=current_setting('app.tenant_id',true) AND seller_location_id=current_setting('app.location_id',true))
  OR (buyer_tenant_id=current_setting('app.tenant_id',true) AND buyer_location_id=current_setting('app.location_id',true))
 );
CREATE POLICY nodaltra_agro_fulfillments_seller_insert ON nodaltra_agro_fulfillments
 FOR INSERT WITH CHECK (
  seller_tenant_id=current_setting('app.tenant_id',true)
  AND seller_location_id=current_setting('app.location_id',true)
 );
CREATE POLICY nodaltra_agro_fulfillments_seller_update ON nodaltra_agro_fulfillments
 FOR UPDATE USING (
  seller_tenant_id=current_setting('app.tenant_id',true)
  AND seller_location_id=current_setting('app.location_id',true)
 ) WITH CHECK (
  seller_tenant_id=current_setting('app.tenant_id',true)
  AND seller_location_id=current_setting('app.location_id',true)
 );

CREATE OR REPLACE FUNCTION public.nodaltra_agro_guard_fulfillment() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE v_reservation record; v_lot record; v_shipment record; v_allocated numeric;
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.seller_tenant_id IS DISTINCT FROM current_setting('app.tenant_id',true)
   OR NEW.seller_location_id IS DISTINCT FROM current_setting('app.location_id',true) THEN
   RAISE EXCEPTION 'Agro fulfillment must be created by the scoped seller' USING ERRCODE='42501';
  END IF;
  SELECT r.*,o.status AS order_status INTO v_reservation
   FROM nodaltra_agro_order_reservations r
   JOIN nodaltra_b2b_orders o ON o.buyer_tenant_id=r.buyer_tenant_id
    AND o.buyer_location_id=r.buyer_location_id AND o.order_id=r.order_id
   WHERE r.buyer_tenant_id=NEW.buyer_tenant_id
    AND r.buyer_location_id=NEW.buyer_location_id
    AND r.reservation_id=NEW.reservation_id AND r.order_id=NEW.order_id
    AND r.seller_tenant_id=NEW.seller_tenant_id
    AND r.seller_location_id=NEW.seller_location_id
    AND r.production_lot_id=NEW.production_lot_id
   FOR UPDATE OF r;
  IF NOT FOUND OR v_reservation.status<>'reserved'
   OR v_reservation.order_status NOT IN ('accepted','processing','ready','dispatched','delivered') THEN
   RAISE EXCEPTION 'A live accepted Agro reservation is required for fulfillment' USING ERRCODE='23514';
  END IF;
  SELECT * INTO v_lot FROM nodaltra_agro_lots
   WHERE tenant_id=NEW.seller_tenant_id AND location_id=NEW.seller_location_id
    AND production_lot_id=NEW.production_lot_id FOR UPDATE;
  IF NOT FOUND OR v_lot.quantity_unit<>NEW.quantity_unit
   OR v_lot.product_name<>NEW.product_name OR v_lot.lot_code<>NEW.lot_code THEN
   RAISE EXCEPTION 'Fulfillment lot snapshot does not match the reserved lot' USING ERRCODE='23514';
  END IF;
  SELECT * INTO v_shipment FROM nodaltra_shipments
   WHERE tenant_id=NEW.seller_tenant_id AND location_id=NEW.seller_location_id
    AND shipment_id=NEW.shipment_id AND source_type='b2b_order'
    AND source_id=NEW.order_id AND direction='outbound' AND status='ready';
  IF NOT FOUND THEN
   RAISE EXCEPTION 'A ready outbound shipment linked to this B2B order is required' USING ERRCODE='23514';
  END IF;
  SELECT COALESCE(sum(quantity),0) INTO v_allocated
   FROM nodaltra_agro_fulfillments
   WHERE buyer_tenant_id=NEW.buyer_tenant_id AND buyer_location_id=NEW.buyer_location_id
    AND reservation_id=NEW.reservation_id;
  IF v_allocated+NEW.quantity>v_reservation.quantity THEN
   RAISE EXCEPTION 'Fulfillment quantity exceeds the reserved quantity' USING ERRCODE='23514';
  END IF;
  NEW.tracking_number:=v_shipment.tracking_number;
  NEW.expected_delivery_at:=v_shipment.expected_delivery_at;
  NEW.status:='ready';
  RETURN NEW;
 END IF;
 IF NEW.seller_tenant_id IS DISTINCT FROM OLD.seller_tenant_id
  OR NEW.seller_location_id IS DISTINCT FROM OLD.seller_location_id
  OR NEW.fulfillment_id IS DISTINCT FROM OLD.fulfillment_id
  OR NEW.buyer_tenant_id IS DISTINCT FROM OLD.buyer_tenant_id
  OR NEW.buyer_location_id IS DISTINCT FROM OLD.buyer_location_id
  OR NEW.order_id IS DISTINCT FROM OLD.order_id
  OR NEW.reservation_id IS DISTINCT FROM OLD.reservation_id
  OR NEW.production_lot_id IS DISTINCT FROM OLD.production_lot_id
  OR NEW.shipment_id IS DISTINCT FROM OLD.shipment_id
  OR NEW.product_name IS DISTINCT FROM OLD.product_name
  OR NEW.lot_code IS DISTINCT FROM OLD.lot_code
  OR NEW.quantity IS DISTINCT FROM OLD.quantity
  OR NEW.quantity_unit IS DISTINCT FROM OLD.quantity_unit
  OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
  OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
  RAISE EXCEPTION 'Agro fulfillment identity and quantity are immutable' USING ERRCODE='55000';
 END IF;
 IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
  (OLD.status='ready' AND NEW.status IN ('dispatched','cancelled'))
  OR (OLD.status='dispatched' AND NEW.status IN ('in_transit','failed','returned'))
  OR (OLD.status='in_transit' AND NEW.status IN ('delivered','failed','returned'))
  OR (OLD.status='failed' AND NEW.status IN ('returned','cancelled'))
 ) THEN
  RAISE EXCEPTION 'Invalid Agro fulfillment status transition' USING ERRCODE='23514';
 END IF;
 NEW.updated_at:=now();
 RETURN NEW;
END $$;
CREATE TRIGGER nodaltra_agro_fulfillment_guard
 BEFORE INSERT OR UPDATE ON nodaltra_agro_fulfillments
 FOR EACH ROW EXECUTE FUNCTION public.nodaltra_agro_guard_fulfillment();

CREATE OR REPLACE FUNCTION public.nodaltra_agro_sync_shipment_fulfillment() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
 UPDATE nodaltra_agro_fulfillments
  SET status=NEW.status,tracking_number=NEW.tracking_number,
   expected_delivery_at=NEW.expected_delivery_at,updated_at=now()
  WHERE seller_tenant_id=NEW.tenant_id AND seller_location_id=NEW.location_id
   AND shipment_id=NEW.shipment_id;
 RETURN NEW;
END $$;
CREATE TRIGGER nodaltra_agro_shipment_fulfillment_sync
 AFTER UPDATE OF status ON nodaltra_shipments
 FOR EACH ROW EXECUTE FUNCTION public.nodaltra_agro_sync_shipment_fulfillment();
