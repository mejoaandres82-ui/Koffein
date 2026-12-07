-- FloCafe schema migration 141.
-- A durable idempotency ledger for external supply movements.
-- Apply from FloCafe's normal migration registry; do not run against production manually.

CREATE TABLE IF NOT EXISTS integration_supply_postings (
  external_system TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  api_key_id TEXT NOT NULL,
  movement_id INTEGER UNIQUE REFERENCES supply_movements(id),
  response_json TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (external_system, idempotency_key),
  CHECK (
    (movement_id IS NULL AND response_json IS NULL) OR
    (movement_id IS NOT NULL AND response_json IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_integration_supply_postings_api_key
  ON integration_supply_postings(api_key_id, created_at);

-- Defense in depth: a supply movement can represent only one integration posting.
CREATE UNIQUE INDEX IF NOT EXISTS idx_supply_movements_integration_posting_reference
  ON supply_movements(reference_type, reference_id)
  WHERE reference_type = 'integration_supply_posting'
    AND reference_id IS NOT NULL;
