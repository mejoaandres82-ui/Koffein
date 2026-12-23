CREATE OR REPLACE FUNCTION public.nodaltra_agro_guard_fulfillment() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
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
   FOR UPDATE OF o;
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

REVOKE ALL ON FUNCTION public.nodaltra_agro_guard_fulfillment() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.nodaltra_agro_guard_fulfillment() TO nodaltra_app;
