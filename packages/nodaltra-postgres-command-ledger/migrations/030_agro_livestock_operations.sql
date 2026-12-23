-- NODALTRA Agro livestock operations: herd, animal identity, health, feed,
-- weights, reproduction and movement evidence. External registry verification
-- remains documentary/manual until an authorized SENASICA integration exists.

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_herd_batches (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  herd_batch_id uuid NOT NULL,
  production_unit_id uuid NOT NULL,
  production_cycle_id uuid,
  batch_code text NOT NULL CHECK(length(trim(batch_code)) BETWEEN 1 AND 100),
  species_code text,
  species_name text NOT NULL CHECK(length(trim(species_name)) BETWEEN 1 AND 120),
  breed_or_line text,
  production_purpose text NOT NULL CHECK(production_purpose IN ('meat','dairy','breeding','eggs','wool','honey','mixed','other')),
  animal_count integer NOT NULL CHECK(animal_count >= 0),
  opening_animal_count integer NOT NULL CHECK(opening_animal_count >= animal_count),
  average_live_weight_kg numeric(18,6) CHECK(average_live_weight_kg IS NULL OR average_live_weight_kg >= 0),
  started_on date NOT NULL,
  closed_on date,
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','quarantined','closed')),
  source_reference text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,location_id,herd_batch_id),
  UNIQUE(tenant_id,location_id,batch_code),
  FOREIGN KEY(tenant_id,location_id,production_unit_id)
    REFERENCES public.nodaltra_agro_production_units(tenant_id,location_id,production_unit_id),
  FOREIGN KEY(tenant_id,location_id,production_cycle_id)
    REFERENCES public.nodaltra_agro_production_cycles(tenant_id,location_id,production_cycle_id),
  CHECK(closed_on IS NULL OR closed_on >= started_on)
);

CREATE INDEX IF NOT EXISTS nodaltra_agro_herd_unit_status
  ON public.nodaltra_agro_herd_batches(tenant_id,location_id,production_unit_id,status,started_on DESC);

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_animals (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  animal_id uuid NOT NULL,
  herd_batch_id uuid NOT NULL,
  animal_code text NOT NULL CHECK(length(trim(animal_code)) BETWEEN 1 AND 100),
  species_code text,
  sex text CHECK(sex IS NULL OR sex IN ('female','male','unknown')),
  breed_or_line text,
  born_on date,
  acquired_on date,
  tag_authority text NOT NULL DEFAULT 'producer_internal'
    CHECK(tag_authority IN ('siniiga','producer_internal','other')),
  official_tag_reference text,
  tag_evidence_status text NOT NULL DEFAULT 'not_verified'
    CHECK(tag_evidence_status IN ('not_verified','evidence_recorded','under_review','rejected')),
  current_weight_kg numeric(18,6) CHECK(current_weight_kg IS NULL OR current_weight_kg >= 0),
  status text NOT NULL DEFAULT 'active'
    CHECK(status IN ('active','quarantined','sold','deceased','transferred','closed')),
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(attributes)='object'),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,location_id,animal_id),
  UNIQUE(tenant_id,location_id,animal_code),
  FOREIGN KEY(tenant_id,location_id,herd_batch_id)
    REFERENCES public.nodaltra_agro_herd_batches(tenant_id,location_id,herd_batch_id),
  CHECK(official_tag_reference IS NULL OR length(trim(official_tag_reference)) BETWEEN 1 AND 120)
);

CREATE UNIQUE INDEX IF NOT EXISTS nodaltra_agro_animal_official_tag
  ON public.nodaltra_agro_animals(tenant_id,location_id,tag_authority,official_tag_reference)
  WHERE official_tag_reference IS NOT NULL;

CREATE INDEX IF NOT EXISTS nodaltra_agro_animals_herd_status
  ON public.nodaltra_agro_animals(tenant_id,location_id,herd_batch_id,status);

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_livestock_health_events (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  health_event_id uuid NOT NULL,
  herd_batch_id uuid NOT NULL,
  animal_id uuid,
  event_type text NOT NULL CHECK(event_type IN (
    'vaccination','deworming','veterinary_visit','diagnosis','treatment','morbidity',
    'mortality','quarantine','release','outbreak','testing','other'
  )),
  animals_affected integer NOT NULL DEFAULT 1 CHECK(animals_affected > 0),
  severity text CHECK(severity IS NULL OR severity IN ('low','medium','high','critical','unknown')),
  diagnosis text,
  treatment text,
  medication text,
  active_ingredient text,
  dose_text text,
  veterinarian_name text,
  professional_license_reference text,
  withdrawal_days integer CHECK(withdrawal_days IS NULL OR withdrawal_days >= 0),
  withdrawal_until date,
  occurred_at timestamptz NOT NULL,
  notes text,
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(evidence)='array'),
  idempotency_key text NOT NULL CHECK(length(trim(idempotency_key)) BETWEEN 1 AND 180),
  actor_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,location_id,health_event_id),
  UNIQUE(tenant_id,location_id,idempotency_key),
  FOREIGN KEY(tenant_id,location_id,herd_batch_id)
    REFERENCES public.nodaltra_agro_herd_batches(tenant_id,location_id,herd_batch_id),
  FOREIGN KEY(tenant_id,location_id,animal_id)
    REFERENCES public.nodaltra_agro_animals(tenant_id,location_id,animal_id),
  CHECK(withdrawal_until IS NULL OR withdrawal_until >= occurred_at::date)
);

