#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..");
const PACKET_ROOT=path.join(ROOT,"assets/product-intake/research");
const NAMES=["research-report","reference-analysis","geometry-spec","production-instructions","quality-report","approval"];
const TYPES={"research-report":"koffein_product_research_report","reference-analysis":"koffein_reference_analysis","geometry-spec":"koffein_geometry_spec","production-instructions":"koffein_production_instructions","quality-report":"koffein_quality_report","approval":"koffein_human_approval"};
const REQUIRED={
 "research-report":["schema_version","document_type","product_id","product_name","report_version","created_at","status","prompt_version","research_methodology","source_register","confirmed_facts","reported_catalogue_facts","external_evidence","estimates","unknowns","contradictions","decisions","recommendations","next_stage"],
 "reference-analysis":["schema_version","document_type","product_id","analysis_status","references","missing_views","global_unknowns","limitations"],
 "geometry-spec":["schema_version","document_type","product_id","status","coordinate_system","scale_status","dimensions_mm","dimension_evidence_ids","object_components","modeling_strategy","material_plan","camera_plan","evidence_links","unknowns","limitations"],
 "production-instructions":["schema_version","document_type","product_id","status","target_archetype","builder","input_artifacts","preconditions","build_steps","expected_outputs","acceptance_checks","blocked_reasons","source_versions"],
 "quality-report":["schema_version","document_type","product_id","status","auditor","independent_review","reviewed_at","checked_artifacts","checks","findings","limitations","release_blockers"],
 "approval":["schema_version","document_type","product_id","status","approved_by","approved_at","scope","artifact_versions","notes"]
};
const isObject=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const isDate=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v));
const isUrl=v=>{try{return ["http:","https:"].includes(new URL(v).protocol)}catch{return false}};

