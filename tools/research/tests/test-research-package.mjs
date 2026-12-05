import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateResearchPackage } from "../validate-research-package.mjs";

function fixture() {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"koffein-research-"));
  const dir=path.join(root,"assets/product-intake/research/espresso_doble");
  fs.mkdirSync(dir,{recursive:true});
  const files={
    "research-report.json":{schema_version:"1.0.0",document_type:"koffein_product_research_report",product_id:"espresso_doble",report_status:"research_in_progress",approval_status:"pending",source_register:[],catalogue_transcription:[],confirmed_facts:[],external_evidence:[],estimates:[],unknowns:["dimensions"],contradictions:[],recommendations:[]},
    "reference-manifest.json":{result_count:0,results:[]},
    "reference-analysis.json":{product_id:"espresso_doble",analysis_status:"pending_references",analyzed_references:[]},
    "geometry-spec.json":{product_id:"espresso_doble",units:"mm",spec_status:"not_ready",geometry_components:[],unresolved_fields:["dimensions"]},
    "production-instructions.json":{product_id:"espresso_doble",production_stage:"blocked",authorization:{final_build_allowed:false},commands:[],stop_conditions:["no photos"]},
    "quality-report.json":{product_id:"espresso_doble",audit_status:"blocked",findings:[],blocking_findings:["no photos"],final_build_authorized:false}
  };
  for(const [name,value] of Object.entries(files)) fs.writeFileSync(path.join(dir,name),JSON.stringify(value));
  fs.writeFileSync(path.join(dir,"research-report.md"),"# Research\nDraft\n");
  return {root,dir};
}

test("accepts valid but safely blocked dossier",()=>{
  const f=fixture(),out=validateResearchPackage(f.root,"espresso_doble");
  assert.equal(out.structurally_valid,true);
  assert.equal(out.final_build_authorized,false);
  assert.equal(out.audit_status,"blocked");
  fs.rmSync(f.root,{recursive:true,force:true});
});
test("rejects product ID mismatch",()=>{
  const f=fixture(),p=path.join(f.dir,"geometry-spec.json"),data=JSON.parse(fs.readFileSync(p,"utf8"));
  data.product_id="latte"; fs.writeFileSync(p,JSON.stringify(data));
  const out=validateResearchPackage(f.root,"espresso_doble");
  assert.equal(out.structurally_valid,false);
  assert.ok(out.errors.some(x=>x.includes("product_id no coincide")));
  fs.rmSync(f.root,{recursive:true,force:true});
});
test("rejects final build when QA is blocked",()=>{
  const f=fixture(),p=path.join(f.dir,"production-instructions.json"),data=JSON.parse(fs.readFileSync(p,"utf8"));
  data.authorization.final_build_allowed=true; fs.writeFileSync(p,JSON.stringify(data));
  const out=validateResearchPackage(f.root,"espresso_doble");
  assert.equal(out.structurally_valid,false);
  assert.ok(out.errors.some(x=>x.includes("QA no lo permite")));
  fs.rmSync(f.root,{recursive:true,force:true});
});
