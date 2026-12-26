import { Hono } from "hono";
import { createHash, randomUUID } from "node:crypto";
import { requireUser, requireOrigin } from "../../nodaltra-api/src/auth.mjs";
import { authorizeScope } from "../../nodaltra-api/src/authorization.mjs";
import { createPgPool, withTransaction } from "../../nodaltra-api/src/db.mjs";
import { HttpInputError, readJson, scopeHeaders } from "../../nodaltra-api/src/http.mjs";
import { isRecord,isUuid,parseProductionUnit,parseProductionCycle,parseProductionLot,parseCase,parseTask,parseDocument,parseCost,parseLoss,parseQualityCheck,parseDemand,parseOffer,parseSupplierQuote,parseSupplierVerification,parseSupplierAvailabilityCheck,parseSupplierQuoteDecision,parseSourcingSpecification,parseSupplierOutreach,parseSupplierOutreachTransition,requiredText,optionalText,positiveNumber,enumValue,idempotencyKey,normalizeProductName,inegiStateCode } from "./domain.mjs";
import { AGRO_RULES,INTELLIGENCE_VERSION,interpretProducerText,evaluateAgroRecord } from "./intelligence.mjs";
import { compareSupplierQuoteToSpecification } from "./sourcing.mjs";
import { evaluateMonthlyForecast,isForecastableMarketSeries } from "./forecast.mjs";
import { summarizePowerMonthly,CLIMATE_PARAMETERS,hasExplicitExternalProviderConsent } from "./climate.mjs";

const fail=(code,message,status=400)=>{throw new HttpInputError(code,message,status)};
const object=value=>{if(!isRecord(value))fail("INVALID_BODY","El cuerpo debe ser un objeto JSON.");return value};
const uuid=value=>{if(!isUuid(value))fail("INVALID_ID","El identificador no es válido.");return value};
const json=value=>JSON.stringify(value??{});
const origin=c=>requireOrigin(c,c.env||{});
const read=(c,max=32768)=>readJson(c,max).then(object);

async function scoped(c,permission,fn){
 const env=c.env||{},user=await requireUser(c,env),scope=scopeHeaders(c);
 if(!scope.tenantId||!scope.locationId)fail("SCOPE_REQUIRED","Selecciona tu organización y unidad productiva.");
 return withTransaction(createPgPool(env),async client=>{
  const auth=await authorizeScope(client,{userId:user.userId,tenantId:scope.tenantId,locationId:scope.locationId},permission);
  return fn(client,auth,user);
 });
}

const canonicalJson=value=>{
 if(Array.isArray(value))return "["+value.map(canonicalJson).join(",")+"]";
 if(value&&typeof value==="object")return "{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+canonicalJson(value[k])).join(",")+"}";
 return JSON.stringify(value);
};
async function executeIdempotent(db,auth,user,operation,payload,create) {
 const key=idempotencyKey(payload.idempotencyKey);
 const requestHash=createHash("sha256").update(canonicalJson(payload)).digest("hex");
 const inserted=await db.query("INSERT INTO public.nodaltra_agro_idempotency(tenant_id,location_id,operation_code,idempotency_key,request_sha256,response,created_by) VALUES($1,$2,$3,$4,$5,'{}'::jsonb,$6) ON CONFLICT(tenant_id,location_id,operation_code,idempotency_key) DO NOTHING RETURNING idempotency_key",[auth.tenantId,auth.locationId,operation,key,requestHash,user.userId]);
 if(!inserted.rowCount){
  const prior=await db.query("SELECT request_sha256,response FROM public.nodaltra_agro_idempotency WHERE tenant_id=$1 AND location_id=$2 AND operation_code=$3 AND idempotency_key=$4 FOR UPDATE",[auth.tenantId,auth.locationId,operation,key]);
  if(!prior.rowCount)fail("IDEMPOTENCY_STATE_UNAVAILABLE","No se pudo recuperar el resultado previo.",503);
  if(prior.rows[0].request_sha256!==requestHash)fail("IDEMPOTENCY_KEY_REUSED","La clave ya se utilizó con datos diferentes. Genera una nueva clave.",409);
  const response=prior.rows[0].response;
  if(!isRecord(response)||Object.keys(response).length===0)fail("IDEMPOTENCY_INCOMPLETE","La operación previa no tiene un resultado verificable; requiere revisión.",409);
  return {value:response,replayed:true};
 }
 const value=await create();
 await db.query("UPDATE public.nodaltra_agro_idempotency SET response=$5::jsonb,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND operation_code=$3 AND idempotency_key=$4",[auth.tenantId,auth.locationId,operation,key,JSON.stringify(value)]);
 return {value,replayed:false};
}

function reportIssue(report,ruleCode,severity,title,message){
 report.findings.push({ruleCode,severity,title,message});
 if(severity==="block")report.status="blocked";
 else if(severity==="review"&&report.status!=="blocked")report.status="requires_review";
 report.canRegister=report.status==="ready_for_confirmation";
}
async function saveIntelligenceRun(db,auth,user,{type,inputHash,status,record,findings,resultId=null,captureMode="structured_form"}){
 const id=randomUUID();
 await db.query(
  "INSERT INTO public.nodaltra_agro_intelligence_runs(tenant_id,location_id,run_id,operation_code,input_sha256,capture_mode,engine_version,rule_set_version,status,findings,proposed_record,resulting_record_id,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$7,$8,$9::jsonb,$10::jsonb,$11,$12)",
  [auth.tenantId,auth.locationId,id,type,inputHash,captureMode,INTELLIGENCE_VERSION,status,json(findings||[]),json(record||{}),resultId,user.userId]
 );
 return id;
}
async function saveBlockedAttempt(c,type,input,findings){
 const inputHash=createHash("sha256").update(canonicalJson(input)).digest("hex");
 return scoped(c,"agro.manage",async(db,a,u)=>saveIntelligenceRun(db,a,u,{
  type,inputHash,status:"blocked",record:{},findings
 }));
}
async function resolveMunicipality(stateCodeValue,municipalityCodeValue,municipalityNameValue){
 const givenCode=municipalityCodeValue||null;
 const givenName=municipalityNameValue?requiredText(municipalityNameValue,"municipio",100):null;
 if(!givenCode&&!givenName)return null;
 const stateNumber=inegiStateCode(stateCodeValue);
 const url="https://gaia.inegi.org.mx/wscatgeo/v2/mgem/"+stateNumber;
 let response;
 try{response=await fetch(url,{headers:{accept:"application/json"}});}
 catch{fail("INEGI_UNAVAILABLE","No se pudo consultar el catálogo oficial de municipios de INEGI. No se guardó el registro.",503);}
 if(!response.ok)fail("INEGI_UNAVAILABLE","INEGI no respondió correctamente al consultar municipios. No se guardó el registro.",503);
 const raw=await response.text();
 if(raw.length>2_000_000)fail("INEGI_RESPONSE_TOO_LARGE","La respuesta del catálogo geográfico excedió el tamaño admitido.",503);
 let payload;
 try{payload=JSON.parse(raw);}catch{fail("INEGI_INVALID_RESPONSE","INEGI devolvió una respuesta que no se pudo interpretar; el registro se detuvo.",503);}
 let rows=Array.isArray(payload)?payload:
  Array.isArray(payload?.datos)?payload.datos:
  Array.isArray(payload?.data)?payload.data:
  Array.isArray(payload?.results)?payload.results:
  Array.isArray(payload?.resultados)?payload.resultados:
  Array.isArray(payload?.features)?payload.features.map(x=>x?.properties||x):[];
 const municipalities=rows.map(row=>{
  const geo=String(row?.cvegeo||row?.CVEGEO||"");
  const ent=String(row?.cve_ent||row?.CVE_ENT||geo.slice(0,2)).padStart(2,"0");
  const mun=String(row?.cve_mun||row?.CVE_MUN||geo.slice(2,5)).padStart(3,"0");
  const name=row?.nomgeo||row?.NOMGEO||row?.nom_mun||row?.NOM_MUN||null;
  return {stateNumber:ent,code:mun,name:typeof name==="string"?name.trim():null};
 }).filter(x=>x.stateNumber===stateNumber&&/^\d{3}$/.test(x.code)&&x.name);
 if(!municipalities.length)fail("INEGI_INVALID_RESPONSE","El catálogo INEGI no devolvió campos municipales reconocibles para esta entidad. No se guardó el registro.",503);
 const matches=givenCode
  ?municipalities.filter(x=>x.code===givenCode)
  :municipalities.filter(x=>normalizeProductName(x.name)===normalizeProductName(givenName));
 if(!matches.length)fail("MUNICIPALITY_NOT_FOUND","La clave o el nombre no corresponde a un municipio vigente de la entidad seleccionada en el catálogo INEGI.");
 if(matches.length!==1)fail("MUNICIPALITY_AMBIGUOUS","El nombre coincide con más de un registro; introduce la clave municipal INEGI de tres dígitos.");
 const canonical=matches[0];
 if(givenName&&normalizeProductName(givenName)!==normalizeProductName(canonical.name)){
  fail("MUNICIPALITY_CODE_NAME_MISMATCH","La clave municipal y el nombre no corresponden al mismo municipio según INEGI.");
 }
 return {code:canonical.code,name:canonical.name,source:"INEGI Catálogo Único de Claves Geoestadísticas",sourceUrl:url,verifiedAt:new Date().toISOString()};
}

