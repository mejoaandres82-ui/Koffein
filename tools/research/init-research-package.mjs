#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CATALOG = path.join(ROOT, "catalog/koffein_content_model_v7.json");
const RESEARCH = path.join(ROOT, "assets/product-intake/research");

function parseArgs(argv) {
  const out = {};
  for (let i=0;i<argv.length;i+=1) {
    if (argv[i].startsWith("--") && argv[i+1] && !argv[i+1].startsWith("--")) out[argv[i].slice(2)] = argv[++i];
    else throw new Error("Argumento desconocido o incompleto: " + argv[i]);
  }
  if (!out["product-id"] || !/^[a-z0-9_]+$/.test(out["product-id"])) throw new Error("Usa --product-id <id en snake_case>.");
  return out;
}
const readJson = file => JSON.parse(fs.readFileSync(file,"utf8"));
function writeIfMissing(file, value) {
  if (fs.existsSync(file)) return false;
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,typeof value==="string"?value:JSON.stringify(value,null,2)+"\n","utf8");
  return true;
}
function makeStarter(product, manifest) {
  const id=product.id, source="catalog/koffein_content_model_v7.json#/items/"+id;
  const transcription=[["name",product.name],["category",product.category],["description",product.description],["ingredients",product.ingredients],["technical_text",product.tech],["price_mxn",product.price]]
    .filter(([,v])=>v!==undefined)
    .map(([field,value])=>({field,value,source_ref:source,verification_status:"transcribed_unverified"}));
  const unknowns=[
    "Presentación real servida por Koffein y recipiente exacto.",
    "Dimensiones físicas y escala métrica del recipiente.",
    "Volumen real servido, nivel de llenado y perfil interior.",
    "Receta, dosis, rendimiento y parámetros de preparación.",
    "Material, acabado y color físico del recipiente.",
    "Fotografías reales aprobadas desde varias vistas."
  ];
  return {
    "research-report.json":{
      schema_version:"1.0.0",document_type:"koffein_product_research_report",product_id:id,product_name:product.name,report_version:"1.0.0",
      created_at:null,updated_at:null,report_status:"research_in_progress",approval_status:"pending",
      source_register:[{source_id:"catalogue-v7-"+id,source_type:"catalogue_transcription",locator:source,consulted:true,supports:["datos transcritos del producto"],limitations:"La transcripción no confirma receta, carta vigente, identidad física ni dimensiones."}],
      catalogue_transcription:transcription,confirmed_facts:[],
      external_evidence:(manifest.results||[]).map(ref=>({reference_id:ref.id,source_url:ref.source_url,creator:ref.creator||null,license:ref.license||null,license_url:ref.license_url||null,attribution:ref.attribution||null,evidence_class:"E2",license_status:ref.license||"not_verified",use_scope:"Inspiración visual externa; no acredita la presentación real de Koffein."})),
      estimates:[],unknowns,contradictions:[],recommendations:["Confirmar presentación y receta con barra.","Obtener fotos reales del mismo servicio desde varias vistas.","Medir recipiente o documentar un ancla métrica válida."],
      reference_manifest_path:"assets/product-intake/research/"+id+"/reference-manifest.json",reference_result_count:(manifest.results||[]).length,
      next_stage:(manifest.results||[]).length?"reference_analysis":"awaiting_owner_input",
      decision_log:[{decision:"Mantener el expediente en investigación y bloquear build final.",basis:"No existe evidencia suficiente para establecer identidad física y escala del producto."}]
    },
    "research-report.md":`# Expediente de investigación · ${product.name}

- Product ID: \`${id}\`
- Estado: INVESTIGACIÓN EN CURSO
- Aprobación: PENDIENTE
- Fuente: \`${source}\`

Esta ficha inicial deriva únicamente de la transcripción del catálogo. No confirma la receta, recipiente ni presentación real.

## Datos transcritos (no verificados)

${transcription.map(x=>"- **"+x.field+":** "+JSON.stringify(x.value)).join("\n")}

## Desconocidos

${unknowns.map(x=>"- "+x).join("\n")}

No autorizar modelo final. Completar investigación, obtener fotos reales y escala métrica válida. No rellenar desconocidos con datos inventados.
`,
    "reference-analysis.json":{
      schema_version:"1.0.0",product_id:id,analysis_status:"pending_references",analyzed_references:[],cross_reference_findings:[],
      missing_views:["front","three_quarter","side","top"],unresolved_questions:["No hay imágenes disponibles para analizar."],
      scale_assessment:{absolute_scale_recoverable:false,method:"none",dimensions_mm:null,limitations:["No existe ancla métrica ni fotografía aprobada."]},next_stage:"awaiting_owner_input"
    },
    "geometry-spec.json":{
      schema_version:"1.0.0",document_type:"koffein_geometry_specification",product_id:id,source_report_version:"1.0.0",
      spec_status:"not_ready",units:"mm",overall_dimensions_mm:null,scale_method:"none",geometry_components:[],
      material_specification:[],fill_specification:null,camera_lighting:{},evidence_refs:[],unresolved_fields:unknowns,
      builder_compatibility:{archetype_id:"unclassified_pending_research",adapter_available:false,adapter_version:null}
    },
    "production-instructions.json":{
      schema_version:"1.0.0",document_type:"koffein_production_instructions",product_id:id,instruction_version:"1.0.0",
      production_stage:"blocked",authorization:{status:"blocked",preview_build_allowed:true,final_build_allowed:false,reason:"Faltan fotos reales aprobadas, mediciones y auditoría independiente."},
      inputs:["research-report.json","reference-analysis.json","geometry-spec.json","quality-report.json"].map(x=>({path:x,role:"expediente de investigación",required:true})),
      commands:[],expected_outputs:["assets/products/"+id+"/source/"+id+".blend","assets/products/"+id+"/exports/"+id+".glb"],
      stop_conditions:["research report not approved","quality report not approved","no approved real-product photo","absolute dimensions unresolved","no compatible Blender adapter"],
      execution_record:null
    },
    "quality-report.json":{
      schema_version:"1.0.0",document_type:"koffein_research_quality_report",product_id:id,audit_version:"starter-1.0.0",audit_status:"blocked",
      reviewed_artifacts:["research-report.json","reference-manifest.json","reference-analysis.json","geometry-spec.json","production-instructions.json"],
      findings:[{id:"KOF-QA-001",severity:"HIGH",message:"No approved photos of the actual product are available.",artifact:"reference-analysis.json",status:"open",evidence:[]},
        {id:"KOF-QA-002",severity:"HIGH",message:"Absolute dimensions and fill geometry are unresolved.",artifact:"geometry-spec.json",status:"open",evidence:[]}],
      blocking_findings:["KOF-QA-001","KOF-QA-002"],corrective_actions:["Obtain and approve actual product photos.","Measure the vessel or obtain a valid metric anchor.","Complete independent audit."],
      final_build_authorized:false,reviewed_at:null
    }
  };
}

const args=parseArgs(process.argv.slice(2));
const catalog=readJson(CATALOG);
const product=(catalog.items||[]).find(x=>x.id===args["product-id"]);
if(!product) throw new Error("Producto no encontrado en catálogo: "+args["product-id"]);
const folder=path.join(RESEARCH,product.id); fs.mkdirSync(folder,{recursive:true});
const manifestFile=path.join(folder,"reference-manifest.json");
const manifest=fs.existsSync(manifestFile)?readJson(manifestFile):{result_count:0,results:[]};
const docs=makeStarter(product,manifest),created=[];
for(const [name,value] of Object.entries(docs)) if(writeIfMissing(path.join(folder,name),value)) created.push(name);
console.log(JSON.stringify({product_id:product.id,created,preserved_existing:6-created.length,folder:path.relative(ROOT,folder)},null,2));
