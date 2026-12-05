#!/usr/bin/env node
/**
 * Search openly licensed visual references. Stores provenance metadata only;
 * never downloads image files or scrapes general-purpose search engines.
 */
import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  const out = {};
  for (let i=0;i<argv.length;i++) {
    const token=argv[i];
    if(token==="--help") out.help=true;
    else if(token.startsWith("--") && argv[i+1] && !argv[i+1].startsWith("--")) out[token.slice(2)]=argv[++i];
    else throw new Error("Argumento desconocido o incompleto: "+token);
  }
  if(!out.query && !out.help) throw new Error('Uso: node tools/reference-research/search-references.mjs --query "ceramic espresso cup side view" [--provider both] [--limit 8] [--role geometry_inspiration] [--out ruta.json]');
  return out;
}
const str=v=>typeof v==="string"?v:"";
const now=()=>new Date().toISOString();
async function getJson(url) {
  const res=await fetch(url,{headers:{"Accept":"application/json","User-Agent":"Koffein3DResearch/1.0 (https://github.com/mejoaandres82-ui/Koffein)"},signal:AbortSignal.timeout(20000)});
  if(!res.ok) throw new Error("HTTP "+res.status+" para "+url);
  return res.json();
}
async function openverse(query,limit) {
  const url=new URL("https://api.openverse.org/v1/images/");
  url.searchParams.set("q",query); url.searchParams.set("page_size",String(limit)); url.searchParams.set("license_type","commercial");
  const data=await getJson(url);
  return (data.results||[]).map(x=>({id:"openverse:"+x.id,provider:"openverse",title:str(x.title),creator:str(x.creator),creator_url:str(x.creator_url),source_url:str(x.foreign_landing_url),image_url:str(x.url),thumbnail_url:str(x.thumbnail),license:str(x.license),license_version:str(x.license_version),license_url:str(x.license_url),attribution:str(x.attribution),width:x.width??null,height:x.height??null,retrieved_at:now(),query}));
}
async function wikimedia(query,limit) {
  const url=new URL("https://commons.wikimedia.org/w/api.php");
  const params={action:"query",generator:"search",gsrsearch:query+" filetype:bitmap",gsrnamespace:"6",gsrlimit:String(limit),prop:"imageinfo",iiprop:"url|extmetadata",iiurlwidth:"800",format:"json",origin:"*"};
  for(const [k,v] of Object.entries(params)) url.searchParams.set(k,v);
  const data=await getJson(url);
  return Object.values(data.query?.pages||{}).map(page=>{
    const info=page.imageinfo?.[0]||{}, meta=info.extmetadata||{};
    const clean=k=>str(meta[k]?.value).replace(/<[^>]*>/g,"").trim();
    return {id:"wikimedia:"+page.pageid,provider:"wikimedia_commons",title:str(page.title),creator:clean("Artist"),creator_url:"",source_url:str(info.descriptionurl),image_url:str(info.url),thumbnail_url:str(info.thumburl),license:clean("LicenseShortName"),license_version:"",license_url:clean("LicenseUrl"),attribution:clean("Attribution")||clean("Artist"),width:info.width??null,height:info.height??null,retrieved_at:now(),query};
  });
}
async function main(){
  const a=parseArgs(process.argv.slice(2));
  if(a.help){console.log("Openverse + Wikimedia Commons metadata search. No image downloads.");return;}
  const query=a.query.trim(), provider=a.provider||"both", limit=Math.max(1,Math.min(20,Number(a.limit||8))), role=a.role||"geometry_inspiration";
  const providers=[];
  if(provider==="both"||provider==="openverse") providers.push(["openverse",openverse]);
  if(provider==="both"||provider==="wikimedia") providers.push(["wikimedia",wikimedia]);
  if(!providers.length) throw new Error("--provider debe ser both, openverse o wikimedia");
  const results=[],errors=[];
  // Run sequentially: Wikimedia Commons asks clients not to parallelize API calls.
  for(const [name,search] of providers){try{results.push(...(await search(query,limit)).map(x=>({...x,assigned_role:role,approval_status:"pending_review"})));}catch(e){errors.push({provider:name,error:e.message});}}
  const unique=[...new Map(results.map(x=>[x.id,x])).values()];
  const manifest={manifest_version:"1.0.0",query,retrieved_at:now(),policy:"Metadata only. Verify license and attribution before commercial reuse. External references do not establish Koffein product identity.",errors,result_count:unique.length,results:unique};
  const output=a.out?path.resolve(a.out):null;
  if(output){fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(manifest,null,2)+"\n","utf8");}
  console.log(JSON.stringify({...manifest,output},null,2));
  if(!unique.length) process.exitCode=2;
}
main().catch(e=>{console.error("[reference-search] "+e.message);process.exitCode=1;});
