-- NODALTRA Agro: municipal SIAP history, controlled ingestion and provenance.
-- Runtime remains SELECT-only. A dedicated DB identity is used for public reference ingestion.

CREATE UNIQUE INDEX IF NOT EXISTS nodaltra_agro_ref_livestock_ingest_key
  ON nodaltra_agro_ref_livestock_production
  (source_code,period_end,geography_code,(COALESCE(municipality_code,'')),product_code,production_stage);

CREATE INDEX IF NOT EXISTS nodaltra_agro_ref_livestock_municipality
  ON nodaltra_agro_ref_livestock_production
  (geography_code,municipality_code,period_end DESC,product_code);

CREATE TABLE IF NOT EXISTS nodaltra_agro_ref_ingestion_runs (
  run_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_code text NOT NULL REFERENCES nodaltra_agro_ref_sources(source_code) ON DELETE RESTRICT,
  reference_year smallint NOT NULL CHECK (reference_year BETWEEN 2006 AND 2100),
  source_sha256 char(64) NOT NULL CHECK (source_sha256 ~ '^[0-9a-f]{64}$'),
  source_bytes bigint NOT NULL CHECK (source_bytes > 0),
  rows_seen integer NOT NULL DEFAULT 0 CHECK (rows_seen >= 0),
  rows_loaded integer NOT NULL DEFAULT 0 CHECK (rows_loaded >= 0),
  rows_rejected integer NOT NULL DEFAULT 0 CHECK (rows_rejected >= 0),
  status text NOT NULL CHECK (status IN ('running','succeeded','failed')),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  error_summary text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE(source_code,source_sha256)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_ref_ingestion_latest
  ON nodaltra_agro_ref_ingestion_runs(source_code,started_at DESC);

INSERT INTO nodaltra_agro_ref_sources
(source_code,source_name,authority,dataset_name,official_url,cadence,geographic_coverage,data_notes)
VALUES
('SIAP_PECUARIO_MUNI','Cierre de la producción pecuaria municipal','SIAP, Secretaría de Agricultura','Cierre anual municipal pecuario 2006–2025','https://nube.agricultura.gob.mx/datosAbiertos/Pecuario.php','annual','Municipal, estatal y nacional','Cierre oficial descargable. Conserva año, clave entidad y municipio, especie, producto, producción, unidad, precio medio rural, valor, peso y animales sacrificados según columnas publicadas.')
ON CONFLICT (source_code) DO UPDATE SET
 source_name=EXCLUDED.source_name,authority=EXCLUDED.authority,
 dataset_name=EXCLUDED.dataset_name,official_url=EXCLUDED.official_url,
 cadence=EXCLUDED.cadence,geographic_coverage=EXCLUDED.geographic_coverage,
 data_notes=EXCLUDED.data_notes,updated_at=now();

INSERT INTO nodaltra_agro_ref_sources
(source_code,source_name,authority,dataset_name,official_url,cadence,geographic_coverage,data_notes)
VALUES
('SNIIM_PECUARIO','Referencias de precios pecuarios en mercados nacionales','Sistema Nacional de Información e Integración de Mercados, Secretaría de Economía','Consultas de mercados nacionales: ganado en pie, carne en canal, porcinos, aves, huevo, ovinos/caprinos e insumos','https://www.economia-sniim.gob.mx/Nuevo/','daily','Mercados nacionales consultados por producto, plaza y fecha','Precios de referencia ofrecidos al público. No son precios oficiales pagados al productor ni equivalen al precio medio rural SIAP; conservar mercado, origen, calidad, presentación y fecha.')
ON CONFLICT (source_code) DO UPDATE SET
 source_name=EXCLUDED.source_name,authority=EXCLUDED.authority,
 dataset_name=EXCLUDED.dataset_name,official_url=EXCLUDED.official_url,
 cadence=EXCLUDED.cadence,geographic_coverage=EXCLUDED.geographic_coverage,
 data_notes=EXCLUDED.data_notes,updated_at=now();

ALTER TABLE nodaltra_agro_ref_ingestion_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_agro_ingestion_read ON nodaltra_agro_ref_ingestion_runs;
CREATE POLICY nodaltra_agro_ingestion_read ON nodaltra_agro_ref_ingestion_runs
  FOR SELECT USING (true);
DROP POLICY IF EXISTS nodaltra_agro_ingestion_write ON nodaltra_agro_ref_ingestion_runs;
CREATE POLICY nodaltra_agro_ingestion_write ON nodaltra_agro_ref_ingestion_runs
  FOR ALL USING (current_user='nodaltra_agro_ingest')
  WITH CHECK (current_user='nodaltra_agro_ingest');

DROP POLICY IF EXISTS nodaltra_agro_livestock_ingest_write ON nodaltra_agro_ref_livestock_production;
CREATE POLICY nodaltra_agro_livestock_ingest_write ON nodaltra_agro_ref_livestock_production
  FOR ALL USING (current_user='nodaltra_agro_ingest')
  WITH CHECK (current_user='nodaltra_agro_ingest');

-- SNIIM prices are deliberately not seeded here. A quote needs a dated, verifiable
-- market response; INPC/INPP changes are not substitutes for a livestock market quote.