async function checkDatabaseRules(db,auth,type,data,report){
 const scope=[auth.tenantId,auth.locationId];
 if(type==="production_unit"){
  const dup=await db.query("SELECT 1 FROM nodaltra_agro_production_units WHERE tenant_id=$1 AND location_id=$2 AND lower(code)=lower($3) LIMIT 1",[...scope,data.code]);
  if(dup.rowCount)reportIssue(report,"ID-002","block","Código duplicado","Ya existe una unidad productiva con ese código.");
  if(data.municipalityCode||data.municipalityName){
   const geo=await resolveMunicipality(data.stateCode,data.municipalityCode,data.municipalityName);
   data.municipalityCode=geo.code;data.municipalityName=geo.name;
   data.metadata={...(data.metadata||{}),geographyVerification:{source:geo.source,sourceUrl:geo.sourceUrl,verifiedAt:geo.verifiedAt,municipalityCode:geo.code}};
   report.findings.push({ruleCode:"GEO-002",severity:"info",title:"Municipio verificado por INEGI",message:"Se validaron la clave y el nombre municipal contra el catálogo oficial."});
  }
 }
 if(type==="production_cycle"||type==="production_lot"){
  const unit=await db.query("SELECT state_code,municipality_code,municipality_name,status FROM nodaltra_agro_production_units WHERE tenant_id=$1 AND location_id=$2 AND production_unit_id=$3 FOR SHARE",[...scope,data.productionUnitId]);
  if(!unit.rowCount)reportIssue(report,"PROD-003","block","Unidad inexistente","La unidad productiva no existe en esta ubicación.");
  else if(unit.rows[0].status!=="active")reportIssue(report,"PROD-003","block","Unidad inactiva","Activa la unidad productiva antes de crear operaciones.");
  if(type==="production_lot"&&unit.rowCount){
   const parent=unit.rows[0];
   if(data.stateCode&&data.stateCode!==parent.state_code)reportIssue(report,"GEO-002","block","Origen contradictorio","El estado indicado no coincide con el estado registrado para la unidad productiva.");
   if(data.municipalityCode&&parent.municipality_code&&data.municipalityCode!==parent.municipality_code)reportIssue(report,"GEO-002","block","Municipio contradictorio","El municipio indicado no coincide con la unidad productiva.");
   if(data.productionCycleId){
    const cycle=await db.query("SELECT product_category,status FROM nodaltra_agro_production_cycles WHERE tenant_id=$1 AND location_id=$2 AND production_cycle_id=$3 AND production_unit_id=$4",[...scope,data.productionCycleId,data.productionUnitId]);
    if(!cycle.rowCount||!["planned","active"].includes(cycle.rows[0].status))reportIssue(report,"PROD-002","block","Ciclo incompatible","El ciclo no pertenece a esta unidad o no está activo.");
    else if(cycle.rows[0].product_category!==data.productCategory)reportIssue(report,"PROD-001","block","Producto incompatible","La categoría del lote no coincide con la categoría del ciclo.");
   }
   const dup=await db.query("SELECT 1 FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 AND lower(lot_code)=lower($3) LIMIT 1",[...scope,data.lotCode]);
   if(dup.rowCount)reportIssue(report,"ID-002","block","Código de lote duplicado","Ya existe un lote con ese código.");
  }
 }
 if(type==="demand"&&(data.destinationMunicipalityCode||data.destinationMunicipalityName)){
  const geo=await resolveMunicipality(data.destinationStateCode,data.destinationMunicipalityCode,data.destinationMunicipalityName);
  data.destinationMunicipalityCode=geo.code;data.destinationMunicipalityName=geo.name;
  report.findings.push({ruleCode:"GEO-002",severity:"info",title:"Municipio destino verificado por INEGI",message:"El municipio destino se contrastó con el catálogo oficial."});
 }
 if(type==="cost"){
  if(data.productionUnitId){
   const unit=await db.query("SELECT 1 FROM nodaltra_agro_production_units WHERE tenant_id=$1 AND location_id=$2 AND production_unit_id=$3",[...scope,data.productionUnitId]);
   if(!unit.rowCount)reportIssue(report,"COST-002","block","Unidad no encontrada","El costo está asociado a una unidad inexistente.");
  }
  if(data.productionCycleId){
   const cycle=await db.query("SELECT 1 FROM nodaltra_agro_production_cycles WHERE tenant_id=$1 AND location_id=$2 AND production_cycle_id=$3 AND production_unit_id=$4",[...scope,data.productionCycleId,data.productionUnitId]);
   if(!cycle.rowCount)reportIssue(report,"PROD-002","block","Ciclo no relacionado","El ciclo no pertenece a la unidad declarada.");
  }
  if(data.productionLotId){
   const lot=await db.query("SELECT 1 FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 AND production_unit_id=$4",[...scope,data.productionLotId,data.productionUnitId]);
   if(!lot.rowCount)reportIssue(report,"PROD-002","block","Lote no relacionado","El lote no pertenece a la unidad declarada.");
  }
 }
 if(type==="loss"){
  const lot=await db.query("SELECT quantity_available,quantity_unit,status FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 FOR UPDATE",[...scope,data.productionLotId]);
  if(!lot.rowCount)reportIssue(report,"LOSS-001","block","Lote inexistente","No se puede asociar la merma a un lote válido.");
  else{
   const row=lot.rows[0];
   if(row.quantity_unit!==data.quantityUnit)reportIssue(report,"QTY-003","block","Unidad incompatible","La merma y el inventario del lote utilizan unidades distintas.");
   if(["quarantined","recalled","expired","closed"].includes(row.status))reportIssue(report,"LOSS-001","block","Lote no operativo","No se puede registrar merma sobre un lote cerrado o inmovilizado.");
   if(Number(data.quantity)>Number(row.quantity_available))reportIssue(report,"LOSS-001","block","Merma superior a existencia","La cantidad afectada supera el inventario disponible.");
  }
 }
 if(type==="offer"){
  const lot=await db.query("SELECT product_category,product_code,product_name,quantity_available,quantity_reserved,quantity_unit,currency,state_code,municipality_code,municipality_name,quality_status,status,production_lot_id FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 FOR UPDATE",[...scope,data.productionLotId]);
  if(!lot.rowCount)reportIssue(report,"STK-003","block","Lote inexistente","La oferta no pertenece a un lote válido.");
  else{
   const row=lot.rows[0];
   if(["quarantined","recalled","expired","closed"].includes(row.status))reportIssue(report,"STK-003","block","Lote no vendible","El lote está inmovilizado, vencido o cerrado.");
   if(data.quantityOffered>Number(row.quantity_available))reportIssue(report,"STK-003","block","Oferta superior a existencia","La cantidad ofrecida supera el inventario disponible.");
   const used=await db.query("SELECT COALESCE(sum(quantity_available+quantity_reserved),0) AS allocated FROM nodaltra_agro_supply_offers WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND production_lot_id=$3",[...scope,data.productionLotId]);
   if(Number(used.rows[0].allocated)+data.quantityOffered>Number(row.quantity_available)+Number(row.quantity_reserved))reportIssue(report,"STK-003","block","Inventario comprometido dos veces","La suma de ofertas activas y reservas superaría el inventario compartido del lote.");
   if(data.quantityUnit&&data.quantityUnit!==row.quantity_unit)reportIssue(report,"QTY-003","block","Unidad de oferta incompatible","La oferta debe usar la unidad del lote.");
   if(data.currency&&data.currency!==row.currency)reportIssue(report,"B2B-003","block","Moneda incompatible","La oferta debe usar la moneda configurada para el lote.");
   if(row.quality_status!=="verified")reportIssue(report,"QUAL-001","review","Calidad pendiente","La oferta se guardará en borrador; no podrá publicarse hasta contar con inspección aprobada.");
  }
 }
 if(type==="document"){
  reportIssue(report,"DOC-001","review","Archivo no adjuntado","Se registrarán únicamente metadatos. No se afirmará que el archivo existe o está verificado.");
 }
 if(type==="quality_check"){
  const lot=await db.query("SELECT status FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 FOR UPDATE",[...scope,data.productionLotId]);
  if(!lot.rowCount)reportIssue(report,"QUAL-001","block","Lote inexistente","No se puede inspeccionar un lote que no existe en esta organización y ubicación.");
  else if(["expired","closed","sold"].includes(lot.rows[0].status))reportIssue(report,"QUAL-001","block","Lote no inspeccionable","El lote está vencido, cerrado o vendido.");
 }

 if(type==="case"&&data.workflowCode){
  const wf=await db.query("SELECT status FROM nodaltra_agro_workflow_templates WHERE workflow_code=$1 ORDER BY version DESC LIMIT 1",[data.workflowCode]);
  if(!wf.rowCount||wf.rows[0].status==="archived")reportIssue(report,"GOV-002","block","Procedimiento archivado","No se puede iniciar un trámite con una plantilla inexistente o archivada.");
  else if(wf.rows[0].status==="reference_only")reportIssue(report,"GOV-001","review","Plantilla de referencia","La plantilla ayuda a preparar el expediente, pero no confirma elegibilidad ni vigencia administrativa.");
 }
 return report;
}
async function persistIntelligentRecord(db,auth,user,type,x){
 const tenant=auth.tenantId,location=auth.locationId;
 if(type==="production_unit"){
  const q=await db.query(
   "INSERT INTO nodaltra_agro_production_units(tenant_id,location_id,production_unit_id,code,name,unit_type,state_code,state_name,municipality_code,municipality_name,locality,latitude,longitude,productive_area,area_unit,address_snapshot,metadata,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'{}'::jsonb,$16::jsonb,$17) RETURNING production_unit_id AS id,code,name,state_code AS \"stateCode\"",
   [tenant,location,randomUUID(),x.code,x.name,x.unitType,x.stateCode,x.stateName,x.municipalityCode,x.municipalityName,x.locality,x.latitude,x.longitude,x.productiveArea,x.areaUnit,json(x.metadata),user.userId]
  );return {id:q.rows[0].id,record:q.rows[0]};
 }
 if(type==="production_cycle"){
  const q=await db.query(
   "INSERT INTO nodaltra_agro_production_cycles(tenant_id,location_id,production_cycle_id,production_unit_id,cycle_type,product_category,product_code,product_name,species_name,variety_or_breed,production_system,starts_on,expected_ends_on,planned_quantity,quantity_unit,area_planted,metadata,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18) RETURNING production_cycle_id AS id,production_unit_id AS \"productionUnitId\",product_name AS \"productName\",status",
   [tenant,location,randomUUID(),x.productionUnitId,x.cycleType,x.productCategory,x.productCode,x.productName,x.speciesName,x.varietyOrBreed,x.productionSystem,x.startsOn,x.expectedEndsOn,x.plannedQuantity,x.quantityUnit,x.areaPlanted,json(x.metadata),user.userId]
  );return {id:q.rows[0].id,record:q.rows[0]};
 }
 if(type==="production_lot"){
  const unit=await db.query("SELECT state_code,municipality_code,municipality_name FROM nodaltra_agro_production_units WHERE tenant_id=$1 AND location_id=$2 AND production_unit_id=$3",[tenant,location,x.productionUnitId]);
  if(!unit.rowCount)fail("UNIT_NOT_FOUND","No existe la unidad productiva.",404);
  const p=unit.rows[0];
  const q=await db.query(
   "INSERT INTO nodaltra_agro_lots(tenant_id,location_id,production_lot_id,production_unit_id,production_cycle_id,lot_code,product_category,product_code,product_name,species_name,variety_or_breed,quantity_produced,quantity_available,quantity_unit,indicative_price_minor,currency,produced_on,harvest_on,best_before,state_code,municipality_code,municipality_name,attributes,certifications,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22::jsonb,$23::jsonb,$24) RETURNING production_lot_id AS id,lot_code AS \"lotCode\",product_name AS \"productName\",quantity_available AS \"quantityAvailable\",quantity_unit AS \"quantityUnit\",quality_status AS \"qualityStatus\"",
   [tenant,location,randomUUID(),x.productionUnitId,x.productionCycleId,x.lotCode,x.productCategory,x.productCode,x.productName,x.speciesName,x.varietyOrBreed,x.quantityProduced,x.quantityUnit,x.indicativePriceMinor,x.currency,x.producedOn,x.harvestOn,x.bestBefore,p.state_code,p.municipality_code,p.municipality_name,json(x.attributes),json(x.certifications),user.userId]
  );return {id:q.rows[0].id,record:q.rows[0]};
 }
 if(type==="cost"){
  const q=await db.query(
   "INSERT INTO nodaltra_agro_cost_entries(tenant_id,location_id,cost_entry_id,production_unit_id,production_cycle_id,production_lot_id,expense_type,description,quantity,quantity_unit,amount_minor,currency,supplier_name,invoice_reference,occurred_at,document_id,idempotency_key,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING cost_entry_id AS id,expense_type AS \"expenseType\",description,amount_minor AS \"amountMinor\",currency,occurred_at AS \"occurredAt\"",
   [tenant,location,randomUUID(),x.productionUnitId,x.productionCycleId,x.productionLotId,x.expenseType,x.description,x.quantity,x.quantityUnit,x.amountMinor,x.currency,x.supplierName,x.invoiceReference,x.occurredAt,x.documentId,x.idempotencyKey,user.userId]
  );return {id:q.rows[0].id,record:q.rows[0]};
 }
 if(type==="loss"){
  const lot=await db.query("SELECT quantity_available,quantity_reserved,quantity_sold,quantity_lost,quantity_unit,status FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 FOR UPDATE",[tenant,location,x.productionLotId]);
  if(!lot.rowCount||lot.rows[0].quantity_unit!==x.quantityUnit||Number(lot.rows[0].quantity_available)<x.quantity)fail("LOSS_STOCK_CONFLICT","El inventario cambió o la pérdida supera la existencia disponible.",409);
  const q=await db.query(
   "INSERT INTO nodaltra_agro_loss_events(tenant_id,location_id,loss_event_id,production_lot_id,event_type,quantity,quantity_unit,estimated_value_minor,currency,root_cause,corrective_action,occurred_at,evidence,idempotency_key,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15) RETURNING loss_event_id AS id,event_type AS \"eventType\",quantity,quantity_unit AS \"quantityUnit\",occurred_at AS \"occurredAt\"",
   [tenant,location,randomUUID(),x.productionLotId,x.eventType,x.quantity,x.quantityUnit,x.estimatedValueMinor,x.currency,x.rootCause,x.correctiveAction,x.occurredAt,json(x.evidence),x.idempotencyKey,user.userId]
  );
  await db.query("UPDATE nodaltra_agro_lots SET quantity_available=quantity_available-$4,quantity_lost=quantity_lost+$4,status=CASE WHEN quantity_available-$4=0 AND quantity_reserved=0 THEN 'closed' WHEN quantity_available-$4=0 AND quantity_reserved>0 THEN 'reserved' WHEN quantity_sold>0 THEN 'partially_sold' ELSE 'available' END,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3",[tenant,location,x.productionLotId,x.quantity]);
  await db.query("UPDATE nodaltra_agro_supply_offers SET quantity_available=0,status='closed',updated_at=now() WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND production_lot_id=$3 AND status IN ('draft','published','paused')",[tenant,location,x.productionLotId]);
  await db.query("UPDATE nodaltra_b2b_listings SET available_quantity=0,status='archived',published=false,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND listing_id IN (SELECT listing_id FROM nodaltra_agro_supply_offers WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND production_lot_id=$3)",[tenant,location,x.productionLotId]);
  return {id:q.rows[0].id,record:q.rows[0]};
 }
 if(type==="demand"){
  const q=await db.query(
   "INSERT INTO nodaltra_agro_demand_requests(buyer_tenant_id,buyer_location_id,demand_id,product_category,product_code,product_name,quantity_requested,quantity_unit,target_price_minor,currency,destination_state_code,destination_municipality_code,destination_municipality_name,delivery_from,delivery_until,visibility,status,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'open',$17) RETURNING demand_id AS id,product_name AS \"productName\",quantity_requested AS \"quantityRequested\",quantity_unit AS \"quantityUnit\",status",
   [tenant,location,randomUUID(),x.productCategory,x.productCode,x.productName,x.quantityRequested,x.quantityUnit,x.targetPriceMinor,x.currency,x.destinationStateCode,x.destinationMunicipalityCode,x.destinationMunicipalityName,x.deliveryFrom,x.deliveryUntil,x.visibility,user.userId]
  );return {id:q.rows[0].id,record:q.rows[0]};
 }
 if(type==="offer"){
  const lot=await db.query("SELECT product_category,product_code,product_name,quantity_available,quantity_reserved,quantity_unit,currency,state_code,municipality_code,municipality_name,quality_status FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 FOR UPDATE",[tenant,location,x.productionLotId]);
  if(!lot.rowCount)fail("LOT_NOT_FOUND","No se encontró el lote.",404);
  const parent=lot.rows[0],offerId=randomUUID(),listing=randomUUID();
  await db.query("INSERT INTO nodaltra_b2b_listings(tenant_id,location_id,listing_id,title,description,category,unit,price_minor,currency,minimum_quantity,available_quantity,region,information_status,status,published,created_by) VALUES($1,$2,$3,$4,'',$5,$6,$7,$8,$9,$10,$11,'pending','draft',false,$12)",[tenant,location,listing,parent.product_name,parent.product_category,parent.quantity_unit,x.priceMinor,x.currency,x.minimumQuantity,x.quantityOffered,parent.state_code+" · "+(parent.municipality_name||""),user.userId]);
  const q=await db.query("INSERT INTO nodaltra_agro_supply_offers(seller_tenant_id,seller_location_id,supply_offer_id,production_lot_id,listing_id,product_category,product_code,product_name,quantity_offered,quantity_available,minimum_quantity,quantity_unit,price_minor,currency,state_code,municipality_code,municipality_name,quality_status,delivery_from,delivery_until,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'draft') RETURNING supply_offer_id AS id,listing_id AS \"listingId\",product_name AS \"productName\",quantity_offered AS \"quantityOffered\",status,quality_status AS \"qualityStatus\"",
   [tenant,location,offerId,x.productionLotId,listing,parent.product_category,parent.product_code,parent.product_name,x.quantityOffered,x.minimumQuantity,parent.quantity_unit,x.priceMinor,x.currency,parent.state_code,parent.municipality_code,parent.municipality_name,parent.quality_status,x.deliveryFrom,x.deliveryUntil]);
  return {id:q.rows[0].id,record:q.rows[0]};
 }
 if(type==="case"){
  let wf=null;
  if(x.workflowCode){
   const q=await db.query("SELECT workflow_code AS code,version,status,tasks,limitations,official_url AS \"officialUrl\" FROM nodaltra_agro_workflow_templates WHERE workflow_code=$1 AND status IN ('reference_only','active') ORDER BY version DESC LIMIT 1",[x.workflowCode]);
   wf=q.rows[0];if(!wf)fail("WORKFLOW_NOT_AVAILABLE","El flujo no está disponible.",404);
  }
  const id=randomUUID();
  const q=await db.query("INSERT INTO nodaltra_agro_cases(tenant_id,location_id,case_id,case_type,title,description,priority,due_at,workflow_code,workflow_version,linked_entity_type,linked_entity_id,idempotency_key,metadata,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15) RETURNING case_id AS id,case_type AS \"caseType\",title,status,priority",[tenant,location,id,x.caseType,x.title,x.description,x.priority,x.dueAt,wf?.code||null,wf?.version||null,x.linkedEntityType,x.linkedEntityId,x.idempotencyKey,json({...x.metadata,workflowLimitations:wf?.limitations||null,officialUrl:wf?.officialUrl||null,requiresOfficialReview:!!wf&&wf.status!=="active"}),user.userId]);
  for(const [i,t] of (Array.isArray(wf?.tasks)?wf.tasks:[]).entries()){
   if(!isRecord(t)||typeof t.title!=="string"||!t.title.trim())continue;
   await db.query("INSERT INTO nodaltra_agro_case_tasks(tenant_id,location_id,case_id,task_id,task_code,title,description,required,sort_order) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",[tenant,location,id,randomUUID(),typeof t.code==="string"?t.code:null,t.title.slice(0,180),typeof t.description==="string"?t.description.slice(0,2000):"",t.required!==false,(i+1)*10]);
  }
  await db.query("INSERT INTO nodaltra_agro_case_events(tenant_id,location_id,case_id,event_id,actor_id,event_type,payload) VALUES($1,$2,$3,$4,$5,'case_created',$6::jsonb)",[tenant,location,id,randomUUID(),user.userId,json({caseType:x.caseType,workflowCode:wf?.code||null})]);
  return {id:q.rows[0].id,record:q.rows[0]};
 }
 if(type==="quality_check"){
  const lot=await db.query("SELECT status FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 FOR UPDATE",[tenant,location,x.productionLotId]);
  if(!lot.rowCount)fail("LOT_NOT_FOUND","No se encontró el lote.",404);
  const id=randomUUID();
  await db.query("INSERT INTO nodaltra_agro_quality_checks(tenant_id,location_id,quality_check_id,production_lot_id,check_type,status,checked_by,method,results,evidence,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11)",
    [tenant,location,id,x.productionLotId,x.checkType,x.status,user.userId,x.method,json(x.results),json(x.evidence),x.notes]);
  const quality=x.status==="passed"?"verified":x.status==="failed"?"rejected":"conditional";
  await db.query("UPDATE nodaltra_agro_lots SET quality_status=$4,status=CASE WHEN $4='rejected' AND status NOT IN ('recalled','expired','closed') THEN 'quarantined' ELSE status END,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3",[tenant,location,x.productionLotId,quality]);
  if(x.status!=="passed"){
   await db.query("UPDATE nodaltra_agro_supply_offers SET quality_status=$4,status='paused',updated_at=now() WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND production_lot_id=$3 AND status IN ('draft','published')",[tenant,location,x.productionLotId,quality]);
   await db.query("UPDATE nodaltra_b2b_listings SET status='paused',published=false,information_status='conflict',updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND listing_id IN (SELECT listing_id FROM nodaltra_agro_supply_offers WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND production_lot_id=$3)",[tenant,location,x.productionLotId]);
  }else{
   await db.query("UPDATE nodaltra_agro_supply_offers SET quality_status='verified',updated_at=now() WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND production_lot_id=$3 AND status IN ('draft','paused')",[tenant,location,x.productionLotId]);
  }
  return {id,record:{qualityCheckId:id,productionLotId:x.productionLotId,status:x.status}};
 }
 if(type==="document"){
  const id=randomUUID();
  const q=await db.query("INSERT INTO nodaltra_agro_documents(tenant_id,location_id,document_id,document_type,file_name,mime_type,byte_size,issuer,document_number,issued_at,expires_at,storage_mode,storage_ref,sha256,linked_entity_type,linked_entity_id,metadata,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'not_attached',NULL,$12,$13,$14,$15::jsonb,$16) RETURNING document_id AS id,document_type AS \"documentType\",file_name AS \"fileName\",verification_status AS \"verificationStatus\"",[tenant,location,id,x.documentType,x.fileName,x.mimeType,x.byteSize,x.issuer,x.documentNumber,x.issuedAt,x.expiresAt,x.sha256,x.linkedEntityType,x.linkedEntityId,json(x.metadata),user.userId]);
  return {id:q.rows[0].id,record:q.rows[0]};
 }
 fail("UNSUPPORTED_OPERATION","Esta operación no tiene registro automático habilitado.");
}

