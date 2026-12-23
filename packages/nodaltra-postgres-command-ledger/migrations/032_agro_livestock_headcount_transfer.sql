-- Opening herd count is an immutable baseline, not an upper bound.
-- Births and inbound transfers can legitimately make current animal_count
-- exceed opening_animal_count.
ALTER TABLE public.nodaltra_agro_herd_batches
  DROP CONSTRAINT IF EXISTS nodaltra_agro_herd_batches_opening_animal_count_check;
ALTER TABLE public.nodaltra_agro_herd_batches
  DROP CONSTRAINT IF EXISTS nodaltra_agro_herd_batches_check;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.nodaltra_agro_herd_batches'::regclass
      AND conname='nodaltra_agro_herd_batches_opening_nonnegative'
  ) THEN
    ALTER TABLE public.nodaltra_agro_herd_batches
      ADD CONSTRAINT nodaltra_agro_herd_batches_opening_nonnegative
      CHECK (opening_animal_count >= 0);
  END IF;
END $$;
