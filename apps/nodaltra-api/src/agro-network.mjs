import { Hono } from "hono";
import { randomUUID, createHash } from "node:crypto";
import { createPgPool, withTransaction } from "./db.mjs";
import { requireOrigin, requireUser } from "./auth.mjs";
import { AuthorizationError, authorizeScope } from "./authorization.mjs";
import { HttpInputError, readJson, scopeHeaders } from "./http.mjs";
import { assertBusinessModelModule } from "../../../packages/nodaltra-business-models/src/index.mjs";

const api=new Hono(), poolFor=env=>createPgPool(env);
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEC=/^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,6})?$/;
const fail=(code,message,status=400)=>{throw new HttpInputError(code,message,status);};
const obj=v=>{if(!v||typeof v!=="object"||Array.isArray(v))fail("INVALID_BODY","El cuerpo debe ser un objeto JSON.");return v;};
const str=(v,n,max=180,opt=false)=>{if(opt&&(v==null||v===""))return null;if(typeof v!=="string"||!v.trim()||v.trim().length>max)fail("INVALID_"+n.toUpperCase(),"Campo "+n+" no válido.");return v.trim();};
const id=(v,n)=>{if(typeof v!=="string"||!ID.test(v))fail("INVALID_"+n.toUpperCase(),"Identificador "+n+" no válido.");return v;};
const qty=(v,n="quantity",positive=true)=>{const x=typeof v==="number"&&Number.isFinite(v)?String(v):v;if(typeof x!=="string"||!DEC.test(x)||(positive&&Number(x)<=0))fail("INVALID_"+n.toUpperCase(),"Cantidad "+n+" no válida.");return x;};
const money=v=>{if(!Number.isSafeInteger(v)||v<0)fail("INVALID_PRICE_MINOR","Precio en centavos no válido.");return v;};
const ccy=v=>{const x=v??"MXN";if(typeof x!=="string"||! /^[A-Z]{3}$/.test(x))fail("INVALID_CURRENCY","Moneda no válida.");return x;};
const st=v=>{const x=str(v,"stateCode",6).toUpperCase();if(!/^MX-[A-Z]{3}$/.test(x))fail("INVALID_STATE_CODE","Usa MX-XXX.");return x;};
const dt=(v,n)=>{if(v==null||v==="")return null;const d=new Date(v);if(Number.isNaN(d.getTime()))fail("INVALID_"+n.toUpperCase(),"Fecha no válida.");return d.toISOString().slice(0,10);};
const js=(v,def)=>JSON.stringify(v==null?def:v);
const totalMinor=(q,p)=>{const [w,f=""]=String(q).split("."),s=1000000n,n=BigInt(w)*s+BigInt((f+"000000").slice(0,6)),t=(n*BigInt(p)+s/2n)/s;if(t>BigInt(Number.MAX_SAFE_INTEGER))fail("AMOUNT_TOO_LARGE","Importe demasiado grande.");return Number(t);};
async function scoped(ctx,permission,module,fn){const env=ctx.env||{},user=await requireUser(ctx,env),scope=scopeHeaders(ctx);if(!scope.tenantId||!scope.locationId)throw new AuthorizationError("SCOPE_REQUIRED","Selecciona una organización y sucursal.",400);return withTransaction(poolFor(env),async client=>{const auth=await authorizeScope(client,{userId:user.userId,tenantId:scope.tenantId,locationId:scope.locationId},permission);const p=await client.query("SELECT profile_json FROM nodaltra_business_model_profiles WHERE tenant_id=$1",[auth.tenantId]);assertBusinessModelModule(p.rows[0]?.profile_json??null,module);return fn(client,auth,user);});}
const origin=ctx=>requireOrigin(ctx,ctx.env||{});

export function scoreAgroOffer(d,o){
 const product=d.product_category===o.product_category&&((d.product_code&&o.product_code&&d.product_code===o.product_code)||String(d.product_name||"").trim().toLowerCase()===String(o.product_name||"").trim().toLowerCase());
 if(!product||d.quantity_unit!==o.quantity_unit||d.currency!==o.currency)return{eligible:false,score:0,breakdown:{product:0,region:0,price:0,quantity:0,delivery:0}};
 const breakdown={product:40,region:0,price:0,quantity:0,delivery:0};
 if(d.destination_municipality_code&&d.destination_municipality_code===o.municipality_code)breakdown.region=25;else if(d.destination_state_code===o.state_code)breakdown.region=10;
 if(d.target_price_minor==null||Number(o.price_minor)<=Number(d.target_price_minor))breakdown.price=15;
 const rem=Math.max(0,Number(d.quantity_requested)-Number(d.quantity_committed||0)-Number(d.quantity_fulfilled||0));
 if(Number(o.quantity_available)>=Math.min(rem,Number(o.minimum_quantity)))breakdown.quantity=10;else if(Number(o.quantity_available)>0)breakdown.quantity=5;
 const overlap=(!d.delivery_until||!o.delivery_from||new Date(o.delivery_from)<=new Date(d.delivery_until))&&(!d.delivery_from||!o.delivery_until||new Date(o.delivery_until)>=new Date(d.delivery_from));
 if(overlap)breakdown.delivery=10;
 return{eligible:true,score:Object.values(breakdown).reduce((a,b)=>a+b,0),breakdown};
}
async function appendTrace(c,a,u,lot,event,details){const locked=await c.query("SELECT production_lot_id FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 FOR UPDATE",[a.tenantId,a.locationId,lot]);if(!locked.rowCount)fail("LOT_NOT_FOUND","Lote no encontrado.",404);const prev=await c.query("SELECT sequence,event_hash FROM nodaltra_agro_traceability_events WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 ORDER BY sequence DESC LIMIT 1",[a.tenantId,a.locationId,lot]);const sequence=Number(prev.rows[0]?.sequence||0)+1,previousHash=prev.rows[0]?.event_hash||null,occurredAt=new Date(),payload=JSON.stringify({tenantId:a.tenantId,locationId:a.locationId,lot,event,sequence,previousHash,actorId:u.userId,occurredAt:occurredAt.toISOString(),details}),hash=createHash("sha256").update(payload).digest("hex");const r=await c.query(`INSERT INTO nodaltra_agro_traceability_events(tenant_id,location_id,traceability_event_id,production_lot_id,sequence,event_type,occurred_at,actor_id,details,previous_hash,event_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11) RETURNING sequence,event_type AS "eventType",occurred_at AS "occurredAt",previous_hash AS "previousHash",event_hash AS "eventHash"`,[a.tenantId,a.locationId,randomUUID(),lot,sequence,event,occurredAt,u.userId,JSON.stringify(details),previousHash,hash]);return r.rows[0];}

