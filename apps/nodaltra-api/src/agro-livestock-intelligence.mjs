/**
 * Read-only livestock intelligence for authenticated NODALTRA tenants.
 * Source snapshots retain their dates, geography and original units.
 */
export async function readAgroLivestockIntelligence(client,{stateCode="MX-QRO",municipalityCode=null}={}){
 if(!client||typeof client.query!=="function")throw new TypeError("Se requiere un cliente PostgreSQL.");
 if(typeof stateCode!=="string"||!/^MX-[A-Z]{3}$/.test(stateCode))throw new TypeError("stateCode debe usar el formato MX-XXX.");
 if(municipalityCode!==null&&(typeof municipalityCode!=="string"||!/^\d{2}-\d{3}$/.test(municipalityCode)))throw new TypeError("municipalityCode debe usar el formato EE-MMM.");
 const [production,priceIndicators,municipalities,marketQuotes,ingestion]=await Promise.all([
  client.query(`SELECT source_code,period_start,period_end,geography_code,geography_label,municipality_code,municipality_label,
   species_code,species_name,product_code,product_name,production_stage,volume,volume_unit,previous_year_volume,
   absolute_change_volume,annual_change_pct,average_price_mxn,price_unit,production_value_mxn,animals_slaughtered,
   inventory_heads,average_live_weight_kg,average_carcass_weight_kg,observation_status,source_url,notes,metadata
   FROM nodaltra_agro_ref_livestock_production
   WHERE geography_code IN ($1,'MX') AND (municipality_code IS NULL OR ($2::text IS NOT NULL AND geography_code=$1 AND municipality_code=$2))
   ORDER BY CASE WHEN geography_code=$1 THEN 0 ELSE 1 END,period_end DESC,species_code,product_code LIMIT 750`,
   [stateCode,municipalityCode]),
  client.query(`SELECT source_code,indicator_code,indicator_name,period_start,period_end,published_at,geography_code,geography_label,
   value,unit,variation_basis,reference_base,observation_status,source_url,notes
   FROM nodaltra_agro_ref_indicators WHERE geography_code IN ($1,'MX')
   AND (source_code IN ('INEGI_INPC','INEGI_INPP') OR source_code LIKE 'SIAP_PECUARIO%' OR source_code='SIAP_IVF')
   ORDER BY period_end DESC,indicator_code,variation_basis LIMIT 250`,[stateCode]),
  client.query(`SELECT DISTINCT municipality_code,municipality_label FROM nodaltra_agro_ref_livestock_production
   WHERE source_code='SIAP_PECUARIO_MUNI' AND geography_code=$1 AND municipality_code IS NOT NULL
   ORDER BY municipality_label LIMIT 300`,[stateCode]),
  client.query(`SELECT quote_id,source_code,observed_on,market_code,market_name,state_code,product_code,product_name,
   origin,quality_grade,presentation,presentation_quantity,presentation_unit,price_min,price_max,price_mode,currency_code,
   normalized_min_per_kg,normalized_max_per_kg,normalized_mode_per_kg,normalization_method,source_url,notes
   FROM nodaltra_agro_ref_market_quotes WHERE state_code=$1 AND product_category='pecuario'
   ORDER BY observed_on DESC,product_name LIMIT 100`,[stateCode]),
  client.query(`SELECT run_id,source_code,status,reference_year,source_sha256,source_bytes,rows_seen,rows_loaded,rows_rejected,
   started_at,completed_at,error_summary FROM nodaltra_agro_ref_ingestion_runs
   WHERE source_code='SIAP_PECUARIO_MUNI' ORDER BY started_at DESC LIMIT 1`)
 ]);
 const rows=production.rows??[],indicators=priceIndicators.rows??[];
 const stateValue=rows.find(row=>row.geography_code===stateCode&&row.municipality_code==null&&row.product_code==="livestock_total"&&row.production_stage==="total_value")??null;
 const nationalValue=rows.find(row=>row.geography_code==="MX"&&row.product_code==="livestock_total"&&row.production_stage==="total_value")??null;
 return {
  ok:true,geographyCode:stateCode,municipalityCode,generatedAt:new Date().toISOString(),
  asOf:{
   latestProductionPeriod:rows.reduce((latest,row)=>!latest||row.period_end>latest?row.period_end:latest,null),
   latestPriceIndicatorPeriod:indicators.reduce((latest,row)=>!latest||row.period_end>latest?row.period_end:latest,null)
  },
  summary:{stateLivestockProductionValueMxn:stateValue?.production_value_mxn??null,nationalLivestockProductionValueMxn:nationalValue?.production_value_mxn??null},
  production:rows,priceIndicators:indicators,municipalities:municipalities.rows??[],
  marketReferenceQuotes:marketQuotes.rows??[],ingestion:{latestRun:ingestion.rows?.[0]??null},
  referenceLinks:{siapMunicipalClosure:"https://nube.agricultura.gob.mx/datosAbiertos/Pecuario.php",sniimLivestockMarkets:"https://www.economia-sniim.gob.mx/Nuevo/"},
  interpretationRules:[
   "SIAP volume is physical output; production value is nominal MXN unless the source specifies constant prices.",
   "For meat, distinguish live weight from carcass weight; never compare the two as the same product volume.",
   "Milk, eggs, honey, wax and wool retain their published product unit.",
   "INPP describes producer-side price changes; INPC describes consumer prices. Neither is a farm-gate quote for an individual producer.",
   "SNIIM market references are public-market offers, not official producer prices or proof of a transaction.",
   "A monthly flow must not be presented as an annual total. Municipal annual closure and monthly advances have different reference periods."
  ]
 };
}
