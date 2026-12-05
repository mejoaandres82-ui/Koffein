#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..");
const SEARCH=path.join(ROOT,"tools/reference-research/search-references.mjs");
const PLAN=path.join(ROOT,"research/editorial-3d/query-plan.v1.json");
const OUTPUT=path.join(ROOT,"research/editorial-3d/01-image-corpus.json");
function parse(argv){const a={};for(let i=0;i<argv.length;i++){const k=argv[i];if(k==="--dry-run")a.dryRun=true;else if(k.startsWith("--")&&argv[i+1]&&!argv[i+1].startsWith("--"))a[k.slice(2)]=argv[++i];else throw new Error("Argumento incompleto: "+k);}return a;}
export function normalizeImageUrl(value){if(!value||typeof value!=="string")return "";try{const u=new URL(value);u.hash="";for(const k of [...u.searchParams.keys()])if(/^utm_/i.test(k))u.searchParams.delete(k);return u.toString();}catch{return value.trim();}}
export function mergeReferences(items){
 const map=new Map();
 for(const s of items){const key=normalizeImageUrl(s.image_url)||s.id||s.source_url;if(!key)continue;
  if(!map.has(key))map.set(key,{reference_id:s.id||"ref:"+Buffer.from(key).toString("base64url").slice(0,20),providers:[],archetype_ids:[],editorial_set_ids:[],assigned_roles:[],queries:[],title:s.title||"",creator:s.creator||"",creator_url:s.creator_url||"",source_url:s.source_url||"",image_url:s.image_url||"",thumbnail_url:s.thumbnail_url||"",license:s.license||"",license_version:s.license_version||"",license_url:s.license_url||"",attribution:s.attribution||"",width:s.width??null,height:s.height??null,retrieved_at:s.retrieved_at||null,selected_buckets:[],selected_for_analysis:false,inspection_status:"metadata_only",license_status:"metadata_recorded_pending_verification"});
  const t=map.get(key);const add=(f,v)=>{if(v&&!t[f].includes(v))t[f].push(v);};
  add("providers",s.provider);add("archetype_ids",s.archetype_id);add("editorial_set_ids",s.editorial_set_id);add("assigned_roles",s.assigned_role||s.role);add("queries",s.query);
  for(const f of ["title","creator","source_url","image_url","license","license_url"])if(!t[f]&&s[f])t[f]=s[f];
  for(const f of ["width","height"])if(t[f]==null&&s[f]!=null)t[f]=s[f];
 }
 return [...map.values()];
}
export function selectBucket(items,predicate,limit){const score=r=>Number(r.width||0)*Number(r.height||0)+[r.title,r.creator,r.license,r.license_url,r.source_url,r.image_url].filter(Boolean).length*1000;return items.filter(predicate).sort((a,b)=>score(b)-score(a)).slice(0,limit).map(r=>r.reference_id);}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function main(){
 const a=parse(process.argv.slice(2));const planPath=a.plan?path.resolve(ROOT,a.plan):PLAN;const outPath=a.out?path.resolve(ROOT,a.out):OUTPUT;const plan=JSON.parse(fs.readFileSync(planPath,"utf8"));const jobs=[];
 for(const f of plan.families||[])for(const q of f.queries||[])jobs.push({query:q,archetype_id:f.id,role:f.role||"geometry_inspiration",limit:Number(a.limit||plan.collection.family_query_limit_per_provider||10)});
 for(const s of plan.editorial_sets||[])for(const q of s.queries||[])jobs.push({query:q,editorial_set_id:s.id,role:s.role,limit:Number(a.supplementalLimit||plan.collection.supplemental_query_limit_per_provider||5)});
 const queue=jobs.slice(0,Number(a.maxQueries||jobs.length));if(a.dryRun){console.log(JSON.stringify({status:"dry_run",query_count:queue.length,target:plan.target,queries:queue},null,2));return;}
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"koffein-editorial-"));const raw=[],errors=[],queryResults=[];
 try{for(let i=0;i<queue.length;i++){const job=queue[i],manifest=path.join(tmp,String(i)+".json");const run=spawnSync(process.execPath,[SEARCH,"--query",job.query,"--provider","both","--limit",String(job.limit),"--role",job.role,"--out",manifest],{cwd:ROOT,encoding:"utf8",timeout:120000});
  let data=null;try{if(fs.existsSync(manifest))data=JSON.parse(fs.readFileSync(manifest,"utf8"));}catch(e){errors.push({query:job.query,error:e.message});}
  if(data){queryResults.push({query:job.query,archetype_id:job.archetype_id||null,editorial_set_id:job.editorial_set_id||null,result_count:data.result_count||0,errors:data.errors||[]});for(const r of data.results||[])raw.push({...r,archetype_id:job.archetype_id,editorial_set_id:job.editorial_set_id});}
  else errors.push({query:job.query,error:run.error?.message||run.stderr||"No manifest written"});
  if(run.status!==0&&run.status!==2)errors.push({query:job.query,exit_code:run.status,stderr:(run.stderr||"").slice(0,1200)});
  if(i<queue.length-1)await sleep(Number(a.delayMs||350));
 }}finally{fs.rmSync(tmp,{recursive:true,force:true});}
 const merged=mergeReferences(raw),chosen=new Set(),counts=[];
 for(const f of plan.families||[]){const ids=selectBucket(merged,r=>r.archetype_ids.includes(f.id),f.target_count);ids.forEach(x=>chosen.add(x));counts.push({bucket_id:f.id,target:f.target_count,selected:ids.length,minimum:plan.target.min_per_archetype});for(const r of merged)if(ids.includes(r.reference_id)&&!r.selected_buckets.includes(f.id))r.selected_buckets.push(f.id);}
 for(const s of plan.editorial_sets||[]){const ids=selectBucket(merged,r=>r.editorial_set_ids.includes(s.id),s.target_count);ids.forEach(x=>chosen.add(x));counts.push({bucket_id:s.id,target:s.target_count,selected:ids.length,minimum:null});for(const r of merged)if(ids.includes(r.reference_id)&&!r.selected_buckets.includes(s.id))r.selected_buckets.push(s.id);}
 const selected=merged.filter(r=>chosen.has(r.reference_id)).slice(0,Number(plan.target.max_unique_references||550));const selectedIds=new Set(selected.map(r=>r.reference_id));for(const r of merged){r.selected_for_analysis=selectedIds.has(r.reference_id);r.inspection_status="metadata_only";}
 const shortfall=counts.some(x=>x.minimum&&x.selected<x.minimum);const status=selected.length>=plan.target.min_unique_references&&!shortfall?"metadata_target_reached_pending_visual_inspection":"metadata_collection_incomplete";
 const old=fs.existsSync(outPath)?JSON.parse(fs.readFileSync(outPath,"utf8")):{};
 const result={schema_version:"1.0.0",research_id:"KOFFEIN_EDITORIAL_3D",status,generated_at:new Date().toISOString(),query_plan:path.relative(ROOT,planPath).replaceAll("\\","/"),target:plan.target,
  progress:{queries_planned:jobs.length,queries_executed:queue.length,raw_results:raw.length,unique_metadata_references:merged.length,selected_unique_references:selected.length,visually_analyzed_unique_images:0,metadata_only:selected.length,license_verified:0},
  bucket_counts:counts,query_results:queryResults,references:merged,exploratory_visual_probes:old.exploratory_visual_probes||[],errors,
  policy:{metadata_is_not_visual_analysis:true,license_metadata_requires_source_review:true,no_external_image_is_product_identity:true,download_and_vision_are_separate_local_stage:true,no_images_uploaded_to_git:true}};
 fs.mkdirSync(path.dirname(outPath),{recursive:true});fs.writeFileSync(outPath,JSON.stringify(result,null,2)+"\n","utf8");console.log(JSON.stringify({status,progress:result.progress,bucket_counts:counts,error_count:errors.length},null,2));
 if(selected.length<plan.target.min_unique_references)process.exitCode=2;
}
const invokedPath=process.argv[1]?path.resolve(process.argv[1]):"";
const modulePath=path.resolve(fileURLToPath(import.meta.url));
if(invokedPath&&modulePath.toLowerCase()===invokedPath.toLowerCase())main().catch(e=>{console.error("[editorial-corpus] "+e.message);process.exitCode=1;});
