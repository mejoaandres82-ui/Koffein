#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..");
const RESEARCH_ROOT=path.join(ROOT,"assets/product-intake/research");
const object=x=>Boolean(x)&&typeof x==="object"&&!Array.isArray(x);
function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file,"utf8")); }
  catch(e) { throw new Error("JSON inválido/no accesible en "+file+": "+e.message); }
}

export function validateResearchPackage(root, productId) {
  const folder=path.join(root,"assets/product-intake/research",productId),errors=[],warnings=[];
  const required=["research-report.json","research-report.md","reference-manifest.json","reference-analysis.json","geometry-spec.json","production-instructions.json","quality-report.json"];
  for(const name of required) if(!fs.existsSync(path.join(folder,name))) errors.push("Falta archivo obligatorio: "+name);
  if(errors.length) return {product_id:productId,errors,warnings,structurally_valid:false,final_build_authorized:false};
  const jsonNames=required.filter(x=>x.endsWith(".json")),data={};
  for(const name of jsonNames) { try { data[name]=readJson(path.join(folder,name)); } catch(e) { errors.push(e.message); } }
  if(errors.length) return {product_id:productId,errors,warnings,structurally_valid:false,final_build_authorized:false};

  const report=data["research-report.json"],manifest=data["reference-manifest.json"],analysis=data["reference-analysis.json"];
  const geometry=data["geometry-spec.json"],instructions=data["production-instructions.json"],qa=data["quality-report.json"];
  for(const [name,value] of Object.entries(data)) {
    if(!object(value)) errors.push(name+" debe tener objeto JSON raíz.");
    else if(name!=="reference-manifest.json" && value.product_id!==productId) errors.push(name+": product_id no coincide con el expediente.");
  }
  if(report.schema_version!=="1.0.0"||report.document_type!=="koffein_product_research_report") errors.push("research-report.json: schema/version inválida.");
  if(!["draft","research_in_progress","research_completed","blocked"].includes(report.report_status)) errors.push("report_status inválido.");
  if(!["pending","approved","rejected","blocked"].includes(report.approval_status)) errors.push("approval_status inválido.");
  for(const key of ["source_register","catalogue_transcription","confirmed_facts","external_evidence","estimates","unknowns","contradictions","recommendations"]) if(!Array.isArray(report[key])) errors.push("research-report.json: "+key+" debe ser arreglo.");
  if(!fs.readFileSync(path.join(folder,"research-report.md"),"utf8").trim()) errors.push("research-report.md está vacío.");
  if(!Array.isArray(manifest.results)||manifest.result_count!==manifest.results.length) errors.push("reference-manifest.json: result_count no coincide con results.");
  if(!Array.isArray(analysis.analyzed_references)) errors.push("reference-analysis.json: analyzed_references debe ser arreglo.");
  if(!["pending_references","analyzed_pending_review","analysis_failed","human_reviewed"].includes(analysis.analysis_status)) errors.push("reference-analysis.json: analysis_status inválido.");
  if(!["not_ready","blockout_only","ready_for_build","approved"].includes(geometry.spec_status)) errors.push("geometry-spec.json: spec_status inválido.");
  if(geometry.units!=="mm"||!Array.isArray(geometry.geometry_components)||!Array.isArray(geometry.unresolved_fields)) errors.push("geometry-spec.json: unidades o arreglos requeridos inválidos.");
  if(!object(instructions.authorization)||!Array.isArray(instructions.commands)||!Array.isArray(instructions.stop_conditions)) errors.push("production-instructions.json: estructura incompleta.");
  if(!["blocked","research_ready","preview_only","final_build_ready","built_pending_qa","released"].includes(instructions.production_stage)) errors.push("production-instructions.json: production_stage inválido.");
  if(!["blocked","needs_revision","approved_with_limitations","approved"].includes(qa.audit_status)||!Array.isArray(qa.findings)||!Array.isArray(qa.blocking_findings)) errors.push("quality-report.json: estructura/estado de auditoría inválido.");
  if(qa.audit_status==="approved"&&qa.blocking_findings.length) errors.push("Auditoría aprobada con hallazgos bloqueantes.");
  if(qa.final_build_authorized&&qa.audit_status!=="approved") errors.push("QA autoriza final build sin audit_status=approved.");
  if(report.approval_status==="approved"&&qa.audit_status!=="approved") errors.push("Reporte aprobado sin auditoría aprobada.");

  const manifestIds=new Set((manifest.results||[]).map(x=>x.id));
  for(const ref of analysis.analyzed_references||[]) if(ref.reference_id&&!manifestIds.has(ref.reference_id)&&!ref.local_path) warnings.push("Referencia sin ID en manifiesto ni local_path: "+ref.reference_id);
  const finalAllowed=instructions.authorization?.final_build_allowed===true;
  if(finalAllowed) {
    if(report.approval_status!=="approved") errors.push("Build final autorizado pero reporte no aprobado.");
    if(qa.audit_status!=="approved"||!qa.final_build_authorized) errors.push("Build final autorizado pero QA no lo permite.");
    if(!["ready_for_build","approved"].includes(geometry.spec_status)) errors.push("Build final autorizado pero geometría no está lista.");
    if(!geometry.overall_dimensions_mm||!geometry.fill_specification) errors.push("Build final sin dimensiones o especificación de llenado.");
    if(!geometry.builder_compatibility?.adapter_available) errors.push("Build final sin adapter Blender compatible.");
    const actual=(analysis.analyzed_references||[]).some(x=>x.reference_role==="actual_product_identity"&&x.approval_status==="approved");
    if(!actual) errors.push("Build final sin fotografía aprobada de identidad real del producto.");
  } else warnings.push("Build final bloqueado: condición segura mientras falte aprobación/evidencia.");
  if(!manifest.results?.length) warnings.push("Búsqueda sin referencias externas; no sustituir con imágenes inventadas.");
  if(report.unknowns?.length) warnings.push(report.unknowns.length+" campos siguen sin resolver.");
  return {product_id:productId,errors,warnings,structurally_valid:errors.length===0,final_build_authorized:finalAllowed&&errors.length===0,audit_status:qa.audit_status,report_status:report.report_status};
}

function parseArgs(argv) {
  const out={ids:[],requireApproved:false};
  for(let i=0;i<argv.length;i++) {
    if(argv[i]==="--require-approved") out.requireApproved=true;
    else if(argv[i]==="--all") out.all=true;
    else if(argv[i]==="--product-id"&&argv[i+1]) out.ids.push(argv[++i]);
    else throw new Error("Argumento desconocido o incompleto: "+argv[i]);
  }
  if(!out.all&&!out.ids.length) throw new Error("Usa --product-id <id> o --all.");
  return out;
}
const cli=parseArgs(process.argv.slice(2));
if(cli.all&&fs.existsSync(RESEARCH_ROOT)) cli.ids.push(...fs.readdirSync(RESEARCH_ROOT,{withFileTypes:true}).filter(x=>x.isDirectory()).map(x=>x.name));
const results=cli.ids.map(id=>validateResearchPackage(ROOT,id));
for(const result of results) console.log(JSON.stringify(result,null,2));
if(results.some(x=>!x.structurally_valid)) process.exitCode=1;
else if(cli.requireApproved&&results.some(x=>!x.final_build_authorized)) process.exitCode=2;
else console.log("Research package validation passed. Structural validity does not mean production approval.");
