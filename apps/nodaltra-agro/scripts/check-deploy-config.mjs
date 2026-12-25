import { validateHyperdriveConfiguration } from "../src/deploy-contract.mjs";
const required=["CLOUDFLARE_ACCOUNT_ID","CLOUDFLARE_API_TOKEN","NODALTRA_AGRO_HYPERDRIVE_ID","NODALTRA_AGRO_APP_ORIGIN","NODALTRA_AGRO_SUPABASE_PUBLISHABLE_KEY","NODALTRA_AGRO_BOOTSTRAP_SECRET","NODALTRA_AGRO_STAGING_LEDGER_RECONCILED"];
const missing=required.filter(n=>!process.env[n]?.trim());
if(missing.length){console.error("Faltan variables: "+missing.join(", "));process.exit(1);}
if(process.env.NODALTRA_AGRO_STAGING_LEDGER_RECONCILED!=="true"){console.error("Despliegue bloqueado: reconciliar primero el ledger 022–032 y sus checksums.");process.exit(1);}
const expected="https://xsiwxnjrfnnlujgfctsn.supabase.co";
if(process.env.NODALTRA_AGRO_SUPABASE_URL&&process.env.NODALTRA_AGRO_SUPABASE_URL.replace(/\/+$/,"")!==expected){console.error("La URL debe apuntar a nodaltra-staging.");process.exit(1);}
let origin;try{origin=new URL(process.env.NODALTRA_AGRO_APP_ORIGIN);}catch{}
if(!origin||origin.protocol!=="https:"||origin.origin!==process.env.NODALTRA_AGRO_APP_ORIGIN.replace(/\/+$/,"")||origin.pathname!=="/"||origin.search||origin.hash||origin.username||origin.password){console.error("APP_ORIGIN debe ser un origen HTTPS puro.");process.exit(1);}
if(!/^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(process.env.NODALTRA_AGRO_HYPERDRIVE_ID)){console.error("Hyperdrive ID inválido.");process.exit(1);}
if(!process.env.NODALTRA_AGRO_SUPABASE_PUBLISHABLE_KEY.startsWith("sb_publishable_")){console.error("Usa una publishable key, nunca service_role/secret key.");process.exit(1);}
if(process.env.NODALTRA_AGRO_BOOTSTRAP_SECRET.length<32){console.error("El secreto de bootstrap debe tener al menos 32 caracteres.");process.exit(1);}

const hyperdriveUrl=`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(process.env.CLOUDFLARE_ACCOUNT_ID)}/hyperdrive/configs/${encodeURIComponent(process.env.NODALTRA_AGRO_HYPERDRIVE_ID)}`;
let hyperdriveResponse;
try{
 hyperdriveResponse=await fetch(hyperdriveUrl,{
  method:"GET",
  headers:{Authorization:"Bearer "+process.env.CLOUDFLARE_API_TOKEN,Accept:"application/json"},
  signal:AbortSignal.timeout(10000)
 });
}catch{
 console.error("No se pudo verificar el Hyperdrive mediante la API de Cloudflare.");
 process.exit(1);
}
if(!hyperdriveResponse.ok){
 console.error("Cloudflare no permitió verificar el Hyperdrive (HTTP "+hyperdriveResponse.status+"). Revisa el ID y el permiso Hyperdrive Read del API token.");
 process.exit(1);
}
let hyperdrivePayload;
try{hyperdrivePayload=await hyperdriveResponse.json();}catch{}
if(!hyperdrivePayload?.success||!hyperdrivePayload?.result){
 console.error("Cloudflare no devolvió una configuración Hyperdrive verificable.");
 process.exit(1);
}
const hyperdriveCheck=validateHyperdriveConfiguration(hyperdrivePayload.result,{
 id:process.env.NODALTRA_AGRO_HYPERDRIVE_ID,
 supabaseUrl:expected,
 runtimeRole:"nodaltra_agro_runtime"
});
if(!hyperdriveCheck.ok){
 console.error("Hyperdrive rechazado: "+hyperdriveCheck.errors.join(", ")+".");
 process.exit(1);
}

console.log("Preflight correcto. /readyz debe aprobar migraciones y rol runtime seguro.");