api.get("/production-units",async ctx=>ctx.json({productionUnits:await scoped(ctx,"operations.read","agro_production",async(c,a)=>{const r=await c.query("SELECT production_unit_id AS \"productionUnitId\",code,name,unit_type AS \"unitType\",state_code AS \"stateCode\",state_name AS \"stateName\",municipality_code AS \"municipalityCode\",municipality_name AS \"municipalityName\",locality,productive_area AS \"productiveArea\",area_unit AS \"areaUnit\",status FROM nodaltra_agro_production_units WHERE tenant_id=$1 AND location_id=$2 ORDER BY name",[a.tenantId,a.locationId]);return r.rows;})}));
api.post("/production-units",async ctx=>{origin(ctx);const b=obj(await readJson(ctx,16000));const result=await scoped(ctx,"operations.manage","agro_production",async(c,a,u)=>{const types=["farm","ranch","greenhouse","orchard","apiary","dairy","poultry_house","feedlot","aquaculture_farm","packing_house","processing_plant","cold_storage","cooperative_center","warehouse","other"];if(!types.includes(b.unitType))fail("INVALID_UNIT_TYPE","Tipo de unidad no válido.");const r=await c.query("INSERT INTO nodaltra_agro_production_units(tenant_id,location_id,production_unit_id,code,name,unit_type,state_code,state_name,municipality_code,municipality_name,locality,address_snapshot,latitude,longitude,productive_area,area_unit,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16,$17) RETURNING production_unit_id AS \"productionUnitId\",code,name,unit_type AS \"unitType\",state_code AS \"stateCode\",municipality_code AS \"municipalityCode\",status",[a.tenantId,a.locationId,randomUUID(),str(b.code,"code",64),str(b.name,"name"),b.unitType,st(b.stateCode),str(b.stateName,"stateName",100),str(b.municipalityCode,"municipalityCode",6,true),str(b.municipalityName,"municipalityName",120,true),str(b.locality,"locality",120,true),js(b.address,{}),b.latitude==null?null:Number(b.latitude),b.longitude==null?null:Number(b.longitude),b.productiveArea==null?null:qty(b.productiveArea,"productiveArea",false),b.areaUnit??null,u.userId]);return r.rows[0];});return ctx.json({ok:true,productionUnit:result},201);});
api.get("/cycles",async ctx=>ctx.json({cycles:await scoped(ctx,"operations.read","agro_production",async(c,a)=>{const r=await c.query("SELECT production_cycle_id AS \"productionCycleId\",production_unit_id AS \"productionUnitId\",cycle_type AS \"cycleType\",product_category AS \"productCategory\",product_code AS \"productCode\",product_name AS \"productName\",species_name AS \"speciesName\",starts_on AS \"startsOn\",expected_ends_on AS \"expectedEndsOn\",planned_quantity::text AS \"plannedQuantity\",quantity_unit AS \"quantityUnit\",status FROM nodaltra_agro_production_cycles WHERE tenant_id=$1 AND location_id=$2 ORDER BY starts_on DESC",[a.tenantId,a.locationId]);return r.rows;})}));
api.post("/cycles",async ctx=>{origin(ctx);const b=obj(await readJson(ctx,12000));const result=await scoped(ctx,"operations.manage","agro_production",async(c,a,u)=>{const kinds=["crop","livestock","apiculture","aquaculture","mixed","processing"],cats=["crop","livestock","dairy","eggs","honey","aquaculture","processed","inputs","feed","other"];if(!kinds.includes(b.cycleType)||!cats.includes(b.productCategory))fail("INVALID_CYCLE","Tipo o categoría de ciclo inválido.");const unit=id(b.productionUnitId,"productionUnitId"),valid=await c.query("SELECT 1 FROM nodaltra_agro_production_units WHERE tenant_id=$1 AND location_id=$2 AND production_unit_id=$3 AND status='active'",[a.tenantId,a.locationId,unit]);if(!valid.rowCount)fail("PRODUCTION_UNIT_NOT_FOUND","Unidad productiva no encontrada.",404);const r=await c.query("INSERT INTO nodaltra_agro_production_cycles(tenant_id,location_id,production_cycle_id,production_unit_id,cycle_type,product_category,product_code,product_name,species_code,species_name,variety_or_breed,production_system,cycle_label,starts_on,expected_ends_on,planned_quantity,quantity_unit,area_planted,created_by,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'active') RETURNING production_cycle_id AS \"productionCycleId\",product_name AS \"productName\",status",[a.tenantId,a.locationId,randomUUID(),unit,b.cycleType,b.productCategory,str(b.productCode,"productCode",80,true),str(b.productName,"productName"),str(b.speciesCode,"speciesCode",80,true),str(b.speciesName,"speciesName",120,true),str(b.varietyOrBreed,"varietyOrBreed",120,true),b.productionSystem??"conventional",str(b.cycleLabel,"cycleLabel",120,true),dt(b.startsOn||new Date().toISOString(),"startsOn"),dt(b.expectedEndsOn,"expectedEndsOn"),b.plannedQuantity==null?null:qty(b.plannedQuantity,"plannedQuantity",false),str(b.quantityUnit,"quantityUnit",40),b.areaPlanted==null?null:qty(b.areaPlanted,"areaPlanted",false),u.userId]);return r.rows[0];});return ctx.json({ok:true,cycle:result},201);});
api.get("/lots",async ctx=>ctx.json({lots:await scoped(ctx,"operations.read","agro_production",async(c,a)=>{const r=await c.query("SELECT production_lot_id AS \"productionLotId\",production_unit_id AS \"productionUnitId\",production_cycle_id AS \"productionCycleId\",lot_code AS \"lotCode\",product_category AS \"productCategory\",product_code AS \"productCode\",product_name AS \"productName\",quantity_produced::text AS \"quantityProduced\",quantity_available::text AS \"quantityAvailable\",quantity_reserved::text AS \"quantityReserved\",quantity_sold::text AS \"quantitySold\",quantity_lost::text AS \"quantityLost\",quantity_unit AS \"quantityUnit\",currency,harvest_on AS \"harvestOn\",best_before AS \"bestBefore\",quality_status AS \"qualityStatus\",status,state_code AS \"stateCode\",municipality_name AS \"municipalityName\" FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 ORDER BY created_at DESC",[a.tenantId,a.locationId]);return r.rows;})}));
api.post("/lots",async ctx=>{origin(ctx);const b=obj(await readJson(ctx,16000));const result=await scoped(ctx,"operations.manage","agro_production",async(c,a,u)=>{const cats=["crop","livestock","dairy","eggs","honey","aquaculture","processed","inputs","feed","other"];if(!cats.includes(b.productCategory))fail("INVALID_PRODUCT_CATEGORY","Categoría no válida.");const unit=id(b.productionUnitId,"productionUnitId"),ur=await c.query("SELECT state_code,municipality_code,municipality_name FROM nodaltra_agro_production_units WHERE tenant_id=$1 AND location_id=$2 AND production_unit_id=$3 AND status='active'",[a.tenantId,a.locationId,unit]);if(!ur.rowCount)fail("PRODUCTION_UNIT_NOT_FOUND","Unidad no encontrada.",404);const cycle=b.productionCycleId?id(b.productionCycleId,"productionCycleId"):null;if(cycle){const cr=await c.query("SELECT 1 FROM nodaltra_agro_production_cycles WHERE tenant_id=$1 AND location_id=$2 AND production_cycle_id=$3 AND production_unit_id=$4",[a.tenantId,a.locationId,cycle,unit]);if(!cr.rowCount)fail("PRODUCTION_CYCLE_NOT_FOUND","Ciclo no pertenece a la unidad.",404);}const produced=qty(b.quantityProduced,"quantityProduced"),lotId=randomUUID(),urow=ur.rows[0];const r=await c.query("INSERT INTO nodaltra_agro_lots(tenant_id,location_id,production_lot_id,production_unit_id,production_cycle_id,lot_code,product_category,product_code,product_name,species_name,variety_or_breed,quantity_produced,quantity_available,quantity_unit,indicative_price_minor,currency,produced_on,harvest_on,best_before,state_code,municipality_code,municipality_name,attributes,certifications,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22::jsonb,$23::jsonb,$24) RETURNING production_lot_id AS \"productionLotId\",lot_code AS \"lotCode\",product_name AS \"productName\",quantity_available::text AS \"quantityAvailable\",quantity_unit AS \"quantityUnit\",status",[a.tenantId,a.locationId,lotId,unit,cycle,str(b.lotCode,"lotCode",100),b.productCategory,str(b.productCode,"productCode",80,true),str(b.productName,"productName"),str(b.speciesName,"speciesName",120,true),str(b.varietyOrBreed,"varietyOrBreed",120,true),produced,str(b.quantityUnit,"quantityUnit",40),b.indicativePriceMinor==null?null:money(b.indicativePriceMinor),ccy(b.currency),dt(b.producedOn,"producedOn"),dt(b.harvestOn,"harvestOn"),dt(b.bestBefore,"bestBefore"),urow.state_code,urow.municipality_code,urow.municipality_name,js(b.attributes,{}),js(b.certifications,[]),u.userId]);await appendTrace(c,a,u,lotId,"created",{lotCode:b.lotCode,quantity:produced,unit:b.quantityUnit});return r.rows[0];});return ctx.json({ok:true,lot:result},201);});
api.post("/lots/:lotId/losses",async ctx=>{origin(ctx);const b=obj(await readJson(ctx,12000));const result=await scoped(ctx,"operations.manage","agro_production",async(c,a,u)=>{const lot=id(ctx.req.param("lotId"),"lotId"),q=qty(b.quantity,"quantity"),key=str(b.idempotencyKey,"idempotencyKey",180),prior=await c.query("SELECT loss_event_id AS \"lossEventId\",quantity::text FROM nodaltra_agro_loss_events WHERE tenant_id=$1 AND location_id=$2 AND idempotency_key=$3",[a.tenantId,a.locationId,key]);if(prior.rowCount)return{...prior.rows[0],replayed:true};const lr=await c.query("SELECT quantity_available::text,quantity_unit FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 FOR UPDATE",[a.tenantId,a.locationId,lot]);if(!lr.rowCount)fail("LOT_NOT_FOUND","Lote no encontrado.",404);if(lr.rows[0].quantity_unit!==str(b.quantityUnit,"quantityUnit",40))fail("UNIT_MISMATCH","Unidad distinta a la del lote.",409);const offered=await c.query("SELECT COALESCE(sum(quantity_available),0)::text q FROM nodaltra_agro_supply_offers WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND production_lot_id=$3 AND status IN ('draft','published','paused')",[a.tenantId,a.locationId,lot]);if(Number(q)>Number(lr.rows[0].quantity_available)-Number(offered.rows[0].q))fail("LOT_QUANTITY_COMMITTED","Primero reduce ofertas que comprometen este volumen.",409);const inserted=await c.query("INSERT INTO nodaltra_agro_loss_events(tenant_id,location_id,loss_event_id,production_lot_id,event_type,quantity,quantity_unit,estimated_value_minor,currency,root_cause,corrective_action,occurred_at,evidence,idempotency_key,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15) RETURNING loss_event_id AS \"lossEventId\",quantity::text",[a.tenantId,a.locationId,randomUUID(),lot,b.eventType||"other",q,b.quantityUnit,b.estimatedValueMinor==null?null:money(b.estimatedValueMinor),ccy(b.currency),str(b.rootCause,"rootCause",500,true),str(b.correctiveAction,"correctiveAction",500,true),dt(b.occurredAt||new Date().toISOString(),"occurredAt"),js(b.evidence,[]),key,u.userId]);const updated=await c.query("UPDATE nodaltra_agro_lots SET quantity_available=quantity_available-$4::numeric,quantity_lost=quantity_lost+$4::numeric,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 RETURNING quantity_available::text,quantity_lost::text",[a.tenantId,a.locationId,lot,q]);await appendTrace(c,a,u,lot,"loss_recorded",{lossEventId:inserted.rows[0].lossEventId,quantity:q,eventType:b.eventType||"other"});return{...inserted.rows[0],quantityAvailable:updated.rows[0].quantity_available,quantityLost:updated.rows[0].quantity_lost,replayed:false};});return ctx.json({ok:true,loss:result},201);});
api.post("/lots/:lotId/quality-checks",async ctx=>{origin(ctx);const b=obj(await readJson(ctx,16000));const result=await scoped(ctx,"operations.manage","agro_traceability",async(c,a,u)=>{const lot=id(ctx.req.param("lotId"),"lotId");if(!["passed","failed","conditional","pending"].includes(b.status))fail("INVALID_QUALITY_STATUS","Resultado de calidad no válido.");const check=await c.query(`INSERT INTO nodaltra_agro_quality_checks(
tenant_id,location_id,quality_check_id,production_lot_id,check_type,status,checked_by,method,results,evidence,notes
) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11)
RETURNING quality_check_id AS "qualityCheckId",check_type AS "checkType",status,checked_at AS "checkedAt"`,[a.tenantId,a.locationId,randomUUID(),lot,str(b.checkType,"checkType",80),b.status,u.userId,str(b.method,"method",180,true),js(b.results,{}),js(b.evidence,[]),str(b.notes,"notes",1000,true)]);const qs=b.status==="passed"?"verified":b.status==="failed"?"rejected":b.status;await c.query("UPDATE nodaltra_agro_lots SET quality_status=$4,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3",[a.tenantId,a.locationId,lot,qs]);await appendTrace(c,a,u,lot,"quality_checked",{qualityCheckId:check.rows[0].qualityCheckId,status:b.status});return check.rows[0];});return ctx.json({ok:true,qualityCheck:result},201);});
api.get("/lots/:lotId/traceability",async ctx=>ctx.json({events:await scoped(ctx,"operations.read","agro_traceability",async(c,a)=>{const lot=id(ctx.req.param("lotId"),"lotId"),r=await c.query("SELECT sequence,event_type AS \"eventType\",occurred_at AS \"occurredAt\",actor_id AS \"actorId\",details,previous_hash AS \"previousHash\",event_hash AS \"eventHash\" FROM nodaltra_agro_traceability_events WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 ORDER BY sequence",[a.tenantId,a.locationId,lot]);return r.rows;})}));
api.post("/lots/:lotId/traceability",async ctx=>{origin(ctx);const b=obj(await readJson(ctx,12000));const r=await scoped(ctx,"operations.manage","agro_traceability",async(c,a,u)=>{const lot=id(ctx.req.param("lotId"),"lotId"),allowed=["harvested","processed","packed","stored","temperature_recorded","shipped","received","transferred","recalled","note"];if(!allowed.includes(b.eventType))fail("INVALID_TRACE_EVENT","Tipo de evento no permitido.");return appendTrace(c,a,u,lot,b.eventType,b.details||{});});return ctx.json({ok:true,event:r},201);});

