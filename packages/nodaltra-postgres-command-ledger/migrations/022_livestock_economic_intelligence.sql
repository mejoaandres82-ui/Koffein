-- NODALTRA Agro: official livestock production, value and price-pressure reference data.
-- This layer preserves species/product, production stage, geography, period and original units.
-- Runtime is read-only; official references are not tenant-editable.

CREATE TABLE IF NOT EXISTS nodaltra_agro_ref_livestock_production (
  observation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_code text NOT NULL REFERENCES nodaltra_agro_ref_sources(source_code) ON DELETE RESTRICT,
  period_start date NOT NULL,
  period_end date NOT NULL,
  geography_code text NOT NULL,
  geography_label text NOT NULL,
  municipality_code text,
  municipality_label text,
  species_code text NOT NULL,
  species_name text NOT NULL,
  product_code text NOT NULL,
  product_name text NOT NULL,
  production_stage text NOT NULL CHECK (production_stage IN (
    'live_weight','carcass','milk','eggs','honey','wax','wool','inventory','total_value'
  )),
  volume numeric(24,6),
  volume_unit text,
  previous_year_volume numeric(24,6),
  absolute_change_volume numeric(24,6),
  annual_change_pct numeric(12,6),
  average_price_mxn numeric(24,6),
  price_unit text,
  production_value_mxn numeric(24,2),
  animals_slaughtered bigint,
  inventory_heads bigint,
  average_live_weight_kg numeric(18,6),
  average_carcass_weight_kg numeric(18,6),
  observation_status text NOT NULL DEFAULT 'official'
    CHECK (observation_status IN ('official','preliminary','estimate')),
  source_url text NOT NULL,
  notes text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  imported_at timestamptz NOT NULL DEFAULT now(),
  CHECK (volume IS NULL OR volume >= 0),
  CHECK (previous_year_volume IS NULL OR previous_year_volume >= 0),
  CHECK (production_value_mxn IS NULL OR production_value_mxn >= 0),
  CHECK (average_price_mxn IS NULL OR average_price_mxn >= 0),
  UNIQUE(source_code, period_end, geography_code, municipality_code, product_code, production_stage)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_ref_livestock_latest
  ON nodaltra_agro_ref_livestock_production(geography_code, product_code, period_end DESC);
CREATE INDEX IF NOT EXISTS nodaltra_agro_ref_livestock_species
  ON nodaltra_agro_ref_livestock_production(species_code, production_stage, period_end DESC);
CREATE UNIQUE INDEX IF NOT EXISTS nodaltra_agro_ref_livestock_ingest_key
  ON nodaltra_agro_ref_livestock_production
  (source_code,period_end,geography_code,(COALESCE(municipality_code,'')),product_code,production_stage);

INSERT INTO nodaltra_agro_ref_sources
(source_code,source_name,authority,dataset_name,official_url,cadence,geographic_coverage,data_notes)
VALUES
('SIAP_IVF','Índice de Volumen Físico Pecuario','SIAP, Secretaría de Agricultura','IVF agropecuario, diciembre de 2025','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','monthly','Nacional y estatal','Volúmenes de referencia mensuales a precios constantes/base 2018, con producto pecuario y comparación anual. Distinguir volumen físico de valor real.'),
('SIAP_PECUARIO_MUNI','Cierre de la Producción Pecuaria 2025','SIAP, Secretaría de Agricultura','Estadística municipal pecuaria, cierre 2025','https://nube.agricultura.gob.mx/datosAbiertos/Pecuario.php','annual','Municipal, estatal y nacional','CSV oficial municipal 2006-2025. Incluye producción, precio medio rural, valor, peso vivo/canal, sacrificio e inventario. El esquema de destino permite importar serie completa por municipio.'),
('SIAP_PECUARIO_MONTHLY','Avance mensual de la producción pecuaria','SIAP, Secretaría de Agricultura','Avances pecuarios 2026','https://nube.agricultura.gob.mx/avance_pecuario/','monthly','Municipal, estatal y nacional','Dashboard oficial para volumen mensual y acumulado; el sistema ofrece consulta por entidad, distrito, municipio y producto.'),
('SIAP_PECUARIO_INFLATION','Seguimiento de inflación de alimentos pecuarios','DGSIAP, Secretaría de Agricultura con datos INEGI','Inflación de alimentos, primera quincena de octubre de 2026','https://nube.agricultura.gob.mx/Inflacion/quincenaOct2026.php','biweekly','Nacional','Índices de precios al consumidor por producto pecuario y variaciones quincenal, mensual y anual.'),
('SIAP_PECUARIO_FEB2026','Producción pecuaria y precios de alimentos','DGSIAP, Secretaría de Agricultura con datos SIAP/INEGI','Inflación de alimentos, junio de 2026: datos de producción de febrero de 2026','https://nube.agricultura.gob.mx/Inflacion/quincenaJunio2026.php','monthly','Nacional y estatal','Incluye producción de carne bovina de febrero de 2026 y comparación anual por entidad.'),
('SIAP_PECUARIO_Q1','Indicadores pecuarios de producción y precios','DGSIAP, Secretaría de Agricultura','Inflación de alimentos, primera quincena de octubre de 2026: indicadores pecuarios','https://nube.agricultura.gob.mx/Inflacion/quincenaOct2026.php','quarterly','Nacional y estatal','Información publicada el 8 de octubre de 2026; incluye comparativos de producción de leche bovina, huevo y carne de ave del primer trimestre de 2026.'),
('SIAP_PECUARIO_CLOSURE_2025','Anuario Estadístico de la Producción Ganadera 2025','DGSIAP, Secretaría de Agricultura','Cierre nacional pecuario 2025: producción, precio, valor, sacrificio y peso','https://nube.agricultura.gob.mx/cierre_pecuario/','annual','Nacional','Cifras del cierre pecuario por etapa: ganado y ave en pie, carne en canal y otros productos; valores originales en miles de pesos, volúmenes en toneladas salvo leche en miles de litros; precio medio en pesos/kg salvo leche en pesos/litro.')
ON CONFLICT (source_code) DO UPDATE SET
 source_name=EXCLUDED.source_name, authority=EXCLUDED.authority,
 dataset_name=EXCLUDED.dataset_name, official_url=EXCLUDED.official_url,
 cadence=EXCLUDED.cadence, geographic_coverage=EXCLUDED.geographic_coverage,
 data_notes=EXCLUDED.data_notes, updated_at=now();

-- Official SIACON 2025 annual economic value totals (source unit: thousand MXN).
INSERT INTO nodaltra_agro_ref_livestock_production
(source_code,period_start,period_end,geography_code,geography_label,species_code,species_name,
 product_code,product_name,production_stage,volume,volume_unit,production_value_mxn,
 observation_status,source_url,notes)
VALUES
('SIAP_SIACON',DATE '2025-01-01',DATE '2025-12-31','MX','México','all','Todas las especies',
 'livestock_total','Valor total de producción pecuaria','total_value',NULL,NULL,
 848921917000,'official',
 'https://www.gob.mx/cms/uploads/attachment/file/1097742/SIACON_2025.pdf',
 'Valor SIACON publicado en miles de pesos; convertido a pesos nominales multiplicando por 1,000.'),
('SIAP_SIACON',DATE '2025-01-01',DATE '2025-12-31','MX-QRO','Querétaro','all','Todas las especies',
 'livestock_total','Valor total de producción pecuaria','total_value',NULL,NULL,
 35446965000,'official',
 'https://www.gob.mx/cms/uploads/attachment/file/1097742/SIACON_2025.pdf',
 'Valor SIACON publicado en miles de pesos; convertido a pesos nominales multiplicando por 1,000.')
ON CONFLICT (source_code,period_end,geography_code,(COALESCE(municipality_code,'')),product_code,production_stage)
DO UPDATE SET period_start=EXCLUDED.period_start,geography_label=EXCLUDED.geography_label,
 municipality_label=EXCLUDED.municipality_label,species_code=EXCLUDED.species_code,
 species_name=EXCLUDED.species_name,product_name=EXCLUDED.product_name,
 production_stage=EXCLUDED.production_stage,volume=EXCLUDED.volume,volume_unit=EXCLUDED.volume_unit,
 previous_year_volume=EXCLUDED.previous_year_volume,absolute_change_volume=EXCLUDED.absolute_change_volume,
 annual_change_pct=EXCLUDED.annual_change_pct,average_price_mxn=EXCLUDED.average_price_mxn,
 price_unit=EXCLUDED.price_unit,production_value_mxn=EXCLUDED.production_value_mxn,
 animals_slaughtered=EXCLUDED.animals_slaughtered,inventory_heads=EXCLUDED.inventory_heads,
 average_live_weight_kg=EXCLUDED.average_live_weight_kg,
 average_carcass_weight_kg=EXCLUDED.average_carcass_weight_kg,
 observation_status=EXCLUDED.observation_status,source_url=EXCLUDED.source_url,
 notes=EXCLUDED.notes,metadata=EXCLUDED.metadata,imported_at=now();


-- SIAP annual closure 2025, national detail. Keep live animal, carcass and other-product
-- stages separate: adding live-animal and carcass values would double-count animals that are slaughtered.
INSERT INTO nodaltra_agro_ref_livestock_production
(source_code,period_start,period_end,geography_code,geography_label,species_code,species_name,
 product_code,product_name,production_stage,volume,volume_unit,average_price_mxn,price_unit,
 production_value_mxn,animals_slaughtered,average_live_weight_kg,average_carcass_weight_kg,
 observation_status,source_url,notes)
VALUES
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','bovine','Bovino','bovine_live','Bovino en pie','live_weight',4143801.045,'toneladas',51.23,'MXN/kg',212279027937,NULL,455.771,NULL,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; precio medio MXN/kg; peso promedio vivo en kg.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','porcine','Porcino','porcine_live','Porcino en pie','live_weight',2682486.471,'toneladas',44.32,'MXN/kg',118879605316,NULL,107.568,NULL,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; precio medio MXN/kg; peso promedio vivo en kg.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','ovine','Ovino','ovine_live','Ovino en pie','live_weight',137324.854,'toneladas',69.12,'MXN/kg',9491356691,NULL,39.806,NULL,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; precio medio MXN/kg; peso promedio vivo en kg.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','caprine','Caprino','caprine_live','Caprino en pie','live_weight',81015.905,'toneladas',47.56,'MXN/kg',3853065991,NULL,34.004,NULL,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; precio medio MXN/kg; peso promedio vivo en kg.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','poultry','Ave','poultry_live','Ave en pie','live_weight',5352298.630,'toneladas',31.56,'MXN/kg',168923260726,NULL,2.487,NULL,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; precio medio MXN/kg; peso promedio vivo en kg.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','turkey','Guajolote','turkey_live','Guajolote en pie','live_weight',26291.342,'toneladas',46.99,'MXN/kg',1235481869,NULL,7.770,NULL,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; precio medio MXN/kg; peso promedio vivo en kg.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','bovine','Bovino','beef_carcass','Carne bovina en canal','carcass',2312015.460,'toneladas',102.89,'MXN/kg',237892492222,9091841,NULL,254.296,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; incluye animales sacrificados y peso promedio en canal.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','porcine','Porcino','pork_carcass','Carne porcina en canal','carcass',2119587.887,'toneladas',72.19,'MXN/kg',153013315998,24937618,NULL,84.996,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; incluye animales sacrificados y peso promedio en canal.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','ovine','Ovino','lamb_carcass','Carne ovina en canal','carcass',71905.870,'toneladas',138.66,'MXN/kg',9970473736,3449879,NULL,20.843,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; incluye animales sacrificados y peso promedio en canal.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','caprine','Caprino','goat_carcass','Carne caprina en canal','carcass',41356.602,'toneladas',103.78,'MXN/kg',4291945800,2382559,NULL,17.358,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; incluye animales sacrificados y peso promedio en canal.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','poultry','Ave','poultry_carcass','Carne de ave en canal','carcass',4166295.753,'toneladas',43.49,'MXN/kg',181185133847,2151949632,NULL,1.936,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; incluye animales sacrificados y peso promedio en canal.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','turkey','Guajolote','turkey_carcass','Carne de guajolote en canal','carcass',19527.537,'toneladas',73.76,'MXN/kg',1440335400,3383512,NULL,5.771,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; incluye animales sacrificados y peso promedio en canal.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','bovine','Bovino','bovine_milk','Leche de bovino','milk',14424630.152,'miles_de_litros',9.83,'MXN/litro',141758408595,NULL,NULL,NULL,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Volumen original en miles de litros; valor fuente en miles de pesos convertido a MXN.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','caprine','Caprino','caprine_milk','Leche de caprino','milk',170950.248,'miles_de_litros',8.87,'MXN/litro',1516855011,NULL,NULL,NULL,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Volumen original en miles de litros; valor fuente en miles de pesos convertido a MXN.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','poultry','Aves','table_eggs','Huevo para plato','eggs',3469598.731,'toneladas',33.11,'MXN/kg',114881122732,NULL,NULL,NULL,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; precio medio en MXN/kg.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','honeybee','Abeja','honey','Miel','honey',60297.544,'toneladas',47.10,'MXN/kg',2840138005,NULL,NULL,NULL,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; precio medio en MXN/kg.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','honeybee','Abeja','beeswax','Cera en greña','wax',1139.082,'toneladas',80.40,'MXN/kg',91581447,NULL,NULL,NULL,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; precio medio en MXN/kg.'),
('SIAP_PECUARIO_CLOSURE_2025',DATE '2025-01-01',DATE '2025-12-31','MX','México','ovine','Ovino','wool','Lana sucia','wool',3852.942,'toneladas',10.41,'MXN/kg',40114064,NULL,NULL,NULL,'official','https://nube.agricultura.gob.mx/cierre_pecuario/','Valor fuente en miles de pesos convertido a MXN; precio medio en MXN/kg.')
ON CONFLICT (source_code,period_end,geography_code,(COALESCE(municipality_code,'')),product_code,production_stage)
DO UPDATE SET
 period_start=EXCLUDED.period_start,
 geography_label=EXCLUDED.geography_label,
 municipality_label=EXCLUDED.municipality_label,
 species_code=EXCLUDED.species_code,
 species_name=EXCLUDED.species_name,
 product_name=EXCLUDED.product_name,
 production_stage=EXCLUDED.production_stage,
 volume=EXCLUDED.volume,
 volume_unit=EXCLUDED.volume_unit,
 previous_year_volume=EXCLUDED.previous_year_volume,
 absolute_change_volume=EXCLUDED.absolute_change_volume,
 annual_change_pct=EXCLUDED.annual_change_pct,
 average_price_mxn=EXCLUDED.average_price_mxn,
 price_unit=EXCLUDED.price_unit,
 production_value_mxn=EXCLUDED.production_value_mxn,
 animals_slaughtered=EXCLUDED.animals_slaughtered,
 inventory_heads=EXCLUDED.inventory_heads,
 average_live_weight_kg=EXCLUDED.average_live_weight_kg,
 average_carcass_weight_kg=EXCLUDED.average_carcass_weight_kg,
 observation_status=EXCLUDED.observation_status,
 source_url=EXCLUDED.source_url,
 notes=EXCLUDED.notes,
 metadata=EXCLUDED.metadata,
 imported_at=now();


