#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { parse } from "csv-parse/sync";

export const SIAP_SOURCE_URL="https://nube.agricultura.gob.mx/datosAbiertos/Pecuario.php";
export const SIAP_DOWNLOAD_URL="https://nube.agricultura.gob.mx/index.php?ANIO=2025&view=E370DEBE-390827E8-72838350-94616860";
export const SIAP_SOURCE_CODE="SIAP_PECUARIO_MUNI";

const STATE_CODES=new Map([
 [1,"AGS"],[2,"BCN"],[3,"BCS"],[4,"CAM"],[5,"COA"],[6,"COL"],[7,"CHP"],[8,"CHH"],
 [9,"CMX"],[10,"DUR"],[11,"GUA"],[12,"GRO"],[13,"HID"],[14,"JAL"],[15,"MEX"],[16,"MIC"],
 [17,"MOR"],[18,"NAY"],[19,"NLE"],[20,"OAX"],[21,"PUE"],[22,"QRO"],[23,"ROO"],[24,"SLP"],
 [25,"SIN"],[26,"SON"],[27,"TAB"],[28,"TAM"],[29,"TLA"],[30,"VER"],[31,"YUC"],[32,"ZAC"]
]);

const normalizeHeader=value=>String(value??"").replace(/^\uFEFF/,"")
 .normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");

function valueOf(record,aliases){
 const fields=new Map(Object.entries(record).map(([key,value])=>[normalizeHeader(key),value]));
 for(const alias of aliases){const key=normalizeHeader(alias);if(fields.has(key))return fields.get(key);}
 return undefined;
}
const textRequired=(record,aliases,label)=>{
 const value=valueOf(record,aliases);
 if(value===undefined||String(value).trim()==="")throw new Error("Falta el campo "+label+".");
 return String(value).trim();
};

export function parseLocaleNumber(value){
 if(value===null||value===undefined||String(value).trim()==="")return null;
 let text=String(value).trim().replace(/[\s$]/g,"").replace(/[^0-9,.-]/g,"");
 if(!text||text==="-"||text===".")return null;
 const comma=text.lastIndexOf(","),dot=text.lastIndexOf(".");
 if(comma>=0&&dot>=0){
  text=comma>dot?text.replace(/\./g,"").replace(",","."):text.replace(/,/g,"");
 }else if(comma>=0){
  const decimals=text.length-comma-1;
  text=decimals>0&&decimals<=2?text.replace(",","."):text.replace(/,/g,"");
 }
 const number=Number(text);
 return Number.isFinite(number)?number:null;
}

function detectDelimiter(line){
 return [",",";","\t","|"].map(delimiter=>({delimiter,count:line.split(delimiter).length}))
  .sort((a,b)=>b.count-a.count)[0].delimiter;
}
function stageFor(productName,speciesName){
 const value=(String(productName||"")+" "+String(speciesName||""))
  .normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 if(/\b(en pie|peso vivo|ganado vivo|animal vivo)\b/.test(value))return "live_weight";
 if(/\b(en canal|carne en canal|canal)\b/.test(value))return "carcass";
 if(/leche/.test(value))return "milk";
 if(/huevo/.test(value))return "eggs";
 if(/miel/.test(value))return "honey";
 if(/cera/.test(value))return "wax";
 if(/lana/.test(value))return "wool";
 return null;
}
const slug=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
 .toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,80);
const dateRange=year=>({period_start:year+"-01-01",period_end:year+"-12-31"});