api.get("/offers",async ctx=>ctx.json({offers:await scoped(ctx,"b2b.read","agro_marketplace",async(c)=>{const clauses=["o.status='published'","o.quantity_available>0","l.published=true","l.status='active'"],params=[];if(ctx.req.query("state")){params.push(st(ctx.req.query("state")));clauses.push("o.state_code=$"+params.length);}if(ctx.req.query("category")){params.push(str(ctx.req.query("category"),"category",40));clauses.push("o.product_category=$"+params.length);}if(ctx.req.query("q")){params.push("%"+ctx.req.query("q").slice(0,100)+"%");clauses.push("(o.product_name ILIKE $"+params.length+" OR l.title ILIKE $"+params.length+")");}const r=await c.query("SELECT o.product_category AS \"productCategory\",o.product_code AS \"productCode\",o.product_name AS \"productName\",o.quantity_available::text AS \"quantityAvailable\",o.minimum_quantity::text AS \"minimumQuantity\",o.quantity_unit AS \"quantityUnit\",o.price_minor AS \"priceMinor\",o.currency,o.state_code AS \"stateCode\",o.municipality_name AS \"municipalityName\",o.region_label AS region,o.quality_status AS \"qualityStatus\",o.delivery_from AS \"deliveryFrom\",o.delivery_until AS \"deliveryUntil\",o.certifications,l.title,l.description FROM nodaltra_agro_supply_offers o JOIN nodaltra_b2b_listings l ON l.tenant_id=o.seller_tenant_id AND l.location_id=o.seller_location_id AND l.listing_id=o.listing_id WHERE "+clauses.join(" AND ")+" ORDER BY o.updated_at DESC LIMIT 250",params);return r.rows;})}));
api.post("/offers",async ctx=>{origin(ctx);const b=obj(await readJson(ctx,16000));const offer=await scoped(ctx,"b2b.manage","agro_marketplace",async(c,a,u)=>{const lot=id(b.productionLotId,"productionLotId"),q=qty(b.quantity,"quantity"),min=qty(b.minimumQuantity??"1","minimumQuantity"),lr=await c.query("SELECT * FROM nodaltra_agro_lots WHERE tenant_id=$1 AND location_id=$2 AND production_lot_id=$3 FOR UPDATE",[a.tenantId,a.locationId,lot]);if(!lr.rowCount)fail("LOT_NOT_FOUND","Lote no encontrado.",404);const allocated=await c.query("SELECT COALESCE(sum(quantity_available),0)::text q FROM nodaltra_agro_supply_offers WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND production_lot_id=$3 AND status IN ('draft','published','paused')",[a.tenantId,a.locationId,lot]);if(Number(q)>Number(lr.rows[0].quantity_available)-Number(allocated.rows[0].q))fail("LOT_ALREADY_OFFERED","El volumen ya está comprometido en otras ofertas.",409);if(Number(min)>Number(q))fail("INVALID_MINIMUM_QUANTITY","La compra mínima supera el volumen ofertado.");const offerId=randomUUID(),listingId=randomUUID(),publish=b.publish===true,price=money(b.priceMinor),ccy=currency(b.currency||lr.rows[0].currency),lotRow=lr.rows[0];await c.query("INSERT INTO nodaltra_b2b_listings(tenant_id,location_id,listing_id,title,description,category,unit,price_minor,currency,minimum_quantity,available_quantity,region,information_status,status,published,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)",[a.tenantId,a.locationId,listingId,str(b.title||lotRow.product_name,"title",180),str(b.description,"description",2000,true)||"",lotRow.product_category,lotRow.quantity_unit,price,ccy,min,q,lotRow.municipality_name||lotRow.state_code,lotRow.quality_status==="verified"?"verified":"pending",publish?"active":"draft",publish,u.userId]);const ins=await c.query("INSERT INTO nodaltra_agro_supply_offers(seller_tenant_id,seller_location_id,supply_offer_id,production_lot_id,listing_id,product_category,product_code,product_name,quantity_offered,quantity_available,minimum_quantity,quantity_unit,price_minor,currency,state_code,municipality_code,municipality_name,region_label,quality_status,delivery_from,delivery_until,certifications,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22) RETURNING supply_offer_id AS \"supplyOfferId\",listing_id AS \"listingId\",status,quantity_available::text AS \"quantityAvailable\"",[a.tenantId,a.locationId,offerId,lot,listingId,lotRow.product_category,lotRow.product_code,lotRow.product_name,q,min,lotRow.quantity_unit,price,ccy,lotRow.state_code,lotRow.municipality_code,lotRow.municipality_name,str(b.region,"region",120,true),lotRow.quality_status,dt(b.deliveryFrom,"deliveryFrom"),dt(b.deliveryUntil,"deliveryUntil"),js(b.certifications,[]),publish?"published":"draft"]);return ins.rows[0];});return ctx.json({ok:true,offer},201);});
api.post("/offers/:offerId/publish",async ctx=>{origin(ctx);const offer=await scoped(ctx,"b2b.manage","agro_marketplace",async(c,a)=>{const oid=id(ctx.req.param("offerId"),"offerId"),r=await c.query("SELECT listing_id,quantity_available FROM nodaltra_agro_supply_offers WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND supply_offer_id=$3 FOR UPDATE",[a.tenantId,a.locationId,oid]);if(!r.rowCount)fail("OFFER_NOT_FOUND","Oferta no encontrada.",404);if(Number(r.rows[0].quantity_available)<=0)fail("OFFER_EMPTY","Oferta sin disponibilidad.",409);await c.query("UPDATE nodaltra_agro_supply_offers SET status='published',updated_at=now() WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND supply_offer_id=$3",[a.tenantId,a.locationId,oid]);await c.query("UPDATE nodaltra_b2b_listings SET published=true,status='active',updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND listing_id=$3",[a.tenantId,a.locationId,r.rows[0].listing_id]);return{supplyOfferId:oid,status:"published"};});return ctx.json({ok:true,offer});});
api.post("/demand",async ctx=>{origin(ctx);const b=obj(await readJson(ctx,12000));const demand=await scoped(ctx,"b2b.manage","agro_marketplace",async(c,a,u)=>{const cats=["crop","livestock","dairy","eggs","honey","aquaculture","processed","inputs","feed","other"];if(!cats.includes(b.productCategory))fail("INVALID_PRODUCT_CATEGORY","Categoría no válida.");const r=await c.query("INSERT INTO nodaltra_agro_demand_requests(buyer_tenant_id,buyer_location_id,demand_id,product_category,product_code,product_name,quantity_requested,quantity_unit,target_price_minor,currency,destination_state_code,destination_municipality_code,destination_municipality_name,delivery_from,delivery_until,quality_requirements,visibility,notes,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17,$18,$19) RETURNING demand_id AS \"demandId\",product_name AS \"productName\",quantity_requested::text AS \"quantityRequested\",quantity_unit AS \"quantityUnit\",status,visibility",[a.tenantId,a.locationId,randomUUID(),b.productCategory,str(b.productCode,"productCode",80,true),str(b.productName,"productName"),qty(b.quantity,"quantity"),str(b.quantityUnit,"quantityUnit",40),b.targetPriceMinor==null?null:money(b.targetPriceMinor),ccy(b.currency),st(b.destinationStateCode),str(b.destinationMunicipalityCode,"destinationMunicipalityCode",6,true),str(b.destinationMunicipalityName,"destinationMunicipalityName",120,true),dt(b.deliveryFrom,"deliveryFrom"),dt(b.deliveryUntil,"deliveryUntil"),js(b.qualityRequirements,{}),b.visibility==="public"?"public":"private",str(b.notes,"notes",1000,true),u.userId]);return r.rows[0];});return ctx.json({ok:true,demand},201);});
api.get("/demand",async ctx=>ctx.json({demands:await scoped(ctx,"b2b.read","agro_marketplace",async(c,a)=>{const r=await c.query("SELECT demand_id AS \"demandId\",product_category AS \"productCategory\",product_code AS \"productCode\",product_name AS \"productName\",quantity_requested::text AS \"quantityRequested\",quantity_committed::text AS \"quantityCommitted\",quantity_fulfilled::text AS \"quantityFulfilled\",quantity_unit AS \"quantityUnit\",target_price_minor AS \"targetPriceMinor\",currency,destination_state_code AS \"destinationStateCode\",destination_municipality_name AS \"destinationMunicipalityName\",delivery_from AS \"deliveryFrom\",delivery_until AS \"deliveryUntil\",quality_requirements AS \"qualityRequirements\",visibility,status,created_at AS \"createdAt\" FROM nodaltra_agro_demand_requests WHERE status IN ('open','partially_fulfilled') AND (visibility='public' OR (buyer_tenant_id=$1 AND buyer_location_id=$2)) ORDER BY created_at DESC LIMIT 250",[a.tenantId,a.locationId]);return r.rows;})}));
api.get("/demand/:demandId/matches",async ctx=>{const matches=await scoped(ctx,"b2b.read","agro_marketplace",async(c,a)=>{const did=id(ctx.req.param("demandId"),"demandId"),dr=await c.query("SELECT * FROM nodaltra_agro_demand_requests WHERE buyer_tenant_id=$1 AND buyer_location_id=$2 AND demand_id=$3",[a.tenantId,a.locationId,did]);if(!dr.rowCount)fail("DEMAND_NOT_FOUND","Demanda no encontrada.",404);const d=dr.rows[0],or=await c.query("SELECT o.*,l.title FROM nodaltra_agro_supply_offers o JOIN nodaltra_b2b_listings l ON l.tenant_id=o.seller_tenant_id AND l.location_id=o.seller_location_id AND l.listing_id=o.listing_id WHERE o.status='published' AND o.quantity_available>0 AND l.published=true AND l.status='active' AND o.product_category=$1 AND o.quantity_unit=$2 AND o.currency=$3 ORDER BY o.updated_at DESC LIMIT 500",[d.product_category,d.quantity_unit,d.currency]);const ranked=or.rows.map(o=>({...o,...scoreAgroOffer(d,o)})).filter(o=>o.eligible&&o.score>0).sort((x,y)=>y.score-x.score||Number(x.price_minor)-Number(y.price_minor)),saved=[];for(const o of ranked){const r=await c.query("INSERT INTO nodaltra_agro_matches(buyer_tenant_id,buyer_location_id,match_id,demand_id,seller_tenant_id,seller_location_id,supply_offer_id,match_score,score_breakdown,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,'suggested') ON CONFLICT(buyer_tenant_id,buyer_location_id,demand_id,supply_offer_id) DO UPDATE SET match_score=EXCLUDED.match_score,score_breakdown=EXCLUDED.score_breakdown,updated_at=now() WHERE nodaltra_agro_matches.status='suggested' RETURNING match_id AS \"matchId\",match_score AS \"matchScore\",score_breakdown AS \"scoreBreakdown\",status",[a.tenantId,a.locationId,randomUUID(),did,o.seller_tenant_id,o.seller_location_id,o.supply_offer_id,o.score,JSON.stringify(o.breakdown)]);if(r.rowCount)saved.push({...r.rows[0],productName:o.product_name,quantityAvailable:o.quantity_available,quantityUnit:o.quantity_unit,priceMinor:o.price_minor,currency:o.currency,stateCode:o.state_code,municipalityName:o.municipality_name,qualityStatus:o.quality_status,title:o.title});}return saved;});return ctx.json({matches});});
api.post("/matches/:matchId/order",async ctx=>{
  origin(ctx);
  const b=obj(await readJson(ctx,8192));
  const order=await scoped(ctx,"b2b.manage","agro_marketplace",async(c,a,u)=>{
    const mid=id(ctx.req.param("matchId"),"matchId");
    const key=str(b.idempotencyKey,"idempotencyKey",180);
    const prior=await c.query(
      "SELECT order_id AS \"orderId\",status,total_minor AS \"totalMinor\" FROM nodaltra_b2b_orders WHERE buyer_tenant_id=$1 AND buyer_location_id=$2 AND idempotency_key=$3",
      [a.tenantId,a.locationId,key]
    );
    if(prior.rowCount)return{...prior.rows[0],replayed:true};
    const mr=await c.query(
      "SELECT m.demand_id,m.seller_tenant_id,m.seller_location_id,m.supply_offer_id,o.listing_id,o.quantity_available,o.minimum_quantity,o.quantity_unit,o.price_minor,o.currency,o.product_code,o.product_category,l.title,l.unit FROM nodaltra_agro_matches m JOIN nodaltra_agro_supply_offers o ON o.seller_tenant_id=m.seller_tenant_id AND o.seller_location_id=m.seller_location_id AND o.supply_offer_id=m.supply_offer_id JOIN nodaltra_b2b_listings l ON l.tenant_id=o.seller_tenant_id AND l.location_id=o.seller_location_id AND l.listing_id=o.listing_id WHERE m.buyer_tenant_id=$1 AND m.buyer_location_id=$2 AND m.match_id=$3 AND m.status='suggested' AND o.status='published' AND o.quantity_available>0 AND l.published=true AND l.status='active' FOR UPDATE OF m,o,l",
      [a.tenantId,a.locationId,mid]
    );
    if(!mr.rowCount)fail("MATCH_NOT_AVAILABLE","La oferta ya no está disponible.",409);
    const m=mr.rows[0];
    if(m.seller_tenant_id===a.tenantId)fail("SELF_TRADE_NOT_ALLOWED","No puedes comprarte a ti mismo.",409);
    const dr=await c.query(
      "SELECT quantity_requested,quantity_committed,quantity_fulfilled,quantity_unit FROM nodaltra_agro_demand_requests WHERE buyer_tenant_id=$1 AND buyer_location_id=$2 AND demand_id=$3 FOR UPDATE",
      [a.tenantId,a.locationId,m.demand_id]
    );
    if(!dr.rowCount)fail("DEMAND_NOT_FOUND","Demanda no encontrada.",404);
    const remaining=Math.max(0,Number(dr.rows[0].quantity_requested)-Number(dr.rows[0].quantity_committed)-Number(dr.rows[0].quantity_fulfilled));
    const q=b.quantity==null?String(Math.min(remaining,Number(m.quantity_available))):qty(b.quantity,"quantity");
    if(Number(q)<Number(m.minimum_quantity)||Number(q)>Number(m.quantity_available)||dr.rows[0].quantity_unit!==m.quantity_unit)fail("INVALID_ORDER_QUANTITY","Cantidad no cumple mínimo, disponibilidad o unidad.",409);
    const sum=totalMinor(q,Number(m.price_minor)),oid=randomUUID();
    const created=await c.query(
      "INSERT INTO nodaltra_b2b_orders(buyer_tenant_id,buyer_location_id,seller_tenant_id,seller_location_id,order_id,listing_id,status,item_snapshot,quantity,unit_price_minor,total_minor,currency,idempotency_key,buyer_note,created_by) VALUES($1,$2,$3,$4,$5,$6,'submitted',$7::jsonb,$8,$9,$10,$11,$12,$13,$14) RETURNING order_id AS \"orderId\",status,total_minor AS \"totalMinor\",currency,created_at AS \"createdAt\"",
      [a.tenantId,a.locationId,m.seller_tenant_id,m.seller_location_id,oid,m.listing_id,JSON.stringify({title:m.title,unit:m.unit,productCode:m.product_code,productCategory:m.product_category}),q,m.price_minor,sum,m.currency,key,str(b.note,"note",1000,true),u.userId]
    );
    await c.query(
      "INSERT INTO nodaltra_b2b_order_lines(buyer_tenant_id,buyer_location_id,seller_tenant_id,seller_location_id,order_id,line_id,listing_id,title_snapshot,quantity,unit,unit_price_minor,line_total_minor,currency) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)",
      [a.tenantId,a.locationId,m.seller_tenant_id,m.seller_location_id,oid,randomUUID(),m.listing_id,m.title,q,m.unit,m.price_minor,sum,m.currency]
    );
    await c.query(
      "INSERT INTO nodaltra_b2b_order_events(actor_tenant_id,actor_location_id,event_id,order_id,buyer_tenant_id,buyer_location_id,event_type,actor_id,details) VALUES($1,$2,$3,$4,$1,$2,'submitted',$5,'{}'::jsonb)",
      [a.tenantId,a.locationId,randomUUID(),oid,u.userId]
    );
    const reserved=await c.query(
      "SELECT public.nodaltra_agro_reserve_order($1,$2,$3,$4,$5,$6,$7) AS reservation_id",
      [a.tenantId,a.locationId,oid,m.listing_id,q,m.demand_id,mid]
    );
    return{...created.rows[0],reservationId:reserved.rows[0].reservation_id,replayed:false};
  });
  return ctx.json({ok:true,order},order.replayed?200:201);
});
buyer_tenant_id,buyer_location_id,seller_tenant_id,seller_location_id,order_id,listing_id,status,item_snapshot,
quantity,unit_price_minor,total_minor,currency,idempotency_key,buyer_note,created_by
) VALUES($1,$2,$3,$4,$5,$6,'submitted',$7::jsonb,$8,$9,$10,$11,$12,$13,$14)
RETURNING order_id AS "orderId",status,total_minor AS "totalMinor",currency,created_at AS "createdAt"`,
[a.tenantId,a.locationId,m.seller_tenant_id,m.seller_location_id,oid,m.listing_id,
 JSON.stringify({title:m.title,unit:m.unit,productCode:m.product_code,productCategory:m.product_category}),
 q,m.price_minor,sum,m.currency,key,str(b.note,"note",1000,true),u.userId]);await c.query("INSERT INTO nodaltra_b2b_order_lines(buyer_tenant_id,buyer_location_id,seller_tenant_id,seller_location_id,order_id,line_id,listing_id,title_snapshot,quantity,unit,unit_price_minor,line_total_minor,currency) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)",[a.tenantId,a.locationId,m.seller_tenant_id,m.seller_location_id,oid,randomUUID(),m.listing_id,m.title,q,m.unit,m.price_minor,sum,m.currency]);await c.query("INSERT INTO nodaltra_b2b_order_events(actor_tenant_id,actor_location_id,event_id,order_id,buyer_tenant_id,buyer_location_id,event_type,actor_id,details) VALUES($1,$2,$3,$4,$1,$2,'submitted',$5,'{}'::jsonb)",[a.tenantId,a.locationId,randomUUID(),oid,u.userId]);const reserved=await c.query("SELECT public.nodaltra_agro_reserve_order($1,$2,$3,$4,$5,$6,$7) AS reservation_id",[a.tenantId,a.locationId,oid,m.listing_id,q,m.demand_id,mid]);return{...created.rows[0],reservationId:reserved.rows[0].reservation_id,replayed:false};});return ctx.json({ok:true,order},order.replayed?200:201);});


api.get("/fulfillments",async ctx=>ctx.json({fulfillments:await scoped(ctx,"b2b.read","agro_marketplace",async(c,a)=>{
  const r=await c.query(
    "SELECT fulfillment_id AS \"fulfillmentId\",order_id AS \"orderId\",product_name AS \"productName\",lot_code AS \"lotCode\",quantity::text AS quantity,quantity_unit AS \"quantityUnit\",tracking_number AS \"trackingNumber\",expected_delivery_at AS \"expectedDeliveryAt\",status,created_at AS \"createdAt\" FROM nodaltra_agro_fulfillments WHERE (seller_tenant_id=$1 AND seller_location_id=$2) OR (buyer_tenant_id=$1 AND buyer_location_id=$2) ORDER BY created_at DESC LIMIT 250",
    [a.tenantId,a.locationId]
  );
  return r.rows;
})}));
api.post("/fulfillments",async ctx=>{
  origin(ctx);
  const b=obj(await readJson(ctx,8192));
  const fulfillment=await scoped(ctx,"b2b.manage","agro_marketplace",async(c,a,u)=>{
    const orderId=id(b.orderId,"orderId"),shipmentId=id(b.shipmentId,"shipmentId");
    const q=qty(b.quantity,"quantity"),key=str(b.idempotencyKey,"idempotencyKey",180);
    const prior=await c.query(
      "SELECT fulfillment_id AS \"fulfillmentId\",status FROM nodaltra_agro_fulfillments WHERE seller_tenant_id=$1 AND seller_location_id=$2 AND idempotency_key=$3",
      [a.tenantId,a.locationId,key]
    );
    if(prior.rowCount)return{...prior.rows[0],replayed:true};
    const reservation=await c.query(
      "SELECT r.reservation_id,r.buyer_tenant_id,r.buyer_location_id,r.seller_tenant_id,r.seller_location_id,r.production_lot_id,r.quantity::text AS reserved_quantity,r.status,o.status AS order_status,l.lot_code,l.product_name,l.quantity_unit FROM nodaltra_agro_order_reservations r JOIN nodaltra_b2b_orders o ON o.buyer_tenant_id=r.buyer_tenant_id AND o.buyer_location_id=r.buyer_location_id AND o.order_id=r.order_id JOIN nodaltra_agro_lots l ON l.tenant_id=r.seller_tenant_id AND l.location_id=r.seller_location_id AND l.production_lot_id=r.production_lot_id WHERE r.seller_tenant_id=$1 AND r.seller_location_id=$2 AND r.order_id=$3 FOR UPDATE OF r",
      [a.tenantId,a.locationId,orderId]
    );
    if(!reservation.rowCount)fail("RESERVATION_NOT_FOUND","No existe una reserva de Agro para este pedido.",404);
    const r=reservation.rows[0];
    if(r.status!=="reserved"||!["accepted","processing","ready","dispatched","delivered"].includes(r.order_status))fail("ORDER_NOT_READY_FOR_FULFILLMENT","El vendedor debe aceptar el pedido antes de despacharlo.",409);
    if(r.quantity_unit!==str(b.quantityUnit||r.quantity_unit,"quantityUnit",40))fail("UNIT_MISMATCH","La unidad no coincide con el lote.",409);
    if(Number(q)>Number(r.reserved_quantity))fail("FULFILLMENT_QUANTITY_INVALID","La cantidad excede la reserva.",409);
    const shipment=await c.query(
      "SELECT shipment_id,tracking_number,expected_delivery_at FROM nodaltra_shipments WHERE tenant_id=$1 AND location_id=$2 AND shipment_id=$3 AND source_type='b2b_order' AND source_id=$4 AND direction='outbound' AND status='ready'",
      [a.tenantId,a.locationId,shipmentId,orderId]
    );
    if(!shipment.rowCount)fail("SHIPMENT_NOT_READY","El envío debe pertenecer al pedido y estar listo para despacho.",409);
    const inserted=await c.query(
      "INSERT INTO nodaltra_agro_fulfillments(seller_tenant_id,seller_location_id,fulfillment_id,buyer_tenant_id,buyer_location_id,order_id,reservation_id,production_lot_id,shipment_id,product_name,lot_code,quantity,quantity_unit,tracking_number,expected_delivery_at,idempotency_key,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING fulfillment_id AS \"fulfillmentId\",order_id AS \"orderId\",product_name AS \"productName\",lot_code AS \"lotCode\",quantity::text AS quantity,quantity_unit AS \"quantityUnit\",tracking_number AS \"trackingNumber\",expected_delivery_at AS \"expectedDeliveryAt\",status",
      [a.tenantId,a.locationId,randomUUID(),r.buyer_tenant_id,r.buyer_location_id,orderId,r.reservation_id,r.production_lot_id,shipmentId,r.product_name,r.lot_code,q,r.quantity_unit,shipment.rows[0].tracking_number,shipment.rows[0].expected_delivery_at,key,u.userId]
    );
    return{...inserted.rows[0],replayed:false};
  });
  return ctx.json({ok:true,fulfillment},fulfillment.replayed?200:201);
});


const integerCount=(value,name="animalsAffected")=>{
 const n=Number(value);
 if(!Number.isSafeInteger(n)||n<1||n>10000000)fail("INVALID_"+name.toUpperCase(),"Cantidad "+name+" no válida.");
 return n;
};
const positiveDecimal=(value,name)=>{
 const text=qty(value,name);
 const n=Number(text);
 if(!Number.isFinite(n)||n<=0)fail("INVALID_"+name.toUpperCase(),"Valor "+name+" no válido.");
 return text;
};
const occurredAt=(value,name="occurredAt")=>{
 const d=value==null||value===""?new Date():new Date(value);
 if(Number.isNaN(d.getTime()))fail("INVALID_"+name.toUpperCase(),"Fecha "+name+" no válida.");
 return d;
};
const herdBatchSelect=`SELECT h.herd_batch_id AS "herdBatchId",h.production_unit_id AS "productionUnitId",h.production_cycle_id AS "productionCycleId",
 h.batch_code AS "batchCode",h.species_code AS "speciesCode",h.species_name AS "speciesName",h.breed_or_line AS "breedOrLine",
 h.production_purpose AS "productionPurpose",h.animal_count AS "animalCount",h.opening_animal_count AS "openingAnimalCount",
 h.average_live_weight_kg::text AS "averageLiveWeightKg",h.started_on AS "startedOn",h.closed_on AS "closedOn",h.status,
 (SELECT count(*)::int FROM nodaltra_agro_animals a WHERE a.tenant_id=h.tenant_id AND a.location_id=h.location_id AND a.herd_batch_id=h.herd_batch_id AND a.status IN ('active','quarantined')) AS "identifiedAnimals",
 (SELECT max(w.measured_at) FROM nodaltra_agro_livestock_weight_records w WHERE w.tenant_id=h.tenant_id AND w.location_id=h.location_id AND w.herd_batch_id=h.herd_batch_id) AS "lastWeightAt"
 FROM nodaltra_agro_herd_batches h`;

api.get("/herds",async ctx=>ctx.json({herds:await scoped(ctx,"operations.read","agro_production",async(c,a)=>{
 const r=await c.query(herdBatchSelect+" WHERE h.tenant_id=$1 AND h.location_id=$2 ORDER BY h.started_on DESC,h.batch_code",[a.tenantId,a.locationId]);
 return r.rows;
})}));

api.post("/herds",async ctx=>{
 origin(ctx);
 const b=obj(await readJson(ctx,16000));
 const result=await scoped(ctx,"operations.manage","agro_production",async(c,a,u)=>{
  const unit=id(b.productionUnitId,"productionUnitId");
  const headCount=integerCount(b.animalCount,"animalCount");
  const purposes=["meat","dairy","breeding","eggs","wool","honey","mixed","other"];
  if(!purposes.includes(b.productionPurpose))fail("INVALID_PRODUCTION_PURPOSE","Finalidad pecuaria no válida.");
  const unitRow=await c.query("SELECT unit_type FROM nodaltra_agro_production_units WHERE tenant_id=$1 AND location_id=$2 AND production_unit_id=$3 AND status='active'",[a.tenantId,a.locationId,unit]);
  if(!unitRow.rowCount)fail("PRODUCTION_UNIT_NOT_FOUND","La unidad productiva no existe o está inactiva.",404);
  const cycle=b.productionCycleId?id(b.productionCycleId,"productionCycleId"):null;
  if(cycle){
   const valid=await c.query("SELECT 1 FROM nodaltra_agro_production_cycles WHERE tenant_id=$1 AND location_id=$2 AND production_cycle_id=$3 AND production_unit_id=$4 AND cycle_type IN ('livestock','mixed')",[a.tenantId,a.locationId,cycle,unit]);
   if(!valid.rowCount)fail("LIVESTOCK_CYCLE_NOT_FOUND","El ciclo pecuario no pertenece a la unidad.",404);
  }
  const weight=b.averageLiveWeightKg==null||b.averageLiveWeightKg===""?null:positiveDecimal(b.averageLiveWeightKg,"averageLiveWeightKg");
  const start=dt(b.startedOn||new Date().toISOString(),"startedOn");
  const herdId=randomUUID();
  const inserted=await c.query(
   "INSERT INTO nodaltra_agro_herd_batches(tenant_id,location_id,herd_batch_id,production_unit_id,production_cycle_id,batch_code,species_code,species_name,breed_or_line,production_purpose,animal_count,opening_animal_count,average_live_weight_kg,started_on,source_reference,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11,$12,$13,$14,$15) RETURNING herd_batch_id AS \"herdBatchId\",batch_code AS \"batchCode\",species_name AS \"speciesName\",animal_count AS \"animalCount\",status",
   [a.tenantId,a.locationId,herdId,unit,cycle,str(b.batchCode,"batchCode",100),str(b.speciesCode,"speciesCode",80,true),str(b.speciesName,"speciesName",120),str(b.breedOrLine,"breedOrLine",120,true),b.productionPurpose,headCount,weight,start,str(b.sourceReference,"sourceReference",180,true),u.userId]
  );
  return inserted.rows[0];
 });
 return ctx.json({ok:true,herd:result},201);
});

api.get("/herds/:herdId/animals",async ctx=>ctx.json({animals:await scoped(ctx,"operations.read","agro_production",async(c,a)=>{
 const herd=id(ctx.req.param("herdId"),"herdId");
 const exists=await c.query("SELECT 1 FROM nodaltra_agro_herd_batches WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3",[a.tenantId,a.locationId,herd]);
 if(!exists.rowCount)fail("HERD_NOT_FOUND","Hato no encontrado.",404);
 const r=await c.query(
  "SELECT animal_id AS \"animalId\",herd_batch_id AS \"herdBatchId\",animal_code AS \"animalCode\",species_code AS \"speciesCode\",sex,breed_or_line AS \"breedOrLine\",born_on AS \"bornOn\",acquired_on AS \"acquiredOn\",tag_authority AS \"tagAuthority\",official_tag_reference AS \"officialTagReference\",tag_evidence_status AS \"tagEvidenceStatus\",current_weight_kg::text AS \"currentWeightKg\",status FROM nodaltra_agro_animals WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3 ORDER BY animal_code LIMIT 2000",
  [a.tenantId,a.locationId,herd]
 );
 return r.rows;
})}));

api.post("/herds/:herdId/animals",async ctx=>{
 origin(ctx);
 const b=obj(await readJson(ctx,12000));
 const result=await scoped(ctx,"operations.manage","agro_production",async(c,a,u)=>{
  const herd=id(ctx.req.param("herdId"),"herdId");
  const batch=await c.query("SELECT animal_count,status FROM nodaltra_agro_herd_batches WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3 FOR UPDATE",[a.tenantId,a.locationId,herd]);
  if(!batch.rowCount||batch.rows[0].status==="closed")fail("HERD_NOT_AVAILABLE","Hato no disponible.",409);
  const tags=["siniiga","producer_internal","other"];
  const evidenceStatuses=["not_verified","evidence_recorded","under_review","rejected"];
  const authority=b.tagAuthority||"producer_internal",evidenceStatus=b.tagEvidenceStatus||"not_verified";
  if(!tags.includes(authority)||!evidenceStatuses.includes(evidenceStatus))fail("INVALID_TAG_STATUS","Estado de identificación no válido.");
  const sex=b.sex??"unknown";
  if(!["female","male","unknown"].includes(sex))fail("INVALID_SEX","Sexo no válido.");
  const weight=b.currentWeightKg==null||b.currentWeightKg===""?null:positiveDecimal(b.currentWeightKg,"currentWeightKg");
  const row=await c.query(
   "INSERT INTO nodaltra_agro_animals(tenant_id,location_id,animal_id,herd_batch_id,animal_code,species_code,sex,breed_or_line,born_on,acquired_on,tag_authority,official_tag_reference,tag_evidence_status,current_weight_kg,attributes,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16) RETURNING animal_id AS \"animalId\",animal_code AS \"animalCode\",tag_authority AS \"tagAuthority\",official_tag_reference AS \"officialTagReference\",tag_evidence_status AS \"tagEvidenceStatus\",status",
   [a.tenantId,a.locationId,randomUUID(),herd,str(b.animalCode,"animalCode",100),str(b.speciesCode,"speciesCode",80,true),sex,str(b.breedOrLine,"breedOrLine",120,true),dt(b.bornOn,"bornOn"),dt(b.acquiredOn,"acquiredOn"),authority,str(b.officialTagReference,"officialTagReference",120,true),evidenceStatus,weight,js(b.attributes,{}),u.userId]
  );
  return row.rows[0];
 });
 return ctx.json({ok:true,animal:result},201);
});

api.get("/herds/:herdId/events",async ctx=>ctx.json({events:await scoped(ctx,"operations.read","agro_production",async(c,a)=>{
 const herd=id(ctx.req.param("herdId"),"herdId");
 const exists=await c.query("SELECT 1 FROM nodaltra_agro_herd_batches WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3",[a.tenantId,a.locationId,herd]);
 if(!exists.rowCount)fail("HERD_NOT_FOUND","Hato no encontrado.",404);
 const [health,feed,weights,reproduction,movements]=await Promise.all([
  c.query("SELECT 'health' AS category,health_event_id AS event_id,event_type,occurred_at AS event_at,jsonb_build_object('animalsAffected',animals_affected,'severity',severity,'diagnosis',diagnosis,'treatment',treatment,'medication',medication,'withdrawalUntil',withdrawal_until,'notes',notes) AS details FROM nodaltra_agro_livestock_health_events WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3 ORDER BY occurred_at DESC LIMIT 100",[a.tenantId,a.locationId,herd]),
  c.query("SELECT 'feed' AS category,feed_record_id AS event_id,feed_type AS event_type,fed_at AS event_at,jsonb_build_object('quantity',quantity,'unit',quantity_unit,'costMinor',cost_minor,'currency',currency,'rationPerAnimal',ration_per_animal,'notes',notes) AS details FROM nodaltra_agro_livestock_feed_records WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3 ORDER BY fed_at DESC LIMIT 100",[a.tenantId,a.locationId,herd]),
  c.query("SELECT 'weight' AS category,weight_record_id AS event_id,'weight_measurement' AS event_type,measured_at AS event_at,jsonb_build_object('animalsSampled',animals_sampled,'averageWeightKg',average_weight_kg,'minimumWeightKg',minimum_weight_kg,'maximumWeightKg',maximum_weight_kg,'bodyConditionScore',body_condition_score,'method',method) AS details FROM nodaltra_agro_livestock_weight_records WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3 ORDER BY measured_at DESC LIMIT 100",[a.tenantId,a.locationId,herd]),
  c.query("SELECT 'reproduction' AS category,reproduction_event_id AS event_id,event_type,occurred_at AS event_at,jsonb_build_object('animalsInvolved',animals_involved,'offspringCount',offspring_count,'outcome',event_outcome,'nextDueOn',next_due_on,'notes',notes) AS details FROM nodaltra_agro_livestock_reproduction_events WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3 ORDER BY occurred_at DESC LIMIT 100",[a.tenantId,a.locationId,herd]),
  c.query("SELECT 'movement' AS category,movement_id AS event_id,movement_type AS event_type,moved_at AS event_at,jsonb_build_object('animalsMoved',animals_moved,'destination',destination_snapshot,'siniigaReference',siniiga_reference,'reemoReference',reemo_reference,'sinamopeReference',sinamope_reference,'documentStatus',external_document_status,'notes',notes) AS details FROM nodaltra_agro_livestock_movements WHERE tenant_id=$1 AND location_id=$2 AND source_herd_batch_id=$3 ORDER BY moved_at DESC LIMIT 100",[a.tenantId,a.locationId,herd])
 ]);
 return [...health.rows,...feed.rows,...weights.rows,...reproduction.rows,...movements.rows]
  .sort((x,y)=>new Date(y.event_at)-new Date(x.event_at)).slice(0,250);
})}));

api.post("/herds/:herdId/health",async ctx=>{
 origin(ctx);
 const b=obj(await readJson(ctx,20000));
 const result=await scoped(ctx,"operations.manage","agro_production",async(c,a,u)=>{
  const herd=id(ctx.req.param("herdId"),"herdId"),key=str(b.idempotencyKey,"idempotencyKey",180);
  const prior=await c.query("SELECT health_event_id AS \"healthEventId\" FROM nodaltra_agro_livestock_health_events WHERE tenant_id=$1 AND location_id=$2 AND idempotency_key=$3",[a.tenantId,a.locationId,key]);
  if(prior.rowCount)return{healthEventId:prior.rows[0].healthEventId,replayed:true};
  const eventTypes=["vaccination","deworming","veterinary_visit","diagnosis","treatment","morbidity","mortality","quarantine","release","outbreak","testing","other"];
  if(!eventTypes.includes(b.eventType))fail("INVALID_HEALTH_EVENT","Tipo de evento sanitario no válido.");
  const affected=integerCount(b.animalsAffected??1);
  const locked=await c.query("SELECT animal_count,status FROM nodaltra_agro_herd_batches WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3 FOR UPDATE",[a.tenantId,a.locationId,herd]);
  if(!locked.rowCount||locked.rows[0].status==="closed")fail("HERD_NOT_AVAILABLE","Hato no disponible.",409);
  if(affected>Number(locked.rows[0].animal_count))fail("ANIMALS_AFFECTED_EXCEED_HERD","Los animales afectados superan el tamaño del hato.",409);
  const animal=b.animalId?id(b.animalId,"animalId"):null;
  if(animal){
   if(affected!==1)fail("ANIMAL_COUNT_MISMATCH","Un registro individual sólo puede afectar un animal.");
   const active=await c.query("SELECT status FROM nodaltra_agro_animals WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3 AND animal_id=$4 FOR UPDATE",[a.tenantId,a.locationId,herd,animal]);
   if(!active.rowCount||!["active","quarantined"].includes(active.rows[0].status))fail("ANIMAL_NOT_ACTIVE","Animal individual no disponible.",409);
   if(b.eventType==="mortality")await c.query("UPDATE nodaltra_agro_animals SET status='deceased',updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND animal_id=$3",[a.tenantId,a.locationId,animal]);
   if(b.eventType==="quarantine")await c.query("UPDATE nodaltra_agro_animals SET status='quarantined',updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND animal_id=$3",[a.tenantId,a.locationId,animal]);
   if(b.eventType==="release")await c.query("UPDATE nodaltra_agro_animals SET status='active',updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND animal_id=$3",[a.tenantId,a.locationId,animal]);
  }
  const happened=occurredAt(b.occurredAt);
  const event=await c.query(
   "INSERT INTO nodaltra_agro_livestock_health_events(tenant_id,location_id,health_event_id,herd_batch_id,animal_id,event_type,animals_affected,severity,diagnosis,treatment,medication,active_ingredient,dose_text,veterinarian_name,professional_license_reference,withdrawal_days,withdrawal_until,occurred_at,notes,evidence,idempotency_key,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb,$21,$22) RETURNING health_event_id AS \"healthEventId\",event_type AS \"eventType\",animals_affected AS \"animalsAffected\",occurred_at AS \"occurredAt\"",
   [a.tenantId,a.locationId,randomUUID(),herd,animal,b.eventType,affected,b.severity??null,str(b.diagnosis,"diagnosis",500,true),str(b.treatment,"treatment",1000,true),str(b.medication,"medication",180,true),str(b.activeIngredient,"activeIngredient",180,true),str(b.doseText,"doseText",120,true),str(b.veterinarianName,"veterinarianName",180,true),str(b.professionalLicenseReference,"professionalLicenseReference",120,true),b.withdrawalDays==null?null:integerCount(b.withdrawalDays,"withdrawalDays") ,dt(b.withdrawalUntil,"withdrawalUntil"),happened,str(b.notes,"notes",1200,true),js(b.evidence,[]),key,u.userId]
  );
  let newCount=Number(locked.rows[0].animal_count);
  if(b.eventType==="mortality"&&!animal)newCount-=affected;
  if(b.eventType==="mortality")newCount-=animal?1:0;
  if(newCount<0)fail("NEGATIVE_HERD_COUNT","La mortalidad excede el hato.",409);
  const nextStatus=b.eventType==="quarantine"?"quarantined":b.eventType==="release"&&locked.rows[0].status==="quarantined"?"active":newCount===0?"closed":locked.rows[0].status;
  await c.query("UPDATE nodaltra_agro_herd_batches SET animal_count=$4,status=$5,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3",[a.tenantId,a.locationId,herd,newCount,nextStatus]);
  return{...event.rows[0],replayed:false,currentAnimalCount:newCount};
 });
 return ctx.json({ok:true,healthEvent:result},result.replayed?200:201);
});

api.post("/herds/:herdId/feed",async ctx=>{
 origin(ctx);
 const b=obj(await readJson(ctx,16000));
 const result=await scoped(ctx,"operations.manage","agro_production",async(c,a,u)=>{
  const herd=id(ctx.req.param("herdId"),"herdId"),key=str(b.idempotencyKey,"idempotencyKey",180);
  const prior=await c.query("SELECT feed_record_id AS \"feedRecordId\" FROM nodaltra_agro_livestock_feed_records WHERE tenant_id=$1 AND location_id=$2 AND idempotency_key=$3",[a.tenantId,a.locationId,key]);
  if(prior.rowCount)return{feedRecordId:prior.rows[0].feedRecordId,replayed:true};
  const exists=await c.query("SELECT animal_count FROM nodaltra_agro_herd_batches WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3 AND status IN ('active','quarantined')",[a.tenantId,a.locationId,herd]);
  if(!exists.rowCount)fail("HERD_NOT_AVAILABLE","Hato no disponible.",409);
  const units=["kg","ton","g","l","ml","unit","bale","sack"];
  if(!units.includes(b.quantityUnit))fail("INVALID_FEED_UNIT","Unidad de alimento no válida.");
  const amount=positiveDecimal(b.quantity,"quantity");
  const ration=b.rationPerAnimal==null||b.rationPerAnimal===""?null:positiveDecimal(b.rationPerAnimal,"rationPerAnimal");
  const row=await c.query(
   "INSERT INTO nodaltra_agro_livestock_feed_records(tenant_id,location_id,feed_record_id,herd_batch_id,feed_type,ingredient_or_product,quantity,quantity_unit,cost_minor,currency,ration_per_animal,ration_unit,supplier_reference,batch_or_lot_reference,fed_at,notes,evidence,idempotency_key,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18,$19) RETURNING feed_record_id AS \"feedRecordId\",feed_type AS \"feedType\",quantity::text,quantity_unit AS \"quantityUnit\",fed_at AS \"fedAt\"",
   [a.tenantId,a.locationId,randomUUID(),herd,str(b.feedType,"feedType",120),str(b.ingredientOrProduct,"ingredientOrProduct",180,true),amount,b.quantityUnit,b.costMinor==null?null:money(b.costMinor),ccy(b.currency),ration,str(b.rationUnit,"rationUnit",40,true),str(b.supplierReference,"supplierReference",180,true),str(b.batchOrLotReference,"batchOrLotReference",180,true),occurredAt(b.fedAt),str(b.notes,"notes",1200,true),js(b.evidence,[]),key,u.userId]
  );
  return{...row.rows[0],replayed:false};
 });
 return ctx.json({ok:true,feedRecord:result},result.replayed?200:201);
});

api.post("/herds/:herdId/weights",async ctx=>{
 origin(ctx);
 const b=obj(await readJson(ctx,12000));
 const result=await scoped(ctx,"operations.manage","agro_production",async(c,a,u)=>{
  const herd=id(ctx.req.param("herdId"),"herdId"),key=str(b.idempotencyKey,"idempotencyKey",180);
  const prior=await c.query("SELECT weight_record_id AS \"weightRecordId\" FROM nodaltra_agro_livestock_weight_records WHERE tenant_id=$1 AND location_id=$2 AND idempotency_key=$3",[a.tenantId,a.locationId,key]);
  if(prior.rowCount)return{weightRecordId:prior.rows[0].weightRecordId,replayed:true};
  const batch=await c.query("SELECT animal_count FROM nodaltra_agro_herd_batches WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3 AND status IN ('active','quarantined') FOR UPDATE",[a.tenantId,a.locationId,herd]);
  if(!batch.rowCount)fail("HERD_NOT_AVAILABLE","Hato no disponible.",409);
  const sample=integerCount(b.animalsSampled,"animalsSampled");
  if(sample>Number(batch.rows[0].animal_count))fail("SAMPLE_EXCEEDS_HERD","La muestra supera el tamaño del hato.",409);
  const average=positiveDecimal(b.averageWeightKg,"averageWeightKg");
  const minimum=b.minimumWeightKg==null||b.minimumWeightKg===""?null:positiveDecimal(b.minimumWeightKg,"minimumWeightKg");
  const maximum=b.maximumWeightKg==null||b.maximumWeightKg===""?null:positiveDecimal(b.maximumWeightKg,"maximumWeightKg");
  if(minimum!==null&&Number(minimum)>Number(average)||maximum!==null&&Number(maximum)<Number(average))fail("INVALID_WEIGHT_RANGE","El rango de peso no contiene el promedio.");
  const score=b.bodyConditionScore==null||b.bodyConditionScore===""?null:Number(b.bodyConditionScore);
  if(score!==null&&(!Number.isFinite(score)||score<0||score>10))fail("INVALID_BODY_CONDITION","La condición corporal debe estar entre 0 y 10.");
  const row=await c.query(
   "INSERT INTO nodaltra_agro_livestock_weight_records(tenant_id,location_id,weight_record_id,herd_batch_id,animals_sampled,average_weight_kg,minimum_weight_kg,maximum_weight_kg,body_condition_score,method,measured_at,notes,evidence,idempotency_key,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15) RETURNING weight_record_id AS \"weightRecordId\",animals_sampled AS \"animalsSampled\",average_weight_kg::text AS \"averageWeightKg\",measured_at AS \"measuredAt\"",
   [a.tenantId,a.locationId,randomUUID(),herd,sample,average,minimum,maximum,score,str(b.method,"method",180),occurredAt(b.measuredAt),str(b.notes,"notes",1200,true),js(b.evidence,[]),key,u.userId]
  );
  await c.query("UPDATE nodaltra_agro_herd_batches SET average_live_weight_kg=$4,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3",[a.tenantId,a.locationId,herd,average]);
  return{...row.rows[0],replayed:false};
 });
 return ctx.json({ok:true,weightRecord:result},result.replayed?200:201);
});

api.post("/herds/:herdId/reproduction",async ctx=>{
 origin(ctx);
 const b=obj(await readJson(ctx,12000));
 const result=await scoped(ctx,"operations.manage","agro_production",async(c,a,u)=>{
  const herd=id(ctx.req.param("herdId"),"herdId"),key=str(b.idempotencyKey,"idempotencyKey",180);
  const prior=await c.query("SELECT reproduction_event_id AS \"reproductionEventId\" FROM nodaltra_agro_livestock_reproduction_events WHERE tenant_id=$1 AND location_id=$2 AND idempotency_key=$3",[a.tenantId,a.locationId,key]);
  if(prior.rowCount)return{reproductionEventId:prior.rows[0].reproductionEventId,replayed:true};
  const batch=await c.query("SELECT animal_count FROM nodaltra_agro_herd_batches WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3 AND status IN ('active','quarantined') FOR UPDATE",[a.tenantId,a.locationId,herd]);
  if(!batch.rowCount)fail("HERD_NOT_AVAILABLE","Hato no disponible.",409);
  const types=["service","artificial_insemination","pregnancy_check","birth","abortion","weaning","dry_off","other"];
  if(!types.includes(b.eventType))fail("INVALID_REPRODUCTION_EVENT","Evento reproductivo no válido.");
  const involved=integerCount(b.animalsInvolved??1,"animalsInvolved");
  if(involved>Number(batch.rows[0].animal_count))fail("REPRODUCTION_COUNT_EXCEEDS_HERD","Los animales involucrados superan el hato.",409);
  const offspring=b.offspringCount==null||b.offspringCount===""?null:integerCount(b.offspringCount,"offspringCount");
  const event=occurredAt(b.occurredAt);
  const row=await c.query(
   "INSERT INTO nodaltra_agro_livestock_reproduction_events(tenant_id,location_id,reproduction_event_id,herd_batch_id,event_type,animals_involved,offspring_count,event_outcome,sire_reference,technician_or_vet,next_due_on,occurred_at,notes,evidence,idempotency_key,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15,$16) RETURNING reproduction_event_id AS \"reproductionEventId\",event_type AS \"eventType\",animals_involved AS \"animalsInvolved\",offspring_count AS \"offspringCount\",occurred_at AS \"occurredAt\"",
   [a.tenantId,a.locationId,randomUUID(),herd,b.eventType,involved,offspring,str(b.eventOutcome,"eventOutcome",180,true),str(b.sireReference,"sireReference",180,true),str(b.technicianOrVet,"technicianOrVet",180,true),dt(b.nextDueOn,"nextDueOn"),event,str(b.notes,"notes",1200,true),js(b.evidence,[]),key,u.userId]
  );
  let count=Number(batch.rows[0].animal_count);
  if(b.eventType==="birth"&&offspring)count+=offspring;
  await c.query("UPDATE nodaltra_agro_herd_batches SET animal_count=$4,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3",[a.tenantId,a.locationId,herd,count]);
  return{...row.rows[0],replayed:false,currentAnimalCount:count};
 });
 return ctx.json({ok:true,reproductionEvent:result},result.replayed?200:201);
});

api.post("/herds/:herdId/movements",async ctx=>{
 origin(ctx);
 const b=obj(await readJson(ctx,16000));
 const result=await scoped(ctx,"operations.manage","agro_traceability",async(c,a,u)=>{
  const source=id(ctx.req.param("herdId"),"herdId"),key=str(b.idempotencyKey,"idempotencyKey",180);
  const prior=await c.query("SELECT movement_id AS \"movementId\" FROM nodaltra_agro_livestock_movements WHERE tenant_id=$1 AND location_id=$2 AND idempotency_key=$3",[a.tenantId,a.locationId,key]);
  if(prior.rowCount)return{movementId:prior.rows[0].movementId,replayed:true};
  const types=["transfer","sale","slaughter","dispatch","return","quarantine_move","pasture_change"];
  if(!types.includes(b.movementType))fail("INVALID_MOVEMENT_TYPE","Tipo de movimiento no válido.");
  const count=integerCount(b.animalsMoved,"animalsMoved"),destination=b.destinationHerdBatchId?id(b.destinationHerdBatchId,"destinationHerdBatchId"):null;
  if(b.movementType==="transfer"&&!destination)fail("DESTINATION_HERD_REQUIRED","Una transferencia interna requiere hato de destino.");
  const ids=[source,...(destination?[destination]:[])].sort();
  const locked=await c.query("SELECT herd_batch_id,animal_count,species_code,species_name,status FROM nodaltra_agro_herd_batches WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=ANY($3::uuid[]) ORDER BY herd_batch_id FOR UPDATE",[a.tenantId,a.locationId,ids]);
  if(locked.rowCount!==ids.length)fail("HERD_NOT_FOUND","Hato de origen o destino no encontrado.",404);
  const from=locked.rows.find(x=>x.herd_batch_id===source),to=destination?locked.rows.find(x=>x.herd_batch_id===destination):null;
  if(from.status==="closed"||from.status==="quarantined"&&b.movementType!=="quarantine_move")fail("HERD_NOT_MOVABLE","El hato no puede moverse en su estado actual.",409);
  if(["transfer","sale","slaughter","dispatch"].includes(b.movementType)&&count>Number(from.animal_count))fail("MOVEMENT_EXCEEDS_HERD","El movimiento supera las cabezas disponibles.",409);
  if(to&&(to.status==="closed"||to.status==="quarantined"))fail("DESTINATION_HERD_UNAVAILABLE","El hato de destino no admite animales.",409);
  if(to&&from.species_code&&to.species_code&&from.species_code!==to.species_code)fail("SPECIES_MISMATCH","Los hatos de origen y destino deben ser de la misma especie.",409);
  const row=await c.query(
   "INSERT INTO nodaltra_agro_livestock_movements(tenant_id,location_id,movement_id,source_herd_batch_id,destination_herd_batch_id,movement_type,animals_moved,destination_snapshot,siniiga_reference,reemo_reference,sinamope_reference,transport_reference,external_document_status,document_evidence,moved_at,notes,idempotency_key,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14::jsonb,$15,$16,$17,$18) RETURNING movement_id AS \"movementId\",movement_type AS \"movementType\",animals_moved AS \"animalsMoved\",moved_at AS \"movedAt\",external_document_status AS \"externalDocumentStatus\"",
   [a.tenantId,a.locationId,randomUUID(),source,destination,b.movementType,count,js(b.destination,{}),str(b.siniigaReference,"siniigaReference",120,true),str(b.reemoReference,"reemoReference",120,true),str(b.sinamopeReference,"sinamopeReference",120,true),str(b.transportReference,"transportReference",180,true),b.externalDocumentStatus??"not_connected",js(b.documentEvidence,[]),occurredAt(b.movedAt),str(b.notes,"notes",1200,true),key,u.userId]
  );
  if(["transfer","sale","slaughter","dispatch"].includes(b.movementType)){
   await c.query("UPDATE nodaltra_agro_herd_batches SET animal_count=animal_count-$4,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3",[a.tenantId,a.locationId,source,count]);
   if(Number(from.animal_count)===count)await c.query("UPDATE nodaltra_agro_herd_batches SET status='closed',closed_on=COALESCE(closed_on,current_date),updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3",[a.tenantId,a.locationId,source]);
  }
  if(b.movementType==="return")await c.query("UPDATE nodaltra_agro_herd_batches SET animal_count=animal_count+$4,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3",[a.tenantId,a.locationId,source,count]);
  if(to&&b.movementType==="transfer")await c.query("UPDATE nodaltra_agro_herd_batches SET animal_count=animal_count+$4,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3",[a.tenantId,a.locationId,destination,count]);
  if(b.movementType==="quarantine_move")await c.query("UPDATE nodaltra_agro_herd_batches SET status='quarantined',updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND herd_batch_id=$3",[a.tenantId,a.locationId,source]);
  return{...row.rows[0],replayed:false};
 });
 return ctx.json({ok:true,movement:result},result.replayed?200:201);
});

export default api;