-- SIAP IVF, December 2025 vs December 2024. These are monthly flows, not annual totals.
INSERT INTO nodaltra_agro_ref_livestock_production
(source_code,period_start,period_end,geography_code,geography_label,species_code,species_name,
 product_code,product_name,production_stage,volume,volume_unit,previous_year_volume,
 annual_change_pct,observation_status,source_url,notes)
VALUES
('SIAP_IVF',DATE '2025-12-01',DATE '2025-12-31','MX','México','bovine','Bovino','beef_carcass','Carne bovina en canal','carcass',199700,'toneladas',193500,3.04,'official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Volumen mensual de diciembre de 2025 comparado con diciembre de 2024. Tabla fuente en miles de toneladas; convertido a toneladas.'),
('SIAP_IVF',DATE '2025-12-01',DATE '2025-12-31','MX','México','poultry','Aves','poultry_carcass','Carne de pollo y gallina en canal','carcass',374600,'toneladas',373100,0.62,'official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Volumen mensual de diciembre de 2025 comparado con diciembre de 2024. Tabla fuente en miles de toneladas; convertido a toneladas.'),
('SIAP_IVF',DATE '2025-12-01',DATE '2025-12-31','MX','México','bovine','Bovino','bovine_milk','Leche de bovino','milk',1150.4,'millones_de_litros',1121.5,2.75,'official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Producción mensual en millones de litros.'),
('SIAP_IVF',DATE '2025-12-01',DATE '2025-12-31','MX','México','porcine','Porcino','pork_carcass','Carne de porcino en canal','carcass',187500,'toneladas',171000,10.41,'official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Volumen mensual de diciembre de 2025 comparado con diciembre de 2024. Tabla fuente en miles de toneladas; convertido a toneladas.'),
('SIAP_IVF',DATE '2025-12-01',DATE '2025-12-31','MX','México','poultry','Aves','table_eggs','Huevo de gallina para plato','eggs',277300,'toneladas',266000,4.50,'official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Volumen mensual en miles de toneladas convertido a toneladas.'),
('SIAP_IVF',DATE '2025-12-01',DATE '2025-12-31','MX','México','ovine','Ovino','lamb_carcass','Carne de ovino en canal','carcass',7200,'toneladas',6500,10.73,'official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Volumen mensual en miles de toneladas convertido a toneladas.'),
('SIAP_IVF',DATE '2025-12-01',DATE '2025-12-31','MX','México','honeybee','Abeja','honey','Miel de abeja','honey',10500,'toneladas',10800,-1.43,'official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Volumen mensual en miles de toneladas convertido a toneladas.'),
('SIAP_IVF',DATE '2025-12-01',DATE '2025-12-31','MX','México','caprine','Caprino','goat_carcass','Carne de caprino en canal','carcass',3800,'toneladas',3300,12.83,'official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Volumen mensual en miles de toneladas convertido a toneladas.'),
('SIAP_IVF',DATE '2025-12-01',DATE '2025-12-31','MX','México','turkey','Guajolote','turkey_carcass','Carne de pavo en canal','carcass',2200,'toneladas',1700,22.13,'official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Volumen mensual en miles de toneladas convertido a toneladas.'),
('SIAP_IVF',DATE '2025-12-01',DATE '2025-12-31','MX','México','caprine','Caprino','caprine_milk','Leche de caprino','milk',14.6,'millones_de_litros',13.1,11.28,'official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Producción mensual en millones de litros.')
ON CONFLICT (source_code,period_end,geography_code,(COALESCE(municipality_code,'')),product_code,production_stage)
DO UPDATE SET
 period_start=EXCLUDED.period_start,
 geography_label=EXCLUDED.geography_label,
 municipality_label=EXCLUDED.municipality_label,
 species_code=EXCLUDED.species_code,
 species_name=EXCLUDED.species_name,
 product_name=EXCLUDED.product_name,
 production_stage=EXCLUDED.production_stage,
 volume=EXCLUDED.volume,
 volume_unit=EXCLUDED.volume_unit,
 previous_year_volume=EXCLUDED.previous_year_volume,
 absolute_change_volume=EXCLUDED.absolute_change_volume,
 annual_change_pct=EXCLUDED.annual_change_pct,
 average_price_mxn=EXCLUDED.average_price_mxn,
 price_unit=EXCLUDED.price_unit,
 production_value_mxn=EXCLUDED.production_value_mxn,
 animals_slaughtered=EXCLUDED.animals_slaughtered,
 inventory_heads=EXCLUDED.inventory_heads,
 average_live_weight_kg=EXCLUDED.average_live_weight_kg,
 average_carcass_weight_kg=EXCLUDED.average_carcass_weight_kg,
 observation_status=EXCLUDED.observation_status,
 source_url=EXCLUDED.source_url,
 notes=EXCLUDED.notes,
 metadata=EXCLUDED.metadata,
 imported_at=now();


