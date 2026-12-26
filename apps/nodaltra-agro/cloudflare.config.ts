import { bindings, defineConfig, defineWorker } from "cf/config";
const hyperdriveId=process.env.NODALTRA_AGRO_HYPERDRIVE_ID;
export default defineConfig({
 accountId:process.env.CLOUDFLARE_ACCOUNT_ID,
 worker:defineWorker({
  name:"nodaltra-agro-api",entrypoint:"./src/index.mjs",compatibilityDate:"2026-12-10",
  compatibilityFlags:["nodejs_compat"],
  assets:{htmlHandling:"none",notFoundHandling:"single-page-application",runWorkerFirst:["/api/*","/healthz","/readyz"]},
  observability:{enabled:true,headSamplingRate:0.1,redactQueryString:true,
   logs:{enabled:true,invocationLogs:true,persist:true},traces:{enabled:true,headSamplingRate:0.05,persist:true}},
  env:{
   ASSETS:bindings.assets(),
   ...(hyperdriveId?{HYPERDRIVE:bindings.hyperdrive({id:hyperdriveId})}:{}),
   SUPABASE_URL:bindings.text("https://xsiwxnjrfnnlujgfctsn.supabase.co"),
   APP_ORIGIN:bindings.text(process.env.NODALTRA_AGRO_APP_ORIGIN||""),
   SUPABASE_PUBLISHABLE_KEY:bindings.secret(),BOOTSTRAP_SECRET:bindings.secret(),
   AUTH_LOGIN_LIMITER:bindings.rateLimit({namespace:"1206202601",simple:{limit:10,period:60}}),
   MUTATION_LIMITER:bindings.rateLimit({namespace:"1206202602",simple:{limit:60,period:60}})
  }
 })
});
