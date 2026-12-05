#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..");
const CATALOG=path.join(ROOT,"catalog/koffein_content_model_v7.json");
const PACKET_ROOT=path.join(ROOT,"assets/product-intake/research");
const today=()=>new Date().toISOString().slice(0,10);
const readJson=file=>JSON.parse(fs.readFileSync(file,"utf8"));

export function buildStarterPacket(product,manifest={results:[]},date=today()) {
  const id=product.id,sourceId="catalogue-v7",sourcePath="catalog/koffein_content_model_v7.json#/items/"+id;
  const sourceRegister=[{
    source_id:sourceId,source_type:"catalogue_transcription",title:"Catálogo Koffein V7 del repositorio",
    source_url:null,source_path:sourcePath,creator:"Koffein repository",license:null,date_accessed:date,
    evidence_class:"E1",verification_status:"verified",
    use_limit:"Confirma únicamente lo que la transcripción del catálogo registra; no confirma vigencia de precio, receta, servicio ni dimensiones."
  }];
  const externalEvidence=[];
  for(const ref of manifest.results||[]) {
    const refId="external-"+String(ref.id||externalEvidence.length).replace(/[^a-zA-Z0-9_-]/g,"-");
    sourceRegister.push({
      source_id:refId,source_type:"external_visual_reference",title:ref.title||refId,
      source_url:ref.source_url||null,source_path:null,creator:ref.creator||null,license:ref.license||null,
      date_accessed:date,evidence_class:"E2",verification_status:"pending",
      use_limit:"Referencia externa candidata; no analizada ni aprobada. Inspiración geométrica únicamente, nunca evidencia de identidad Koffein."
    });
    externalEvidence.push({
      claim:"Referencia visual candidata descubierta por buscador; requiere inspección y revisión de licencia.",
      source_id:refId,evidence_class:"E2",
      limitations:"No se afirma que la imagen haya sido abierta, analizada o aprobada; no demuestra el producto real servido por Koffein."
    });
  }
  const reported=[];
  for(const [label,value] of [
    ["Nombre registrado en catálogo",product.name],["Categoría registrada",product.category],
    ["Descripción transcrita",product.description],["Ingredientes registrados",product.ingredients],
    ["Texto técnico transcrito",product.tech],["Precio transcrito",{amount:product.price,currency:"MXN"}]
  ]) if(value!==undefined) reported.push({claim:label,value,evidence_ids:[sourceId],status:"transcribed_not_live_verified"});
  const unknowns=[
    "Identidad y material del recipiente real.",
    "Dimensiones físicas del recipiente y espesor de pared.",
    "Volumen realmente servido y altura de llenado.",
    "Receta vigente: dosis, rendimiento, tiempo y temperatura.",
    "Apariencia de superficie y presencia de crema en el servicio real.",
    "Accesorios o acompañantes realmente servidos.",
    "Fotografías propias del mismo servicio desde varias vistas.",
    "Ancla métrica o medición directa para escala absoluta."
  ];
  const packet={
    "research-report.json":{
      schema_version:"1.0.0",document_type:"koffein_product_research_report",product_id:id,product_name:product.name,
      report_version:"1.0.0",created_at:date,status:"draft",prompt_version:"1.0.0",
      research_methodology:[
        "Inicialización determinista desde el catálogo canónico y el manifiesto de referencias.",
        "No se declara investigación web, inspección visual ni verificación en barra en esta etapa.",
        "Los datos transcritos se separan de hechos confirmados; las dimensiones desconocidas permanecen null."
      ],
      source_register:sourceRegister,confirmed_facts:[],reported_catalogue_facts:reported,external_evidence:externalEvidence,estimates:[],unknowns,
      contradictions:[],
      decisions:[{decision:"No autorizar geometría final ni atribuir un recipiente genérico al producto.",basis:"No existe fotografía aprobada ni medición del recipiente real en este expediente inicial.",reversible:true}],
      recommendations:[
        "Solicitar fotografías del mismo servicio desde vistas frontal, lateral, tres cuartos y superior.",
        "Medir recipiente con regla o calibre y registrar método/unidades.",
        "Confirmar con barra qué representa la cantidad transcrita en el menú.",
        "Completar investigación y auditoría independiente antes de aprobar geometría."
      ],
      next_stage:"Completar evidencia primaria y ejecutar análisis visual; mantener draft hasta auditoría."
    },
    "reference-analysis.json":{
      schema_version:"1.0.0",document_type:"koffein_reference_analysis",product_id:id,analysis_status:"not_started",references:[],
      missing_views:["Fotografía frontal del servicio real","Fotografía lateral del mismo servicio","Fotografía tres cuartos del mismo servicio","Fotografía superior del mismo servicio","Macro de superficie, si aplica"],
      global_unknowns:["No se han inspeccionado imágenes reales en esta etapa.","Sin ancla métrica no se puede determinar escala absoluta."],
      limitations:["URLs del manifiesto no significan que la imagen haya sido abierta o analizada.","Las imágenes externas son inspiración E2/E3/E4 y no identidad Koffein."]
    },
    "geometry-spec.json":{
      schema_version:"1.0.0",document_type:"koffein_geometry_spec",product_id:id,status:"draft_blocked",
      coordinate_system:{up_axis:"Z",units:"metric"},scale_status:"unresolved",
      dimensions_mm:{height_mm:null,outer_diameter_mm:null,inner_diameter_mm:null,wall_thickness_mm:null,base_diameter_mm:null},
      dimension_evidence_ids:[],
      object_components:[
        {object_name:"VESSEL",purpose:"Recipiente real del servicio",geometry_source:"Pendiente de fotografía aprobada y medición",status:"unknown"},
        {object_name:"ESPRESSO_LIQUID",purpose:"Líquido servido",geometry_source:"Pendiente de geometría interior y nivel real",status:"unknown"},
        {object_name:"SURFACE_LAYER",purpose:"Capa superficial, solo si existe y es visible",geometry_source:"Activar únicamente con evidencia real",status:"conditional"}
      ],
      modeling_strategy:"No construir geometría final. Cuando existan fotos y medidas, derivar perfil del recipiente y superficie del líquido contenida, con mallas separadas. Blockout solo si se etiqueta provisional.",
      material_plan:[
        {material_id:"VESSEL_MATERIAL",basis:"No identificado en el servicio real.",status:"unknown"},
        {material_id:"ESPRESSO_LOOKDEV",basis:"Dirección visual provisional, ajustar con fotos reales.",status:"lookdev_estimate"}
      ],
      camera_plan:["Hero 4:5 tres cuartos","Frontal técnico","Lateral técnico","Cenital técnico","Macro condicional"],
      evidence_links:[sourceId],unknowns,limitations:[
        "No inferir dimensiones a partir de cantidades del menú.",
        "No agregar plato, cuchara, vapor, crema ni guarnición sin evidencia."
      ]
    },
    "production-instructions.json":{
      schema_version:"1.0.0",document_type:"koffein_production_instructions",product_id:id,status:"blocked",
      target_archetype:id==="espresso_doble"?"espresso_beverage":"pending_classification",
      builder:{tool:"Blender",entrypoint:"tools/blender/build_product_scene.py",adapter_status:id==="espresso_doble"?"implemented":"unknown"},
      input_artifacts:["research-report.json","reference-analysis.json","geometry-spec.json","quality-report.json","approval.json","catalog/3d-scenes/"+id+".scene.json"],
      preconditions:[
        "Fotografías reales revisadas y aprobadas.",
        "Recipiente identificado y dimensiones críticas medidas o justificadas.",
        "Geometría y propiedades materiales documentadas.",
        "Auditoría independiente aprobada.",
        "Aprobación humana registrada.",
        "Confirmar cobertura del arquetipo por el adaptador Blender."
      ],
      build_steps:[
        {step:1,action:"Generar blockout etiquetado como provisional con parámetros autorizados.",success_criteria:"No usar incógnitas como medidas finales."},
        {step:2,action:"Construir componentes geométricos separados.",success_criteria:"Topología válida y detalles sustentados por evidencia."},
        {step:3,action:"Aplicar materiales, cámaras e iluminación documentados.",success_criteria:"Sin alterar la identidad real del servicio."},
        {step:4,action:"Renderizar hero y vistas técnicas desde la misma escena.",success_criteria:"Todas las vistas comparten versión de modelo."},
        {step:5,action:"Exportar y validar GLB.",success_criteria:"Validación glTF sin errores y revisión visual."}
      ],
      expected_outputs:[
        {path:"assets/products/"+id+"/model/"+id+".blend",required:true,description:"Escena Blender editable."},
        {path:"assets/products/"+id+"/exports/"+id+".glb",required:true,description:"Modelo web validado."},
        {path:"assets/products/"+id+"/renders/",required:true,description:"Hero y vistas técnicas."}
      ],
      acceptance_checks:["Geometría coincide con evidencia aprobada.","Unidades y escala documentadas.","GLB sin errores de validación.","Renders desde la misma escena.","Sin piezas o ingredientes no documentados."],
      blocked_reasons:["Fotos reales y dimensiones pendientes.","Investigación no auditada ni aprobada.","Aprobación humana pendiente.","Adaptador Blender sujeto a validación del modelo real."],
      source_versions:{catalogue:"catalog/koffein_content_model_v7.json",scene_spec:"catalog/3d-scenes/"+id+".scene.json",builder:"tools/blender/build_product_scene.py"}
    },
    "quality-report.json":{
      schema_version:"1.0.0",document_type:"koffein_quality_report",product_id:id,status:"not_run",auditor:"not_assigned",
      independent_review:false,reviewed_at:null,
      checked_artifacts:["research-report.json","reference-analysis.json","geometry-spec.json","production-instructions.json","approval.json"],
      checks:{},findings:[],
      limitations:["No se ha ejecutado auditoría independiente; este archivo es plantilla y no constituye certificado."],
      release_blockers:["Investigación pendiente.","Fotos propias y escala métrica pendientes.","Geometría no aprobada.","Aprobación humana pendiente."]
    },
    "approval.json":{
      schema_version:"1.0.0",document_type:"koffein_human_approval",product_id:id,status:"pending",
      approved_by:null,approved_at:null,scope:"Sin aprobación. Plantilla para control humano del paquete de investigación y especificación 3D.",
      artifact_versions:{},notes:"No cambiar a approved sin revisión explícita y registro de las versiones exactas."
    }
  };
  packet["research-report.md"]=`# Expediente — ${product.name}

**Estado:** BORRADOR · no auditado · no aprobado  
**ID:** \`${id}\`  
**Fuente:** \`${sourcePath}\`

## Alcance
Ficha inicial generada desde catálogo y manifiesto. No representa investigación web, inspección visual ni confirmación de barra.

## Datos transcritos
${reported.map(f=>"- "+f.claim+": "+JSON.stringify(f.value)+" (no verificado en barra)").join("\n")}

## Incógnitas críticas
${unknowns.map(x=>"- "+x).join("\n")}

## Decisión provisional
No autorizar modelo final ni atribuir un recipiente genérico al producto. Las referencias externas son inspiración, no identidad Koffein.

## Siguiente paso
Obtener fotografías del mismo servicio y medidas del recipiente; después completar análisis visual, especificación, auditoría independiente y aprobación humana.
`;
  return packet;
}