CREATE INDEX IF NOT EXISTS nodaltra_agro_health_herd_time
  ON public.nodaltra_agro_livestock_health_events(tenant_id,location_id,herd_batch_id,occurred_at DESC);

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_livestock_feed_records (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  feed_record_id uuid NOT NULL,
  herd_batch_id uuid NOT NULL,
  feed_type text NOT NULL CHECK(length(trim(feed_type)) BETWEEN 1 AND 120),
  ingredient_or_product text,
  quantity numeric(20,6) NOT NULL CHECK(quantity > 0),
  quantity_unit text NOT NULL CHECK(quantity_unit IN ('kg','ton','g','l','ml','unit','bale','sack')),
  cost_minor bigint CHECK(cost_minor IS NULL OR cost_minor >= 0),
  currency char(3) NOT NULL DEFAULT 'MXN' CHECK(currency ~ '^[A-Z]{3}$'),
  ration_per_animal numeric(18,6) CHECK(ration_per_animal IS NULL OR ration_per_animal >= 0),
  ration_unit text,
  supplier_reference text,
  batch_or_lot_reference text,
  fed_at timestamptz NOT NULL,
  notes text,
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(evidence)='array'),
  idempotency_key text NOT NULL CHECK(length(trim(idempotency_key)) BETWEEN 1 AND 180),
  actor_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,location_id,feed_record_id),
  UNIQUE(tenant_id,location_id,idempotency_key),
  FOREIGN KEY(tenant_id,location_id,herd_batch_id)
    REFERENCES public.nodaltra_agro_herd_batches(tenant_id,location_id,herd_batch_id)
);

CREATE INDEX IF NOT EXISTS nodaltra_agro_feed_herd_time
  ON public.nodaltra_agro_livestock_feed_records(tenant_id,location_id,herd_batch_id,fed_at DESC);

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_livestock_weight_records (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  weight_record_id uuid NOT NULL,
  herd_batch_id uuid NOT NULL,
  animals_sampled integer NOT NULL CHECK(animals_sampled > 0),
  average_weight_kg numeric(18,6) NOT NULL CHECK(average_weight_kg > 0),
  minimum_weight_kg numeric(18,6) CHECK(minimum_weight_kg IS NULL OR minimum_weight_kg > 0),
  maximum_weight_kg numeric(18,6) CHECK(maximum_weight_kg IS NULL OR maximum_weight_kg > 0),
  body_condition_score numeric(5,2) CHECK(body_condition_score IS NULL OR body_condition_score BETWEEN 0 AND 10),
  method text NOT NULL CHECK(length(trim(method)) BETWEEN 1 AND 180),
  measured_at timestamptz NOT NULL,
  notes text,
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(evidence)='array'),
  idempotency_key text NOT NULL CHECK(length(trim(idempotency_key)) BETWEEN 1 AND 180),
  actor_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,location_id,weight_record_id),
  UNIQUE(tenant_id,location_id,idempotency_key),
  FOREIGN KEY(tenant_id,location_id,herd_batch_id)
    REFERENCES public.nodaltra_agro_herd_batches(tenant_id,location_id,herd_batch_id),
  CHECK(minimum_weight_kg IS NULL OR minimum_weight_kg <= average_weight_kg),
  CHECK(maximum_weight_kg IS NULL OR maximum_weight_kg >= average_weight_kg)
);

CREATE INDEX IF NOT EXISTS nodaltra_agro_weights_herd_time
  ON public.nodaltra_agro_livestock_weight_records(tenant_id,location_id,herd_batch_id,measured_at DESC);

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_livestock_reproduction_events (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  reproduction_event_id uuid NOT NULL,
  herd_batch_id uuid NOT NULL,
  event_type text NOT NULL CHECK(event_type IN (
    'service','artificial_insemination','pregnancy_check','birth','abortion','weaning','dry_off','other'
  )),
  animals_involved integer NOT NULL DEFAULT 1 CHECK(animals_involved > 0),
  offspring_count integer CHECK(offspring_count IS NULL OR offspring_count >= 0),
  event_outcome text,
  sire_reference text,
  technician_or_vet text,
  next_due_on date,
  occurred_at timestamptz NOT NULL,
  notes text,
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(evidence)='array'),
  idempotency_key text NOT NULL CHECK(length(trim(idempotency_key)) BETWEEN 1 AND 180),
  actor_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,location_id,reproduction_event_id),
  UNIQUE(tenant_id,location_id,idempotency_key),
  FOREIGN KEY(tenant_id,location_id,herd_batch_id)
    REFERENCES public.nodaltra_agro_herd_batches(tenant_id,location_id,herd_batch_id)
);

