import test from "node:test";
import assert from "node:assert/strict";
import {readAgroLivestockIntelligence} from "../src/agro-livestock-intelligence.mjs";

test("returns municipal, state and national production plus market and ingestion metadata",async()=>{
 const calls=[];
 const client={async query(sql,params){
  calls.push({sql,params});const n=calls.length;
  if(n===1)return{rows:[
   {geography_code:"MX-QRO",municipality_code:null,period_end:"2025-12-31",product_code:"livestock_total",production_stage:"total_value",production_value_mxn:"35446965000"},
   {geography_code:"MX",municipality_code:null,period_end:"2025-12-31",product_code:"livestock_total",production_stage:"total_value",production_value_mxn:"848921917000"},
   {geography_code:"MX-QRO",municipality_code:"22-014",municipality_label:"Querétaro",period_end:"2025-12-31",product_code:"siap-product-1",production_stage:"live_weight",volume:"123.45",volume_unit:"toneladas"}
  ]};
  if(n===2)return{rows:[{geography_code:"MX",period_end:"2026-11-30",indicator_code:"inpc.pecuarios",value:"-1.97",variation_basis:"annual_pct"}]};
  if(n===3)return{rows:[{municipality_code:"22-014",municipality_label:"Querétaro"}]};
  if(n===4)return{rows:[{source_code:"SNIIM_PECUARIO",product_name:"Bovino en pie",price_mode:"78.5",observed_on:"2026-12-21"}]};
  return{rows:[{source_code:"SIAP_PECUARIO_MUNI",status:"succeeded",reference_year:2025,rows_loaded:12000}]};
 }};
 const result=await readAgroLivestockIntelligence(client,{stateCode:"MX-QRO",municipalityCode:"22-014"});
 assert.equal(result.ok,true);assert.equal(result.summary.stateLivestockProductionValueMxn,"35446965000");
 assert.equal(result.summary.nationalLivestockProductionValueMxn,"848921917000");assert.equal(result.production.length,3);
 assert.equal(result.municipalities[0].municipality_code,"22-014");assert.equal(result.marketReferenceQuotes[0].source_code,"SNIIM_PECUARIO");
 assert.equal(result.ingestion.latestRun.rows_loaded,12000);
 const queryArgs=calls.map(call=>call.params);
 assert.deepEqual(queryArgs.slice(0,4),[["MX-QRO","22-014"],["MX-QRO"],["MX-QRO"],["MX-QRO"]]);
 assert.equal(queryArgs.length,5);
 assert.equal(queryArgs[4],undefined);
 assert.match(calls[0].sql,/municipality_code/);assert.match(calls[3].sql,/product_category='pecuario'/);
 assert.match(calls[4].sql,/nodaltra_agro_ref_ingestion_runs/);
});
test("rejects malformed geographic keys before any database query",async()=>{
 const client={query:async()=>({rows:[]})};
 await assert.rejects(()=>readAgroLivestockIntelligence(client,{stateCode:"Querétaro"}),/MX-XXX/);
 await assert.rejects(()=>readAgroLivestockIntelligence(client,{stateCode:"MX-QRO",municipalityCode:"14"}),/EE-MMM/);
});