export function createAgroRouter(){
 const r=new Hono();
 const intelligenceOnly=new Set(["/units","/cycles","/lots","/cases","/documents","/costs","/losses","/offers","/quality-checks","/demands"]);
 r.use("*",async(c,next)=>{
  const path=c.req.path.replace(/^\/api\/agro(?=\/)/,"").replace(/\/$/,"");
  if(c.req.method==="POST"&&intelligenceOnly.has(path)){
   return c.json({error:"INTELLIGENCE_GATE_REQUIRED",message:"Este registro debe pasar por el motor de inteligencia. Usa POST /api/agro/intelligence/evaluate y después /api/agro/intelligence/register."},409);
  }
  await next();
 });

 
r.post("/intelligence/interpret",async c=>{
 origin(c);const input=object(await read(c,8192));
 const textValue=requiredText(input.text,"descripción",3000);
 const targetType=input.targetType?enumValue(input.targetType,["production_unit","production_cycle","production_lot","loss","cost","demand","offer","case"],"tipo de operación"):null;
 const result=await scoped(c,"agro.manage",async(db,a,u)=>{
  const interpreted=interpretProducerText(textValue,{targetType});
  const hash=createHash("sha256").update(textValue.normalize("NFKC").trim()).digest("hex");
  const runId=await saveIntelligenceRun(db,a,u,{type:interpreted.entityType||"unclassified",inputHash:hash,status:interpreted.status==="needs_classification"||interpreted.status==="needs_completion"?"needs_completion":interpreted.status==="requires_confirmation"?"requires_review":interpreted.status,record:interpreted.proposedRecord,findings:interpreted.findings,captureMode:"natural_language"});
  return {...interpreted,runId};
 });
 return c.json({ok:true,...result},result.status==="blocked"?422:200);
});
r.post("/intelligence/evaluate",async c=>{
 origin(c);const input=object(await read(c,32768));
 const type=enumValue(input.entityType,["production_unit","production_cycle","production_lot","loss","cost","demand","offer","case","document","quality_check"],"tipo de operación");
 const data=object(input.record);
 const permission=type==="quality_check"?"agro.quality.verify":"agro.manage";
 const result=await scoped(c,permission,async(db,a,u)=>{
  const report=evaluateAgroRecord(type,data);
  if(report.normalizedRecord)await checkDatabaseRules(db,a,type,report.normalizedRecord,report);
  const status=report.status==="ready_for_confirmation"?"ready_for_confirmation":report.status==="requires_review"?"requires_review":"blocked";
  const hash=createHash("sha256").update(canonicalJson(data)).digest("hex");
  const runId=await saveIntelligenceRun(db,a,u,{type,inputHash:hash,status,record:report.normalizedRecord||data,findings:report.findings});
  return {...report,runId};
 });
 return c.json({ok:result.status!=="blocked",assessment:result},result.status==="blocked"?422:200);
});
r.post("/intelligence/register",async c=>{
 origin(c);const input=object(await read(c,32768));
 const type=enumValue(input.entityType,["production_unit","production_cycle","production_lot","loss","cost","demand","offer","case","document","quality_check"],"tipo de operación");
 const data=object(input.record);
 if(input.confirm!==true)fail("EXPLICIT_CONFIRMATION_REQUIRED","Revisa la propuesta y confirma expresamente antes de registrarla.",409);
 const permission=type==="quality_check"?"agro.quality.verify":"agro.manage";
 const result=await scoped(c,permission,async(db,a,u)=>{
  const report=evaluateAgroRecord(type,data);
  if(report.normalizedRecord)await checkDatabaseRules(db,a,type,report.normalizedRecord,report);
  const hash=createHash("sha256").update(canonicalJson(data)).digest("hex");
  const accepted=new Set(Array.isArray(input.acceptedWarnings)?input.acceptedWarnings:[]);
  const unaccepted=report.findings.filter(f=>f.severity==="review"&&!accepted.has(f.ruleCode));
  if(report.status==="blocked"||unaccepted.length){
   const status=report.status==="blocked"?"blocked":"requires_review";
   const runId=await saveIntelligenceRun(db,a,u,{type,inputHash:hash,status,record:report.normalizedRecord||data,findings:report.findings});
   return {blocked:true,status,findings:report.findings,unacceptedWarnings:unaccepted.map(x=>x.ruleCode),runId};
  }
  const normalized=report.normalizedRecord;
  const saved=await executeIdempotent(db,a,u,"agro.register."+type,normalized,()=>persistIntelligentRecord(db,a,u,type,normalized));
  const runId=await saveIntelligenceRun(db,a,u,{type,inputHash:hash,status:"registered",record:normalized,findings:report.findings,resultId:saved.value.id||null});
  return {blocked:false,status:"registered",record:saved.value.record,replayed:saved.replayed,runId,findings:report.findings};
 });
 if(result.blocked)return c.json({ok:false,...result,message:"El registro se bloqueó para evitar datos inconsistentes. Corrige los hallazgos indicados."},result.status==="blocked"?422:409);
 return c.json({ok:true,...result,message:result.replayed?"La solicitud ya estaba registrada; se devolvió el registro original.":"Registro guardado después de validar las reglas de integridad."},result.replayed?200:201);
});
r.get("/intelligence/rules",c=>c.json({engineVersion:INTELLIGENCE_VERSION,total:AGRO_RULES.length,rules:AGRO_RULES}));
r.get("/intelligence/history",async c=>c.json({runs:await scoped(c,"agro.read",async(db,a)=>{
 const q=await db.query("SELECT run_id AS \"runId\",operation_code AS \"operation\",capture_mode AS \"captureMode\",status,engine_version AS \"engineVersion\",findings,proposed_record AS \"proposedRecord\",created_at AS \"createdAt\" FROM public.nodaltra_agro_intelligence_runs WHERE tenant_id=$1 AND location_id=$2 ORDER BY created_at DESC LIMIT 100",[a.tenantId,a.locationId]);return q.rows;
})}));

 r.post("/intelligence/climate/:productionUnitId",async c=>{
  origin(c);const productionUnitId=uuid(c.req.param("productionUnitId"));
  const consent=object(await read(c,2048));
  if(!hasExplicitExternalProviderConsent(consent))fail("CLIMATE_EXTERNAL_CONSENT_REQUIRED","Confirma que autorizas enviar las coordenadas de esta unidad a NASA POWER antes de consultar.",403);
  const unit=await scoped(c,"agro.read",async(db,a)=>{
   const q=await db.query(`SELECT production_unit_id AS "productionUnitId",name,latitude,longitude
    FROM public.nodaltra_agro_production_units
    WHERE tenant_id=$1 AND location_id=$2 AND production_unit_id=$3 AND status='active'`,
    [a.tenantId,a.locationId,productionUnitId]);
   return q.rows[0]||null;
  });
  if(!unit)fail("PRODUCTION_UNIT_NOT_FOUND","La unidad productiva no existe o no está activa en el espacio actual.",404);
  if(unit.latitude==null||unit.longitude==null)fail("CLIMATE_COORDINATES_REQUIRED","Registra latitud y longitud de la unidad productiva antes de consultar el contexto climático.",409);
  const requestId=randomUUID(),consentVersion="climate-external-provider-v1";
  const recordEvent=async(eventType,providerHttpStatus=null,responseSha256=null)=>{
   try{
    await scoped(c,"agro.read",async(db,a,u)=>db.query(`
     INSERT INTO public.nodaltra_agro_climate_request_events
      (tenant_id,location_id,event_id,request_id,production_unit_id,provider_code,event_type,
       consent_policy_version,requested_parameters,provider_http_status,response_sha256,created_by)
     VALUES($1,$2,$3,$4,$5,'NASA_POWER',$6,$7,$8::jsonb,$9,$10,$11)
    `,[a.tenantId,a.locationId,randomUUID(),requestId,productionUnitId,eventType,consentVersion,
      JSON.stringify(CLIMATE_PARAMETERS.map(x=>x.code)),providerHttpStatus,responseSha256,u.userId]));
   }catch(error){fail("CLIMATE_AUDIT_UNAVAILABLE","No se pudo registrar el consentimiento y la consulta climática; no se compartirán los datos.",503);}
  };
  await recordEvent("consent_granted");
  const url=new URL("https://power.larc.nasa.gov/api/temporal/monthly/point");
  url.searchParams.set("parameters",CLIMATE_PARAMETERS.map(x=>x.code).join(","));
  url.searchParams.set("community","AG");
  url.searchParams.set("longitude",String(unit.longitude));
  url.searchParams.set("latitude",String(unit.latitude));
  url.searchParams.set("start","1991");
  url.searchParams.set("end","2025");
  url.searchParams.set("format","JSON");
  let response;
  try{
   response=await fetch(url.toString(),{cf:{cacheEverything:true,cacheTtl:86400},signal:AbortSignal.timeout(25000)});
  }catch(error){
   await recordEvent("provider_error");
   fail("CLIMATE_PROVIDER_UNAVAILABLE","NASA POWER no respondió dentro del tiempo esperado. Reintenta más tarde.",503);
  }
  if(!response.ok){
   await recordEvent("provider_error",response.status);
   fail("CLIMATE_PROVIDER_ERROR","NASA POWER devolvió un error ("+response.status+").",503);
  }
  let climate,providerPayload;
  try{providerPayload=await response.json();climate=summarizePowerMonthly(providerPayload);}
  catch(error){
   await recordEvent("invalid_response",response.status);
   fail("CLIMATE_RESPONSE_INVALID","La respuesta de NASA POWER no contiene una serie mensual utilizable.",502);
  }
  const responseSha256=createHash("sha256").update(JSON.stringify(providerPayload)).digest("hex");
  await recordEvent("succeeded",response.status,responseSha256);
  return c.json({unit:{productionUnitId:unit.productionUnitId,name:unit.name},
   sourceUrl:"https://power.larc.nasa.gov/",...climate});
 });
 r.get("/intelligence/climate-history",async c=>c.json({events:await scoped(c,"agro.read",async(db,a)=>{
  const q=await db.query(`
   SELECT e.request_id AS "requestId",u.name AS "productionUnitName",
    e.provider_code AS provider,e.event_type AS "eventType",
    e.provider_http_status AS "providerHttpStatus",
    e.consent_policy_version AS "consentVersion",e.created_at AS "createdAt"
   FROM public.nodaltra_agro_climate_request_events e
   LEFT JOIN public.nodaltra_agro_production_units u
    ON u.tenant_id=e.tenant_id AND u.location_id=e.location_id AND u.production_unit_id=e.production_unit_id
   WHERE e.tenant_id=$1 AND e.location_id=$2
   ORDER BY e.created_at DESC LIMIT 100
  `,[a.tenantId,a.locationId]);return q.rows;
 })}));
 r.get("/intelligence/official-indicators",async c=>c.json({indicators:await scoped(c,"agro.read",async db=>{
  const q=await db.query(`
   SELECT i.source_code AS "sourceCode",s.source_name AS "sourceName",
    i.indicator_code AS "indicatorCode",i.indicator_name AS "indicatorName",
    i.period_start AS "periodStart",i.period_end AS "periodEnd",
    i.published_at AS "publishedAt",i.geography_code AS "geographyCode",
    i.geography_label AS "geographyLabel",i.value::float8 AS value,
    i.unit,i.variation_basis AS "variationBasis",i.reference_base AS "referenceBase",
    i.observation_status AS "observationStatus",i.source_url AS "sourceUrl",i.notes
   FROM public.nodaltra_agro_ref_indicators i
   JOIN public.nodaltra_agro_ref_sources s ON s.source_code=i.source_code
   WHERE i.source_code IN ('SIAP_IVF','SIAP_SIACON','SIAP_MUNICIPAL','INEGI_ITAEE_QRO')
    AND i.geography_code IN ('MX','MX-QRO')
   ORDER BY i.period_end DESC,i.geography_code,i.indicator_code LIMIT 100
  `);return q.rows;
 })}));
 r.get("/intelligence/market-catalog",async c=>c.json({items:await scoped(c,"agro.read",async db=>{
  const q=await db.query(`
   SELECT q.source_code AS "sourceCode",s.source_name AS "sourceName",q.state_code AS "stateCode",q.market_code AS "marketCode",
    q.market_name AS "marketName",q.product_code AS "productCode",q.product_name AS "productName",q.product_category AS "productCategory",q.origin,
    q.quality_grade AS "qualityGrade",COUNT(*)::int AS "observationCount",MAX(q.observed_on)::text AS "latestObservation"
   FROM public.nodaltra_agro_ref_market_quotes q JOIN public.nodaltra_agro_ref_sources s ON s.source_code=q.source_code
   WHERE q.source_code='SNIIM_QRO' AND q.product_category='frutas_hortalizas' AND q.normalized_mode_per_kg IS NOT NULL AND q.currency_code='MXN'
   GROUP BY q.source_code,s.source_name,q.state_code,q.market_code,q.market_name,q.product_code,q.product_name,q.product_category,q.origin,q.quality_grade
   ORDER BY MAX(q.observed_on) DESC,q.state_code,q.product_name,q.origin,q.quality_grade LIMIT 500
  `);return q.rows;
 })}));
 r.post("/intelligence/market-forecast",async c=>{
  origin(c);const input=object(await read(c,8192));
  const stateCode=requiredText(input.stateCode,"entidad",6),marketCode=requiredText(input.marketCode,"mercado",80),
   productCode=requiredText(input.productCode,"producto",100),sourceCode=requiredText(input.sourceCode,"fuente",80),
   productOrigin=requiredText(input.origin,"origen",180),qualityGrade=requiredText(input.qualityGrade,"calidad",120);
  if(!isForecastableMarketSeries({sourceCode,productCategory:input.productCategory,currency:"MXN",unit:"MXN/kg"}))fail("UNSUPPORTED_MARKET_SERIES","Esta versión sólo pronostica cotizaciones SNIIM de frutas y hortalizas del Mercado de Abasto de Querétaro, normalizadas a MXN/kg.",422);
  if(!/^MX-[A-Z]{3}$/.test(stateCode))fail("INVALID_STATE_CODE","La entidad debe usar una clave MX válida.");
  const horizon=Number(input.horizon??3);if(!Number.isInteger(horizon)||horizon<1||horizon>12)fail("INVALID_HORIZON","El horizonte debe estar entre 1 y 12 meses.");
  const result=await scoped(c,"agro.read",async(db,a,u)=>{
   const query=await db.query(`
    SELECT to_char(date_trunc('month',q.observed_on),'YYYY-MM') AS month,
     AVG(q.normalized_mode_per_kg)::float8 AS value,COUNT(*)::int AS observations
    FROM public.nodaltra_agro_ref_market_quotes q
    WHERE q.source_code=$1 AND q.state_code=$2 AND q.market_code=$3 AND q.product_code=$4
     AND q.origin=$5 AND q.quality_grade=$6 AND q.product_category='frutas_hortalizas' AND q.currency_code='MXN' AND q.normalized_mode_per_kg IS NOT NULL
    GROUP BY date_trunc('month',q.observed_on) ORDER BY date_trunc('month',q.observed_on) ASC
   `,[sourceCode,stateCode,marketCode,productCode,productOrigin,qualityGrade]);
   if(!query.rowCount)fail("MARKET_SERIES_NOT_FOUND","No existen observaciones verificables para esta serie.",404);
   const series=query.rows.map(r=>({month:r.month,value:Number(r.value),observations:r.observations}));
   const evaluation=evaluateMonthlyForecast(series,horizon);
   const source=await db.query("SELECT source_name,official_url FROM public.nodaltra_agro_ref_sources WHERE source_code=$1",[sourceCode]);
   const requestHash=createHash("sha256").update(canonicalJson({sourceCode,stateCode,marketCode,productCode,productOrigin,qualityGrade,horizon,series})).digest("hex");
   const forecastId=randomUUID(),sourceDetails={sourceCode,sourceName:source.rows[0]?.source_name||sourceCode,sourceUrl:source.rows[0]?.official_url||null};
   await db.query(`
    INSERT INTO public.nodaltra_agro_forecast_runs
     (tenant_id,location_id,forecast_id,source_code,state_code,market_code,product_code,product_origin,quality_grade,horizon,
      series_start,series_end,observation_months,engine_version,model_code,forecast_status,request_sha256,series_snapshot,evaluation,created_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::date,$12::date,$13,$14,$15,$16,$17,$18::jsonb,$19::jsonb,$20)
   `,[a.tenantId,a.locationId,forecastId,sourceCode,stateCode,marketCode,productCode,productOrigin,qualityGrade,horizon,
    series[0].month+"-01",series[series.length-1].month+"-01",series.length,"monthly-baseline-1.1.0",evaluation.method||null,
    evaluation.status,requestHash,JSON.stringify(series),JSON.stringify(evaluation),u.userId]);
   return {forecastId,dimensions:{stateCode,marketCode,productCode,origin:productOrigin,qualityGrade,currency:"MXN",unit:"MXN/kg"},
    source:sourceDetails,series,evaluation,createdAt:new Date().toISOString()};
  });return c.json(result);
 });
 r.get("/intelligence/forecast-history",async c=>c.json({runs:await scoped(c,"agro.read",async(db,a)=>{
  const q=await db.query(`SELECT forecast_id AS "forecastId",source_code AS "sourceCode",market_code AS "marketCode",
   product_code AS "productCode",forecast_status AS status,model_code AS model,observation_months AS observations,created_at AS "createdAt"
   FROM public.nodaltra_agro_forecast_runs WHERE tenant_id=$1 AND location_id=$2 ORDER BY created_at DESC LIMIT 50`,[a.tenantId,a.locationId]);return q.rows;
 })}));
 r.get("/health",c=>c.json({ok:true,module:"nodaltra-agro-workbench",version:1}));
 r.get("/overview",async c=>{
  const overview=await scoped(c,"agro.read",async(db,a)=>{
   const q=await db.query("SELECT (SELECT count(*)::int FROM nodaltra_agro_production_units WHERE tenant_id=$1 AND location_id=$2 AND status='active') AS production_units,(SELECT count(*)::int FROM nodaltra_agro_production_cycles WHERE tenant_id=$1 AND location_id=$2 AND status IN ('planned','active')) AS active_cycles,(SELECT count(*)::int FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 AND status NOT IN ('sold','closed','expired')) AS open_lots,(SELECT count(*)::int FROM nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND status NOT IN ('resolved','cancelled')) AS open_cases,(SELECT count(*)::int FROM nodaltra_agro_case_tasks WHERE tenant_id=$1 AND location_id=$2 AND status NOT IN ('completed','waived') AND due_at<now()) AS overdue_tasks,(SELECT count(*)::int FROM nodaltra_agro_supply_offers WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND status='published') AS published_offers,(SELECT count(*)::int FROM nodaltra_agro_demand_requests WHERE buyer_tenant_id=$1 AND buyer_location_id=$2 AND status IN ('open','partially_fulfilled')) AS open_demands",[a.tenantId,a.locationId]);
   return q.rows[0]||{};
  });
  return c.json({overview});
 });

 r.get("/units",async c=>c.json({units:await scoped(c,"agro.read",async(db,a)=>{
  const q=await db.query("SELECT production_unit_id AS productionUnitId,code,name,unit_type AS unitType,state_code AS stateCode,state_name AS stateName,latitude,longitude,municipality_name AS municipalityName,productive_area AS productiveArea,area_unit AS areaUnit,verification_status AS verificationStatus,status FROM nodaltra_agro_production_units WHERE tenant_id=$1 AND location_id=$2 ORDER BY created_at DESC LIMIT 300",[a.tenantId,a.locationId]);return q.rows;
 })}));
 r.post("/units",async c=>{
  origin(c);const x=parseProductionUnit(await read(c,24576));
  const result=await scoped(c,"agro.manage",async(db,a,u)=>executeIdempotent(db,a,u,"agro.unit.create",x,async()=>{
    const q=await db.query(
      "INSERT INTO nodaltra_agro_production_units(tenant_id,location_id,production_unit_id,code,name,unit_type,state_code,state_name,municipality_code,municipality_name,locality,latitude,longitude,productive_area,area_unit,address_snapshot,metadata,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'{}'::jsonb,$16::jsonb,$17) RETURNING production_unit_id AS productionUnitId,code,name,unit_type AS unitType,state_code AS stateCode,state_name AS stateName,municipality_name AS municipalityName,productive_area AS productiveArea,area_unit AS areaUnit,verification_status AS verificationStatus",
      [a.tenantId,a.locationId,randomUUID(),x.code,x.name,x.unitType,x.stateCode,x.stateName,x.municipalityCode,x.municipalityName,x.locality,x.latitude,x.longitude,x.productiveArea,x.areaUnit,json(x.metadata),u.userId]
    );
    return q.rows[0];
  }));
  return c.json({ok:true,unit:result.value,replayed:result.replayed},result.replayed?200:201);
});

 r.get("/cycles",async c=>c.json({cycles:await scoped(c,"agro.read",async(db,a)=>{
  const q=await db.query("SELECT production_cycle_id AS productionCycleId,production_unit_id AS productionUnitId,cycle_type AS cycleType,product_category AS productCategory,product_name AS productName,product_code AS productCode,species_name AS speciesName,variety_or_breed AS varietyOrBreed,starts_on AS startsOn,expected_ends_on AS expectedEndsOn,planned_quantity AS plannedQuantity,actual_quantity AS actualQuantity,quantity_unit AS quantityUnit,status FROM nodaltra_agro_production_cycles WHERE tenant_id=$1 AND location_id=$2 ORDER BY starts_on DESC LIMIT 300",[a.tenantId,a.locationId]);return q.rows;
 })}));
 r.post("/cycles",async c=>{
  origin(c);const x=parseProductionCycle(await read(c,24576));
  const result=await scoped(c,"agro.manage",async(db,a,u)=>executeIdempotent(db,a,u,"agro.cycle.create",x,async()=>{
    const unit=await db.query(
      "SELECT production_unit_id FROM nodaltra_agro_production_units WHERE tenant_id=$1 AND location_id=$2 AND production_unit_id=$3 AND status='active' FOR SHARE",
      [a.tenantId,a.locationId,x.productionUnitId]
    );
    if(!unit.rowCount)fail("UNIT_NOT_FOUND","La unidad productiva no existe o no está activa.",404);
    const q=await db.query(
      "INSERT INTO nodaltra_agro_production_cycles(tenant_id,location_id,production_cycle_id,production_unit_id,cycle_type,product_category,product_code,product_name,species_name,variety_or_breed,production_system,starts_on,expected_ends_on,planned_quantity,quantity_unit,area_planted,metadata,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18) RETURNING production_cycle_id AS productionCycleId,production_unit_id AS productionUnitId,cycle_type AS cycleType,product_category AS productCategory,product_name AS productName,starts_on AS startsOn,expected_ends_on AS expectedEndsOn,status",
      [a.tenantId,a.locationId,randomUUID(),x.productionUnitId,x.cycleType,x.productCategory,x.productCode,x.productName,x.speciesName,x.varietyOrBreed,x.productionSystem,x.startsOn,x.expectedEndsOn,x.plannedQuantity,x.quantityUnit,x.areaPlanted,json(x.metadata),u.userId]
    );
    return q.rows[0];
  }));
  return c.json({ok:true,cycle:result.value,replayed:result.replayed},result.replayed?200:201);
});

 r.get("/lots",async c=>c.json({lots:await scoped(c,"agro.read",async(db,a)=>{
  const q=await db.query("SELECT production_lot_id AS productionLotId,production_unit_id AS productionUnitId,production_cycle_id AS productionCycleId,lot_code AS lotCode,product_category AS productCategory,product_name AS productName,quantity_produced AS quantityProduced,quantity_available AS quantityAvailable,quantity_reserved AS quantityReserved,quantity_sold AS quantitySold,quantity_lost AS quantityLost,quantity_unit AS quantityUnit,currency,harvest_on AS harvestOn,quality_status AS qualityStatus,status,state_code AS stateCode,municipality_name AS municipalityName FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 ORDER BY created_at DESC LIMIT 300",[a.tenantId,a.locationId]);return q.rows;
 })}));
 r.post("/lots",async c=>{
  origin(c);const x=parseProductionLot(await read(c,32768));
  const result=await scoped(c,"agro.manage",async(db,a,u)=>executeIdempotent(db,a,u,"agro.lot.create",x,async()=>{
    const unit=await db.query(
      "SELECT production_unit_id,state_code,municipality_code,municipality_name FROM nodaltra_agro_production_units WHERE tenant_id=$1 AND location_id=$2 AND production_unit_id=$3 AND status='active' FOR SHARE",
      [a.tenantId,a.locationId,x.productionUnitId]
    );
    if(!unit.rowCount)fail("UNIT_NOT_FOUND","La unidad productiva no existe o no está activa.",404);
    const parent=unit.rows[0];
    if(x.stateCode&&x.stateCode!==parent.state_code)fail("LOT_ORIGIN_MISMATCH","El estado del lote debe coincidir con la unidad productiva.");
    if(x.municipalityCode&&parent.municipality_code&&x.municipalityCode!==parent.municipality_code)fail("LOT_ORIGIN_MISMATCH","El municipio del lote debe coincidir con la unidad productiva.");
   if(x.municipalityName&&parent.municipality_name&&normalizeProductName(x.municipalityName)!==normalizeProductName(parent.municipality_name))fail("LOT_ORIGIN_MISMATCH","El nombre del municipio del lote no coincide con la unidad productiva.");
    if(x.productionCycleId){
      const cycle=await db.query("SELECT production_cycle_id FROM nodaltra_agro_production_cycles WHERE tenant_id=$1 AND location_id=$2 AND production_cycle_id=$3 AND production_unit_id=$4 AND status IN ('planned','active')",[a.tenantId,a.locationId,x.productionCycleId,x.productionUnitId]);
      if(!cycle.rowCount)fail("CYCLE_UNIT_MISMATCH","El ciclo no pertenece a la misma unidad productiva o no está activo.",409);
    }
    const q=await db.query(
      "INSERT INTO nodaltra_agro_lots(tenant_id,location_id,production_lot_id,production_unit_id,production_cycle_id,lot_code,product_category,product_code,product_name,species_name,variety_or_breed,quantity_produced,quantity_available,quantity_unit,indicative_price_minor,currency,produced_on,harvest_on,best_before,state_code,municipality_code,municipality_name,attributes,certifications,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22::jsonb,$23::jsonb,$24) RETURNING production_lot_id AS productionLotId,lot_code AS lotCode,product_name AS productName,quantity_produced AS quantityProduced,quantity_available AS quantityAvailable,quantity_unit AS quantityUnit,quality_status AS qualityStatus,status",
      [a.tenantId,a.locationId,randomUUID(),x.productionUnitId,x.productionCycleId,x.lotCode,x.productCategory,x.productCode,x.productName,x.speciesName,x.varietyOrBreed,x.quantityProduced,x.quantityUnit,x.indicativePriceMinor,x.currency,x.producedOn,x.harvestOn,x.bestBefore,parent.state_code,parent.municipality_code,parent.municipality_name,json(x.attributes),json(x.certifications),u.userId]
    );
    return q.rows[0];
  }));
  return c.json({ok:true,lot:result.value,replayed:result.replayed},result.replayed?200:201);
});

 r.get("/workflows",async c=>c.json({workflows:await scoped(c,"agro.read",async db=>{
  const q=await db.query("SELECT workflow_code AS workflowCode,version,title,description,authority,jurisdiction,state_code AS stateCode,official_url AS officialUrl,source_published_at AS sourcePublishedAt,effective_from AS effectiveFrom,effective_until AS effectiveUntil,verified_at AS verifiedAt,status,rules,tasks,limitations FROM nodaltra_agro_workflow_templates WHERE status IN ('reference_only','active','archived') ORDER BY authority,title,version DESC");return q.rows;
 })}));

 r.get("/cases",async c=>c.json({cases:await scoped(c,"agro.read",async(db,a)=>{
  const q=await db.query("SELECT c.case_id AS caseId,c.case_type AS caseType,c.title,c.description,c.priority,c.status,c.workflow_code AS workflowCode,c.workflow_version AS workflowVersion,c.due_at AS dueAt,c.version,c.created_at AS createdAt,count(t.task_id)::int AS taskCount,count(t.task_id) FILTER(WHERE t.status='completed')::int AS completedTasks,count(t.task_id) FILTER(WHERE t.status NOT IN('completed','waived') AND t.due_at<now())::int AS overdueTasks FROM nodaltra_agro_cases c LEFT JOIN nodaltra_agro_case_tasks t ON t.tenant_id=c.tenant_id AND t.location_id=c.location_id AND t.case_id=c.case_id WHERE c.tenant_id=$1 AND c.location_id=$2 GROUP BY c.tenant_id,c.location_id,c.case_id ORDER BY CASE c.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,c.due_at NULLS LAST,c.created_at DESC LIMIT 300",[a.tenantId,a.locationId]);return q.rows;
 })}));
 r.post("/cases",async c=>{
  origin(c);const x=parseCase(await read(c,32768));if(x.linkedEntityType&&!x.linkedEntityId)fail("LINK_ID_REQUIRED","Indica el identificador vinculado.");
  const created=await scoped(c,"agro.manage",async(db,a,u)=>{
   let wf=null;if(x.workflowCode){const q=await db.query("SELECT workflow_code AS workflowCode,version,status,tasks,limitations,official_url AS officialUrl FROM nodaltra_agro_workflow_templates WHERE workflow_code=$1 AND status IN ('reference_only','active') ORDER BY version DESC LIMIT 1",[x.workflowCode]);wf=q.rows[0]||null;if(!wf)fail("WORKFLOW_NOT_AVAILABLE","El procedimiento no está disponible o fue archivado.",404);}
   const id=randomUUID();const q=await db.query("INSERT INTO nodaltra_agro_cases(tenant_id,location_id,case_id,case_type,title,description,priority,due_at,workflow_code,workflow_version,linked_entity_type,linked_entity_id,idempotency_key,metadata,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15) ON CONFLICT(tenant_id,location_id,idempotency_key) DO NOTHING RETURNING case_id AS caseId,case_type AS caseType,title,status,priority,due_at AS dueAt",[a.tenantId,a.locationId,id,x.caseType,x.title,x.description,x.priority,x.dueAt,wf?.workflowCode||null,wf?.version||null,x.linkedEntityType,x.linkedEntityId,x.idempotencyKey,json({...x.metadata,workflowLimitations:wf?.limitations||null,officialUrl:wf?.officialUrl||null,requiresOfficialReview:!!wf&&wf.status!=="active"}),u.userId]);
   if(!q.rowCount&&x.idempotencyKey){const old=await db.query("SELECT case_id AS caseId,case_type AS caseType,title,status,priority,due_at AS dueAt FROM nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND idempotency_key=$3",[a.tenantId,a.locationId,x.idempotencyKey]);return {case:old.rows[0],replayed:true,generatedTasks:0};}
   let generatedTasks=0;for(const [i,t] of (Array.isArray(wf?.tasks)?wf.tasks:[]).entries()){if(!isRecord(t)||typeof t.title!=="string"||!t.title.trim())continue;await db.query("INSERT INTO nodaltra_agro_case_tasks(tenant_id,location_id,case_id,task_id,task_code,title,description,required,sort_order) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",[a.tenantId,a.locationId,id,randomUUID(),typeof t.code==="string"?t.code:null,t.title.slice(0,180),typeof t.description==="string"?t.description.slice(0,2000):"",t.required!==false,(i+1)*10]);generatedTasks++;}
   await db.query("INSERT INTO nodaltra_agro_case_events(tenant_id,location_id,case_id,event_id,actor_id,event_type,payload) VALUES($1,$2,$3,$4,$5,'case_created',$6::jsonb)",[a.tenantId,a.locationId,id,randomUUID(),u.userId,json({caseType:x.caseType,workflowCode:wf?.workflowCode||null,generatedTasks})]);
   return {case:q.rows[0],replayed:false,generatedTasks,workflowStatus:wf?.status||null,requiresOfficialReview:!!wf&&wf.status!=="active",workflowLimitations:wf?.limitations||null,officialUrl:wf?.officialUrl||null};
  });
  return c.json({ok:true,...created},created.replayed?200:201);
 });

 r.patch("/cases/:caseId",async c=>{
  origin(c);const id=uuid(c.req.param("caseId")),x=object(await read(c,8192));
  const status=enumValue(x.status,["in_progress","waiting_producer","waiting_authority","waiting_third_party","resolved","cancelled"],"status");
  if(!Number.isInteger(x.expectedVersion)||x.expectedVersion<1)fail("VERSION_REQUIRED","Se requiere la versión actual del expediente.");
  const updated=await scoped(c,"agro.manage",async(db,a,u)=>{
   const current=await db.query("SELECT status,version FROM nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 FOR UPDATE",[a.tenantId,a.locationId,id]);
   if(!current.rowCount)fail("CASE_NOT_FOUND","No se encontró el expediente.",404);
   if(current.rows[0].version!==x.expectedVersion)fail("VERSION_CONFLICT","El expediente cambió en otra sesión; actualiza e inténtalo de nuevo.",409);
   if(status==="resolved"){
    const pending=await db.query("SELECT count(*)::int AS count FROM nodaltra_agro_case_tasks WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND required=true AND status NOT IN('completed','waived')",[a.tenantId,a.locationId,id]);
    if(Number(pending.rows[0].count)>0)fail("REQUIRED_TASKS_PENDING","Completa o justifica las tareas requeridas antes de resolver el expediente.",409);
   }
   const q=await db.query("UPDATE nodaltra_agro_cases SET status=$4,version=version+1,updated_at=now(),resolved_at=CASE WHEN $4='resolved' THEN now() WHEN $4='cancelled' THEN resolved_at ELSE NULL END WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND version=$5 RETURNING case_id AS caseId,status,version,resolved_at AS resolvedAt",[a.tenantId,a.locationId,id,status,x.expectedVersion]);
   if(!q.rowCount)fail("VERSION_CONFLICT","El expediente cambió en otra sesión.",409);
   const eventType=status==="resolved"?"case_resolved":status==="cancelled"?"case_cancelled":"case_updated";
   await db.query("INSERT INTO nodaltra_agro_case_events(tenant_id,location_id,case_id,event_id,actor_id,event_type,payload) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)",[a.tenantId,a.locationId,id,randomUUID(),u.userId,eventType,json({status,version:q.rows[0].version})]);
   return q.rows[0];
  });return c.json({ok:true,case:updated});
 });

 r.post("/cases/:caseId/tasks",async c=>{
  origin(c);const id=uuid(c.req.param("caseId")),x=parseTask(await read(c,16384));
  const task=await scoped(c,"agro.manage",async(db,a,u)=>{
   const taskId=randomUUID();const q=await db.query("INSERT INTO nodaltra_agro_case_tasks(tenant_id,location_id,case_id,task_id,title,description,status,required,due_at,sort_order) SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10 WHERE EXISTS(SELECT 1 FROM nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3) RETURNING task_id AS taskId,title,status,required,due_at AS dueAt,version",[a.tenantId,a.locationId,id,taskId,x.title,x.description,x.status,x.required,x.dueAt,x.sortOrder]);if(!q.rowCount)fail("CASE_NOT_FOUND","No se encontró el expediente.",404);
   await db.query("INSERT INTO nodaltra_agro_case_events(tenant_id,location_id,case_id,event_id,actor_id,event_type,payload) VALUES($1,$2,$3,$4,$5,'task_created',$6::jsonb)",[a.tenantId,a.locationId,id,randomUUID(),u.userId,json({taskId,title:x.title})]);return q.rows[0];
  });
  return c.json({ok:true,task},201);
 });

 r.patch("/cases/:caseId/tasks/:taskId",async c=>{
  origin(c);const id=uuid(c.req.param("caseId")),taskId=uuid(c.req.param("taskId")),x=object(await read(c,8192)),status=enumValue(x.status,["pending","in_progress","blocked","completed","waived"],"status");
  if(!Number.isInteger(x.expectedVersion)||x.expectedVersion<1)fail("VERSION_REQUIRED","Se requiere la versión actual de la tarea.");
  const task=await scoped(c,"agro.manage",async(db,a,u)=>{
   const q=await db.query("UPDATE nodaltra_agro_case_tasks SET status=$6,version=version+1,updated_at=now(),completed_at=CASE WHEN $6='completed' THEN now() WHEN $6 IN('pending','in_progress','blocked') THEN NULL ELSE completed_at END WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND task_id=$4 AND version=$5 RETURNING task_id AS taskId,title,status,version,completed_at AS completedAt",[a.tenantId,a.locationId,id,taskId,x.expectedVersion,status]);if(!q.rowCount){const exists=await db.query("SELECT version FROM nodaltra_agro_case_tasks WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND task_id=$4",[a.tenantId,a.locationId,id,taskId]);if(!exists.rowCount)fail("TASK_NOT_FOUND","No se encontró la tarea.",404);fail("VERSION_CONFLICT","La tarea cambió en otra sesión; actualiza e inténtalo de nuevo.",409);}
   const type=status==="completed"?"task_completed":status==="blocked"?"task_blocked":status==="in_progress"?"task_started":"case_updated";
   await db.query("INSERT INTO nodaltra_agro_case_events(tenant_id,location_id,case_id,event_id,actor_id,event_type,payload) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)",[a.tenantId,a.locationId,id,randomUUID(),u.userId,type,json({taskId,status,version:q.rows[0].version})]);return q.rows[0];
  });
  return c.json({ok:true,task});
 });


 
 r.get("/cases/:caseId/sourcing-specification",async c=>{
  const caseId=uuid(c.req.param("caseId"));
  const result=await scoped(c,"agro.read",async(db,a)=>{
   const parent=await db.query("SELECT workflow_code FROM nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3",[a.tenantId,a.locationId,caseId]);
   if(!parent.rowCount)fail("CASE_NOT_FOUND","No se encontró el expediente.",404);
   if(parent.rows[0].workflow_code!=="nodaltra.managed_supply.sourcing")fail("NOT_MANAGED_SUPPLY_CASE","El expediente no corresponde a Managed Supply.",409);
   const q=await db.query("SELECT product_category AS \"productCategory\",product_name AS \"productName\",product_code AS \"productCode\",grade_or_standard AS \"gradeOrStandard\",variety,requested_quantity AS \"requestedQuantity\",quantity_unit AS \"quantityUnit\",currency,packaging,allow_partial AS \"allowPartial\",destination_state_code AS \"destinationStateCode\",destination_description AS \"destinationDescription\",delivery_from AS \"deliveryFrom\",delivery_until AS \"deliveryUntil\",target_unit_price_minor AS \"targetUnitPriceMinor\",quality_requirements AS \"qualityRequirements\",document_requirements AS \"documentRequirements\",notes,specification_status AS \"specificationStatus\",version,confirmed_by AS \"confirmedBy\",confirmed_at AS \"confirmedAt\",request_sha256 AS \"requestSha256\" FROM public.nodaltra_agro_sourcing_specifications WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3",[a.tenantId,a.locationId,caseId]);
   return q.rows[0]||null;
  });
  return c.json({specification:result});
 });
 r.put("/cases/:caseId/sourcing-specification",async c=>{
  origin(c);
  const caseId=uuid(c.req.param("caseId")),input=object(await read(c,24576));
  if(input.confirm!==true){
   const finding={ruleCode:"SPECIFICATION_CONFIRMATION_REQUIRED",severity:"block",title:"Falta confirmación del comprador",message:"La especificación no se guardó porque no hubo confirmación expresa."};
   const runId=await saveBlockedAttempt(c,"sourcing_specification",input,[finding]);
   return c.json({ok:false,status:"blocked",runId,findings:[finding]},409);
  }
  let x;
  try{x=parseSourcingSpecification(input);}
  catch(error){
   const finding={ruleCode:error.code||"INVALID_SPECIFICATION",severity:"block",title:"Especificación inválida",message:error.message||"Los datos no pasaron la validación."};
   const runId=await saveBlockedAttempt(c,"sourcing_specification",input,[finding]);
   return c.json({ok:false,status:"blocked",runId,findings:[finding]},422);
  }
  const expectedVersion=x.expectedVersion;
  const normalized={...x};delete normalized.expectedVersion;
  const requestHash=createHash("sha256").update(canonicalJson(normalized)).digest("hex");
  const result=await scoped(c,"agro.manage",async(db,a,u)=>{
   const parent=await db.query("SELECT workflow_code,status FROM nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 FOR UPDATE",[a.tenantId,a.locationId,caseId]);
   if(!parent.rowCount)fail("CASE_NOT_FOUND","No se encontró el expediente.",404);
   if(parent.rows[0].workflow_code!=="nodaltra.managed_supply.sourcing")fail("NOT_MANAGED_SUPPLY_CASE","La especificación solo puede pertenecer a un expediente Managed Supply.",409);
   if(["resolved","cancelled"].includes(parent.rows[0].status))fail("CASE_CLOSED","El expediente está cerrado y no puede cambiar su especificación.",409);
   const current=await db.query("SELECT version,idempotency_key AS \"idempotencyKey\",request_sha256 AS \"requestSha256\" FROM public.nodaltra_agro_sourcing_specifications WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 FOR UPDATE",[a.tenantId,a.locationId,caseId]);
   if(current.rowCount&&current.rows[0].idempotencyKey===x.idempotencyKey&&current.rows[0].requestSha256===requestHash){
    const prior=await db.query("SELECT product_category AS \"productCategory\",product_name AS \"productName\",requested_quantity AS \"requestedQuantity\",quantity_unit AS \"quantityUnit\",currency,version,specification_status AS \"specificationStatus\" FROM public.nodaltra_agro_sourcing_specifications WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3",[a.tenantId,a.locationId,caseId]);
    return {specification:prior.rows[0],replayed:true};
   }
   if(!current.rowCount&&expectedVersion!==0)fail("VERSION_CONFLICT","La especificación todavía no existe; actualiza el expediente.",409);
   if(current.rowCount&&expectedVersion!==Number(current.rows[0].version))fail("VERSION_CONFLICT","La especificación cambió en otra sesión. Actualiza el expediente.",409);
   const quoteCount=await db.query("SELECT count(*)::int AS count FROM public.nodaltra_agro_supplier_quotes WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3",[a.tenantId,a.locationId,caseId]);
   if(Number(quoteCount.rows[0].count)>0)fail("SPECIFICATION_FROZEN","La especificación queda bloqueada después de recibir una cotización. Abre un nuevo expediente si el comprador necesita cambiarla.",409);
   let saved;
   if(!current.rowCount){
    saved=await db.query("INSERT INTO public.nodaltra_agro_sourcing_specifications(tenant_id,location_id,case_id,product_category,product_name,product_code,grade_or_standard,variety,requested_quantity,quantity_unit,currency,packaging,allow_partial,destination_state_code,destination_description,delivery_from,delivery_until,target_unit_price_minor,quality_requirements,document_requirements,notes,version,idempotency_key,request_sha256,confirmed_by,confirmed_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,1,$22,$23,$24,now()) RETURNING product_category AS \"productCategory\",product_name AS \"productName\",product_code AS \"productCode\",grade_or_standard AS \"gradeOrStandard\",variety,requested_quantity AS \"requestedQuantity\",quantity_unit AS \"quantityUnit\",currency,packaging,allow_partial AS \"allowPartial\",destination_state_code AS \"destinationStateCode\",destination_description AS \"destinationDescription\",delivery_from AS \"deliveryFrom\",delivery_until AS \"deliveryUntil\",target_unit_price_minor AS \"targetUnitPriceMinor\",quality_requirements AS \"qualityRequirements\",document_requirements AS \"documentRequirements\",notes,version,specification_status AS \"specificationStatus\",confirmed_at AS \"confirmedAt\"",
     [a.tenantId,a.locationId,caseId,x.productCategory,x.productName,x.productCode,x.gradeOrStandard,x.variety,x.requestedQuantity,x.quantityUnit,x.currency,x.packaging,x.allowPartial,x.destinationStateCode,x.destinationDescription,x.deliveryFrom,x.deliveryUntil,x.targetUnitPriceMinor,x.qualityRequirements,x.documentRequirements,x.notes,x.idempotencyKey,requestHash,u.userId]);
   }else{
    saved=await db.query("UPDATE public.nodaltra_agro_sourcing_specifications SET product_category=$4,product_name=$5,product_code=$6,grade_or_standard=$7,variety=$8,requested_quantity=$9,quantity_unit=$10,currency=$11,packaging=$12,allow_partial=$13,destination_state_code=$14,destination_description=$15,delivery_from=$16,delivery_until=$17,target_unit_price_minor=$18,quality_requirements=$19,document_requirements=$20,notes=$21,version=version+1,idempotency_key=$22,request_sha256=$23,confirmed_by=$24,confirmed_at=now(),updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND version=$25 RETURNING product_category AS \"productCategory\",product_name AS \"productName\",product_code AS \"productCode\",grade_or_standard AS \"gradeOrStandard\",variety,requested_quantity AS \"requestedQuantity\",quantity_unit AS \"quantityUnit\",currency,packaging,allow_partial AS \"allowPartial\",destination_state_code AS \"destinationStateCode\",destination_description AS \"destinationDescription\",delivery_from AS \"deliveryFrom\",delivery_until AS \"deliveryUntil\",target_unit_price_minor AS \"targetUnitPriceMinor\",quality_requirements AS \"qualityRequirements\",document_requirements AS \"documentRequirements\",notes,version,specification_status AS \"specificationStatus\",confirmed_at AS \"confirmedAt\"",
     [a.tenantId,a.locationId,caseId,x.productCategory,x.productName,x.productCode,x.gradeOrStandard,x.variety,x.requestedQuantity,x.quantityUnit,x.currency,x.packaging,x.allowPartial,x.destinationStateCode,x.destinationDescription,x.deliveryFrom,x.deliveryUntil,x.targetUnitPriceMinor,x.qualityRequirements,x.documentRequirements,x.notes,x.idempotencyKey,requestHash,u.userId,expectedVersion]);
   }
   if(!saved.rowCount)fail("VERSION_CONFLICT","No se pudo actualizar la especificación porque cambió en otra sesión.",409);
   await db.query("INSERT INTO public.nodaltra_agro_sourcing_specification_events(tenant_id,location_id,case_id,event_id,event_type,specification_version,request_sha256,details,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)",
    [a.tenantId,a.locationId,caseId,randomUUID(),current.rowCount?"specification_updated":"specification_confirmed",saved.rows[0].version,requestHash,json({productCategory:x.productCategory,productName:x.productName,requestedQuantity:x.requestedQuantity,quantityUnit:x.quantityUnit,currency:x.currency}),u.userId]);
   await saveIntelligenceRun(db,a,u,{type:"sourcing_specification",inputHash:requestHash,status:"registered",record:{...normalized,version:saved.rows[0].version,confirmedBy:u.userId},findings:[]});
   return {specification:saved.rows[0],replayed:false};
  });
  return c.json({ok:true,...result,message:result.replayed?"La especificación ya estaba confirmada.":"Especificación confirmada por el comprador; la recepción de cotizaciones quedó habilitada."},result.replayed?200:201);
 });

r.get("/cases/:caseId/supplier-quotes",async c=>{
  const caseId=uuid(c.req.param("caseId"));
  const result=await scoped(c,"agro.read",async(db,a)=>{
   const parent=await db.query("SELECT workflow_code,status FROM nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3",[a.tenantId,a.locationId,caseId]);
   if(!parent.rowCount)fail("CASE_NOT_FOUND","No se encontró el expediente.",404);
   if(parent.rows[0].workflow_code!=="nodaltra.managed_supply.sourcing")fail("NOT_MANAGED_SUPPLY_CASE","Las cotizaciones externas solo pueden asociarse a un expediente Managed Supply.",409);
   const q=await db.query(
    "SELECT quote_id AS quoteId,supplier_name AS supplierName,outreach_id AS \"outreachId\",source_type AS sourceType,supplier_contact AS supplierContact,supplier_verification_status AS supplierVerificationStatus,verification_notes AS verificationNotes,verification_evidence AS verificationEvidence,availability_status AS availabilityStatus,availability_quantity AS availabilityQuantity,availability_checked_at AS availabilityCheckedAt,availability_checked_by AS availabilityCheckedBy,availability_notes AS availabilityNotes,availability_evidence AS availabilityEvidence,(availability_status='confirmed' AND availability_checked_at>=now()-interval '24 hours' AND availability_quantity>=quantity AND quote_valid_until>=current_date) AS \"availabilityFresh\",product_category AS productCategory,product_name AS productName,product_code AS productCode,grade_or_standard AS gradeOrStandard,variety,quantity,quantity_unit AS quantityUnit,unit_price_minor AS unitPriceMinor,currency,packaging,minimum_quantity AS minimumQuantity,freight_minor AS freightMinor,other_costs_minor AS otherCostsMinor,lead_time_days AS leadTimeDays,delivery_from AS deliveryFrom,delivery_until AS deliveryUntil,delivery_destination_confirmed AS deliveryDestinationConfirmed,quote_valid_until AS quoteValidUntil,comparison_status AS comparisonStatus,buyer_approval_reference AS buyerApprovalReference,sourcing_spec_version AS sourcingSpecVersion,specification_match_status AS specificationMatchStatus,specification_findings AS specificationFindings,notes,evidence,version,created_at AS createdAt,round(quantity*unit_price_minor+COALESCE(freight_minor,0)+COALESCE(other_costs_minor,0)) AS estimatedTotalMinor FROM public.nodaltra_agro_supplier_quotes WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 ORDER BY created_at DESC LIMIT 200",
    [a.tenantId,a.locationId,caseId]
   );
   return q.rows;
  });
  return c.json({quotes:result});
 });
 r.post("/cases/:caseId/supplier-quotes",async c=>{
  origin(c);
  const caseId=uuid(c.req.param("caseId")),input=object(await read(c,32768));
  const report=evaluateAgroRecord("supplier_quote",input);
  if(report.status==="blocked"||!report.normalizedRecord){
   const runId=await saveBlockedAttempt(c,"supplier_quote",input,report.findings);
   return c.json({ok:false,status:"blocked",runId,findings:report.findings,message:"La cotización tiene datos inválidos y no se guardó."},422);
  }
  const x=report.normalizedRecord;
  const result=await scoped(c,"agro.manage",async(db,a,u)=>{
   const parent=await db.query("SELECT workflow_code,status FROM nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 FOR UPDATE",[a.tenantId,a.locationId,caseId]);
   if(!parent.rowCount)fail("CASE_NOT_FOUND","No se encontró el expediente.",404);
   if(parent.rows[0].workflow_code!=="nodaltra.managed_supply.sourcing")fail("NOT_MANAGED_SUPPLY_CASE","Las cotizaciones externas solo pueden asociarse a un expediente Managed Supply.",409);
   if(["resolved","cancelled"].includes(parent.rows[0].status))fail("CASE_CLOSED","El expediente está cerrado y no admite nuevas cotizaciones.",409);
   const specQuery=await db.query("SELECT product_category AS \"productCategory\",product_name AS \"productName\",product_code AS \"productCode\",grade_or_standard AS \"gradeOrStandard\",variety,requested_quantity AS \"requestedQuantity\",quantity_unit AS \"quantityUnit\",currency,packaging,allow_partial AS \"allowPartial\",delivery_from AS \"deliveryFrom\",delivery_until AS \"deliveryUntil\",target_unit_price_minor AS \"targetUnitPriceMinor\",quality_requirements AS \"qualityRequirements\",document_requirements AS \"documentRequirements\",version FROM public.nodaltra_agro_sourcing_specifications WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 FOR SHARE",[a.tenantId,a.locationId,caseId]);
   if(!specQuery.rowCount)fail("SOURCING_SPECIFICATION_REQUIRED","Confirma primero la especificación de compra del comprador antes de registrar cotizaciones.",409);
   const specification=specQuery.rows[0];
   const requestHash=createHash("sha256").update(canonicalJson(x)).digest("hex");
   const prior=await db.query("SELECT quote_id AS \"quoteId\",request_sha256,outreach_id AS \"outreachId\",supplier_name AS \"supplierName\",product_name AS \"productName\",quantity,quantity_unit AS \"quantityUnit\",unit_price_minor AS \"unitPriceMinor\",currency,supplier_verification_status AS \"supplierVerificationStatus\",comparison_status AS \"comparisonStatus\",sourcing_spec_version AS \"sourcingSpecVersion\",specification_match_status AS \"specificationMatchStatus\",specification_findings AS \"specificationFindings\",version FROM public.nodaltra_agro_supplier_quotes WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND idempotency_key=$4 FOR UPDATE",[a.tenantId,a.locationId,caseId,x.idempotencyKey]);
   if(prior.rowCount){
    if(prior.rows[0].request_sha256!==requestHash)fail("IDEMPOTENCY_KEY_REUSED","La clave ya se utilizó con datos distintos. Genera una nueva clave.",409);
    return {quote:prior.rows[0],replayed:true,findings:report.findings,specificationMatchStatus:prior.rows[0].specificationMatchStatus};
   }
   const compatibility=compareSupplierQuoteToSpecification(specification,x);
   if(compatibility.status==="blocked"){
    const findings=[...report.findings,...compatibility.findings];
    const runId=await saveIntelligenceRun(db,a,u,{type:"supplier_quote",inputHash:requestHash,status:"blocked",record:{...x,sourcingSpecVersion:specification.version},findings});
    return {blocked:true,runId,findings,message:"La cotización no corresponde a la especificación confirmada; no se registró."};
   }
   const specificationMatchStatus=compatibility.status;
   if(x.outreachId){
    const outreach=await db.query("SELECT supplier_name AS \"supplierName\",outreach_status AS status,sourcing_spec_version AS \"sourcingSpecVersion\" FROM public.nodaltra_agro_supplier_outreach WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND outreach_id=$4 FOR UPDATE",[a.tenantId,a.locationId,caseId,x.outreachId]);
    if(!outreach.rowCount)fail("RFQ_NOT_FOUND","El RFQ no pertenece a este expediente o no existe.",404);
    if(outreach.rows[0].status!=="sent")fail("RFQ_NOT_AWAITING_RESPONSE","Solo puedes vincular una cotización a un RFQ cuyo envío esté confirmado y aún espere respuesta.",409);
    if(Number(outreach.rows[0].sourcingSpecVersion)!==Number(specification.version))fail("RFQ_SPECIFICATION_VERSION_MISMATCH","El RFQ pertenece a otra versión de la especificación de compra.",409);
    if(normalizeProductName(outreach.rows[0].supplierName)!==normalizeProductName(x.supplierName))fail("RFQ_SUPPLIER_MISMATCH","El nombre del proveedor no coincide con el contacto RFQ seleccionado.",409);
    const alreadyLinked=await db.query("SELECT quote_id FROM public.nodaltra_agro_supplier_quotes WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND outreach_id=$4",[a.tenantId,a.locationId,caseId,x.outreachId]);
    if(alreadyLinked.rowCount)fail("RFQ_ALREADY_LINKED","Este RFQ ya tiene una cotización vinculada. Crea un nuevo RFQ para otro intento.",409);
   }
   const quoteId=randomUUID();
   const inserted=await db.query(
    "INSERT INTO public.nodaltra_agro_supplier_quotes(tenant_id,location_id,case_id,quote_id,supplier_name,source_type,supplier_contact,product_category,product_name,product_code,grade_or_standard,variety,quantity,quantity_unit,unit_price_minor,currency,packaging,minimum_quantity,freight_minor,other_costs_minor,lead_time_days,delivery_from,delivery_until,delivery_destination_confirmed,quote_valid_until,notes,evidence,idempotency_key,request_sha256,sourcing_spec_version,specification_match_status,specification_findings,outreach_id,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27::jsonb,$28,$29,$30,$31,$32::jsonb,$33,$34) ON CONFLICT(tenant_id,location_id,case_id,idempotency_key) DO NOTHING RETURNING quote_id AS \"quoteId\",supplier_name AS \"supplierName\",product_category AS \"productCategory\",product_name AS \"productName\",quantity,quantity_unit AS \"quantityUnit\",unit_price_minor AS \"unitPriceMinor\",currency,supplier_verification_status AS \"supplierVerificationStatus\",comparison_status AS \"comparisonStatus\",sourcing_spec_version AS \"sourcingSpecVersion\",specification_match_status AS \"specificationMatchStatus\",specification_findings AS \"specificationFindings\",outreach_id AS \"outreachId\",version",
    [a.tenantId,a.locationId,caseId,quoteId,x.supplierName,x.sourceType,x.supplierContact,x.productCategory,x.productName,x.productCode,x.gradeOrStandard,x.variety,x.quantity,x.quantityUnit,x.unitPriceMinor,x.currency,x.packaging,x.minimumQuantity,x.freightMinor,x.otherCostsMinor,x.leadTimeDays,x.deliveryFrom,x.deliveryUntil,x.deliveryDestinationConfirmed,x.quoteValidUntil,x.notes,json(x.evidence),x.idempotencyKey,requestHash,specification.version,specificationMatchStatus,json(compatibility.findings),x.outreachId,u.userId]
   );
   if(!inserted.rowCount){
    const prior=await db.query("SELECT quote_id AS \"quoteId\",request_sha256,supplier_name AS \"supplierName\",product_name AS \"productName\",quantity,quantity_unit AS \"quantityUnit\",unit_price_minor AS \"unitPriceMinor\",currency,supplier_verification_status AS \"supplierVerificationStatus\",comparison_status AS \"comparisonStatus\",version FROM public.nodaltra_agro_supplier_quotes WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND idempotency_key=$4 FOR UPDATE",[a.tenantId,a.locationId,caseId,x.idempotencyKey]);
    if(!prior.rowCount)fail("QUOTE_IDEMPOTENCY_STATE_UNAVAILABLE","No se pudo recuperar la cotización previa.",503);
    if(prior.rows[0].request_sha256!==requestHash)fail("IDEMPOTENCY_KEY_REUSED","La clave ya se utilizó con datos distintos. Genera una nueva clave.",409);
    return {quote:prior.rows[0],replayed:true,findings:[...report.findings,...compatibility.findings],specificationMatchStatus};
   }
   await db.query(
    "INSERT INTO public.nodaltra_agro_supplier_quote_events(tenant_id,location_id,case_id,quote_id,event_id,event_type,after_status,details,actor_id) VALUES($1,$2,$3,$4,$5,'quote_received','received',$6::jsonb,$7)",
    [a.tenantId,a.locationId,caseId,quoteId,randomUUID(),json({supplierName:x.supplierName,sourceType:x.sourceType,productName:x.productName,quantity:x.quantity,quantityUnit:x.quantityUnit,currency:x.currency,unitPriceMinor:x.unitPriceMinor,outreachId:x.outreachId}),u.userId]
   );
   const allFindings=[...report.findings,...compatibility.findings];
   const runStatus=allFindings.some(f=>f.severity==="block")?"blocked":allFindings.some(f=>f.severity==="review")?"requires_review":"ready_for_confirmation";
   const runId=await saveIntelligenceRun(db,a,u,{type:"supplier_quote",inputHash:requestHash,status:runStatus,record:{...x,supplierVerificationStatus:"declared",sourcingSpecVersion:specification.version,specificationMatchStatus},findings:allFindings});
   return {quote:inserted.rows[0],replayed:false,runId,findings:allFindings,specificationMatchStatus};
  });
  if(result.blocked)return c.json({ok:false,...result},409);
  return c.json({ok:true,...result,message:result.replayed?"La cotización ya estaba registrada; se devolvió la original.":x.outreachId?"Cotización vinculada al RFQ; la respuesta quedó registrada en el mismo expediente.":"Cotización registrada y comparada contra la especificación confirmada."},result.replayed?200:201);
 });
 r.post("/cases/:caseId/supplier-outreach",async c=>{
  origin(c);const caseId=uuid(c.req.param("caseId")),x=parseSupplierOutreach(await read(c,8192));
  const result=await scoped(c,"agro.manage",async(db,a,u)=>{
   const parent=await db.query("SELECT workflow_code,status FROM public.nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 FOR UPDATE",[a.tenantId,a.locationId,caseId]);
   if(!parent.rowCount)fail("CASE_NOT_FOUND","No se encontró el expediente.",404);
   if(parent.rows[0].workflow_code!=="nodaltra.managed_supply.sourcing")fail("NOT_MANAGED_SUPPLY_CASE","Los contactos RFQ sólo se pueden asociar a Managed Supply.",409);
   if(["resolved","cancelled"].includes(parent.rows[0].status))fail("CASE_CLOSED","El expediente está cerrado y no admite nuevos contactos RFQ.",409);
   const spec=await db.query("SELECT product_category AS \"productCategory\",product_name AS \"productName\",product_code AS \"productCode\",grade_or_standard AS \"gradeOrStandard\",variety,requested_quantity AS \"requestedQuantity\",quantity_unit AS \"quantityUnit\",currency,packaging,allow_partial AS \"allowPartial\",destination_state_code AS \"destinationStateCode\",destination_description AS \"destinationDescription\",delivery_from AS \"deliveryFrom\",delivery_until AS \"deliveryUntil\",quality_requirements AS \"qualityRequirements\",document_requirements AS \"documentRequirements\",version FROM public.nodaltra_agro_sourcing_specifications WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 FOR SHARE",[a.tenantId,a.locationId,caseId]);
   if(!spec.rowCount)fail("SOURCING_SPECIFICATION_REQUIRED","Confirma primero la especificación de compra.",409);
   const snapshot=spec.rows[0],snapshotJson=JSON.stringify(snapshot);
   const specificationSha256=createHash("sha256").update(canonicalJson(snapshot)).digest("hex");
   const requestHash=createHash("sha256").update(canonicalJson({...x,sourcingSpecVersion:snapshot.version,specificationSha256})).digest("hex");
   const outreachId=randomUUID();
   const inserted=await db.query("INSERT INTO public.nodaltra_agro_supplier_outreach(tenant_id,location_id,case_id,outreach_id,supplier_name,supplier_contact,contact_channel,outreach_status,sourcing_spec_version,specification_sha256,specification_snapshot,response_due_at,notes,idempotency_key,request_sha256,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,'draft',$8,$9,$10::jsonb,$11,$12,$13,$14,$15) ON CONFLICT(tenant_id,location_id,case_id,idempotency_key) DO NOTHING RETURNING outreach_id AS \"outreachId\",supplier_name AS \"supplierName\",supplier_contact AS \"supplierContact\",contact_channel AS \"contactChannel\",outreach_status AS status,sourcing_spec_version AS \"sourcingSpecVersion\",specification_sha256 AS \"specificationSha256\",response_due_at AS \"responseDueAt\",version",
    [a.tenantId,a.locationId,caseId,outreachId,x.supplierName,x.supplierContact,x.contactChannel,snapshot.version,specificationSha256,snapshotJson,x.responseDueAt,x.notes,x.idempotencyKey,requestHash,u.userId]);
   if(!inserted.rowCount){
    const prior=await db.query("SELECT outreach_id AS \"outreachId\",request_sha256,supplier_name AS \"supplierName\",supplier_contact AS \"supplierContact\",contact_channel AS \"contactChannel\",outreach_status AS status,sourcing_spec_version AS \"sourcingSpecVersion\",specification_sha256 AS \"specificationSha256\",response_due_at AS \"responseDueAt\",version FROM public.nodaltra_agro_supplier_outreach WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND idempotency_key=$4 FOR UPDATE",[a.tenantId,a.locationId,caseId,x.idempotencyKey]);
    if(!prior.rowCount)fail("SUPPLIER_OUTREACH_IDEMPOTENCY_UNAVAILABLE","No se pudo recuperar el RFQ previo.",503);
    if(prior.rows[0].request_sha256!==requestHash)fail("IDEMPOTENCY_KEY_REUSED","La clave RFQ ya se utilizó con datos distintos.",409);
    const {request_sha256,...outreach}=prior.rows[0];return {outreach,replayed:true};
   }
   await db.query("INSERT INTO public.nodaltra_agro_supplier_outreach_events(tenant_id,location_id,case_id,outreach_id,event_id,event_type,after_status,specification_version,request_sha256,details,actor_id) VALUES($1,$2,$3,$4,$5,'outreach_created','draft',$6,$7,$8::jsonb,$9)",
    [a.tenantId,a.locationId,caseId,outreachId,randomUUID(),snapshot.version,requestHash,JSON.stringify({supplierName:x.supplierName,contactChannel:x.contactChannel,responseDueAt:x.responseDueAt,notes:x.notes}),u.userId]);
   return {outreach:inserted.rows[0],replayed:false};
  });
  return c.json({ok:true,...result,message:result.replayed?"El RFQ ya estaba registrado.":"RFQ preparado y ligado a la versión exacta de la especificación. Aún no se ha enviado."},result.replayed?200:201);
 });
r.post("/cases/:caseId/supplier-outreach/:outreachId/transition",async c=>{
  origin(c);const caseId=uuid(c.req.param("caseId")),outreachId=uuid(c.req.param("outreachId"));
  const x=parseSupplierOutreachTransition(await read(c,8192));
  const result=await scoped(c,"agro.manage",async(db,a,u)=>{
   const parent=await db.query("SELECT workflow_code,status FROM public.nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 FOR UPDATE",[a.tenantId,a.locationId,caseId]);
   if(!parent.rowCount)fail("CASE_NOT_FOUND","No se encontró el expediente.",404);
   if(parent.rows[0].workflow_code!=="nodaltra.managed_supply.sourcing")fail("NOT_MANAGED_SUPPLY_CASE","El contacto RFQ no corresponde a Managed Supply.",409);
   if(["resolved","cancelled"].includes(parent.rows[0].status))fail("CASE_CLOSED","El expediente está cerrado.",409);
   const current=await db.query("SELECT outreach_status AS status,version,response_due_at AS \"responseDueAt\" FROM public.nodaltra_agro_supplier_outreach WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND outreach_id=$4 FOR UPDATE",[a.tenantId,a.locationId,caseId,outreachId]);
   if(!current.rowCount)fail("SUPPLIER_OUTREACH_NOT_FOUND","No se encontró el RFQ.",404);
   if(Number(current.rows[0].version)!==x.expectedVersion)fail("VERSION_CONFLICT","El RFQ cambió en otra sesión.",409);
   const prior=current.rows[0].status,allowed={draft:["sent","cancelled"],sent:["responded","declined","no_response","cancelled"]};
   if(!(allowed[prior]||[]).includes(x.outreachStatus))fail("INVALID_OUTREACH_TRANSITION","No se permite pasar de "+prior+" a "+x.outreachStatus+". Crea otro RFQ para un nuevo intento.",409);
   if(x.outreachStatus==="no_response"&&new Date(current.rows[0].responseDueAt).getTime()>Date.now())fail("RESPONSE_DEADLINE_NOT_REACHED","No se puede marcar sin respuesta antes de la fecha límite.",409);
   const updated=await db.query("UPDATE public.nodaltra_agro_supplier_outreach SET outreach_status=$5,sent_at=CASE WHEN $5='sent' THEN now() ELSE sent_at END,responded_at=CASE WHEN $5 IN ('responded','declined','no_response') THEN now() ELSE responded_at END,message_reference=CASE WHEN $5='sent' THEN $6 ELSE message_reference END,updated_by=$7,updated_at=now(),version=version+1 WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND outreach_id=$4 AND version=$8 RETURNING outreach_id AS \"outreachId\",supplier_name AS \"supplierName\",contact_channel AS \"contactChannel\",outreach_status AS status,response_due_at AS \"responseDueAt\",sent_at AS \"sentAt\",responded_at AS \"respondedAt\",message_reference AS \"messageReference\",version",
    [a.tenantId,a.locationId,caseId,outreachId,x.outreachStatus,x.messageReference,u.userId,x.expectedVersion]);
   if(!updated.rowCount)fail("VERSION_CONFLICT","El RFQ cambió en otra sesión.",409);
   const eventType={sent:"outreach_sent",responded:"outreach_responded",declined:"outreach_declined",no_response:"outreach_no_response",cancelled:"outreach_cancelled"}[x.outreachStatus];
   await db.query("INSERT INTO public.nodaltra_agro_supplier_outreach_events(tenant_id,location_id,case_id,outreach_id,event_id,event_type,before_status,after_status,specification_version,request_sha256,details,actor_id) SELECT tenant_id,location_id,case_id,outreach_id,$5,$6,$7,$8,sourcing_spec_version,request_sha256,$9::jsonb,$10 FROM public.nodaltra_agro_supplier_outreach WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND outreach_id=$4",
    [a.tenantId,a.locationId,caseId,outreachId,randomUUID(),eventType,prior,x.outreachStatus,JSON.stringify({notes:x.transitionNotes,messageReference:x.messageReference}),u.userId]);
   return updated.rows[0];
  });
  const labels={sent:"Envío confirmado por el operador.",responded:"Respuesta recibida.",declined:"Proveedor declinó.",no_response:"Fecha límite vencida; sin respuesta.",cancelled:"Contacto RFQ cancelado."};
  return c.json({ok:true,outreach:result,message:labels[x.outreachStatus]});
 });
r.post("/cases/:caseId/supplier-quotes/:quoteId/verification",async c=>{
  origin(c);
  const caseId=uuid(c.req.param("caseId")),quoteId=uuid(c.req.param("quoteId")),input=object(await read(c,16384)),x=parseSupplierVerification(input);
  const result=await scoped(c,"agro.manage",async(db,a,u)=>{
   const parent=await db.query("SELECT workflow_code,status FROM nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 FOR UPDATE",[a.tenantId,a.locationId,caseId]);
   if(!parent.rowCount)fail("CASE_NOT_FOUND","No se encontró el expediente.",404);
   if(parent.rows[0].workflow_code!=="nodaltra.managed_supply.sourcing")fail("NOT_MANAGED_SUPPLY_CASE","El caso no corresponde a Managed Supply.",409);
   if(["resolved","cancelled"].includes(parent.rows[0].status))fail("CASE_CLOSED","El expediente está cerrado.",409);
   const current=await db.query("SELECT supplier_verification_status AS status,comparison_status AS \"comparisonStatus\",version FROM public.nodaltra_agro_supplier_quotes WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND quote_id=$4 FOR UPDATE",[a.tenantId,a.locationId,caseId,quoteId]);
   if(!current.rowCount)fail("SUPPLIER_QUOTE_NOT_FOUND","No se encontró la cotización.",404);
   if(Number(current.rows[0].version)!==x.expectedVersion)fail("VERSION_CONFLICT","La cotización cambió en otra sesión. Actualiza e inténtalo de nuevo.",409);
   if(current.rows[0].comparisonStatus==="selected"&&x.verificationStatus!=="verified")fail("SELECTED_SUPPLIER_MUST_REMAIN_VERIFIED","No se puede retirar la verificación a una cotización ya seleccionada. Registra una incidencia y revoca primero la selección.",409);
   const q=await db.query(
    "UPDATE public.nodaltra_agro_supplier_quotes SET supplier_verification_status=$5,verification_notes=$6,verification_evidence=$7::jsonb,verified_by=CASE WHEN $5='verified' THEN $8::uuid ELSE NULL END,verified_at=CASE WHEN $5='verified' THEN now() ELSE NULL END,updated_by=$8,updated_at=now(),version=version+1 WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND quote_id=$4 AND version=$9 RETURNING quote_id AS \"quoteId\",supplier_verification_status AS \"supplierVerificationStatus\",comparison_status AS \"comparisonStatus\",version",
    [a.tenantId,a.locationId,caseId,quoteId,x.verificationStatus,x.verificationNotes,json(x.evidence),u.userId,x.expectedVersion]
   );
   if(!q.rowCount)fail("VERSION_CONFLICT","La cotización cambió en otra sesión. Actualiza e inténtalo de nuevo.",409);
   await db.query(
    "INSERT INTO public.nodaltra_agro_supplier_quote_events(tenant_id,location_id,case_id,quote_id,event_id,event_type,before_status,after_status,details,actor_id) VALUES($1,$2,$3,$4,$5,'supplier_verification_changed',$6,$7,$8::jsonb,$9)",
    [a.tenantId,a.locationId,caseId,quoteId,randomUUID(),current.rows[0].status,x.verificationStatus,json({notes:x.verificationNotes,evidenceCount:x.evidence.length}),u.userId]
   );
   return q.rows[0];
  });
  return c.json({ok:true,quote:result,message:"Estado de verificación actualizado por un usuario autorizado."});
 });
 r.post("/cases/:caseId/supplier-quotes/:quoteId/availability",async c=>{
   origin(c);
   const caseId=uuid(c.req.param("caseId")),quoteId=uuid(c.req.param("quoteId"));
   const input=object(await read(c,16384));
   let x;
   try{x=parseSupplierAvailabilityCheck(input);}
   catch(error){fail(error.code||"INVALID_AVAILABILITY",error.message||"La confirmación de disponibilidad no es válida.",error.status||422);}
   const result=await scoped(c,"agro.manage",async(db,a,u)=>{
    const parent=await db.query("SELECT workflow_code,status FROM nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 FOR UPDATE",[a.tenantId,a.locationId,caseId]);
    if(!parent.rowCount)fail("CASE_NOT_FOUND","No se encontró el expediente.",404);
    if(parent.rows[0].workflow_code!=="nodaltra.managed_supply.sourcing")fail("NOT_MANAGED_SUPPLY_CASE","El caso no corresponde a Managed Supply.",409);
    if(["resolved","cancelled"].includes(parent.rows[0].status))fail("CASE_CLOSED","El expediente está cerrado.",409);
    const current=await db.query(`
     SELECT comparison_status AS "comparisonStatus",availability_status AS "availabilityStatus",
      quantity,quote_valid_until AS "quoteValidUntil",version,(quote_valid_until>=current_date) AS "quoteValid"
     FROM public.nodaltra_agro_supplier_quotes
     WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND quote_id=$4 FOR UPDATE
    `,[a.tenantId,a.locationId,caseId,quoteId]);
    if(!current.rowCount)fail("SUPPLIER_QUOTE_NOT_FOUND","No se encontró la cotización.",404);
    if(Number(current.rows[0].version)!==x.expectedVersion)fail("VERSION_CONFLICT","La cotización cambió en otra sesión. Actualiza e inténtalo de nuevo.",409);
    if(current.rows[0].comparisonStatus==="selected"&&x.availabilityStatus!=="confirmed")
     fail("SELECTED_QUOTE_MUST_BE_UNSELECTED","Primero retira la selección del comprador; después registra que el proveedor ya no tiene disponibilidad.",409);
    if(x.availabilityStatus==="confirmed"){
     if(!current.rows[0].quoteValid)fail("QUOTE_EXPIRED","La vigencia de la cotización terminó o no fue informada. Solicita una cotización vigente antes de confirmar disponibilidad.",409);
     if(x.availabilityQuantity<Number(current.rows[0].quantity))
      fail("CONFIRMED_AVAILABILITY_BELOW_QUOTE","El volumen confirmado debe cubrir el volumen cotizado. Solicita una nueva cotización si el proveedor sólo puede surtir una parte.",409);
    }
    const updated=await db.query(`
     UPDATE public.nodaltra_agro_supplier_quotes
     SET availability_status=$5,availability_quantity=$6,availability_checked_at=now(),
      availability_checked_by=$7,availability_notes=$8,availability_evidence=$9::jsonb,
      updated_by=$7,updated_at=now(),version=version+1
     WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND quote_id=$4 AND version=$10
     RETURNING quote_id AS "quoteId",availability_status AS "availabilityStatus",
      availability_quantity AS "availabilityQuantity",availability_checked_at AS "availabilityCheckedAt",
      availability_notes AS "availabilityNotes",version
    `,[a.tenantId,a.locationId,caseId,quoteId,x.availabilityStatus,x.availabilityQuantity,u.userId,x.availabilityNotes,json(x.evidence),x.expectedVersion]);
    if(!updated.rowCount)fail("VERSION_CONFLICT","La cotización cambió en otra sesión. Actualiza e inténtalo de nuevo.",409);
    await db.query(`
     INSERT INTO public.nodaltra_agro_supplier_quote_events
      (tenant_id,location_id,case_id,quote_id,event_id,event_type,before_status,after_status,details,actor_id)
     VALUES($1,$2,$3,$4,$5,'availability_changed',$6,$7,$8::jsonb,$9)
    `,[a.tenantId,a.locationId,caseId,quoteId,randomUUID(),current.rows[0].availabilityStatus,x.availabilityStatus,
      json({availabilityQuantity:x.availabilityQuantity,availabilityNotes:x.availabilityNotes,evidence:x.evidence,policy:"selection-requires-availability-check-within-24h"}),u.userId]);
    return updated.rows[0];
   });
   return c.json({ok:true,availability:result,message:x.availabilityStatus==="confirmed"?"Volumen confirmado con evidencia. La confirmación caduca para selección después de 24 horas.":"El proveedor informó que no tiene disponibilidad para esta cotización."});
  });
  r.post("/cases/:caseId/supplier-quotes/:quoteId/decision",async c=>{
  origin(c);
  const caseId=uuid(c.req.param("caseId")),quoteId=uuid(c.req.param("quoteId")),input=object(await read(c,8192)),x=parseSupplierQuoteDecision(input);
  const result=await scoped(c,"agro.manage",async(db,a,u)=>{
   const parent=await db.query("SELECT workflow_code,status FROM nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 FOR UPDATE",[a.tenantId,a.locationId,caseId]);
   if(!parent.rowCount)fail("CASE_NOT_FOUND","No se encontró el expediente.",404);
   if(parent.rows[0].workflow_code!=="nodaltra.managed_supply.sourcing")fail("NOT_MANAGED_SUPPLY_CASE","El caso no corresponde a Managed Supply.",409);
   if(["resolved","cancelled"].includes(parent.rows[0].status))fail("CASE_CLOSED","El expediente está cerrado.",409);
    const current=await db.query(`
     SELECT supplier_verification_status AS "supplierVerificationStatus",comparison_status AS status,
      quote_valid_until AS "quoteValidUntil",availability_status AS "availabilityStatus",
      availability_quantity AS "availabilityQuantity",quantity,
      (availability_status='confirmed' AND availability_checked_at>=now()-interval '24 hours'
       AND availability_quantity>=quantity) AS "availabilityReady",
      (quote_valid_until>=current_date) AS "quoteValid",version
     FROM public.nodaltra_agro_supplier_quotes
     WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND quote_id=$4 FOR UPDATE
    `,[a.tenantId,a.locationId,caseId,quoteId]);
   if(!current.rowCount)fail("SUPPLIER_QUOTE_NOT_FOUND","No se encontró la cotización.",404);
   if(Number(current.rows[0].version)!==x.expectedVersion)fail("VERSION_CONFLICT","La cotización cambió en otra sesión. Actualiza e inténtalo de nuevo.",409);
   if(current.rows[0].supplierVerificationStatus==="rejected"&&x.comparisonStatus!=="rejected")fail("SUPPLIER_REJECTED","El proveedor fue rechazado; no puede preseleccionarse ni seleccionarse.",409);
   if(x.comparisonStatus==="selected"){
     if(current.rows[0].supplierVerificationStatus!=="verified")fail("SUPPLIER_NOT_VERIFIED","No se puede seleccionar un proveedor sin verificación humana documentada.",409);
     if(current.rows[0].availabilityReady!==true)fail("SUPPLIER_AVAILABILITY_NOT_CONFIRMED","No se puede seleccionar: falta una confirmación con evidencia de que el volumen cotizado está disponible. La confirmación debe tener menos de 24 horas.",409);
     if(current.rows[0].quoteValid!==true)fail("QUOTE_EXPIRED","No se puede seleccionar una cotización sin vigencia expresa o cuya vigencia terminó.",409);
   }
   const q=await db.query(
    "UPDATE public.nodaltra_agro_supplier_quotes SET comparison_status=$5,buyer_approval_reference=CASE WHEN $5='selected' THEN $6 ELSE NULL END,buyer_approved_by=CASE WHEN $5='selected' THEN $7::uuid ELSE NULL END,buyer_approved_at=CASE WHEN $5='selected' THEN now() ELSE NULL END,updated_by=$7,updated_at=now(),version=version+1 WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 AND quote_id=$4 AND version=$8 RETURNING quote_id AS \"quoteId\",supplier_verification_status AS \"supplierVerificationStatus\",comparison_status AS \"comparisonStatus\",version",
    [a.tenantId,a.locationId,caseId,quoteId,x.comparisonStatus,x.buyerApprovalReference,u.userId,x.expectedVersion]
   );
   if(!q.rowCount)fail("VERSION_CONFLICT","La cotización cambió en otra sesión. Actualiza e inténtalo de nuevo.",409);
   await db.query(
    "INSERT INTO public.nodaltra_agro_supplier_quote_events(tenant_id,location_id,case_id,quote_id,event_id,event_type,before_status,after_status,details,actor_id) VALUES($1,$2,$3,$4,$5,'comparison_status_changed',$6,$7,$8::jsonb,$9)",
    [a.tenantId,a.locationId,caseId,quoteId,randomUUID(),current.rows[0].status,x.comparisonStatus,json({buyerApprovalReference:x.buyerApprovalReference}),u.userId]
   );
   return q.rows[0];
  });
  return c.json({ok:true,quote:result,message:x.comparisonStatus==="selected"?"Cotización seleccionada con referencia de aprobación del comprador.":"Estado de comparación actualizado."});
 });

 r.get("/cases/:caseId",async c=>{
  const id=uuid(c.req.param("caseId"));const result=await scoped(c,"agro.read",async(db,a)=>{
   const q=await db.query("SELECT case_id AS caseId,case_type AS caseType,title,description,priority,status,workflow_code AS workflowCode,workflow_version AS workflowVersion,due_at AS dueAt,metadata,version,created_at AS createdAt,updated_at AS updatedAt FROM nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3",[a.tenantId,a.locationId,id]);if(!q.rowCount)fail("CASE_NOT_FOUND","No se encontró el expediente.",404);
   const tasks=await db.query("SELECT task_id AS taskId,task_code AS taskCode,title,description,status,required,due_at AS dueAt,sort_order AS sortOrder,version,created_at AS createdAt,completed_at AS completedAt FROM nodaltra_agro_case_tasks WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 ORDER BY sort_order,created_at",[a.tenantId,a.locationId,id]);
   const events=await db.query("SELECT event_id AS eventId,event_type AS eventType,payload,actor_id AS actorId,occurred_at AS occurredAt FROM nodaltra_agro_case_events WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 ORDER BY occurred_at DESC LIMIT 100",[a.tenantId,a.locationId,id]);
   const sourcingSpecification=q.rows[0].workflowCode==="nodaltra.managed_supply.sourcing"?(await db.query("SELECT product_category AS \"productCategory\",product_name AS \"productName\",product_code AS \"productCode\",grade_or_standard AS \"gradeOrStandard\",variety,requested_quantity AS \"requestedQuantity\",quantity_unit AS \"quantityUnit\",currency,packaging,allow_partial AS \"allowPartial\",destination_state_code AS \"destinationStateCode\",destination_description AS \"destinationDescription\",delivery_from AS \"deliveryFrom\",delivery_until AS \"deliveryUntil\",target_unit_price_minor AS \"targetUnitPriceMinor\",quality_requirements AS \"qualityRequirements\",document_requirements AS \"documentRequirements\",notes,specification_status AS \"specificationStatus\",version,confirmed_by AS \"confirmedBy\",confirmed_at AS \"confirmedAt\" FROM public.nodaltra_agro_sourcing_specifications WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3",[a.tenantId,a.locationId,id])).rows[0]||null:null;
   const supplierQuotes=q.rows[0].workflowCode==="nodaltra.managed_supply.sourcing"?(await db.query("SELECT quote_id AS quoteId,supplier_name AS supplierName,outreach_id AS \"outreachId\",source_type AS sourceType,supplier_contact AS supplierContact,supplier_verification_status AS supplierVerificationStatus,verification_notes AS verificationNotes,verification_evidence AS verificationEvidence,availability_status AS availabilityStatus,availability_quantity AS availabilityQuantity,availability_checked_at AS availabilityCheckedAt,availability_checked_by AS availabilityCheckedBy,availability_notes AS availabilityNotes,availability_evidence AS availabilityEvidence,(availability_status='confirmed' AND availability_checked_at>=now()-interval '24 hours' AND availability_quantity>=quantity AND quote_valid_until>=current_date) AS \"availabilityFresh\",product_category AS productCategory,product_name AS productName,product_code AS productCode,grade_or_standard AS gradeOrStandard,variety,quantity,quantity_unit AS quantityUnit,unit_price_minor AS unitPriceMinor,currency,packaging,minimum_quantity AS minimumQuantity,freight_minor AS freightMinor,other_costs_minor AS otherCostsMinor,lead_time_days AS leadTimeDays,delivery_from AS deliveryFrom,delivery_until AS deliveryUntil,delivery_destination_confirmed AS deliveryDestinationConfirmed,quote_valid_until AS quoteValidUntil,comparison_status AS comparisonStatus,buyer_approval_reference AS buyerApprovalReference,sourcing_spec_version AS sourcingSpecVersion,specification_match_status AS specificationMatchStatus,specification_findings AS specificationFindings,notes,evidence,version,created_at AS createdAt,round(quantity*unit_price_minor+COALESCE(freight_minor,0)+COALESCE(other_costs_minor,0)) AS estimatedTotalMinor FROM public.nodaltra_agro_supplier_quotes WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 ORDER BY created_at DESC LIMIT 200",[a.tenantId,a.locationId,id])).rows:[];
    const supplierQuoteEvents=q.rows[0].workflowCode==="nodaltra.managed_supply.sourcing"?(await db.query(`
     SELECT e.event_id AS "eventId",e.quote_id AS "quoteId",sq.supplier_name AS "supplierName",
      e.event_type AS "eventType",e.before_status AS "beforeStatus",e.after_status AS "afterStatus",
      e.details,e.actor_id AS "actorId",e.occurred_at AS "occurredAt"
     FROM public.nodaltra_agro_supplier_quote_events e
     JOIN public.nodaltra_agro_supplier_quotes sq
      ON sq.tenant_id=e.tenant_id AND sq.location_id=e.location_id AND sq.quote_id=e.quote_id
     WHERE e.tenant_id=$1 AND e.location_id=$2 AND e.case_id=$3
     ORDER BY e.occurred_at DESC LIMIT 200
    `,[a.tenantId,a.locationId,id])).rows:[];

    const supplierOutreach=q.rows[0].workflowCode==="nodaltra.managed_supply.sourcing"?(await db.query("SELECT outreach_id AS \"outreachId\",supplier_name AS \"supplierName\",supplier_contact AS \"supplierContact\",contact_channel AS \"contactChannel\",outreach_status AS status,sourcing_spec_version AS \"sourcingSpecVersion\",specification_sha256 AS \"specificationSha256\",response_due_at AS \"responseDueAt\",sent_at AS \"sentAt\",responded_at AS \"respondedAt\",message_reference AS \"messageReference\",notes,version,created_at AS \"createdAt\",updated_at AS \"updatedAt\" FROM public.nodaltra_agro_supplier_outreach WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 ORDER BY created_at DESC LIMIT 200",[a.tenantId,a.locationId,id])).rows:[];
    const supplierOutreachEvents=q.rows[0].workflowCode==="nodaltra.managed_supply.sourcing"?(await db.query("SELECT event_id AS \"eventId\",outreach_id AS \"outreachId\",event_type AS \"eventType\",before_status AS \"beforeStatus\",after_status AS \"afterStatus\",specification_version AS \"specificationVersion\",details,actor_id AS \"actorId\",occurred_at AS \"occurredAt\" FROM public.nodaltra_agro_supplier_outreach_events WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 ORDER BY occurred_at DESC LIMIT 300",[a.tenantId,a.locationId,id])).rows:[];
    return {case:q.rows[0],tasks:tasks.rows,events:events.rows,sourcingSpecification,supplierQuotes,supplierQuoteEvents,supplierOutreach,supplierOutreachEvents};
  });return c.json(result);
 });

 r.get("/documents",async c=>c.json({documents:await scoped(c,"agro.read",async(db,a)=>{const q=await db.query("SELECT document_id AS documentId,document_type AS documentType,file_name AS fileName,issuer,document_number AS documentNumber,issued_at AS issuedAt,expires_at AS expiresAt,storage_mode AS storageMode,sha256,verification_status AS verificationStatus,linked_entity_type AS linkedEntityType,linked_entity_id AS linkedEntityId,created_at AS createdAt FROM nodaltra_agro_documents WHERE tenant_id=$1 AND location_id=$2 ORDER BY expires_at NULLS LAST,created_at DESC LIMIT 300",[a.tenantId,a.locationId]);return q.rows;})}));
 r.post("/documents",async c=>{
  origin(c);const x=parseDocument(await read(c,24576));
  const document=await scoped(c,"agro.manage",async(db,a,u)=>{
   const q=await db.query("INSERT INTO nodaltra_agro_documents(tenant_id,location_id,document_id,document_type,file_name,mime_type,byte_size,issuer,document_number,issued_at,expires_at,storage_mode,storage_ref,sha256,linked_entity_type,linked_entity_id,metadata,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18) RETURNING document_id AS documentId,document_type AS documentType,file_name AS fileName,expires_at AS expiresAt,storage_mode AS storageMode,verification_status AS verificationStatus",[a.tenantId,a.locationId,randomUUID(),x.documentType,x.fileName,x.mimeType,x.byteSize,x.issuer,x.documentNumber,x.issuedAt,x.expiresAt,x.storageMode,x.storageRef,x.sha256,x.linkedEntityType,x.linkedEntityId,json(x.metadata),u.userId]);return q.rows[0];
  });
  return c.json({ok:true,document,fileBytesStored:false,message:"Esta versión guarda metadatos y referencias seguras; el archivo se conserva en almacenamiento externo configurado."},201);
 });

 r.get("/costs",async c=>c.json({costs:await scoped(c,"agro.read",async(db,a)=>{const q=await db.query("SELECT cost_entry_id AS costEntryId,production_unit_id AS productionUnitId,production_cycle_id AS productionCycleId,production_lot_id AS productionLotId,expense_type AS expenseType,description,quantity,quantity_unit AS quantityUnit,amount_minor AS amountMinor,currency,supplier_name AS supplierName,invoice_reference AS invoiceReference,occurred_at AS occurredAt,document_id AS documentId FROM nodaltra_agro_cost_entries WHERE tenant_id=$1 AND location_id=$2 ORDER BY occurred_at DESC,created_at DESC LIMIT 500",[a.tenantId,a.locationId]);return q.rows;})}));
 r.post("/costs",async c=>{
  origin(c);const x=parseCost(await read(c,16384));for(const key of ["productionUnitId","productionCycleId","productionLotId","documentId"])if(x[key])uuid(x[key]);
  const cost=await scoped(c,"agro.manage",async(db,a,u)=>{
   const q=await db.query("INSERT INTO nodaltra_agro_cost_entries(tenant_id,location_id,cost_entry_id,production_unit_id,production_cycle_id,production_lot_id,expense_type,description,quantity,quantity_unit,amount_minor,currency,supplier_name,invoice_reference,occurred_at,document_id,idempotency_key,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) ON CONFLICT(tenant_id,location_id,idempotency_key) DO NOTHING RETURNING cost_entry_id AS costEntryId,expense_type AS expenseType,description,amount_minor AS amountMinor,currency,occurred_at AS occurredAt",[a.tenantId,a.locationId,randomUUID(),x.productionUnitId,x.productionCycleId,x.productionLotId,x.expenseType,x.description,x.quantity,x.quantityUnit,x.amountMinor,x.currency,x.supplierName,x.invoiceReference,x.occurredAt,x.documentId,x.idempotencyKey,u.userId]);
   if(q.rowCount)return {...q.rows[0],replayed:false};const old=await db.query("SELECT cost_entry_id AS costEntryId,expense_type AS expenseType,description,amount_minor AS amountMinor,currency,occurred_at AS occurredAt FROM nodaltra_agro_cost_entries WHERE tenant_id=$1 AND location_id=$2 AND idempotency_key=$3",[a.tenantId,a.locationId,x.idempotencyKey]);return {...old.rows[0],replayed:true};
  });return c.json({ok:true,cost},cost.replayed?200:201);
 });

 r.post("/losses",async c=>{
  origin(c);const x=object(await read(c,24576)),lot=uuid(x.productionLotId),type=enumValue(x.eventType,["weather","drought","flood","pest","disease","mortality","spoilage","storage","transport","quality_rejection","theft","handling","other"],"event_type"),qty=positiveNumber(x.quantity,"cantidad afectada"),key=requiredText(x.idempotencyKey,"clave de idempotencia",180),when=x.occurredAt?new Date(x.occurredAt):new Date();
  if(key.length<12||Number.isNaN(when.valueOf()))fail("INVALID_LOSS_EVENT","La clave o fecha del incidente no es válida.");
  const loss=await scoped(c,"agro.manage",async(db,a,u)=>{
   const q=await db.query("INSERT INTO nodaltra_agro_loss_events(tenant_id,location_id,loss_event_id,production_lot_id,event_type,quantity,quantity_unit,estimated_value_minor,currency,root_cause,corrective_action,occurred_at,evidence,idempotency_key,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15) ON CONFLICT(tenant_id,location_id,idempotency_key) DO NOTHING RETURNING loss_event_id AS lossEventId,event_type AS eventType,quantity,quantity_unit AS quantityUnit,estimated_value_minor AS estimatedValueMinor,occurred_at AS occurredAt",[a.tenantId,a.locationId,randomUUID(),lot,type,qty,requiredText(x.quantityUnit,"unidad",30),x.estimatedValueMinor==null?null:Math.round(positiveNumber(x.estimatedValueMinor,"valor estimado",{allowZero:true})),x.currency||"MXN",optionalText(x.rootCause,"causa",1000),optionalText(x.correctiveAction,"acción correctiva",1000),when.toISOString(),json(Array.isArray(x.evidence)?x.evidence.slice(0,20):[]),key,u.userId]);
   if(q.rowCount)return {...q.rows[0],replayed:false};const old=await db.query("SELECT loss_event_id AS lossEventId,event_type AS eventType,quantity,quantity_unit AS quantityUnit,estimated_value_minor AS estimatedValueMinor,occurred_at AS occurredAt FROM nodaltra_agro_loss_events WHERE tenant_id=$1 AND location_id=$2 AND idempotency_key=$3",[a.tenantId,a.locationId,key]);return {...old.rows[0],replayed:true};
  });return c.json({ok:true,loss},loss.replayed?200:201);
 });

 r.get("/offers",async c=>c.json({offers:await scoped(c,"agro.read",async(db,a)=>{const q=await db.query("SELECT o.supply_offer_id AS supplyOfferId,o.production_lot_id AS productionLotId,o.listing_id AS listingId,o.product_name AS productName,o.quantity_offered AS quantityOffered,o.quantity_available AS quantityAvailable,o.minimum_quantity AS minimumQuantity,o.quantity_unit AS quantityUnit,o.price_minor AS priceMinor,o.currency,l.quality_status AS qualityStatus,o.status,o.created_at AS createdAt FROM nodaltra_agro_supply_offers o JOIN nodaltra_agro_lots l ON l.tenant_id=o.seller_tenant_id AND l.location_id=o.seller_location_id AND l.production_lot_id=o.production_lot_id WHERE o.seller_tenant_id=$1 AND o.seller_location_id=$2 ORDER BY o.created_at DESC LIMIT 300",[a.tenantId,a.locationId]);return q.rows;})}));
 r.post("/offers",async c=>{
  origin(c);const x=parseOffer(await read(c,16384));uuid(x.productionLotId);if(x.deliveryFrom&&x.deliveryUntil&&x.deliveryUntil<x.deliveryFrom)fail("INVALID_DATE_RANGE","La fecha final de entrega precede a la inicial.");
  const offer=await scoped(c,"agro.manage",async(db,a,u)=>{
   const q=await db.query("SELECT product_category,product_code,product_name,quantity_available,quantity_unit,currency,state_code,municipality_code,municipality_name,quality_status FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 AND status NOT IN('quarantined','recalled','expired','closed') FOR UPDATE",[a.tenantId,a.locationId,x.productionLotId]);if(!q.rowCount)fail("LOT_NOT_AVAILABLE","El lote no existe o no puede venderse.",404);
   const lot=q.rows[0];if(x.quantityOffered>Number(lot.quantity_available)||x.minimumQuantity>x.quantityOffered)fail("QUANTITY_NOT_AVAILABLE","La cantidad ofrecida o mínima no es válida.",409);
   const listing=randomUUID(),offerId=randomUUID();
   await db.query("INSERT INTO nodaltra_b2b_listings(tenant_id,location_id,listing_id,title,description,category,unit,price_minor,currency,minimum_quantity,available_quantity,region,information_status,status,published,created_by) VALUES($1,$2,$3,$4,'',$5,$6,$7,$8,$9,$10,$11,'pending','draft',false,$12)",[a.tenantId,a.locationId,listing,lot.product_name,lot.product_category,lot.quantity_unit,x.priceMinor,x.currency,x.minimumQuantity,x.quantityOffered,lot.state_code+" · "+(lot.municipality_name||""),u.userId]);
   const ins=await db.query("INSERT INTO nodaltra_agro_supply_offers(seller_tenant_id,seller_location_id,supply_offer_id,production_lot_id,listing_id,product_category,product_code,product_name,quantity_offered,quantity_available,minimum_quantity,quantity_unit,price_minor,currency,state_code,municipality_code,municipality_name,quality_status,delivery_from,delivery_until,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'draft') RETURNING supply_offer_id AS supplyOfferId,listing_id AS listingId,product_name AS productName,quantity_offered AS quantityOffered,minimum_quantity AS minimumQuantity,quantity_unit AS quantityUnit,price_minor AS priceMinor,currency,quality_status AS qualityStatus,status",
   [a.tenantId,a.locationId,offerId,x.productionLotId,listing,lot.product_category,lot.product_code,lot.product_name,x.quantityOffered,x.minimumQuantity,lot.quantity_unit,x.priceMinor,x.currency,lot.state_code,lot.municipality_code,lot.municipality_name,lot.quality_status,x.deliveryFrom,x.deliveryUntil]);return ins.rows[0];
  });return c.json({ok:true,offer,message:"La oferta queda en borrador hasta que personal autorizado verifique su calidad."},201);
 });

 r.post("/quality-checks",async c=>{
  origin(c);const x=object(await read(c,24576)),lot=uuid(x.productionLotId),status=enumValue(x.status,["passed","failed","conditional"],"quality_status"),type=requiredText(x.checkType,"tipo de inspección",80);
  const qualityCheck=await scoped(c,"agro.quality.verify",async(db,a,u)=>{
   const exists=await db.query("SELECT 1 FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 FOR UPDATE",[a.tenantId,a.locationId,lot]);if(!exists.rowCount)fail("LOT_NOT_FOUND","No se encontró el lote.",404);
   const id=randomUUID();await db.query("INSERT INTO nodaltra_agro_quality_checks(tenant_id,location_id,quality_check_id,production_lot_id,check_type,status,checked_by,method,results,evidence,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11)",[a.tenantId,a.locationId,id,lot,type,status,u.userId,optionalText(x.method,"método",160),json(x.results),json(Array.isArray(x.evidence)?x.evidence.slice(0,30):[]),optionalText(x.notes,"notas",1200)]);
   await db.query("UPDATE nodaltra_agro_lots SET quality_status=$4,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3",[a.tenantId,a.locationId,lot,status==="passed"?"verified":status==="failed"?"rejected":"conditional"]);await db.query("UPDATE nodaltra_agro_supply_offers SET quality_status=$4,updated_at=now() WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND production_lot_id=$3 AND status='draft'",[a.tenantId,a.locationId,lot,status==="passed"?"verified":status==="failed"?"rejected":"conditional"]);return {qualityCheckId:id,productionLotId:lot,status};
  });return c.json({ok:true,qualityCheck},201);
 });
 r.post("/offers/:offerId/publish",async c=>{
  origin(c);const id=uuid(c.req.param("offerId"));
  const offer=await scoped(c,"agro.manage",async(db,a)=>{
   const q=await db.query("SELECT o.listing_id AS listingId,o.production_lot_id AS productionLotId,l.quality_status AS qualityStatus,l.status AS lotStatus,l.best_before AS bestBefore,l.quantity_available AS lotAvailable,o.quantity_available AS offerAvailable FROM nodaltra_agro_supply_offers o JOIN nodaltra_agro_lots l ON l.tenant_id=o.seller_tenant_id AND l.location_id=o.seller_location_id AND l.production_lot_id=o.production_lot_id WHERE o.seller_tenant_id=$1 AND o.seller_location_id=$2 AND o.supply_offer_id=$3 AND o.status IN ('draft','paused') FOR UPDATE OF o,l",[a.tenantId,a.locationId,id]);if(!q.rowCount)fail("OFFER_NOT_FOUND","No se encontró la oferta.",404);if(q.rows[0].qualityStatus!=="verified")fail("QUALITY_REVIEW_REQUIRED","Se necesita una inspección de calidad aprobada.",409);
   if(["quarantined","recalled","expired","closed","sold"].includes(q.rows[0].lotStatus))fail("LOT_NOT_SELLABLE","El lote está inmovilizado, vencido o cerrado; una inspección aprobada no elimina esa restricción.",409);
   if(q.rows[0].bestBefore&&new Date(q.rows[0].bestBefore)<new Date(new Date().toISOString().slice(0,10)))fail("LOT_EXPIRED","La fecha de vigencia del lote ha vencido.",409);
   if(Number(q.rows[0].lotAvailable)<=0||Number(q.rows[0].offerAvailable)<=0)fail("LOT_NO_AVAILABLE_STOCK","No existe inventario disponible para publicar esta oferta.",409);
   const evidence=await db.query("SELECT status FROM nodaltra_agro_quality_checks WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 ORDER BY checked_at DESC LIMIT 1",[a.tenantId,a.locationId,q.rows[0].productionLotId]);if(!evidence.rowCount||evidence.rows[0].status!=="passed")fail("QUALITY_EVIDENCE_REQUIRED","La inspección más reciente no está aprobada; no se puede publicar.",409);
   await db.query("UPDATE nodaltra_agro_supply_offers SET status='published',updated_at=now() WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND supply_offer_id=$3",[a.tenantId,a.locationId,id]);await db.query("UPDATE nodaltra_b2b_listings SET status='active',published=true,information_status='verified',updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND listing_id=$3",[a.tenantId,a.locationId,q.rows[0].listingId]);return {supplyOfferId:id,status:"published"};
  });return c.json({ok:true,offer});
 });

 r.get("/market/supply",async c=>c.json({items:await scoped(c,"agro.read",async db=>{const q=await db.query("SELECT public_ref AS publicRef,product_category AS productCategory,product_code AS productCode,product_name AS productName,quantity_available AS quantityAvailable,minimum_quantity AS minimumQuantity,quantity_unit AS quantityUnit,price_minor AS priceMinor,currency,state_code AS stateCode,municipality_name AS municipalityName,region_label AS regionLabel,quality_status AS qualityStatus,delivery_from AS deliveryFrom,delivery_until AS deliveryUntil FROM nodaltra_agro_public_supply ORDER BY product_category,product_name LIMIT 500");return q.rows;})}));
 r.get("/market/demand",async c=>c.json({items:await scoped(c,"agro.read",async db=>{const q=await db.query("SELECT public_ref AS publicRef,product_category AS productCategory,product_code AS productCode,product_name AS productName,quantity_open AS quantityOpen,quantity_unit AS quantityUnit,target_price_minor AS targetPriceMinor,currency,destination_state_code AS destinationStateCode,destination_municipality_name AS destinationMunicipalityName,delivery_from AS deliveryFrom,delivery_until AS deliveryUntil FROM nodaltra_agro_public_demand ORDER BY product_category,product_name LIMIT 500");return q.rows;})}));
 r.post("/demands",async c=>{
  origin(c);const x=parseDemand(await read(c,24576));if(x.deliveryFrom&&x.deliveryUntil&&x.deliveryUntil<x.deliveryFrom)fail("INVALID_DATE_RANGE","La fecha final de entrega precede a la inicial.");
  const demand=await scoped(c,"agro.manage",async(db,a,u)=>{
   const q=await db.query("INSERT INTO nodaltra_agro_demand_requests(buyer_tenant_id,buyer_location_id,demand_id,product_category,product_code,product_name,quantity_requested,quantity_unit,target_price_minor,currency,destination_state_code,destination_municipality_code,destination_municipality_name,delivery_from,delivery_until,visibility,status,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'open',$17) RETURNING demand_id AS demandId,product_name AS productName,quantity_requested AS quantityRequested,quantity_unit AS quantityUnit,destination_state_code AS destinationStateCode,visibility,status",
   [a.tenantId,a.locationId,randomUUID(),x.productCategory,x.productCode,x.productName,x.quantityRequested,x.quantityUnit,x.targetPriceMinor,x.currency,x.destinationStateCode,x.destinationMunicipalityCode,x.destinationMunicipalityName,x.deliveryFrom,x.deliveryUntil,x.visibility,u.userId]);return q.rows[0];
  });return c.json({ok:true,demand},201);
 });
 r.post("/demands/:demandId/match",async c=>{
  origin(c);const id=uuid(c.req.param("demandId"));
  const result=await scoped(c,"agro.manage",async(db,a)=>{
    const demand=await db.query(
      "SELECT status FROM nodaltra_agro_demand_requests WHERE buyer_tenant_id=$1 AND buyer_location_id=$2 AND demand_id=$3 FOR UPDATE",
      [a.tenantId,a.locationId,id]
    );
    if(!demand.rowCount)fail("DEMAND_NOT_FOUND","No se encontró la demanda.",404);
    if(!["open","partially_fulfilled"].includes(demand.rows[0].status))fail("DEMAND_NOT_OPEN","La demanda ya no está abierta.",409);
    const matched=await db.query(
      "SELECT nodaltra_private.nodaltra_agro_match_demand($1,$2,$3) AS result",
      [a.tenantId,a.locationId,id]
    );
    return matched.rows[0].result;
  });
  return c.json({ok:true,...result});
});

r.get("/matches",async c=>c.json({matches:await scoped(c,"agro.read",async(db,a)=>{
  const q=await db.query("SELECT m.match_id AS matchId,m.demand_id AS demandId,m.match_score AS matchScore,m.status,s.product_name AS productName,s.quantity_available AS quantityAvailable,s.minimum_quantity AS minimumQuantity,s.quantity_unit AS quantityUnit,s.price_minor AS priceMinor,s.currency,s.state_code AS stateCode,s.municipality_name AS municipalityName,s.quality_status AS qualityStatus FROM nodaltra_agro_matches m JOIN nodaltra_agro_public_supply s ON s.public_ref=md5('nodaltra-agro-public-supply-v1:'||m.supply_offer_id::text) WHERE m.buyer_tenant_id=$1 AND m.buyer_location_id=$2 ORDER BY m.match_score DESC,m.created_at DESC LIMIT 300",[a.tenantId,a.locationId]);return q.rows;
 })}));

 r.post("/matches/:matchId/orders",async c=>{
  origin(c);const matchId=uuid(c.req.param("matchId")),input=object(await read(c,8192));
  const quantity=positiveNumber(input.quantity,"cantidad");
  const key=requiredText(input.idempotencyKey,"clave de idempotencia",180);
  if(key.length<12)fail("IDEMPOTENCY_REQUIRED","La clave debe tener al menos 12 caracteres.");
  const order=await scoped(c,"agro.manage",async(db,a,u)=>{
    const result=await db.query(
      "SELECT nodaltra_private.nodaltra_agro_create_order_from_match($1,$2,$3,$4,$5,$6,$7::uuid) AS result",
      [a.tenantId,a.locationId,matchId,quantity,key,optionalText(input.buyerNote,"nota del comprador",1000),u.userId]
    );
    return result.rows[0].result;
  });
  return c.json({ok:true,order},order.replayed?200:201);
});

r.get("/orders",async c=>c.json({orders:await scoped(c,"agro.read",async(db,a)=>{
  const q=await db.query("SELECT order_id AS orderId,buyer_tenant_id=$1 AS isBuyer,status,quantity,unit_price_minor AS unitPriceMinor,total_minor AS totalMinor,currency,item_snapshot AS item,buyer_note AS buyerNote,seller_note AS sellerNote,created_at AS createdAt,decided_at AS decidedAt FROM nodaltra_b2b_orders WHERE(buyer_tenant_id=$1 AND buyer_location_id=$2) OR(seller_tenant_id=$1 AND seller_location_id=$2) ORDER BY created_at DESC LIMIT 300",[a.tenantId,a.locationId]);return q.rows;
 })}));
 r.post("/orders/:orderId/decision",async c=>{
  origin(c);const id=uuid(c.req.param("orderId")),x=object(await read(c,8192)),decision=enumValue(x.decision,["accept","reject"],"decision");
  const order=await scoped(c,"agro.manage",async(db,a,u)=>{
   const q=await db.query("UPDATE nodaltra_b2b_orders SET status=$4,decided_by=$5,decided_at=now(),seller_note=$6,updated_at=now() WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND order_id=$3 AND status='submitted' RETURNING buyer_tenant_id AS buyerTenantId,buyer_location_id AS buyerLocationId,order_id AS orderId,status,total_minor AS totalMinor,currency",[a.tenantId,a.locationId,id,decision==="accept"?"accepted":"rejected",u.userId,optionalText(x.note,"nota",1000)]);if(!q.rowCount)fail("ORDER_NOT_DECIDABLE","La orden no existe o ya fue atendida.",409);
   await db.query("INSERT INTO nodaltra_b2b_order_events(actor_tenant_id,actor_location_id,event_id,order_id,buyer_tenant_id,buyer_location_id,event_type,actor_id,details) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)",[a.tenantId,a.locationId,randomUUID(),id,q.rows[0].buyerTenantId,q.rows[0].buyerLocationId,decision==="accept"?"accepted":"rejected",u.userId,json({note:optionalText(x.note,"nota",1000)})]);
   if(decision==="reject")await db.query("SELECT nodaltra_private.nodaltra_agro_apply_order_transition($1,$2,$3)",[q.rows[0].buyerTenantId,q.rows[0].buyerLocationId,id]);
   return q.rows[0];
  });return c.json({ok:true,order});
 });
 r.post("/orders/:orderId/deliver",async c=>{
  origin(c);const id=uuid(c.req.param("orderId")),x=object(await read(c,8192));
  const order=await scoped(c,"agro.manage",async(db,a,u)=>{
   const eligible=await db.query(
    "SELECT r.reservation_id,l.quality_status,l.status AS lot_status,l.best_before FROM nodaltra_agro_order_reservations r JOIN nodaltra_agro_lots l ON l.tenant_id=r.seller_tenant_id AND l.location_id=r.seller_location_id AND l.production_lot_id=r.production_lot_id WHERE r.seller_tenant_id=$1 AND r.seller_location_id=$2 AND r.order_id=$3 AND r.status='reserved' FOR UPDATE OF r,l",
    [a.tenantId,a.locationId,id]
   );
   if(!eligible.rowCount)fail("ORDER_RESERVATION_MISSING","No existe una reserva de inventario activa para esta entrega.",409);
   const lot=eligible.rows[0];
   if(lot.quality_status!=="verified"||["quarantined","recalled","expired","closed","sold"].includes(lot.lot_status)||(lot.best_before&&new Date(lot.best_before)<new Date(new Date().toISOString().slice(0,10))))fail("LOT_NOT_ELIGIBLE_FOR_DELIVERY","El lote cambió su estado sanitario, está vencido o quedó inmovilizado después de reservarse.",409);
   const q=await db.query("UPDATE nodaltra_b2b_orders SET status='delivered',seller_note=COALESCE($4,seller_note),updated_at=now() WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND order_id=$3 AND status IN('accepted','processing','ready','dispatched') RETURNING order_id AS orderId,buyer_tenant_id AS buyerTenantId,buyer_location_id AS buyerLocationId,status,total_minor AS totalMinor,currency",[a.tenantId,a.locationId,id,optionalText(x.note,"nota",1000)]);if(!q.rowCount)fail("ORDER_NOT_DELIVERABLE","La orden no está lista para registrar la entrega.",409);
   await db.query("INSERT INTO nodaltra_b2b_order_events(actor_tenant_id,actor_location_id,event_id,order_id,buyer_tenant_id,buyer_location_id,event_type,actor_id,details) VALUES($1,$2,$3,$4,$5,$6,'delivered',$7,$8::jsonb)",[a.tenantId,a.locationId,randomUUID(),id,q.rows[0].buyerTenantId,q.rows[0].buyerLocationId,u.userId,json({note:optionalText(x.note,"nota",1000)})]);
   return q.rows[0];
  });return c.json({ok:true,order});
 });
 r.post("/orders/:orderId/confirm-receipt",async c=>{
  origin(c);const id=uuid(c.req.param("orderId"));
  const order=await scoped(c,"agro.manage",async(db,a,u)=>{
   const q=await db.query("UPDATE nodaltra_b2b_orders SET status='completed',updated_at=now() WHERE buyer_tenant_id=$1 AND buyer_location_id=$2 AND order_id=$3 AND status='delivered' RETURNING order_id AS orderId,buyer_tenant_id AS buyerTenantId,buyer_location_id AS buyerLocationId,status,total_minor AS totalMinor,currency",[a.tenantId,a.locationId,id]);if(!q.rowCount)fail("RECEIPT_NOT_CONFIRMABLE","No existe una entrega pendiente de confirmación.",409);
   await db.query("INSERT INTO nodaltra_b2b_order_events(actor_tenant_id,actor_location_id,event_id,order_id,buyer_tenant_id,buyer_location_id,event_type,actor_id,details) VALUES($1,$2,$3,$4,$5,$6,'completed',$7,'{}'::jsonb)",[a.tenantId,a.locationId,randomUUID(),id,q.rows[0].buyerTenantId,q.rows[0].buyerLocationId,u.userId]);
   await db.query("SELECT nodaltra_private.nodaltra_agro_apply_order_transition($1,$2,$3)",[a.tenantId,a.locationId,id]);
   return q.rows[0];
  });return c.json({ok:true,order,message:"Recepción confirmada; inventario marcado como vendido. La liquidación financiera se registra por separado."});
 });

 return r;
}