CREATE INDEX IF NOT EXISTS nodaltra_agro_reproduction_herd_time
  ON public.nodaltra_agro_livestock_reproduction_events(tenant_id,location_id,herd_batch_id,occurred_at DESC);

CREATE TABLE IF NOT EXISTS public.nodaltra_agro_livestock_movements (
  tenant_id text NOT NULL,
  location_id text NOT NULL,
  movement_id uuid NOT NULL,
  source_herd_batch_id uuid NOT NULL,
  destination_herd_batch_id uuid,
  movement_type text NOT NULL CHECK(movement_type IN (
    'transfer','sale','slaughter','dispatch','return','quarantine_move','pasture_change'
  )),
  animals_moved integer NOT NULL CHECK(animals_moved > 0),
  destination_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(destination_snapshot)='object'),
  siniiga_reference text,
  reemo_reference text,
  sinamope_reference text,
  transport_reference text,
  external_document_status text NOT NULL DEFAULT 'not_connected'
    CHECK(external_document_status IN ('not_connected','awaiting_external','evidence_recorded','manual_review')),
  document_evidence jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(document_evidence)='array'),
  moved_at timestamptz NOT NULL,
  notes text,
  idempotency_key text NOT NULL CHECK(length(trim(idempotency_key)) BETWEEN 1 AND 180),
  actor_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,location_id,movement_id),
  UNIQUE(tenant_id,location_id,idempotency_key),
  FOREIGN KEY(tenant_id,location_id,source_herd_batch_id)
    REFERENCES public.nodaltra_agro_herd_batches(tenant_id,location_id,herd_batch_id),
  FOREIGN KEY(tenant_id,location_id,destination_herd_batch_id)
    REFERENCES public.nodaltra_agro_herd_batches(tenant_id,location_id,herd_batch_id),
  CHECK(destination_herd_batch_id IS NULL OR destination_herd_batch_id<>source_herd_batch_id)
);

CREATE INDEX IF NOT EXISTS nodaltra_agro_movement_herd_time
  ON public.nodaltra_agro_livestock_movements(tenant_id,location_id,source_herd_batch_id,moved_at DESC);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY[
  'nodaltra_agro_herd_batches','nodaltra_agro_animals',
  'nodaltra_agro_livestock_health_events','nodaltra_agro_livestock_feed_records',
  'nodaltra_agro_livestock_weight_records','nodaltra_agro_livestock_reproduction_events',
  'nodaltra_agro_livestock_movements'
 ] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('DROP POLICY IF EXISTS nodaltra_agro_livestock_owner_scope ON public.%I',t);
  EXECUTE format(
   'CREATE POLICY nodaltra_agro_livestock_owner_scope ON public.%I USING (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true)) WITH CHECK (tenant_id=current_setting(''app.tenant_id'',true) AND location_id=current_setting(''app.location_id'',true))',t
  );
 END LOOP;
END $$;

-- Event ledgers are immutable; current herd/animal snapshots remain mutable
-- only through the transaction-scoped API.
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY[
  'nodaltra_agro_livestock_health_events','nodaltra_agro_livestock_feed_records',
  'nodaltra_agro_livestock_weight_records','nodaltra_agro_livestock_reproduction_events',
  'nodaltra_agro_livestock_movements'
 ] LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I',t||'_immutable',t);
  EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.nodaltra_agro_reject_event_mutation()',t||'_immutable',t);
 END LOOP;
END $$;

GRANT SELECT,INSERT,UPDATE ON TABLE public.nodaltra_agro_herd_batches, public.nodaltra_agro_animals TO nodaltra_app;
GRANT SELECT,INSERT ON TABLE
 public.nodaltra_agro_livestock_health_events,
 public.nodaltra_agro_livestock_feed_records,
 public.nodaltra_agro_livestock_weight_records,
 public.nodaltra_agro_livestock_reproduction_events,
 public.nodaltra_agro_livestock_movements
TO nodaltra_app;

REVOKE ALL ON TABLE
 public.nodaltra_agro_herd_batches,public.nodaltra_agro_animals,
 public.nodaltra_agro_livestock_health_events,public.nodaltra_agro_livestock_feed_records,
 public.nodaltra_agro_livestock_weight_records,public.nodaltra_agro_livestock_reproduction_events,
 public.nodaltra_agro_livestock_movements
FROM anon,authenticated,service_role;