export function mapSiapLivestockRow(record,{sourceSha256=null,valueScale=1000,sourceUrl=SIAP_SOURCE_URL}={}){
 const year=Math.trunc(parseLocaleNumber(valueOf(record,["ANIO","AÑO","YEAR","SOURCE_YEAR"]))??0);
 const stateNumber=Math.trunc(parseLocaleNumber(valueOf(record,["CVEESTADO","CVEENT","ID_ENTIDAD","ID_ESTADO","CLAVE_ENTIDAD"]))??0);
 const municipalityNumber=Math.trunc(parseLocaleNumber(valueOf(record,["CVEMPIO","CVEMUNICIPIO","ID_MUNICIPIO","CLAVE_MUNICIPIO"]))??0);
 if(year<2006||year>2025)throw new Error("Año fuera de cobertura 2006–2025.");
 const stateCode=STATE_CODES.get(stateNumber);
 if(!stateCode)throw new Error("Clave de entidad SIAP no reconocida: "+stateNumber+".");
 if(municipalityNumber<1||municipalityNumber>999)throw new Error("Clave municipal SIAP fuera de rango.");
 const stateName=textRequired(record,["ESTADO","NOMESTADO","ENTIDAD","NOMBRE_ENTIDAD","DESC_ENTIDAD"],"Estado");
 const municipalityName=textRequired(record,["MUNICIPIO","NOMMUNICIPIO","NOMBRE_MUNICIPIO","DESC_MUNICIPIO"],"Municipio");
 const speciesName=textRequired(record,["ESPECIE","NOMESPECIE","NOMBRE_ESPECIE","DESC_ESPECIE"],"Especie");
 const productName=textRequired(record,["PRODUCTO","NOMPRODUCTO","NOMBRE_PRODUCTO","DESC_PRODUCTO"],"Producto");
 const volume=parseLocaleNumber(valueOf(record,["PRODUCCION","VOLUMEN","VOLUMEN_PRODUCCION"]));
 if(volume===null||volume<0)throw new Error("Producción vacía o negativa.");
 const stage=stageFor(productName,speciesName);
 if(!stage)throw new Error("No se reconoce la etapa pecuaria del producto: "+productName+".");
 const speciesId=valueOf(record,["CVEESPECIE","IDESPECIE","ID_ESPECIE"])??slug(speciesName);
 const productId=valueOf(record,["CVEPRODUCTO","IDPRODUCTO","ID_PRODUCTO"])??slug(productName);
 const price=parseLocaleNumber(valueOf(record,["PRECIO","PRECIOMEDIO","PRECIOMEDIORURAL","PMR"]));
 const sourceValue=parseLocaleNumber(valueOf(record,["VALOR","VALORPRODUCCION","VALOR_MILES_PESOS"]));
 const weight=parseLocaleNumber(valueOf(record,["PESO","PESOPROMEDIO","PESO_PROMEDIO"]));
 const slaughtered=parseLocaleNumber(valueOf(record,["ASACRIFICADO","ANIMALESSACRIFICADOS","CABEZASSACRIFICADAS"]));
 const suppliedUnit=valueOf(record,["UNIDAD","UNIDADMEDIDA","UNIDADPRODUCCION"]);
 const dates=dateRange(year);
 return {
  source_code:SIAP_SOURCE_CODE,...dates,
  geography_code:"MX-"+stateCode,geography_label:stateName,
  municipality_code:String(stateNumber).padStart(2,"0")+"-"+String(municipalityNumber).padStart(3,"0"),
  municipality_label:municipalityName,
  species_code:"siap-species-"+String(speciesId).trim(),species_name:speciesName,
  product_code:"siap-product-"+String(speciesId).trim()+"-"+String(productId).trim(),
  product_name:productName,production_stage:stage,volume,volume_unit:suppliedUnit&&String(suppliedUnit).trim()?String(suppliedUnit).trim():(stage==="milk"?"miles_de_litros":"toneladas"),
  average_price_mxn:price,price_unit:stage==="milk"?"MXN/litro":"MXN/kg",
  production_value_mxn:sourceValue===null?null:Math.round(sourceValue*valueScale*100)/100,
  animals_slaughtered:slaughtered===null?null:Math.round(slaughtered),
  average_live_weight_kg:stage==="live_weight"?weight:null,
  average_carcass_weight_kg:stage==="carcass"?weight:null,
  observation_status:"official",source_url:sourceUrl,
  notes:"Cierre anual municipal SIAP. Valor fuente en miles de MXN convertido por factor "+valueScale+".",
  metadata:{
   source_file_sha256:sourceSha256,value_scale_from_thousand_mxn:valueScale,
   ddr_code:valueOf(record,["CVEDDR","ID_DDR","CLAVE_DDR"])??null,
   ddr_name:valueOf(record,["DDR","NOMDDR","DISTRITO"])??null,
   source_weight_field:valueOf(record,["PESO","PESOPROMEDIO","PESO_PROMEDIO"])??null,
   source_epgpeso_field:valueOf(record,["EPGPESO"])??null
  }
 };
}