-- Recent 2026 production signals. Values remain at their published time/geography scope.
INSERT INTO nodaltra_agro_ref_indicators
(source_code,indicator_code,indicator_name,period_start,period_end,published_at,geography_code,geography_label,
 value,unit,variation_basis,reference_base,observation_status,source_url,notes)
VALUES
('INEGI_INPC','inpc.pecuarios','Subíndice pecuarios INPC',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',1.79,'% mensual','monthly_pct','INPC','official','https://www.inegi.org.mx/app/tabulados/inp/default.aspx?nc=ca55_2018a','Variación mensual del subíndice de pecuarios.'),
('INEGI_INPC','inpc.pecuarios','Subíndice pecuarios INPC',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',-1.97,'% anual','annual_pct','INPC','official','https://www.inegi.org.mx/app/tabulados/inp/default.aspx?nc=ca55_2018a','Variación anual del subíndice de pecuarios.'),
('INEGI_INPP','inpp.primary_activities','Precios al productor, actividades primarias',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',3.62,'% mensual','monthly_pct','INPP','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','Actividades primarias, variación mensual. No equivale solo a ganadería.'),
('INEGI_INPP','inpp.primary_activities','Precios al productor, actividades primarias',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',1.86,'% anual','annual_pct','INPP','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','Actividades primarias, variación anual. No equivale solo a ganadería.'),
('INEGI_INPP','inpp.poultry','INPP genérico aves',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',15.51,'% mensual','monthly_pct','INPP','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','Genérico entre los que más contribuyeron al INPP total.'),
('INEGI_INPP','inpp.eggs','INPP genérico huevo',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',30.11,'% mensual','monthly_pct','INPP','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','Genérico entre los que más contribuyeron al INPP total.'),
('INEGI_INPP','inpp.poultry_carcass','INPP carne de ave en canal',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',4.52,'% mensual','monthly_pct','INPP','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','Genérico entre los que más contribuyeron al INPP total.'),
('INEGI_INPP','inpp.pork_carcass','INPP carne de porcino en canal',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',-5.03,'% mensual','monthly_pct','INPP','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','Genérico entre los que más contribuyeron a la baja del INPP total.'),
('INEGI_INPP','inpp.live_hogs','INPP ganado porcino',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',-6.16,'% mensual','monthly_pct','INPP','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','Genérico entre los que más contribuyeron a la baja del INPP total.'),
('SIAP_PECUARIO_INFLATION','inpc.egg','INPC huevo para plato',DATE '2026-10-01',DATE '2026-10-15',TIMESTAMPTZ '2026-10-08 06:00:00-06','MX','México',-21.3,'% anual','annual_pct','INPC primera quincena octubre 2026','official','https://nube.agricultura.gob.mx/Inflacion/quincenaOct2026.php','Variación anual del precio del huevo al consumidor, primera quincena de octubre.'),
('SIAP_PECUARIO_INFLATION','inpc.chicken','INPC pollo',DATE '2026-10-01',DATE '2026-10-15',TIMESTAMPTZ '2026-10-08 06:00:00-06','MX','México',-1.9,'% anual','annual_pct','INPC primera quincena octubre 2026','official','https://nube.agricultura.gob.mx/Inflacion/quincenaOct2026.php','Variación anual del precio del pollo al consumidor, primera quincena de octubre.'),
('SIAP_PECUARIO_INFLATION','inpc.pork','INPC carne de cerdo',DATE '2026-10-01',DATE '2026-10-15',TIMESTAMPTZ '2026-10-08 06:00:00-06','MX','México',-2.8,'% anual','annual_pct','INPC primera quincena octubre 2026','official','https://nube.agricultura.gob.mx/Inflacion/quincenaOct2026.php','Variación anual del precio de la carne de cerdo al consumidor, primera quincena de octubre.'),
('SIAP_PECUARIO_INFLATION','inpc.beef','INPC carne de res',DATE '2026-10-01',DATE '2026-10-15',TIMESTAMPTZ '2026-10-08 06:00:00-06','MX','México',2.2,'% anual','annual_pct','INPC primera quincena octubre 2026','official','https://nube.agricultura.gob.mx/Inflacion/quincenaOct2026.php','Variación anual del precio de la carne de res al consumidor, primera quincena de octubre.'),
('SIAP_PECUARIO_INFLATION','inpc.milk','INPC leche pasteurizada y fresca',DATE '2026-10-01',DATE '2026-10-15',TIMESTAMPTZ '2026-10-08 06:00:00-06','MX','México',4.0,'% anual','annual_pct','INPC primera quincena octubre 2026','official','https://nube.agricultura.gob.mx/Inflacion/quincenaOct2026.php','Variación anual del precio de la leche al consumidor, primera quincena de octubre.'),
('SIAP_PECUARIO_FEB2026','siap.qro.beef.growth','Crecimiento anual de producción de carne de res en Querétaro',DATE '2026-02-01',DATE '2026-02-28',TIMESTAMPTZ '2026-07-09 06:00:00-06','MX-QRO','Querétaro',121,'% anual','annual_pct','Febrero 2025','official','https://nube.agricultura.gob.mx/Inflacion/quincenaJunio2026.php','Porcentaje publicado por SIAP; comunicado lo redondea a 121%.'),
('SIAP_PECUARIO_FEB2026','siap.qro.beef.absolute_change','Cambio absoluto de producción de carne de res en Querétaro',DATE '2026-02-01',DATE '2026-02-28',TIMESTAMPTZ '2026-07-09 06:00:00-06','MX-QRO','Querétaro',3730,'toneladas adicionales','level','Febrero 2025 vs febrero 2026','official','https://nube.agricultura.gob.mx/Inflacion/quincenaJunio2026.php','SIAP informa 3,730 toneladas adicionales respecto a 3,087 toneladas en febrero de 2025. Se registra el cambio absoluto publicado; no se fabrica un volumen total.'),
('SIAP_PECUARIO_FEB2026','siap.qro.beef.previous_year_volume','Producción de carne de res en Querétaro, febrero 2025',DATE '2025-02-01',DATE '2025-02-28',TIMESTAMPTZ '2026-07-09 06:00:00-06','MX-QRO','Querétaro',3087,'toneladas','level','Febrero 2025','official','https://nube.agricultura.gob.mx/Inflacion/quincenaJunio2026.php','Volumen base citado por SIAP para la comparación de febrero de 2026.'),
('SIAP_PECUARIO_Q1','siap.q1.bovine_milk','Producción nacional de leche bovina, primer trimestre 2026',DATE '2026-01-01',DATE '2026-03-31',TIMESTAMPTZ '2026-10-08 06:00:00-06','MX','México',3318,'millones_de_litros','level','Primer trimestre 2025','official','https://nube.agricultura.gob.mx/Inflacion/quincenaJunio2026.php','Producción de leche bovina del primer trimestre, 3.0% superior a igual trimestre de 2025.'),
('SIAP_PECUARIO_Q1','siap.q1.eggs','Producción nacional de huevo, primer trimestre 2026',DATE '2026-01-01',DATE '2026-03-31',TIMESTAMPTZ '2026-10-08 06:00:00-06','MX','México',824586,'toneladas','level','Primer trimestre 2025','official','https://nube.agricultura.gob.mx/Inflacion/quincenaJunio2026.php','Producción de huevo reportada para el primer trimestre, 5.0% superior a igual trimestre de 2025.'),
('SIAP_IVF','siap.qro.poultry_value_share','Participación de Querétaro en valor nacional de carne de ave en canal',DATE '2025-12-01',DATE '2025-12-31',NULL,'MX-QRO','Querétaro',9.7,'% del valor nacional mensual','share_pct','IVF diciembre 2025','official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Participación en el valor mensual nacional de carne de ave en canal, no porcentaje del volumen anual.'),
('SIAP_PECUARIO_Q1','siap.q1.poultry_top7_share','Participación conjunta de siete estados principales en producción de carne de ave',DATE '2026-01-01',DATE '2026-03-31',TIMESTAMPTZ '2026-10-08 06:00:00-06','MX','México',55,'% de producción nacional','share_pct','Primer trimestre 2026','official','https://nube.agricultura.gob.mx/Inflacion/quincenaOct2026.php','Los siete estados incluyen Querétaro; la participación conjunta reportada por SIAP es 55%, no la participación individual de Querétaro.'),
('SIAP_PECUARIO_Q1','siap.q1.poultry_top7_volume','Volumen conjunto de carne de ave de los siete estados principales',DATE '2026-01-01',DATE '2026-03-31',TIMESTAMPTZ '2026-10-08 06:00:00-06','MX','México',623782,'toneladas','level','Primer trimestre 2026','official','https://nube.agricultura.gob.mx/Inflacion/quincenaOct2026.php','Producción conjunta de Veracruz, Jalisco, Querétaro, Aguascalientes, Durango, Chiapas y Yucatán.'),
('SIAP_PECUARIO_Q1','siap.q1.bovine_milk.annual_change','Variación anual de producción de leche bovina, primer trimestre 2026',DATE '2026-01-01',DATE '2026-03-31',TIMESTAMPTZ '2026-10-08 06:00:00-06','MX','México',3.0,'% anual','annual_pct','Primer trimestre 2025','official','https://nube.agricultura.gob.mx/Inflacion/quincenaOct2026.php','Variación anual reportada por SIAP para el primer trimestre.'),
('SIAP_PECUARIO_Q1','siap.q1.eggs.annual_change','Variación anual de producción de huevo, primer trimestre 2026',DATE '2026-01-01',DATE '2026-03-31',TIMESTAMPTZ '2026-10-08 06:00:00-06','MX','México',5.0,'% anual','annual_pct','Primer trimestre 2025','official','https://nube.agricultura.gob.mx/Inflacion/quincenaOct2026.php','Variación anual reportada por SIAP para el primer trimestre.'),
('SIAP_IVF','siap.ivf.livestock.seasonally_adjusted','IVF pecuario desestacionalizado',DATE '2025-12-01',DATE '2025-12-31',NULL,'MX','México',121.2,'puntos del índice','level','Base promedio 2018=100','official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Índice desestacionalizado diciembre 2025.'),
('SIAP_IVF','siap.ivf.livestock.seasonally_adjusted','Variación mensual IVF pecuario desestacionalizado',DATE '2025-12-01',DATE '2025-12-31',NULL,'MX','México',0.4,'% mensual','monthly_pct','Diciembre 2025 vs noviembre 2025','official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Variación mensual desestacionalizada.'),
('SIAP_IVF','siap.ivf.livestock.seasonally_adjusted','Variación anual IVF pecuario desestacionalizado',DATE '2025-12-01',DATE '2025-12-31',NULL,'MX','México',4.0,'% anual','annual_pct','Diciembre 2024','official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Variación anual desestacionalizada.'),
('SIAP_IVF','siap.ivf.livestock.original','IVF pecuario serie original',DATE '2025-12-01',DATE '2025-12-31',NULL,'MX','México',127.8,'puntos del índice','level','Base promedio 2018=100','official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Índice original diciembre 2025.'),
('SIAP_IVF','siap.ivf.livestock.original','Cambio anual IVF pecuario serie original',DATE '2025-12-01',DATE '2025-12-31',NULL,'MX','México',4.8,'puntos del índice','index_points','Diciembre 2024','official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Aumento anual en puntos del índice.'),
('SIAP_IVF','siap.ivf.livestock.original','Variación anual IVF pecuario serie original',DATE '2025-12-01',DATE '2025-12-31',NULL,'MX','México',3.9,'% anual','annual_pct','Diciembre 2024','official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Variación anual de la serie original.'),
('SIAP_IVF','siap.ivf.livestock.share','Participación pecuaria en la estructura del IVF agropecuario',DATE '2025-12-01',DATE '2025-12-31',NULL,'MX','México',38.1,'% del índice agropecuario','share_pct','Estructura diciembre 2025','official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Participación estructural del subsector pecuario en el IVF agropecuario de diciembre 2025.'),
('SIAP_IVF','siap.ivf.livestock.annual_contribution','Contribución pecuaria al cambio anual del IVF agropecuario',DATE '2025-12-01',DATE '2025-12-31',NULL,'MX','México',2.1,'puntos porcentuales','index_points','Diciembre 2025 vs diciembre 2024','official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Contribución reportada por SIAP al cambio anual del IVF agropecuario.'),
('SIAP_IVF','siap.ivf.agriculture.annual_contribution','Contribución agrícola al cambio anual del IVF agropecuario',DATE '2025-12-01',DATE '2025-12-31',NULL,'MX','México',1.7,'puntos porcentuales','index_points','Diciembre 2025 vs diciembre 2024','official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Contribución reportada por SIAP al cambio anual del IVF agropecuario.'),
('SIAP_IVF','siap.qro.bovine_carcass_contribution','Participación de Querétaro en la incidencia de carne bovina en canal',DATE '2025-12-01',DATE '2025-12-31',NULL,'MX-QRO','Querétaro',49.4,'% de la incidencia nacional del producto','share_pct','Cambio anual IVF pecuario diciembre 2025','official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Querétaro aportó 1.2 puntos del índice y 49.4% de la incidencia reportada para carne bovina en canal. No es participación de producción ni de valor comercial.'),
('SIAP_IVF','siap.qro.bovine_carcass_contribution','Contribución de Querétaro en puntos de índice para carne bovina en canal',DATE '2025-12-01',DATE '2025-12-31',NULL,'MX-QRO','Querétaro',1.2,'puntos del índice','index_points','Cambio anual IVF pecuario diciembre 2025','official','https://nube.agricultura.gob.mx/IVF/diciembre2025.php','Incidencia estatal reportada por SIAP para carne bovina en canal.')
ON CONFLICT (source_code, indicator_code, period_end, geography_code, variation_basis)
DO UPDATE SET value=EXCLUDED.value, unit=EXCLUDED.unit, published_at=EXCLUDED.published_at,
 indicator_name=EXCLUDED.indicator_name, source_url=EXCLUDED.source_url,
 observation_status=EXCLUDED.observation_status, notes=EXCLUDED.notes, imported_at=now();

ALTER TABLE nodaltra_agro_ref_livestock_production ENABLE ROW LEVEL SECURITY;
-- Keep the owner as the privileged ingestion identity; the NOSUPERUSER runtime role is not the owner and receives SELECT only.
DROP POLICY IF EXISTS nodaltra_agro_reference_read ON nodaltra_agro_ref_livestock_production;
CREATE POLICY nodaltra_agro_reference_read ON nodaltra_agro_ref_livestock_production
 FOR SELECT USING (true);