export function writeStarterPacket(root,product,manifest={results:[]},date=today()) {
  const folder=path.join(root,"assets/product-intake/research",product.id);
  fs.mkdirSync(folder,{recursive:true});
  const manifestPath=path.join(folder,"reference-manifest.json");
  if(!fs.existsSync(manifestPath)) fs.writeFileSync(manifestPath,JSON.stringify({
    manifest_version:"1.0.0",query:product.name+" product serving reference",retrieved_at:new Date().toISOString(),
    errors:[],result_count:(manifest.results||[]).length,results:manifest.results||[]
  },null,2)+"\n","utf8");
  const packet=buildStarterPacket(product,manifest,date),created=[];
  for(const [name,value] of Object.entries(packet)) {
    const file=path.join(folder,name);
    if(fs.existsSync(file)) continue;
    fs.writeFileSync(file,typeof value==="string"?value:JSON.stringify(value,null,2)+"\n","utf8");
    created.push(name);
  }
  return {product_id:product.id,created,preserved:7-created.length,folder:path.relative(root,folder)};
}

function main(argv=process.argv.slice(2)) {
  const idIndex=argv.indexOf("--product-id"),id=idIndex>=0?argv[idIndex+1]:null;
  if(!id||!/^[a-z0-9_]+$/.test(id)||argv.length!==2) throw new Error("Uso: node tools/research/init-research-package.mjs --product-id <id>");
  const catalog=readJson(CATALOG),product=(catalog.items||[]).find(item=>item.id===id);
  if(!product) throw new Error("Producto no encontrado en catálogo: "+id);
  const folder=path.join(PACKET_ROOT,id),manifestPath=path.join(folder,"reference-manifest.json");
  const manifest=fs.existsSync(manifestPath)?readJson(manifestPath):{results:[]};
  console.log(JSON.stringify(writeStarterPacket(ROOT,product,manifest),null,2));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try { main(); } catch(error) { console.error("[research-init] "+error.message); process.exitCode=1; }
}