export function parseSiapLivestockCsv(csvText,options={}){
 if(typeof csvText!=="string"||csvText.trim().length<50)throw new TypeError("El archivo SIAP está vacío o es demasiado pequeño.");
 const firstLine=csvText.replace(/^\uFEFF/,"").split(/\r?\n/,1)[0];
 const delimiter=options.delimiter||detectDelimiter(firstLine);
 const records=parse(csvText,{columns:true,bom:true,delimiter,skip_empty_lines:true,trim:true,relax_column_count:true});
 if(!records.length)throw new Error("El CSV no contiene filas.");
 const headers=Object.keys(records[0]).map(normalizeHeader);
 const has=(...names)=>names.some(name=>headers.includes(normalizeHeader(name)));
 if(!has("ANIO","AÑO","YEAR","SOURCE_YEAR")||
    !has("CVEESTADO","CVEENT","ID_ENTIDAD","ID_ESTADO","CLAVE_ENTIDAD")||
    !has("CVEMPIO","CVEMUNICIPIO","ID_MUNICIPIO","CLAVE_MUNICIPIO")||
    !has("ESPECIE","NOMESPECIE","NOMBRE_ESPECIE","DESC_ESPECIE")||
    !has("PRODUCTO","NOMPRODUCTO","NOMBRE_PRODUCTO","DESC_PRODUCTO")||
    !has("PRODUCCION","VOLUMEN","VOLUMEN_PRODUCCION")){
  throw new Error("El CSV no coincide con el diccionario SIAP esperado (Año, CveEstado, CveMpio, Especie, Producto, Produccion).");
 }
 const rows=[],rejected=[];
 for(let i=0;i<records.length;i++){
  try{rows.push(mapSiapLivestockRow(records[i],options));}
  catch(error){rejected.push({line:i+2,reason:error.message});}
 }
 return {rows,rejected,rowsSeen:records.length,delimiter,headers};
}

async function insertRows(client,rows){
 const columns=["source_code","period_start","period_end","geography_code","geography_label","municipality_code","municipality_label","species_code","species_name","product_code","product_name","production_stage","volume","volume_unit","average_price_mxn","price_unit","production_value_mxn","animals_slaughtered","average_live_weight_kg","average_carcass_weight_kg","observation_status","source_url","notes","metadata"];
 for(let offset=0;offset<rows.length;offset+=400){
  const batch=rows.slice(offset,offset+400),values=[],tuples=[];
  for(const row of batch){
   const fields=columns.map(column=>row[column]);fields[23]=JSON.stringify(row.metadata);
   const start=values.length;values.push(...fields);
   tuples.push("("+fields.map((_,index)=>"$"+(start+index+1)+(index===23?"::jsonb":"")).join(",")+")");
  }
  await client.query(`INSERT INTO nodaltra_agro_ref_livestock_production
   (${columns.join(",")}) VALUES ${tuples.join(",")}
   ON CONFLICT (source_code,period_end,geography_code,(COALESCE(municipality_code,'')),product_code,production_stage)
   DO UPDATE SET geography_label=EXCLUDED.geography_label,municipality_label=EXCLUDED.municipality_label,
    species_name=EXCLUDED.species_name,product_name=EXCLUDED.product_name,volume=EXCLUDED.volume,
    volume_unit=EXCLUDED.volume_unit,average_price_mxn=EXCLUDED.average_price_mxn,
    price_unit=EXCLUDED.price_unit,production_value_mxn=EXCLUDED.production_value_mxn,
    animals_slaughtered=EXCLUDED.animals_slaughtered,average_live_weight_kg=EXCLUDED.average_live_weight_kg,
    average_carcass_weight_kg=EXCLUDED.average_carcass_weight_kg,source_url=EXCLUDED.source_url,
    notes=EXCLUDED.notes,metadata=EXCLUDED.metadata,imported_at=now()`,values);
 }
}

