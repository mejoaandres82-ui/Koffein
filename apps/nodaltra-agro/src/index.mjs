import { isSafeAgroRuntimeRole } from "./deploy-contract.mjs";
import { app as coreApp } from "../../nodaltra-api/src/index.mjs";
import { createPgPool, withTransaction } from "../../nodaltra-api/src/db.mjs";
import { createAgroRouter } from "./routes.mjs";

coreApp.route("/api/agro", createAgroRouter());

const MIGRATIONS = [
 "001_command_ledger.sql","002_order_vertical_slice.sql","003_device_registry_catalog_sync.sql",
 "004_outbox_delivery.sql","005_outbox_fencing_and_dead_letter.sql","006_consumer_inbox.sql",
 "007_kitchen_tickets.sql","008_kitchen_ticket_lifecycle.sql","009_identity_authorization.sql",
 "010_inventory_ledger.sql","011_membership_invitations.sql","012_multi_tenant_dispatcher.sql",
 "013_member_administration.sql","014_catalog_management.sql","015_business_model_profiles.sql",
 "016_operational_catalog_and_public_menu.sql","017_economic_network.sql","018_b2b_order_lines.sql",
 "019_economic_network_integrity.sql","020_public_schema_rls_and_definer_hardening.sql",
 "021_agro_reference_data_permissions.sql","022_agro_official_economic_intelligence.sql",
 "023_livestock_economic_intelligence.sql","024_agro_livestock_data_pipeline.sql",
 "025_agro_reference_data_permissions.sql","026_agro_livestock_ingestion_policy_hardening.sql",
 "027_siap_livestock_source_registry.sql","028_agro_producer_buyer_network.sql",
 "029_agro_business_model_industries.sql","030_agro_runtime_privileges_and_public_views.sql",
 "031_agro_public_views_security_invoker.sql","032_agro_public_view_select_only.sql",
 "033_agro_producer_workbench.sql",
 "034_agro_intelligence_and_integrity.sql","035_agro_managed_supply_supplier_quotes.sql",
 "036_agro_managed_supply_specifications.sql","037_agro_forecast_runs.sql","038_agro_climate_request_events.sql","039_agro_supplier_availability_confirmation.sql","040_agro_supplier_outreach_tracking.sql","041_agro_supplier_quote_outreach_link.sql"
];
const allowed = p => p.startsWith("/api/agro/") || p.startsWith("/api/auth/") ||
 p.startsWith("/api/members/") || p === "/api/platform/bootstrap" || p === "/healthz";

async function ready(env) {
 try {
  const result = await withTransaction(createPgPool(env), async client => {
   const m = await client.query("SELECT version FROM public.nodaltra_schema_migrations");
   const applied = new Set(m.rows.map(x => x.version));
   const missing = MIGRATIONS.filter(x => !applied.has(x));
   const r = await client.query(
    "SELECT rolname AS role,rolcanlogin,rolsuper,rolbypassrls,"+
    "pg_has_role(current_user,'nodaltra_app','USAGE') AS inherits_app_permissions,"+
    "EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace "+
    "WHERE n.nspname='public' AND left(c.relname,9)='nodaltra_' AND c.relkind IN ('r','p') AND c.relowner=pg_roles.oid"+
    ") AS owns_protected_objects FROM pg_roles WHERE rolname=current_user"
   );
   const role = r.rows[0];
   return { missing, role:role?.role||null, safe:isSafeAgroRuntimeRole(role) };
  });
  const blockers=[...(result.missing.length?["MIGRATIONS_PENDING"]:[]),...(!result.safe?["UNSAFE_RUNTIME_DATABASE_ROLE"]:[])];
  return Response.json({ok:!blockers.length,service:"nodaltra-agro",status:blockers.length?"not_ready":"ready",
   blockers,missingMigrations:result.missing,runtimeRole:result.role},
   {status:blockers.length?503:200,headers:{"cache-control":"no-store"}});
 } catch {
  return Response.json({ok:false,service:"nodaltra-agro",status:"database_unavailable"},
   {status:503,headers:{"cache-control":"no-store"}});
 }
}
export default {
 fetch(request,env,ctx) {
  const path=new URL(request.url).pathname;
  if(path==="/readyz") return ready(env);
  if(allowed(path)) return coreApp.fetch(request,env,ctx);
  if(env?.ASSETS) return env.ASSETS.fetch(request);
  return new Response("Not Found",{status:404,headers:{"cache-control":"no-store"}});
 }
};
