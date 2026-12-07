#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SOURCE_DIR = path.join(ROOT, "assets/3d-library/external/mint-cc0");
const DERIVATIVE_DIR = path.join(SOURCE_DIR, "derivatives/mikktspace");
const ACQUISITION_MANIFEST = path.join(SOURCE_DIR, "acquisition-manifest.v1.json");

function readGlbDocument(bytes, label) {
  if (bytes.toString("ascii",0,4)!=="glTF" || bytes.readUInt32LE(4)!==2 || bytes.readUInt32LE(8)!==bytes.length) {
    throw new Error("Invalid GLB 2.0 header: " + label);
  }
  let offset=12, document=null;
  while(offset+8<=bytes.length) {
    const length=bytes.readUInt32LE(offset), type=bytes.readUInt32LE(offset+4);
    offset+=8;
    if(offset+length>bytes.length) throw new Error("Truncated GLB chunk: " + label);
    if(type===0x4E4F534A) {
      if(document) throw new Error("Multiple JSON chunks: " + label);
      document=JSON.parse(bytes.subarray(offset,offset+length).toString("utf8").replace(/[\u0000 ]+$/g,""));
    }
    offset+=length;
  }
  if(!document || document.asset?.version!=="2.0") throw new Error("Missing glTF JSON document: " + label);
  return document;
}

function inspectTangents(document, label) {
  const materials=document.materials||[];
  let normalMapped=0, tangentProvided=0, tangentMissing=0;
  for(const mesh of document.meshes||[]) {
    for(const primitive of mesh.primitives||[]) {
      const material=materials[primitive.material]||{};
      if(material.normalTexture) {
        normalMapped++;
        if(primitive.attributes?.TANGENT!==undefined) tangentProvided++;
        else tangentMissing++;
      }
    }
  }
  if(tangentMissing>0) throw new Error("MikkTSpace derivative still lacks tangents on " + tangentMissing + " normal-mapped primitives: " + label);
  return {normal_mapped_primitives:normalMapped,tangent_provided_primitives:tangentProvided,tangent_missing_primitives:tangentMissing};
}

function run(command,args,label) {
  const result=spawnSync(command,args,{cwd:ROOT,encoding:"utf8",maxBuffer:8*1024*1024});
  if(result.stdout) process.stdout.write(result.stdout);
  if(result.stderr) process.stderr.write(result.stderr);
  if(result.error) throw result.error;
  if(result.status!==0) throw new Error(label+" failed with exit code "+result.status);
}

async function main() {
  const acquisition=JSON.parse(await readFile(ACQUISITION_MANIFEST,"utf8"));
  await mkdir(DERIVATIVE_DIR,{recursive:true});
  const results=[];
  for(const asset of acquisition.assets) {
    const source=path.join(ROOT,asset.path);
    const slug=asset.slug;
    const output=path.join(DERIVATIVE_DIR,slug+".glb");
    const report=path.join(DERIVATIVE_DIR,slug+".validation.json");
    const sourceBytes=await readFile(source);
    const sourceDocument=readGlbDocument(sourceBytes,slug);
    const sourceTangentReport=inspectTangents(sourceDocument,slug);
    if(sourceTangentReport.normal_mapped_primitives===0) {
      run(process.execPath,["tools/glb/validate-glb.mjs",source,report],"Khronos validation for "+slug);
      const validation=JSON.parse(await readFile(report,"utf8"));
      const issues=validation.issues||{};
      if(Number(issues.numErrors||0)>0 || Number(issues.numWarnings||0)>0) throw new Error("GLB without normal maps has Khronos issues: "+slug);
      results.push({slug,source_path:asset.path,derivative_path:null,source_sha256:asset.sha256,derivative_sha256:null,derivative_bytes:0,transform:"not_applicable_no_normal_texture",tangent_inspection:sourceTangentReport,khronos:{errors:Number(issues.numErrors||0),warnings:Number(issues.numWarnings||0),infos:Number(issues.numInfos||0)},status:"no_normal_map_tangent_derivative_not_required",storefront_approved:false});
      console.log("No normal map; tangent derivative not required: "+slug);
      continue;
    }
    run("npx",["--no-install","gltf-transform","tangents",source,output],"MikkTSpace tangent generation for "+slug);
    const outputBytes=await readFile(output);
    const gltf=readGlbDocument(outputBytes,slug);
    const tangentReport=inspectTangents(gltf,slug);
    run(process.execPath,["tools/glb/validate-glb.mjs",output,report],"Khronos validation for "+slug);
    const validation=JSON.parse(await readFile(report,"utf8"));
    const issues=validation.issues||{};
    const messages=issues.messages||[];
    const unresolved=messages.filter((item)=>item.code==="MESH_PRIMITIVE_GENERATED_TANGENT_SPACE");
    if(Number(issues.numErrors||0)>0) throw new Error("Khronos validator errors remain for "+slug);
    if(unresolved.length>0) throw new Error("Khronos tangent-space warning remains for "+slug);
    const sha256=createHash("sha256").update(outputBytes).digest("hex");
    results.push({
      slug,source_path:asset.path,
      derivative_path:path.relative(ROOT,output).split(path.sep).join("/"),
      source_sha256:asset.sha256,derivative_sha256:sha256,derivative_bytes:outputBytes.length,
      transform:"glTF Transform CLI tangents / MikkTSpace",
      tangent_inspection:tangentReport,
      khronos:{errors:Number(issues.numErrors||0),warnings:Number(issues.numWarnings||0),infos:Number(issues.numInfos||0)},
      status:"tangent_generated_and_khronos_valid_pending_visual_review",
      storefront_approved:false
    });
    console.log("MikkTSpace tangent derivative passed: "+slug+"; "+sha256);
  }
  const manifest={
    schema_version:"1.0.0",
    generated_at:new Date().toISOString(),
    transform:"glTF Transform tangents / MikkTSpace",
    originals_preserved:true,
    asset_count:results.length,
    policy:"Tangents address the Khronos generated-tangent-space warning. This is not visual acceptance, product identity validation, or storefront approval.",
    derivatives:results
  };
  await writeFile(path.join(DERIVATIVE_DIR,"derivative-manifest.v1.json"),JSON.stringify(manifest,null,2)+"\n","utf8");
  console.log("Generated and validated "+results.length+" MikkTSpace derivatives.");
}

main().catch((error)=>{
  console.error(error.stack||error.message||String(error));
  process.exitCode=1;
});
