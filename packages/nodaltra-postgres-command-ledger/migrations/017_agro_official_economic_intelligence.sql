-- NODALTRA Agro: official economic indicators and wholesale market reference data.
-- Snapshot values are reproducible, source-dated observations, not live feeds.
-- Public reference data: runtime receives SELECT only; ingestion remains privileged/operator-controlled.

CREATE TABLE IF NOT EXISTS nodaltra_agro_ref_sources (
  source_code text PRIMARY KEY,
  source_name text NOT NULL,
  authority text NOT NULL,
  dataset_name text NOT NULL,
  official_url text NOT NULL,
  cadence text NOT NULL CHECK (cadence IN ('daily','weekly','biweekly','monthly','quarterly','annual','irregular')),
  geographic_coverage text NOT NULL,
  data_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS nodaltra_agro_ref_indicators (
  observation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_code text NOT NULL REFERENCES nodaltra_agro_ref_sources(source_code) ON DELETE RESTRICT,
  indicator_code text NOT NULL,
  indicator_name text NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  published_at timestamptz,
  geography_code text NOT NULL,
  geography_label text NOT NULL,
  value numeric(24,6) NOT NULL,
  unit text NOT NULL,
  variation_basis text NOT NULL CHECK (variation_basis IN ('level','monthly_pct','annual_pct','cumulative_pct','share_pct','index_points','thousand_mxn')),
  reference_base text NOT NULL DEFAULT '',
  observation_status text NOT NULL DEFAULT 'official' CHECK (observation_status IN ('official','preliminary','estimate')),
  source_url text NOT NULL,
  notes text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  imported_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(source_code, indicator_code, period_end, geography_code, variation_basis)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_ref_indicators_latest
  ON nodaltra_agro_ref_indicators(geography_code, indicator_code, period_end DESC);
CREATE INDEX IF NOT EXISTS nodaltra_agro_ref_indicators_period
  ON nodaltra_agro_ref_indicators(source_code, period_start, period_end);

CREATE TABLE IF NOT EXISTS nodaltra_agro_ref_market_quotes (
  quote_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_code text NOT NULL REFERENCES nodaltra_agro_ref_sources(source_code) ON DELETE RESTRICT,
  observed_on date NOT NULL,
  published_at timestamptz,
  market_code text NOT NULL,
  market_name text NOT NULL,
  state_code text NOT NULL,
  product_code text NOT NULL,
  product_name text NOT NULL,
  product_category text NOT NULL DEFAULT 'frutas_hortalizas',
  origin text NOT NULL DEFAULT 'No especificado',
  quality_grade text NOT NULL DEFAULT 'No especificada',
  presentation text NOT NULL,
  presentation_quantity numeric(18,6) NOT NULL CHECK (presentation_quantity > 0),
  presentation_unit text NOT NULL,
  price_min numeric(18,6) NOT NULL CHECK (price_min >= 0),
  price_max numeric(18,6) NOT NULL CHECK (price_max >= price_min),
  price_mode numeric(18,6) NOT NULL CHECK (price_mode >= price_min AND price_mode <= price_max),
  currency_code char(3) NOT NULL DEFAULT 'MXN',
  normalized_min_per_kg numeric(18,6),
  normalized_max_per_kg numeric(18,6),
  normalized_mode_per_kg numeric(18,6),
  normalization_method text NOT NULL,
  source_url text NOT NULL,
  notes text NOT NULL DEFAULT '',
  imported_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(source_code, observed_on, market_code, product_code, origin, quality_grade, presentation)
);
CREATE INDEX IF NOT EXISTS nodaltra_agro_ref_market_quotes_latest
  ON nodaltra_agro_ref_market_quotes(state_code, market_code, product_code, observed_on DESC);

-- Public official-source registry. URLs point to the issuing institution/dataset.
INSERT INTO nodaltra_agro_ref_sources
(source_code,source_name,authority,dataset_name,official_url,cadence,geographic_coverage,data_notes)
VALUES
('INEGI_INPC','Índice Nacional de Precios al Consumidor','INEGI','INPC, noviembre de 2026','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpc/inpc_2q2026_12.pdf','monthly','Nacional','Inflación del consumidor. Los subíndices agropecuarios y de frutas y verduras no son precios pagados al productor ni precios mayoristas.'),
('INEGI_INPP','Índice Nacional de Precios Productor','INEGI','INPP, noviembre de 2026','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','monthly','Nacional','Variaciones de precios de productor; el agregado agropecuario combina actividades y no equivale a la cotización de un cultivo individual.'),
('SNIIM_QRO','Sistema Nacional de Información e Integración de Mercados','Secretaría de Economía','Precios de frutas y hortalizas, Mercado de Abasto de Querétaro, 17-12-2026','https://www.economia-sniim.gob.mx/Nuevo/Consultas/MercadosNacionales/PreciosDeMercado/Agricolas/ResultadosConsultaFechaFrutasYHortalizas.aspx?DestinoId=220&Origen=Todos&OrigenId=-1&PreciosPorId=1&ProductoId=-1&RegistrosPorPagina=1000&fechaFinal=17%2F12%2F2026&fechaInicio=17%2F12%2F2026','daily','Mercado de Abasto de Querétaro','Cotizaciones por presentación comercial. Se conserva precio y presentación originales y se normaliza a kg cuando el contenido de la presentación está especificado. Precio frecuente reportado por SNIIM, no precio garantizado de compra.'),
('SIAP_SIACON','Sistema de Información Agroalimentaria de Consulta','SIAP, Secretaría de Agricultura','Valor de producción agrícola y pecuaria, cierre 2025','https://www.gob.mx/cms/uploads/attachment/file/1097742/SIACON_2025.pdf','annual','Nacional y estatal','Valores publicados en miles de pesos; almacenados convertidos a pesos nominales multiplicando por 1,000.'),
('SIAP_MUNICIPAL','Cierre de la Producción Agrícola 2025','SIAP, Secretaría de Agricultura','Cierre agrícola 2025, consulta municipal','https://nube.agricultura.gob.mx/datosAbiertos/Agricola.php','annual','Municipal, estatal y nacional','Conjunto descargable con cultivo, variedad, modalidad hídrica, ciclo, superficie, producción, rendimiento, valor y precio medio rural. La base municipal es la ruta para enriquecer el piloto.'),
('INEGI_PIBE','Producto Interno Bruto por Entidad Federativa','INEGI','PIBE 2025, comunicado del 7-12-2026','https://inegi.org.mx/contenidos/saladeprensa/boletines/2026/pibent/PIBE2025_CP.pdf','annual','Estatal y nacional','Se registra crecimiento real anual y participación nominal por separado; no deben compararse como la misma medida.'),
('INEGI_ITAEE_QRO','Indicador Trimestral de la Actividad Económica Estatal','INEGI','ITAEE Querétaro, primer trimestre de 2026','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/itaee/itaee2026_04_Qro.pdf','quarterly','Querétaro','Variación anual por actividad primaria, secundaria, terciaria y total. La actividad primaria no equivale exclusivamente a agricultura: incluye actividades primarias agregadas.'),
('INEGI_EAIM','Encuesta Anual de la Industria Manufacturera','INEGI','EAIM 2025, comunicado del 8-12-2026','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/eaim/EAIM2025_CP.pdf','annual','Nacional','Participación de la industria alimentaria en el valor de productos elaborados de la industria manufacturera; no es participación del PIB total.'),
('INEGI_LP','Líneas de Pobreza por Ingresos','INEGI','Canasta alimentaria, noviembre de 2026','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/lp/lp2026_12.pdf','monthly','Urbano y rural nacional','Valor mensual per cápita de la canasta alimentaria de referencia y variación anual. Indicador de presión sobre consumidores, no precio de una canasta comercial concreta.')
ON CONFLICT (source_code) DO UPDATE SET
 source_name=EXCLUDED.source_name, authority=EXCLUDED.authority, dataset_name=EXCLUDED.dataset_name,
 official_url=EXCLUDED.official_url, cadence=EXCLUDED.cadence,
 geographic_coverage=EXCLUDED.geographic_coverage, data_notes=EXCLUDED.data_notes, updated_at=now();

-- Official indicator snapshots. Observation dates and publication dates are explicit.
INSERT INTO nodaltra_agro_ref_indicators
(source_code,indicator_code,indicator_name,period_start,period_end,published_at,geography_code,geography_label,value,unit,variation_basis,reference_base,observation_status,source_url,notes)
VALUES
('INEGI_INPC','inpc.general','Inflación general INPC',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',0.78,'% mensual','monthly_pct','INPC','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpc/inpc_2q2026_12.pdf','Variación mensual de noviembre de 2026.'),
('INEGI_INPC','inpc.general','Inflación general INPC',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',3.88,'% anual','annual_pct','INPC','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpc/inpc_2q2026_12.pdf','Variación anual de noviembre de 2026.'),
('INEGI_INPC','inpc.core','Inflación subyacente INPC',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',3.65,'% anual','annual_pct','INPC','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpc/inpc_2q2026_12.pdf','Variación anual.'),
('INEGI_INPC','inpc.agropecuarios','Índice de precios de agropecuarios al consumidor',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',4.38,'% mensual','monthly_pct','INPC','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpc/inpc_2q2026_12.pdf','Subíndice INPC; no confundir con INPP.'),
('INEGI_INPC','inpc.agropecuarios','Índice de precios de agropecuarios al consumidor',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',5.99,'% anual','annual_pct','INPC','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpc/inpc_2q2026_12.pdf','Subíndice INPC.'),
('INEGI_INPC','inpc.frutas_verduras','Frutas y verduras INPC',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',7.78,'% mensual','monthly_pct','INPC','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpc/inpc_2q2026_12.pdf','Variación mensual.'),
('INEGI_INPC','inpc.frutas_verduras','Frutas y verduras INPC',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',17.88,'% anual','annual_pct','INPC','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpc/inpc_2q2026_12.pdf','Variación anual.'),
('INEGI_INPC','inpc.pecuarios','Pecuarios INPC',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',-1.97,'% anual','annual_pct','INPC','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpc/inpc_2q2026_12.pdf','Variación anual.'),
('INEGI_INPC','inpc.alimentos_procesados','Alimentos procesados, bebidas y tabaco INPC',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',4.63,'% anual','annual_pct','INPC','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpc/inpc_2q2026_12.pdf','Variación anual.'),
('INEGI_INPP','inpp.total','INPP total',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',5.07,'% anual','annual_pct','INPP','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','Índice de precios al productor total, incluye petróleo.'),
('INEGI_INPP','inpp.agropecuario','INPP agricultura, ganadería, aprovechamiento forestal, pesca y caza',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',5.30,'% mensual','monthly_pct','INPP','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','Variación mensual del sector primario agrupado.'),
('INEGI_INPP','inpp.agropecuario','INPP agricultura, ganadería, aprovechamiento forestal, pesca y caza',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',5.70,'% anual','annual_pct','INPP','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','Variación anual del sector primario agrupado.'),
('INEGI_ITAEE_QRO','itaee.total','Actividad económica total Querétaro',DATE '2026-01-01',DATE '2026-03-31',TIMESTAMPTZ '2026-07-29 06:00:00-06','MX-QRO','Querétaro',0.7,'% anual','annual_pct','ITAEE','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/itaee/itaee2026_04_Qro.pdf','Variación anual del primer trimestre de 2026.'),
('INEGI_ITAEE_QRO','itaee.primarias','Actividades primarias Querétaro',DATE '2026-01-01',DATE '2026-03-31',TIMESTAMPTZ '2026-07-29 06:00:00-06','MX-QRO','Querétaro',28.3,'% anual','annual_pct','ITAEE','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/itaee/itaee2026_04_Qro.pdf','Incluye actividades primarias agregadas; no es una medición exclusiva de cultivos agrícolas.'),
('INEGI_ITAEE_QRO','itaee.secundarias','Actividades secundarias Querétaro',DATE '2026-01-01',DATE '2026-03-31',TIMESTAMPTZ '2026-07-29 06:00:00-06','MX-QRO','Querétaro',-1.5,'% anual','annual_pct','ITAEE','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/itaee/itaee2026_04_Qro.pdf','Variación anual.'),
('INEGI_ITAEE_QRO','itaee.terciarias','Actividades terciarias Querétaro',DATE '2026-01-01',DATE '2026-03-31',TIMESTAMPTZ '2026-07-29 06:00:00-06','MX-QRO','Querétaro',1.5,'% anual','annual_pct','ITAEE','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/itaee/itaee2026_04_Qro.pdf','Variación anual.'),
('INEGI_PIBE','pibe.real_growth','Crecimiento real del PIB nacional',DATE '2025-01-01',DATE '2025-12-31',TIMESTAMPTZ '2026-12-07 06:00:00-06','MX','México',0.7,'% anual','annual_pct','PIBE 2018','official','https://inegi.org.mx/contenidos/saladeprensa/boletines/2026/pibent/PIBE2025_CP.pdf','Crecimiento real del PIB nacional en 2025.'),
('INEGI_PIBE','pibe.real_growth','Crecimiento real del PIB Querétaro',DATE '2025-01-01',DATE '2025-12-31',TIMESTAMPTZ '2026-12-07 06:00:00-06','MX-QRO','Querétaro',1.3,'% anual','annual_pct','PIBE 2018','official','https://inegi.org.mx/contenidos/saladeprensa/boletines/2026/pibent/PIBE2025_CP.pdf','Crecimiento real estatal en 2025.'),
('INEGI_PIBE','pibe.nominal_share','Participación de Querétaro en el PIB nominal nacional',DATE '2025-01-01',DATE '2025-12-31',TIMESTAMPTZ '2026-12-07 06:00:00-06','MX-QRO','Querétaro',2.4,'% del PIB nominal nacional','share_pct','Precios corrientes','official','https://inegi.org.mx/contenidos/saladeprensa/boletines/2026/pibent/PIBE2025_CP.pdf','Participación nominal, no crecimiento real.'),
('SIAP_SIACON','siap.value.agriculture','Valor de producción agrícola',DATE '2025-01-01',DATE '2025-12-31',TIMESTAMPTZ '2026-08-12 06:00:00-06','MX','México',812156843000,'MXN corrientes','level','SIACON cierre 2025','official','https://www.gob.mx/cms/uploads/attachment/file/1097742/SIACON_2025.pdf','Valor original en miles de pesos convertido a pesos.'),
('SIAP_SIACON','siap.value.livestock','Valor de producción pecuaria',DATE '2025-01-01',DATE '2025-12-31',TIMESTAMPTZ '2026-08-12 06:00:00-06','MX','México',848921917000,'MXN corrientes','level','SIACON cierre 2025','official','https://www.gob.mx/cms/uploads/attachment/file/1097742/SIACON_2025.pdf','Valor original en miles de pesos convertido a pesos.'),
('SIAP_SIACON','siap.value.total_agri_livestock','Valor total agrícola y pecuario',DATE '2025-01-01',DATE '2025-12-31',TIMESTAMPTZ '2026-08-12 06:00:00-06','MX','México',1661078760000,'MXN corrientes','level','SIACON cierre 2025','official','https://www.gob.mx/cms/uploads/attachment/file/1097742/SIACON_2025.pdf','Suma oficial publicada en SIACON, almacenada en pesos.'),
('SIAP_SIACON','siap.value.agriculture','Valor de producción agrícola',DATE '2025-01-01',DATE '2025-12-31',TIMESTAMPTZ '2026-08-12 06:00:00-06','MX-QRO','Querétaro',5608171000,'MXN corrientes','level','SIACON cierre 2025','official','https://www.gob.mx/cms/uploads/attachment/file/1097742/SIACON_2025.pdf','Valor original en miles de pesos convertido a pesos.'),
('SIAP_SIACON','siap.value.livestock','Valor de producción pecuaria',DATE '2025-01-01',DATE '2025-12-31',TIMESTAMPTZ '2026-08-12 06:00:00-06','MX-QRO','Querétaro',35446965000,'MXN corrientes','level','SIACON cierre 2025','official','https://www.gob.mx/cms/uploads/attachment/file/1097742/SIACON_2025.pdf','Valor original en miles de pesos convertido a pesos.'),
('SIAP_SIACON','siap.value.total_agri_livestock','Valor total agrícola y pecuario',DATE '2025-01-01',DATE '2025-12-31',TIMESTAMPTZ '2026-08-12 06:00:00-06','MX-QRO','Querétaro',41055136000,'MXN corrientes','level','SIACON cierre 2025','official','https://www.gob.mx/cms/uploads/attachment/file/1097742/SIACON_2025.pdf','Suma agrícola + pecuaria; el componente pecuario es mayor en valor estatal.'),
('INEGI_EAIM','eaim.food_industry_share','Participación de industria alimentaria en valor manufacturero',DATE '2025-01-01',DATE '2025-12-31',TIMESTAMPTZ '2026-12-08 06:00:00-06','MX','México',16.6,'% del valor manufacturero','share_pct','EAIM 2025','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/eaim/EAIM2025_CP.pdf','Proporción de valor de productos elaborados manufactureros, no del PIB total.'),
('INEGI_LP','lp.food_basket.urban','Valor mensual de canasta alimentaria, ámbito urbano',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-10 06:00:00-06','MX-URBAN','México urbano',2623.54,'MXN por persona/mes','level','Canasta alimentaria INEGI','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/lp/lp2026_12.pdf','Valor mensual per cápita de referencia.'),
('INEGI_LP','lp.food_basket.urban','Variación anual canasta alimentaria, ámbito urbano',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-10 06:00:00-06','MX-URBAN','México urbano',6.5,'% anual','annual_pct','Canasta alimentaria INEGI','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/lp/lp2026_12.pdf','Variación anual del valor de canasta alimentaria.'),
('INEGI_LP','lp.food_basket.rural','Valor mensual de canasta alimentaria, ámbito rural',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-10 06:00:00-06','MX-RURAL','México rural',1980.56,'MXN por persona/mes','level','Canasta alimentaria INEGI','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/lp/lp2026_12.pdf','Valor mensual per cápita de referencia.'),
('INEGI_LP','lp.food_basket.rural','Variación anual canasta alimentaria, ámbito rural',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-10 06:00:00-06','MX-RURAL','México rural',6.8,'% anual','annual_pct','Canasta alimentaria INEGI','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/lp/lp2026_12.pdf','Variación anual del valor de canasta alimentaria.'),
('INEGI_INPP','inpp.food_manufacturing','INPP industria alimentaria',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',0.99,'% mensual','monthly_pct','INPP','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','Variación mensual de precios de la industria alimentaria.'),
('INEGI_INPP','inpp.food_manufacturing','INPP industria alimentaria',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',3.11,'% anual','annual_pct','INPP','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','Variación anual de precios de la industria alimentaria.'),
('INEGI_INPP','inpp.tomato','INPP jitomate (incluye invernadero)',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',44.64,'% mensual','monthly_pct','INPP','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','Variación mensual del genérico que más contribuyó al alza del INPP total entre los productos agrícolas citados en el boletín.'),
('INEGI_INPP','inpp.fresh_chile','INPP chiles frescos',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',27.70,'% mensual','monthly_pct','INPP','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','Variación mensual del genérico.'),
('INEGI_INPP','inpp.onion','INPP cebolla',DATE '2026-11-01',DATE '2026-11-30',TIMESTAMPTZ '2026-12-09 06:00:00-06','MX','México',-23.22,'% mensual','monthly_pct','INPP','official','https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpp/inpp2026_12.pdf','Variación mensual del genérico.');
ON CONFLICT (source_code, indicator_code, period_end, geography_code, variation_basis)
DO UPDATE SET value=EXCLUDED.value, unit=EXCLUDED.unit, published_at=EXCLUDED.published_at,
 indicator_name=EXCLUDED.indicator_name, source_url=EXCLUDED.source_url, notes=EXCLUDED.notes, imported_at=now();

-- SNIIM Querétaro: quoted range and frequent/modal price kept with raw commercial unit.
-- Per-kg normalized values are arithmetic conversions from the recorded package content.
INSERT INTO nodaltra_agro_ref_market_quotes
(source_code,observed_on,published_at,market_code,market_name,state_code,product_code,product_name,origin,quality_grade,presentation,presentation_quantity,presentation_unit,price_min,price_max,price_mode,normalized_min_per_kg,normalized_max_per_kg,normalized_mode_per_kg,normalization_method,source_url,notes)
VALUES
('SNIIM_QRO',DATE '2026-12-17',TIMESTAMPTZ '2026-12-17 06:00:00-06','QRO_MERCADO_ABASTO','Mercado de Abasto de Querétaro','MX-QRO','tomate_saladette','Tomate saladette','Michoacán','No especificada','caja',30,'kg',1900,2400,2300,63.333333,80,76.666667,'Precio de caja dividido entre 30 kg','https://www.economia-sniim.gob.mx/Nuevo/Consultas/MercadosNacionales/PreciosDeMercado/Agricolas/ResultadosConsultaFechaFrutasYHortalizas.aspx?DestinoId=220&Origen=Todos&OrigenId=-1&PreciosPorId=1&ProductoId=-1&RegistrosPorPagina=1000&fechaFinal=17%2F12%2F2026&fechaInicio=17%2F12%2F2026','Precio frecuente SNIIM: $2,300 por caja de 30 kg.'),
('SNIIM_QRO',DATE '2026-12-17',TIMESTAMPTZ '2026-12-17 06:00:00-06','QRO_MERCADO_ABASTO','Mercado de Abasto de Querétaro','MX-QRO','calabacita_italiana','Calabacita italiana','Hidalgo','No especificada','caja',25,'kg',250,270,270,10,10.8,10.8,'Precio de caja dividido entre 25 kg','https://www.economia-sniim.gob.mx/Nuevo/Consultas/MercadosNacionales/PreciosDeMercado/Agricolas/ResultadosConsultaFechaFrutasYHortalizas.aspx?DestinoId=220&Origen=Todos&OrigenId=-1&PreciosPorId=1&ProductoId=-1&RegistrosPorPagina=1000&fechaFinal=17%2F12%2F2026&fechaInicio=17%2F12%2F2026','Precio frecuente SNIIM: $270 por caja de 25 kg.'),
('SNIIM_QRO',DATE '2026-12-17',TIMESTAMPTZ '2026-12-17 06:00:00-06','QRO_MERCADO_ABASTO','Mercado de Abasto de Querétaro','MX-QRO','fresa_importada','Fresa importada','Importación','No especificada','caja',5,'kg',330,450,380,66,90,76,'Precio de caja dividido entre 5 kg','https://www.economia-sniim.gob.mx/Nuevo/Consultas/MercadosNacionales/PreciosDeMercado/Agricolas/ResultadosConsultaFechaFrutasYHortalizas.aspx?DestinoId=220&Origen=Todos&OrigenId=-1&PreciosPorId=1&ProductoId=-1&RegistrosPorPagina=1000&fechaFinal=17%2F12%2F2026&fechaInicio=17%2F12%2F2026','Precio frecuente SNIIM: $380 por caja de 5 kg.'),
('SNIIM_QRO',DATE '2026-12-17',TIMESTAMPTZ '2026-12-17 06:00:00-06','QRO_MERCADO_ABASTO','Mercado de Abasto de Querétaro','MX-QRO','papa_alpha','Papa Alpha','No especificado','No especificada','kg',1,'kg',31,35,35,31,35,35,'Cotización publicada por kg','https://www.economia-sniim.gob.mx/Nuevo/Consultas/MercadosNacionales/PreciosDeMercado/Agricolas/ResultadosConsultaFechaFrutasYHortalizas.aspx?DestinoId=220&Origen=Todos&OrigenId=-1&PreciosPorId=1&ProductoId=-1&RegistrosPorPagina=1000&fechaFinal=17%2F12%2F2026&fechaInicio=17%2F12%2F2026','Precio frecuente SNIIM por kg.'),
('SNIIM_QRO',DATE '2026-12-17',TIMESTAMPTZ '2026-12-17 06:00:00-06','QRO_MERCADO_ABASTO','Mercado de Abasto de Querétaro','MX-QRO','cebolla_bola','Cebolla bola','No especificado','No especificada','kg',1,'kg',17,18,18,17,18,18,'Cotización publicada por kg','https://www.economia-sniim.gob.mx/Nuevo/Consultas/MercadosNacionales/PreciosDeMercado/Agricolas/ResultadosConsultaFechaFrutasYHortalizas.aspx?DestinoId=220&Origen=Todos&OrigenId=-1&PreciosPorId=1&ProductoId=-1&RegistrosPorPagina=1000&fechaFinal=17%2F12%2F2026&fechaInicio=17%2F12%2F2026','Precio frecuente SNIIM por kg.'),
('SNIIM_QRO',DATE '2026-12-17',TIMESTAMPTZ '2026-12-17 06:00:00-06','QRO_MERCADO_ABASTO','Mercado de Abasto de Querétaro','MX-QRO','tomate_verde','Tomate verde','No especificado','No especificada','kg',1,'kg',21,25,21,21,25,21,'Cotización publicada por kg','https://www.economia-sniim.gob.mx/Nuevo/Consultas/MercadosNacionales/PreciosDeMercado/Agricolas/ResultadosConsultaFechaFrutasYHortalizas.aspx?DestinoId=220&Origen=Todos&OrigenId=-1&PreciosPorId=1&ProductoId=-1&RegistrosPorPagina=1000&fechaFinal=17%2F12%2F2026&fechaInicio=17%2F12%2F2026','Precio frecuente SNIIM por kg.'),
('SNIIM_QRO',DATE '2026-12-17',TIMESTAMPTZ '2026-12-17 06:00:00-06','QRO_MERCADO_ABASTO','Mercado de Abasto de Querétaro','MX-QRO','aguacate_hass','Aguacate Hass','No especificado','No especificada','kg',1,'kg',35,43,42,35,43,42,'Cotización publicada por kg','https://www.economia-sniim.gob.mx/Nuevo/Consultas/MercadosNacionales/PreciosDeMercado/Agricolas/ResultadosConsultaFechaFrutasYHortalizas.aspx?DestinoId=220&Origen=Todos&OrigenId=-1&PreciosPorId=1&ProductoId=-1&RegistrosPorPagina=1000&fechaFinal=17%2F12%2F2026&fechaInicio=17%2F12%2F2026','Precio frecuente SNIIM por kg.'),
('SNIIM_QRO',DATE '2026-12-17',TIMESTAMPTZ '2026-12-17 06:00:00-06','QRO_MERCADO_ABASTO','Mercado de Abasto de Querétaro','MX-QRO','nopal','Nopal','No especificado','No especificada','caja',30,'kg',490,520,500,16.333333,17.333333,16.666667,'Precio de caja dividido entre 30 kg','https://www.economia-sniim.gob.mx/Nuevo/Consultas/MercadosNacionales/PreciosDeMercado/Agricolas/ResultadosConsultaFechaFrutasYHortalizas.aspx?DestinoId=220&Origen=Todos&OrigenId=-1&PreciosPorId=1&ProductoId=-1&RegistrosPorPagina=1000&fechaFinal=17%2F12%2F2026&fechaInicio=17%2F12%2F2026','Precio frecuente SNIIM: $500 por caja de 30 kg.'),
('SNIIM_QRO',DATE '2026-12-17',TIMESTAMPTZ '2026-12-17 06:00:00-06','QRO_MERCADO_ABASTO','Mercado de Abasto de Querétaro','MX-QRO','chile_poblano','Chile poblano','No especificado','No especificada','kg',1,'kg',48,53,53,48,53,53,'Cotización publicada por kg','https://www.economia-sniim.gob.mx/Nuevo/Consultas/MercadosNacionales/PreciosDeMercado/Agricolas/ResultadosConsultaFechaFrutasYHortalizas.aspx?DestinoId=220&Origen=Todos&OrigenId=-1&PreciosPorId=1&ProductoId=-1&RegistrosPorPagina=1000&fechaFinal=17%2F12%2F2026&fechaInicio=17%2F12%2F2026','Precio frecuente SNIIM por kg.'),
('SNIIM_QRO',DATE '2026-12-17',TIMESTAMPTZ '2026-12-17 06:00:00-06','QRO_MERCADO_ABASTO','Mercado de Abasto de Querétaro','MX-QRO','chile_morron','Chile morrón','No especificado','No especificada','kg',1,'kg',60,70,68,60,70,68,'Cotización publicada por kg','https://www.economia-sniim.gob.mx/Nuevo/Consultas/MercadosNacionales/PreciosDeMercado/Agricolas/ResultadosConsultaFechaFrutasYHortalizas.aspx?DestinoId=220&Origen=Todos&OrigenId=-1&PreciosPorId=1&ProductoId=-1&RegistrosPorPagina=1000&fechaFinal=17%2F12%2F2026&fechaInicio=17%2F12%2F2026','Precio frecuente SNIIM por kg.'),
('SNIIM_QRO',DATE '2026-12-17',TIMESTAMPTZ '2026-12-17 06:00:00-06','QRO_MERCADO_ABASTO','Mercado de Abasto de Querétaro','MX-QRO','champiñon','Champiñón','Querétaro','No especificada','kg',1,'kg',90,95,90,90,95,90,'Cotización publicada por kg','https://www.economia-sniim.gob.mx/Nuevo/Consultas/MercadosNacionales/PreciosDeMercado/Agricolas/ResultadosConsultaFechaFrutasYHortalizas.aspx?DestinoId=220&Origen=Todos&OrigenId=-1&PreciosPorId=1&ProductoId=-1&RegistrosPorPagina=1000&fechaFinal=17%2F12%2F2026&fechaInicio=17%2F12%2F2026','Precio frecuente SNIIM por kg.')
ON CONFLICT (source_code, observed_on, market_code, product_code, origin, quality_grade, presentation)
DO UPDATE SET price_min=EXCLUDED.price_min, price_max=EXCLUDED.price_max, price_mode=EXCLUDED.price_mode,
 normalized_min_per_kg=EXCLUDED.normalized_min_per_kg, normalized_max_per_kg=EXCLUDED.normalized_max_per_kg,
 normalized_mode_per_kg=EXCLUDED.normalized_mode_per_kg, source_url=EXCLUDED.source_url, imported_at=now();

-- Official reference data is read-only for the application role.
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY[
  'nodaltra_agro_ref_sources','nodaltra_agro_ref_indicators','nodaltra_agro_ref_market_quotes'
 ] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('DROP POLICY IF EXISTS nodaltra_agro_reference_read ON %I',t);
  EXECUTE format('CREATE POLICY nodaltra_agro_reference_read ON %I FOR SELECT USING (true)',t);
 END LOOP;
END $$;
