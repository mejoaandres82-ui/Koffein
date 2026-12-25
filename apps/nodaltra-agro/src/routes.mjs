import { Hono } from "hono";
import { randomUUID } from "node:crypto";
import { requireUser, requireOrigin } from "../../nodaltra-api/src/auth.mjs";
import { authorizeScope } from "../../nodaltra-api/src/authorization.mjs";
import { createPgPool, withTransaction } from "../../nodaltra-api/src/db.mjs";
import { HttpInputError, readJson, scopeHeaders } from "../../nodaltra-api/src/http.mjs";
import { isRecord, isUuid, parseProductionUnit, parseProductionCycle, parseProductionLot, parseCase, parseTask, parseDocument, parseCost, parseDemand, parseOffer, requiredText, optionalText, positiveNumber, enumValue } from "./domain.mjs";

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

export function createAgroRouter(){
 const r=new Hono();

 r.get("/health",c=>c.json({ok:true,module:"nodaltra-agro-workbench",version:1}));
 r.get("/overview",async c=>{
  const overview=await scoped(c,"agro.read",async(db,a)=>{
   const q=await db.query("SELECT (SELECT count(*)::int FROM nodaltra_agro_production_units WHERE tenant_id=$1 AND location_id=$2 AND status='active') AS production_units,(SELECT count(*)::int FROM nodaltra_agro_production_cycles WHERE tenant_id=$1 AND location_id=$2 AND status IN ('planned','active')) AS active_cycles,(SELECT count(*)::int FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 AND status NOT IN ('sold','closed','expired')) AS open_lots,(SELECT count(*)::int FROM nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND status NOT IN ('resolved','cancelled')) AS open_cases,(SELECT count(*)::int FROM nodaltra_agro_case_tasks WHERE tenant_id=$1 AND location_id=$2 AND status NOT IN ('completed','waived') AND due_at<now()) AS overdue_tasks,(SELECT count(*)::int FROM nodaltra_agro_supply_offers WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND status='published') AS published_offers,(SELECT count(*)::int FROM nodaltra_agro_demand_requests WHERE buyer_tenant_id=$1 AND buyer_location_id=$2 AND status IN ('open','partially_fulfilled')) AS open_demands",[a.tenantId,a.locationId]);
   return q.rows[0]||{};
  });
  return c.json({overview});
 });

 r.get("/units",async c=>c.json({units:await scoped(c,"agro.read",async(db,a)=>{
  const q=await db.query("SELECT production_unit_id AS productionUnitId,code,name,unit_type AS unitType,state_code AS stateCode,state_name AS stateName,municipality_name AS municipalityName,productive_area AS productiveArea,area_unit AS areaUnit,verification_status AS verificationStatus,status FROM nodaltra_agro_production_units WHERE tenant_id=$1 AND location_id=$2 ORDER BY created_at DESC LIMIT 300",[a.tenantId,a.locationId]);return q.rows;
 })}));
 r.post("/units",async c=>{
  origin(c);const x=parseProductionUnit(await read(c,24576));
  const unit=await scoped(c,"agro.manage",async(db,a,u)=>{
   const q=await db.query("INSERT INTO nodaltra_agro_production_units(tenant_id,location_id,production_unit_id,code,name,unit_type,state_code,state_name,municipality_code,municipality_name,locality,latitude,longitude,productive_area,area_unit,address_snapshot,metadata,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'{}'::jsonb,$16::jsonb,$17) RETURNING production_unit_id AS productionUnitId,code,name,unit_type AS unitType,state_code AS stateCode,state_name AS stateName,municipality_name AS municipalityName,productive_area AS productiveArea,area_unit AS areaUnit,verification_status AS verificationStatus",
   [a.tenantId,a.locationId,randomUUID(),x.code,x.name,x.unitType,x.stateCode,x.stateName,x.municipalityCode,x.municipalityName,x.locality,x.latitude,x.longitude,x.productiveArea,x.areaUnit,json(x.metadata),u.userId]);
   return q.rows[0];
  });
  return c.json({ok:true,unit},201);
 });

 r.get("/cycles",async c=>c.json({cycles:await scoped(c,"agro.read",async(db,a)=>{
  const q=await db.query("SELECT production_cycle_id AS productionCycleId,production_unit_id AS productionUnitId,cycle_type AS cycleType,product_category AS productCategory,product_name AS productName,product_code AS productCode,species_name AS speciesName,variety_or_breed AS varietyOrBreed,starts_on AS startsOn,expected_ends_on AS expectedEndsOn,planned_quantity AS plannedQuantity,actual_quantity AS actualQuantity,quantity_unit AS quantityUnit,status FROM nodaltra_agro_production_cycles WHERE tenant_id=$1 AND location_id=$2 ORDER BY starts_on DESC LIMIT 300",[a.tenantId,a.locationId]);return q.rows;
 })}));
 r.post("/cycles",async c=>{
  origin(c);const x=parseProductionCycle(await read(c,24576));uuid(x.productionUnitId);
  if(x.expectedEndsOn&&x.expectedEndsOn<x.startsOn)fail("INVALID_DATE_RANGE","La fecha final no puede preceder al inicio.");
  const cycle=await scoped(c,"agro.manage",async(db,a,u)=>{
   const q=await db.query("INSERT INTO nodaltra_agro_production_cycles(tenant_id,location_id,production_cycle_id,production_unit_id,cycle_type,product_category,product_code,product_name,species_name,variety_or_breed,production_system,starts_on,expected_ends_on,planned_quantity,quantity_unit,area_planted,metadata,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18) RETURNING production_cycle_id AS productionCycleId,production_unit_id AS productionUnitId,cycle_type AS cycleType,product_category AS productCategory,product_name AS productName,starts_on AS startsOn,expected_ends_on AS expectedEndsOn,status",
   [a.tenantId,a.locationId,randomUUID(),x.productionUnitId,x.cycleType,x.productCategory,x.productCode,x.productName,x.speciesName,x.varietyOrBreed,x.productionSystem,x.startsOn,x.expectedEndsOn,x.plannedQuantity,x.quantityUnit,x.areaPlanted,json(x.metadata),u.userId]);return q.rows[0];
  });
  return c.json({ok:true,cycle},201);
 });

 r.get("/lots",async c=>c.json({lots:await scoped(c,"agro.read",async(db,a)=>{
  const q=await db.query("SELECT production_lot_id AS productionLotId,production_unit_id AS productionUnitId,production_cycle_id AS productionCycleId,lot_code AS lotCode,product_category AS productCategory,product_name AS productName,quantity_produced AS quantityProduced,quantity_available AS quantityAvailable,quantity_reserved AS quantityReserved,quantity_sold AS quantitySold,quantity_lost AS quantityLost,quantity_unit AS quantityUnit,currency,harvest_on AS harvestOn,quality_status AS qualityStatus,status,state_code AS stateCode,municipality_name AS municipalityName FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 ORDER BY created_at DESC LIMIT 300",[a.tenantId,a.locationId]);return q.rows;
 })}));
 r.post("/lots",async c=>{
  origin(c);const x=parseProductionLot(await read(c,32768));uuid(x.productionUnitId);if(x.productionCycleId)uuid(x.productionCycleId);
  if(x.bestBefore&&x.harvestOn&&x.bestBefore<x.harvestOn)fail("INVALID_DATE_RANGE","La vigencia no puede ser anterior a la cosecha.");
  const lot=await scoped(c,"agro.manage",async(db,a,u)=>{
   const q=await db.query("INSERT INTO nodaltra_agro_lots(tenant_id,location_id,production_lot_id,production_unit_id,production_cycle_id,lot_code,product_category,product_code,product_name,species_name,variety_or_breed,quantity_produced,quantity_available,quantity_unit,indicative_price_minor,currency,produced_on,harvest_on,best_before,state_code,municipality_code,municipality_name,attributes,certifications,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22::jsonb,$23::jsonb,$24) RETURNING production_lot_id AS productionLotId,lot_code AS lotCode,product_name AS productName,quantity_produced AS quantityProduced,quantity_available AS quantityAvailable,quantity_unit AS quantityUnit,quality_status AS qualityStatus,status",
   [a.tenantId,a.locationId,randomUUID(),x.productionUnitId,x.productionCycleId,x.lotCode,x.productCategory,x.productCode,x.productName,x.speciesName,x.varietyOrBreed,x.quantityProduced,x.quantityUnit,x.indicativePriceMinor,x.currency,x.producedOn,x.harvestOn,x.bestBefore,x.stateCode,x.municipalityCode,x.municipalityName,json(x.attributes),json(x.certifications),u.userId]);return q.rows[0];
  });
  return c.json({ok:true,lot},201);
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

 r.get("/cases/:caseId",async c=>{
  const id=uuid(c.req.param("caseId"));const result=await scoped(c,"agro.read",async(db,a)=>{
   const q=await db.query("SELECT case_id AS caseId,case_type AS caseType,title,description,priority,status,workflow_code AS workflowCode,workflow_version AS workflowVersion,due_at AS dueAt,metadata,version,created_at AS createdAt,updated_at AS updatedAt FROM nodaltra_agro_cases WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3",[a.tenantId,a.locationId,id]);if(!q.rowCount)fail("CASE_NOT_FOUND","No se encontró el expediente.",404);
   const tasks=await db.query("SELECT task_id AS taskId,task_code AS taskCode,title,description,status,required,due_at AS dueAt,sort_order AS sortOrder,version,created_at AS createdAt,completed_at AS completedAt FROM nodaltra_agro_case_tasks WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 ORDER BY sort_order,created_at",[a.tenantId,a.locationId,id]);
   const events=await db.query("SELECT event_id AS eventId,event_type AS eventType,payload,actor_id AS actorId,occurred_at AS occurredAt FROM nodaltra_agro_case_events WHERE tenant_id=$1 AND location_id=$2 AND case_id=$3 ORDER BY occurred_at DESC LIMIT 100",[a.tenantId,a.locationId,id]);return {case:q.rows[0],tasks:tasks.rows,events:events.rows};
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
   const q=await db.query("SELECT o.listing_id AS listingId,o.production_lot_id AS productionLotId,l.quality_status AS qualityStatus FROM nodaltra_agro_supply_offers o JOIN nodaltra_agro_lots l ON l.tenant_id=o.seller_tenant_id AND l.location_id=o.seller_location_id AND l.production_lot_id=o.production_lot_id WHERE o.seller_tenant_id=$1 AND o.seller_location_id=$2 AND o.supply_offer_id=$3 AND o.status='draft' FOR UPDATE OF o,l",[a.tenantId,a.locationId,id]);if(!q.rowCount)fail("OFFER_NOT_FOUND","No se encontró la oferta.",404);if(q.rows[0].qualityStatus!=="verified")fail("QUALITY_REVIEW_REQUIRED","Se necesita una inspección de calidad aprobada.",409);
   const evidence=await db.query("SELECT 1 FROM nodaltra_agro_quality_checks WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 AND status='passed' LIMIT 1",[a.tenantId,a.locationId,q.rows[0].productionLotId]);if(!evidence.rowCount)fail("QUALITY_EVIDENCE_REQUIRED","Falta evidencia de inspección aprobada.",409);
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
   const d=await db.query("SELECT status FROM nodaltra_agro_demand_requests WHERE buyer_tenant_id=$1 AND buyer_location_id=$2 AND demand_id=$3 FOR UPDATE",[a.tenantId,a.locationId,id]);if(!d.rowCount)fail("DEMAND_NOT_FOUND","No se encontró la demanda.",404);if(!["open","partially_fulfilled"].includes(d.rows[0].status))fail("DEMAND_NOT_OPEN","La demanda ya no está abierta.",409);
   const q=await db.query("WITH d AS(SELECT * FROM nodaltra_agro_demand_requests WHERE buyer_tenant_id=$1 AND buyer_location_id=$2 AND demand_id=$3),candidates AS(SELECT o.seller_tenant_id,o.seller_location_id,o.supply_offer_id,LEAST(100,(CASE WHEN d.product_code IS NOT NULL AND o.product_code=d.product_code THEN 45 ELSE 35 END)+(CASE WHEN o.quantity_available>=d.quantity_requested-d.quantity_committed-d.quantity_fulfilled THEN 20 ELSE 10 END)+(CASE WHEN d.target_price_minor IS NULL THEN 5 WHEN o.price_minor<=d.target_price_minor THEN 20 ELSE 0 END)+(CASE WHEN o.quality_status='verified' THEN 10 WHEN o.quality_status='conditional' THEN 5 ELSE 0 END)+(CASE WHEN o.state_code=d.destination_state_code THEN 5 ELSE 0 END))::numeric(5,2) AS score,jsonb_build_object('available',o.quantity_available,'offerPriceMinor',o.price_minor,'targetPriceMinor',d.target_price_minor,'qualityStatus',o.quality_status,'sameState',o.state_code=d.destination_state_code) AS breakdown FROM d JOIN nodaltra_agro_supply_offers o ON o.product_category=d.product_category AND o.quantity_unit=d.quantity_unit AND o.currency=d.currency AND(d.product_code IS NULL OR o.product_code=d.product_code) AND o.status='published' AND o.quantity_available>=o.minimum_quantity AND(o.delivery_until IS NULL OR d.delivery_from IS NULL OR o.delivery_until>=d.delivery_from) AND(o.delivery_from IS NULL OR d.delivery_until IS NULL OR o.delivery_from<=d.delivery_until)) INSERT INTO nodaltra_agro_matches(buyer_tenant_id,buyer_location_id,match_id,demand_id,seller_tenant_id,seller_location_id,supply_offer_id,match_score,score_breakdown,status) SELECT $1,$2,gen_random_uuid(),$3,seller_tenant_id,seller_location_id,supply_offer_id,score,breakdown,'suggested' FROM candidates ON CONFLICT(buyer_tenant_id,buyer_location_id,demand_id,supply_offer_id) DO UPDATE SET match_score=EXCLUDED.match_score,score_breakdown=EXCLUDED.score_breakdown,updated_at=now() WHERE nodaltra_agro_matches.status='suggested' RETURNING match_id",[a.tenantId,a.locationId,id]);return {demandId:id,matchesCreated:q.rowCount};
  });return c.json({ok:true,...result});
 });
 r.get("/matches",async c=>c.json({matches:await scoped(c,"agro.read",async(db,a)=>{
  const q=await db.query("SELECT m.match_id AS matchId,m.demand_id AS demandId,m.match_score AS matchScore,m.status,s.product_name AS productName,s.quantity_available AS quantityAvailable,s.minimum_quantity AS minimumQuantity,s.quantity_unit AS quantityUnit,s.price_minor AS priceMinor,s.currency,s.state_code AS stateCode,s.municipality_name AS municipalityName,s.quality_status AS qualityStatus FROM nodaltra_agro_matches m JOIN nodaltra_agro_public_supply s ON s.public_ref=md5('nodaltra-agro-public-supply-v1:'||m.supply_offer_id::text) WHERE m.buyer_tenant_id=$1 AND m.buyer_location_id=$2 ORDER BY m.match_score DESC,m.created_at DESC LIMIT 300",[a.tenantId,a.locationId]);return q.rows;
 })}));

 r.post("/matches/:matchId/orders",async c=>{
  origin(c);const match=uuid(c.req.param("matchId")),x=object(await read(c,8192)),qty=positiveNumber(x.quantity,"cantidad"),key=requiredText(x.idempotencyKey,"clave de idempotencia",180);if(key.length<12)fail("IDEMPOTENCY_REQUIRED","La clave debe tener al menos 12 caracteres.");
  const order=await scoped(c,"agro.manage",async(db,a,u)=>{
   const prior=await db.query("SELECT order_id AS orderId,status,total_minor AS totalMinor,currency FROM nodaltra_b2b_orders WHERE buyer_tenant_id=$1 AND buyer_location_id=$2 AND idempotency_key=$3",[a.tenantId,a.locationId,key]);if(prior.rowCount)return {...prior.rows[0],replayed:true};
   const q=await db.query("SELECT m.demand_id,m.seller_tenant_id,m.seller_location_id,m.supply_offer_id,o.listing_id,o.product_name,o.product_category,o.product_code,o.quantity_unit,o.price_minor,o.currency,o.minimum_quantity,o.quantity_available,o.status AS offer_status,b.title FROM nodaltra_agro_matches m JOIN nodaltra_agro_supply_offers o ON o.seller_tenant_id=m.seller_tenant_id AND o.seller_location_id=m.seller_location_id AND o.supply_offer_id=m.supply_offer_id JOIN nodaltra_b2b_listings b ON b.tenant_id=o.seller_tenant_id AND b.location_id=o.seller_location_id AND b.listing_id=o.listing_id WHERE m.buyer_tenant_id=$1 AND m.buyer_location_id=$2 AND m.match_id=$3 AND m.status='suggested' AND o.status='published' AND b.published=true AND b.status='active' FOR UPDATE OF m",[a.tenantId,a.locationId,match]);
   if(!q.rowCount)fail("MATCH_NOT_AVAILABLE","La coincidencia ya no está disponible.",409);const p=q.rows[0];if(p.seller_tenant_id===a.tenantId)fail("SELF_TRADE_NOT_ALLOWED","No se permite comprar a la misma organización.",409);if(qty<Number(p.minimum_quantity)||qty>Number(p.quantity_available))fail("QUANTITY_NOT_AVAILABLE","La cantidad no está disponible o es inferior al mínimo.",409);
   const d=await db.query("SELECT quantity_requested,quantity_committed,quantity_fulfilled,quantity_unit,currency FROM nodaltra_agro_demand_requests WHERE buyer_tenant_id=$1 AND buyer_location_id=$2 AND demand_id=$3 FOR UPDATE",[a.tenantId,a.locationId,p.demand_id]);if(!d.rowCount||d.rows[0].quantity_unit!==p.quantity_unit||d.rows[0].currency!==p.currency||Number(d.rows[0].quantity_requested)-Number(d.rows[0].quantity_committed)-Number(d.rows[0].quantity_fulfilled)<qty)fail("DEMAND_NO_LONGER_ELIGIBLE","La demanda cambió o ya no admite esta cantidad.",409);
   const orderId=randomUUID(),lineId=randomUUID(),snapshot={title:p.title,productName:p.product_name,category:p.product_category,productCode:p.product_code,unit:p.quantity_unit,priceMinor:p.price_minor,currency:p.currency};
   const created=await db.query("INSERT INTO nodaltra_b2b_orders(buyer_tenant_id,buyer_location_id,seller_tenant_id,seller_location_id,order_id,listing_id,status,item_snapshot,quantity,unit_price_minor,total_minor,currency,idempotency_key,buyer_note,created_by) VALUES($1,$2,$3,$4,$5,$6,'submitted',$7::jsonb,$8,$9,round($8::numeric*$9::numeric)::bigint,$10,$11,$12,$13) RETURNING order_id AS orderId,status,total_minor AS totalMinor,currency",[a.tenantId,a.locationId,p.seller_tenant_id,p.seller_location_id,orderId,p.listing_id,json(snapshot),qty,p.price_minor,p.currency,key,optionalText(x.buyerNote,"nota",1000),u.userId]);
   await db.query("INSERT INTO nodaltra_b2b_order_lines(buyer_tenant_id,buyer_location_id,seller_tenant_id,seller_location_id,order_id,line_id,listing_id,title_snapshot,quantity,unit,unit_price_minor,line_total_minor,currency) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,round($9::numeric*$11::numeric)::bigint,$12)",[a.tenantId,a.locationId,p.seller_tenant_id,p.seller_location_id,orderId,lineId,p.listing_id,p.product_name,qty,p.quantity_unit,p.price_minor,p.currency]);
   const reserve=await db.query("SELECT public.nodaltra_agro_reserve_order($1,$2,$3,$4,$5,$6,$7) AS reservation_id",[a.tenantId,a.locationId,orderId,p.listing_id,qty,p.demand_id,match]);if(!reserve.rows[0]?.reservation_id)fail("RESERVATION_FAILED","No fue posible reservar inventario.",409);
   return {...created.rows[0],reservationId:reserve.rows[0].reservation_id,replayed:false};
  });return c.json({ok:true,order},order.replayed?200:201);
 });

 r.get("/orders",async c=>c.json({orders:await scoped(c,"agro.read",async(db,a)=>{
  const q=await db.query("SELECT order_id AS orderId,buyer_tenant_id=$1 AS isBuyer,status,quantity,unit_price_minor AS unitPriceMinor,total_minor AS totalMinor,currency,item_snapshot AS item,buyer_note AS buyerNote,seller_note AS sellerNote,created_at AS createdAt,decided_at AS decidedAt FROM nodaltra_b2b_orders WHERE(buyer_tenant_id=$1 AND buyer_location_id=$2) OR(seller_tenant_id=$1 AND seller_location_id=$2) ORDER BY created_at DESC LIMIT 300",[a.tenantId,a.locationId]);return q.rows;
 })}));
 r.post("/orders/:orderId/decision",async c=>{
  origin(c);const id=uuid(c.req.param("orderId")),x=object(await read(c,8192)),decision=enumValue(x.decision,["accept","reject"],"decision");
  const order=await scoped(c,"agro.manage",async(db,a,u)=>{
   const q=await db.query("UPDATE nodaltra_b2b_orders SET status=$4,decided_by=$5,decided_at=now(),seller_note=$6,updated_at=now() WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND order_id=$3 AND status='submitted' RETURNING buyer_tenant_id AS buyerTenantId,buyer_location_id AS buyerLocationId,order_id AS orderId,status,total_minor AS totalMinor,currency",[a.tenantId,a.locationId,id,decision==="accept"?"accepted":"rejected",u.userId,optionalText(x.note,"nota",1000)]);if(!q.rowCount)fail("ORDER_NOT_DECIDABLE","La orden no existe o ya fue atendida.",409);if(decision==="reject")await db.query("SELECT public.nodaltra_agro_apply_order_transition($1,$2,$3)",[q.rows[0].buyerTenantId,q.rows[0].buyerLocationId,id]);return q.rows[0];
  });return c.json({ok:true,order});
 });
 r.post("/orders/:orderId/deliver",async c=>{
  origin(c);const id=uuid(c.req.param("orderId")),x=object(await read(c,8192));
  const order=await scoped(c,"agro.manage",async(db,a)=>{
   const q=await db.query("UPDATE nodaltra_b2b_orders SET status='delivered',seller_note=COALESCE($4,seller_note),updated_at=now() WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND order_id=$3 AND status IN('accepted','processing','ready','dispatched') RETURNING order_id AS orderId,status,total_minor AS totalMinor,currency",[a.tenantId,a.locationId,id,optionalText(x.note,"nota",1000)]);if(!q.rowCount)fail("ORDER_NOT_DELIVERABLE","La orden no está lista para registrar la entrega.",409);return q.rows[0];
  });return c.json({ok:true,order});
 });
 r.post("/orders/:orderId/confirm-receipt",async c=>{
  origin(c);const id=uuid(c.req.param("orderId"));
  const order=await scoped(c,"agro.manage",async(db,a)=>{
   const q=await db.query("UPDATE nodaltra_b2b_orders SET status='completed',updated_at=now() WHERE buyer_tenant_id=$1 AND buyer_location_id=$2 AND order_id=$3 AND status='delivered' RETURNING order_id AS orderId,status,total_minor AS totalMinor,currency",[a.tenantId,a.locationId,id]);if(!q.rowCount)fail("RECEIPT_NOT_CONFIRMABLE","No existe una entrega pendiente de confirmación.",409);await db.query("SELECT public.nodaltra_agro_apply_order_transition($1,$2,$3)",[a.tenantId,a.locationId,id]);return q.rows[0];
  });return c.json({ok:true,order,message:"Recepción confirmada; inventario marcado como vendido. La liquidación financiera se registra por separado."});
 });

 return r;
}
