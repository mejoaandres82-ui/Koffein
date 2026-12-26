-- Cross-tenant B2B integrity and payment reconciliation uniqueness.
CREATE UNIQUE INDEX IF NOT EXISTS nodaltra_reconciliation_payment_once
  ON nodaltra_reconciliation_lines(tenant_id,location_id,payment_id)
  WHERE payment_id IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='nodaltra_b2b_order_listing_fk') THEN
    ALTER TABLE nodaltra_b2b_orders
      ADD CONSTRAINT nodaltra_b2b_order_listing_fk
      FOREIGN KEY (seller_tenant_id,seller_location_id,listing_id)
      REFERENCES nodaltra_b2b_listings(tenant_id,location_id,listing_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='nodaltra_b2b_line_listing_fk') THEN
    ALTER TABLE nodaltra_b2b_order_lines
      ADD CONSTRAINT nodaltra_b2b_line_listing_fk
      FOREIGN KEY (seller_tenant_id,seller_location_id,listing_id)
      REFERENCES nodaltra_b2b_listings(tenant_id,location_id,listing_id);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION nodaltra_guard_b2b_order_transition() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE actor_tenant text;
DECLARE actor_location text;
BEGIN
  actor_tenant := current_setting('app.tenant_id',true);
  actor_location := current_setting('app.location_id',true);

  IF TG_OP='INSERT' THEN
    IF NEW.buyer_tenant_id IS DISTINCT FROM actor_tenant
      OR NEW.buyer_location_id IS DISTINCT FROM actor_location THEN
      RAISE EXCEPTION 'B2B orders must be opened by the scoped buyer' USING ERRCODE='42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.buyer_tenant_id IS DISTINCT FROM OLD.buyer_tenant_id
    OR NEW.buyer_location_id IS DISTINCT FROM OLD.buyer_location_id
    OR NEW.seller_tenant_id IS DISTINCT FROM OLD.seller_tenant_id
    OR NEW.seller_location_id IS DISTINCT FROM OLD.seller_location_id
    OR NEW.order_id IS DISTINCT FROM OLD.order_id
    OR NEW.listing_id IS DISTINCT FROM OLD.listing_id
    OR NEW.item_snapshot IS DISTINCT FROM OLD.item_snapshot
    OR NEW.quantity IS DISTINCT FROM OLD.quantity
    OR NEW.unit_price_minor IS DISTINCT FROM OLD.unit_price_minor
    OR NEW.total_minor IS DISTINCT FROM OLD.total_minor
    OR NEW.currency IS DISTINCT FROM OLD.currency
    OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
  THEN
    RAISE EXCEPTION 'B2B order identity and price snapshots are immutable' USING ERRCODE='55000';
  END IF;

  IF actor_tenant=OLD.seller_tenant_id AND actor_location=OLD.seller_location_id THEN
    IF NEW.buyer_note IS DISTINCT FROM OLD.buyer_note THEN
      RAISE EXCEPTION 'Seller cannot alter buyer note' USING ERRCODE='42501';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
      (OLD.status='submitted' AND NEW.status IN ('accepted','rejected'))
      OR (OLD.status='accepted' AND NEW.status='processing')
      OR (OLD.status='processing' AND NEW.status='ready')
      OR (OLD.status='ready' AND NEW.status='dispatched')
      OR (OLD.status='dispatched' AND NEW.status='delivered')
    ) THEN
      RAISE EXCEPTION 'Invalid seller transition for B2B order' USING ERRCODE='23514';
    END IF;
  ELSIF actor_tenant=OLD.buyer_tenant_id AND actor_location=OLD.buyer_location_id THEN
    IF NEW.seller_note IS DISTINCT FROM OLD.seller_note THEN
      RAISE EXCEPTION 'Buyer cannot alter seller note' USING ERRCODE='42501';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
      (OLD.status IN ('submitted','accepted') AND NEW.status='cancelled')
      OR (OLD.status='delivered' AND NEW.status='completed')
    ) THEN
      RAISE EXCEPTION 'Invalid buyer transition for B2B order' USING ERRCODE='23514';
    END IF;
  ELSE
    RAISE EXCEPTION 'Only the buyer or seller at the scoped location may change a B2B order' USING ERRCODE='42501';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status
    AND (NEW.decided_by IS DISTINCT FROM OLD.decided_by OR NEW.decided_at IS DISTINCT FROM OLD.decided_at) THEN
    RAISE EXCEPTION 'Decision attribution changes only with an order decision' USING ERRCODE='55000';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS nodaltra_b2b_order_transition_guard ON nodaltra_b2b_orders;
CREATE TRIGGER nodaltra_b2b_order_transition_guard
  BEFORE INSERT OR UPDATE ON nodaltra_b2b_orders
  FOR EACH ROW EXECUTE FUNCTION nodaltra_guard_b2b_order_transition();