export function evaluatePacket(packet,productId,{gate=false}={}) {
 const errors=[],warnings=[];
 for(const name of NAMES) if(!isObject(packet[name])) errors.push(name+".json falta o no es un objeto JSON.");
 if(errors.length)return {product_id:productId,status:"invalid",errors,warnings,gate_passed:false};
 for(const name of NAMES){
  const doc=packet[name];
  for(const field of REQUIRED[name])if(!(field in doc))errors.push(name+": falta "+field);
  if(doc.schema_version!=="1.0.0")errors.push(name+": schema_version debe ser 1.0.0.");
  if(doc.document_type!==TYPES[name])errors.push(name+": document_type incorrecto.");
  if(doc.product_id!==productId)errors.push(name+": product_id no coincide con la carpeta.");
 }
 const report=packet["research-report"],sourceIds=new Map();
 if(!Array.isArray(report.source_register))errors.push("source_register debe ser un array.");
 else for(const s of report.source_register){
  if(!isObject(s)||!s.source_id){errors.push("source_register: entrada sin source_id.");continue;}
  if(sourceIds.has(s.source_id))errors.push("source_register: source_id duplicado "+s.source_id);
  sourceIds.set(s.source_id,s);
  if(!["E1","E2","E3","E4"].includes(s.evidence_class))errors.push("source "+s.source_id+": evidence_class inválida.");
  if(s.source_url&&!isUrl(s.source_url))errors.push("source "+s.source_id+": URL inválida.");
 }
 for(const fact of report.confirmed_facts||[])for(const id of fact.evidence_ids||[]){
  const s=sourceIds.get(id);
  if(!s)errors.push("confirmed_facts: fuente inexistente "+id);
  else if(s.evidence_class!=="E1"||s.verification_status!=="verified")errors.push("confirmed_facts: "+id+" no es E1 verificada.");
 }
 for(const fact of report.reported_catalogue_facts||[])for(const id of fact.evidence_ids||[])if(!sourceIds.has(id))errors.push("reported_catalogue_facts: fuente inexistente "+id);
 for(const evidence of report.external_evidence||[]){
  const s=sourceIds.get(evidence.source_id);
  if(!s)errors.push("external_evidence: fuente inexistente "+evidence.source_id);
  else if(s.evidence_class==="E1")errors.push("external_evidence: fuente E1 mal clasificada como externa.");
 }
 for(const estimate of report.estimates||[])if(!estimate.basis||!estimate.uncertainty||!["blockout_only","not_for_final","editorial_only"].includes(estimate.allowed_use))errors.push("Cada estimate requiere basis, uncertainty y uso limitado.");
 const refs=packet["reference-analysis"];
 for(const ref of refs.references||[]){
  if(ref.source_url!==null&&!isUrl(ref.source_url))errors.push("reference-analysis: URL inválida en "+(ref.reference_id||"referencia"));
  if(!ref.source_url&&!ref.local_path)errors.push("reference-analysis: se requiere source_url o local_path en "+(ref.reference_id||"referencia"));
  if(ref.role==="koffein_product_identity"){
   if(ref.evidence_class!=="E1")errors.push("reference-analysis: las fotos de identidad Koffein deben ser E1.");
   const source=sourceIds.get(ref.source_id);
   if(!source||source.evidence_class!=="E1"||source.verification_status!=="verified")errors.push("reference-analysis: identidad Koffein requiere fuente E1 verificada en source_register.");
   if(ref.approval_status!=="approved"||ref.analysis_status!=="human_reviewed")errors.push("reference-analysis: foto de identidad Koffein requiere análisis y aprobación humana.");
   if(!ref.local_path)errors.push("reference-analysis: foto real aprobada requiere local_path dentro del repositorio.");
  } else if(ref.evidence_class==="E1")errors.push("reference-analysis: referencia externa/no-identidad no puede ser E1.");

  if(!Array.isArray(ref.observations)||!Array.isArray(ref.unknowns))errors.push("reference-analysis: observations y unknowns deben ser arrays.");
 }
 const geometry=packet["geometry-spec"];
 for(const [key,value] of Object.entries(geometry.dimensions_mm||{})){
  if(value!==null&&(typeof value!=="number"||!Number.isFinite(value)||value<0))errors.push("dimensions_mm."+key+" debe ser número no negativo o null.");
  if(value!==null&&!(geometry.dimension_evidence_ids||[]).length)errors.push("geometry-spec: dimensión "+key+" sin dimension_evidence_ids.");
 }
 if(["measured","calibrated_estimate"].includes(geometry.scale_status)&&!(geometry.dimension_evidence_ids||[]).length)errors.push("geometry-spec: escala calibrada sin evidencia.");
 const instructions=packet["production-instructions"];
 if(instructions.status==="ready_for_build"&&instructions.builder?.adapter_status!=="implemented")errors.push("ready_for_build requiere builder.adapter_status=implemented.");
 if(instructions.status==="ready_for_build"&&(instructions.blocked_reasons||[]).length)errors.push("ready_for_build no puede tener blocked_reasons.");
 const quality=packet["quality-report"];
 if(quality.status==="approved"){
  if(quality.independent_review!==true)errors.push("QA approved requiere independent_review=true.");
  if(quality.reviewed_at&&!isDate(quality.reviewed_at))errors.push("quality-report.reviewed_at inválido.");
  if((quality.findings||[]).some(f=>["CRITICAL","HIGH"].includes(f.severity)))errors.push("QA: hallazgos CRITICAL/HIGH bloquean.");
  if((quality.release_blockers||[]).length)errors.push("QA: release_blockers bloquean aprobación.");
 }
 const approval=packet.approval;
 if(approval.status==="approved"&&(!approval.approved_by||!isDate(approval.approved_at)||!Object.keys(approval.artifact_versions||{}).length))errors.push("approval approved requiere responsable, fecha y versiones.");
 const gateChecks={
  research_approved:report.status==="approved",
  references_reviewed:refs.analysis_status==="human_reviewed",
  geometry_approved:geometry.status==="approved",
  instructions_ready:instructions.status==="ready_for_build",
  independent_qa_approved:quality.status==="approved"&&quality.independent_review===true,
  human_approval_recorded:approval.status==="approved"&&Boolean(approval.approved_by)&&isDate(approval.approved_at)
 };
 const gatePassed=Object.values(gateChecks).every(Boolean)&&errors.length===0;
 if(gate&&!gatePassed)for(const [key,pass]of Object.entries(gateChecks))if(!pass)errors.push("GATE BLOCKED: falta "+key+".");
 return {product_id:productId,status:errors.length?"invalid":gatePassed?"approved_for_handoff":"valid_draft",errors,warnings,gate_checks:gateChecks,gate_passed:gatePassed};
}
function loadPacket(id,root=ROOT){
 const folder=path.join(root,"assets/product-intake/research",id),packet={};
 for(const name of NAMES){const file=path.join(folder,name+".json");if(fs.existsSync(file)){try{packet[name]=JSON.parse(fs.readFileSync(file,"utf8"))}catch(e){throw new Error(name+".json: JSON inválido: "+e.message)}}}
 return packet;
}
export function validatePacket(id,options={}){return evaluatePacket(loadPacket(id,options.root||ROOT),id,options)}
function main(){
 const argv=process.argv.slice(2),all=argv.includes("--all"),gate=argv.includes("--gate"),i=argv.indexOf("--product-id"),id=i>=0?argv[i+1]:null;
 if((!all&&!id)||(all&&id))throw new Error("Usa --all o --product-id <id>.");
 const ids=all?fs.readdirSync(PACKET_ROOT,{withFileTypes:true}).filter(d=>d.isDirectory()&&!d.name.startsWith(".")).map(d=>d.name).filter(id=>NAMES.some(n=>fs.existsSync(path.join(PACKET_ROOT,id,n+".json")))):[id];
 if(!ids.length)throw new Error("No se encontraron expedientes.");
 const results=ids.map(id=>validatePacket(id,{gate}));
 console.log(JSON.stringify({validator_version:"1.0.0",mode:gate?"approval_gate":"document_integrity",checked:results.length,results},null,2));
 if(results.some(r=>r.errors.length))process.exitCode=1;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{main()}catch(e){console.error("[research-validator] "+e.message);process.exitCode=1}}
