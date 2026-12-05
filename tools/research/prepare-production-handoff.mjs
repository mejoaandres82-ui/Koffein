#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {fileURLToPath} from "node:url";
import {validatePacket} from "./validate-research-packet.mjs";
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..");
const args=process.argv.slice(2),i=args.indexOf("--product-id"),id=i>=0?args[i+1]:null;
if(!id||args.length!==2){console.error("Uso: node tools/research/prepare-production-handoff.mjs --product-id <id>");process.exit(2)}
const folder=path.join(ROOT,"assets/product-intake/research",id),result=validatePacket(id,{gate:true});
if(!result.gate_passed){console.error(JSON.stringify({status:"blocked",message:"No se creó handoff: el expediente no superó todas las aprobaciones.",result},null,2));process.exit(1)}
const read=name=>JSON.parse(fs.readFileSync(path.join(folder,name+".json"),"utf8"));
const hash=name=>crypto.createHash("sha256").update(fs.readFileSync(path.join(folder,name+".json"))).digest("hex");
const names=["research-report","reference-analysis","geometry-spec","production-instructions","quality-report","approval"];
const handoff={schema_version:"1.0.0",document_type:"koffein_approved_production_handoff",product_id:id,created_at:new Date().toISOString(),authorization:{status:"approved",gate_checks:result.gate_checks},artifact_sha256:Object.fromEntries(names.map(n=>[n,hash(n)])),geometry_spec:read("geometry-spec"),production_instructions:read("production-instructions"),reference_analysis:read("reference-analysis"),rule:"Approved instruction handoff only; it does not prove Blender execution or asset outputs exist."};
const output=path.join(folder,"production-handoff.json");fs.writeFileSync(output,JSON.stringify(handoff,null,2)+"\n","utf8");
console.log(JSON.stringify({status:"handoff_created",product_id:id,path:path.relative(ROOT,output)},null,2));