export async function importSiapLivestockFile({file,databaseUrl=process.env.NODALTRA_AGRO_INGEST_DATABASE_URL,valueScale=Number(process.env.SIAP_VALUE_SCALE||1000),dryRun=false,minimumRows=Number(process.env.SIAP_MINIMUM_ROWS||1000)}={}){
 if(!file)throw new TypeError("Debes indicar --file=<ruta.csv>.");
 if(!Number.isFinite(valueScale)||valueScale<=0)throw new TypeError("SIAP_VALUE_SCALE debe ser positivo.");
 const buffer=await readFile(file);
 if(buffer.byteLength<1000)throw new Error("El archivo descargado es menor a 1 KB; se rechaza por seguridad.");
 const sourceSha256=createHash("sha256").update(buffer).digest("hex");
 const parsed=parseSiapLivestockCsv(buffer.toString("utf8"),{sourceSha256,valueScale});
 if(parsed.rowsSeen<minimumRows)throw new Error("El archivo tiene menos filas que el mínimo esperado: "+parsed.rowsSeen+" < "+minimumRows+".");
 if(parsed.rejected.length){
  const sample=parsed.rejected.slice(0,10).map(row=>"línea "+row.line+": "+row.reason).join("; ");
  throw new Error("Carga cancelada: "+parsed.rejected.length+"/"+parsed.rowsSeen+" filas rechazadas. "+sample);
 }
 if(dryRun)return {dryRun:true,sourceSha256,sourceBytes:buffer.byteLength,rowsSeen:parsed.rowsSeen,rowsLoaded:parsed.rows.length,rowsRejected:0,years:[...new Set(parsed.rows.map(row=>row.period_end.slice(0,4)))].sort()};
 if(!databaseUrl)throw new Error("Falta NODALTRA_AGRO_INGEST_DATABASE_URL (rol dedicado).");
 const {Pool}=await import("pg");
 const pool=new Pool({connectionString:databaseUrl,max:2,connectionTimeoutMillis:10000,application_name:"nodaltra-siap-livestock-ingest"});
 const client=await pool.connect();let runId=null;
 try{
  const prior=await client.query("SELECT run_id,status FROM nodaltra_agro_ref_ingestion_runs WHERE source_code=$1 AND source_sha256=$2 LIMIT 1",[SIAP_SOURCE_CODE,sourceSha256]);
  if(prior.rows[0]?.status==="succeeded")return {skipped:true,reason:"El mismo SHA-256 ya se importó correctamente.",sourceSha256,runId:prior.rows[0].run_id};
  const created=await client.query(`INSERT INTO nodaltra_agro_ref_ingestion_runs
   (source_code,reference_year,source_sha256,source_bytes,rows_seen,rows_loaded,rows_rejected,status,metadata)
   VALUES ($1,2025,$2,$3,$4,0,0,'running',$5::jsonb)
   ON CONFLICT (source_code,source_sha256) DO UPDATE SET status='running',
    rows_seen=EXCLUDED.rows_seen,rows_loaded=0,rows_rejected=0,started_at=now(),
    completed_at=NULL,error_summary='',metadata=EXCLUDED.metadata RETURNING run_id`,
   [SIAP_SOURCE_CODE,sourceSha256,buffer.byteLength,parsed.rowsSeen,JSON.stringify({valueScale,downloadUrl:SIAP_DOWNLOAD_URL,sourceUrl:SIAP_SOURCE_URL})]);
  runId=created.rows[0].run_id;
  await client.query("BEGIN");
  try{await insertRows(client,parsed.rows);await client.query("COMMIT");}
  catch(error){await client.query("ROLLBACK");throw error;}
  await client.query("UPDATE nodaltra_agro_ref_ingestion_runs SET status='succeeded',rows_loaded=$2,rows_rejected=0,completed_at=now(),error_summary='' WHERE run_id=$1",[runId,parsed.rows.length]);
  return {runId,sourceSha256,sourceBytes:buffer.byteLength,rowsSeen:parsed.rowsSeen,rowsLoaded:parsed.rows.length,rowsRejected:0};
 }catch(error){
  if(runId)try{await client.query("UPDATE nodaltra_agro_ref_ingestion_runs SET status='failed',completed_at=now(),error_summary=$2 WHERE run_id=$1",[runId,error.message.slice(0,2000)]);}catch{}
  throw error;
 }finally{client.release();await pool.end();}
}

function cliArgs(args){const output={};for(const arg of args){if(arg==="--dry-run")output.dryRun=true;else if(arg.startsWith("--file="))output.file=arg.slice(7);else if(arg.startsWith("--value-scale="))output.valueScale=Number(arg.slice(14));}return output;}
async function main(){const result=await importSiapLivestockFile(cliArgs(process.argv.slice(2)));process.stdout.write(JSON.stringify(result,null,2)+"\n");}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 main().catch(error=>{process.stderr.write("[SIAP livestock import] "+error.message+"\n");process.exitCode=1;});
}
