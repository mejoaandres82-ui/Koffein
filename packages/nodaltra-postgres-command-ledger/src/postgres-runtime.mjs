import { getMigrationChecksum, isMigrationChecksumCompatible } from './migration-checksum.mjs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const MIGRATION_FILES=Object.freeze([
 '001_command_ledger.sql','002_order_vertical_slice.sql','003_device_registry_catalog_sync.sql',
 '004_outbox_delivery.sql','005_outbox_fencing_and_dead_letter.sql','006_consumer_inbox.sql',
 '007_kitchen_tickets.sql','008_kitchen_ticket_lifecycle.sql','009_identity_authorization.sql',
 '010_inventory_ledger.sql','011_membership_invitations.sql','012_multi_tenant_dispatcher.sql','013_member_administration.sql','014_catalog_management.sql','015_business_model_profiles.sql','016_operational_catalog_and_public_menu.sql',
 '017_economic_network.sql','018_b2b_order_lines.sql','019_economic_network_integrity.sql','020_public_schema_rls_and_definer_hardening.sql','021_agro_official_economic_intelligence.sql','022_livestock_economic_intelligence.sql','023_agro_livestock_data_pipeline.sql','024_agro_reference_data_permissions.sql','025_agro_livestock_ingestion_policy_hardening.sql','026_siap_livestock_source_registry.sql','027_agro_producer_buyer_network.sql','028_agro_business_model_industries.sql','029_agro_fulfillment_bridge.sql',
 '030_agro_livestock_operations.sql',
 '031_agro_fulfillment_guard_scoped_lock.sql',
 '032_agro_livestock_headcount_transfer.sql'
]);

export async function createPostgresPool({connectionString=process.env.DATABASE_URL,max=10,connectionTimeoutMillis=5000,idleTimeoutMillis=30000}={}){
 if(typeof connectionString!=='string'||!connectionString.trim())throw new TypeError('DATABASE_URL es obligatorio.');
 const {Pool}=await import('pg');
 return new Pool({connectionString,max,connectionTimeoutMillis,idleTimeoutMillis,application_name:'nodaltra-control'});
}

/** Applies immutable, checksum-tracked SQL migrations under a PostgreSQL advisory lock. */
export async function runMigrations(pool,{appRole=null}={}){
 if(!pool?.connect)throw new TypeError('Se requiere un pool PostgreSQL.');
 const client=await pool.connect();const applied=[];
 try{
  await client.query("SELECT pg_advisory_lock(hashtext('nodaltra.schema.migrations.v1'))");
  await client.query(`CREATE TABLE IF NOT EXISTS nodaltra_schema_migrations(
   version text PRIMARY KEY, checksum char(64) NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  for(const version of MIGRATION_FILES){
   const sql=await readFile(path.join(ROOT,'migrations',version),'utf8');
   const checksum=getMigrationChecksum(sql);
   const prior=await client.query('SELECT checksum FROM nodaltra_schema_migrations WHERE version=$1',[version]);
   if(prior.rowCount){
    if(!isMigrationChecksumCompatible(prior.rows[0].checksum,sql))throw Object.assign(new Error('El checksum de una migración aplicada cambió: '+version),{code:'MIGRATION_CHECKSUM_MISMATCH'});
    continue;
   }
   await client.query('BEGIN');
   try{
    await client.query(sql);
    await client.query('INSERT INTO nodaltra_schema_migrations(version,checksum) VALUES($1,$2)',[version,checksum]);
    await client.query('COMMIT');applied.push(version);
   }catch(error){await client.query('ROLLBACK');throw error;}
  }
  if(appRole!==null){
   if(typeof appRole!=='string'||! /^[a-z_][a-z0-9_]{0,62}$/.test(appRole))throw new TypeError('NODALTRA_APP_DB_ROLE debe ser un identificador PostgreSQL simple.');
   const quoteIdent=value=>'"'+String(value).replace(/"/g,'""')+'"';
   const role=quoteIdent(appRole);
   await client.query('GRANT USAGE ON SCHEMA public TO '+role);
   await client.query('GRANT EXECUTE ON FUNCTION public.nodaltra_list_dispatch_scopes(integer) TO '+role);
   await client.query('GRANT EXECUTE ON FUNCTION public.nodaltra_list_members(text,text,uuid,boolean,integer) TO '+role);
   await client.query('GRANT EXECUTE ON FUNCTION public.nodaltra_suspend_member(text,text,uuid,uuid) TO '+role);
   const tables=await client.query("SELECT tablename FROM pg_tables WHERE schemaname='public' AND left(tablename,9)='nodaltra_' AND tablename<>'nodaltra_schema_migrations' AND left(tablename,18)<>'nodaltra_agro_ref_'");
   const readOnlyFunctionTables=new Set(['nodaltra_agro_order_reservations']);
   const appendOnlyTables=new Set([
    'nodaltra_domain_events','nodaltra_kitchen_ticket_transitions',
    'nodaltra_business_model_profile_revisions','nodaltra_shipment_events',
    'nodaltra_payment_events','nodaltra_b2b_order_events',
    'nodaltra_agro_loss_events','nodaltra_agro_quality_checks',
    'nodaltra_agro_traceability_events','nodaltra_agro_livestock_health_events',
    'nodaltra_agro_livestock_feed_records','nodaltra_agro_livestock_weight_records',
    'nodaltra_agro_livestock_reproduction_events','nodaltra_agro_livestock_movements'
   ]);
   for(const row of tables.rows){
    const table='public.'+quoteIdent(row.tablename);
    if(readOnlyFunctionTables.has(row.tablename)){
     await client.query('GRANT SELECT ON TABLE '+table+' TO '+role);
     await client.query('REVOKE INSERT,UPDATE,DELETE,TRUNCATE ON TABLE '+table+' FROM '+role);
    }else if(appendOnlyTables.has(row.tablename)){
     await client.query('GRANT SELECT,INSERT ON TABLE '+table+' TO '+role);
     await client.query('REVOKE UPDATE,DELETE,TRUNCATE ON TABLE '+table+' FROM '+role);
    }else{
     await client.query('GRANT SELECT,INSERT,UPDATE ON TABLE '+table+' TO '+role);
     await client.query('REVOKE DELETE,TRUNCATE ON TABLE '+table+' FROM '+role);
    }
   }
   await client.query('GRANT EXECUTE ON FUNCTION public.nodaltra_agro_reserve_order(text,text,uuid,uuid,numeric,uuid,uuid) TO '+role);
   const agroReferenceTables=await client.query("SELECT tablename FROM pg_tables WHERE schemaname='public' AND left(tablename,18)='nodaltra_agro_ref_'");
   for(const row of agroReferenceTables.rows){
    const table='public.'+quoteIdent(row.tablename);
    await client.query('GRANT SELECT ON TABLE '+table+' TO '+role);
    await client.query('REVOKE INSERT,UPDATE,DELETE,TRUNCATE ON TABLE '+table+' FROM '+role);
   }
   await client.query('GRANT SELECT ON TABLE public.nodaltra_schema_migrations TO '+role);
   const sequences=await client.query("SELECT sequencename FROM pg_sequences WHERE schemaname='public' AND left(sequencename,9)='nodaltra_'");
   for(const row of sequences.rows)await client.query('GRANT USAGE,SELECT ON SEQUENCE public.'+quoteIdent(row.sequencename)+' TO '+role);
  }
  return {applied,versions:[...MIGRATION_FILES]};
 }finally{
  try{await client.query("SELECT pg_advisory_unlock(hashtext('nodaltra.schema.migrations.v1'))");}catch{}
  client.release();
 }
}

export async function assertMigrationsCurrent(pool){
 const result=await pool.query('SELECT version,checksum FROM nodaltra_schema_migrations');
 const applied=new Map(result.rows.map(row=>[row.version,row.checksum]));
 const missing=MIGRATION_FILES.filter(version=>!applied.has(version));
 if(missing.length)throw Object.assign(new Error('Faltan migraciones PostgreSQL: '+missing.join(', ')+'. Ejecuta npm run migrate en el paquete nodaltra-postgres-command-ledger.'),{code:'DATABASE_MIGRATIONS_PENDING',status:503});
 for(const version of MIGRATION_FILES){
  const sql=await readFile(path.join(ROOT,'migrations',version),'utf8');
  if(!isMigrationChecksumCompatible(applied.get(version),sql))throw Object.assign(new Error('El checksum de la migración no coincide: '+version),{code:'MIGRATION_CHECKSUM_MISMATCH',status:503});
 }
 return {ready:true,migrations:MIGRATION_FILES.length};
}

/** Refuses superuser or BYPASSRLS identities for the application runtime. */
export async function assertRuntimeRoleSafe(pool){
 const result=await pool.query(`SELECT r.rolname AS role,r.rolsuper,r.rolbypassrls,EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND left(c.relname,9)='nodaltra_' AND c.relkind IN ('r','p') AND c.relowner=r.oid) AS owns_protected_objects FROM pg_roles r WHERE r.rolname=current_user`);
 const role=result.rows?.[0];
 if(!role||role.rolsuper||role.rolbypassrls||role.owns_protected_objects)throw Object.assign(new Error('El rol runtime debe ser NOSUPERUSER, NOBYPASSRLS y no ser propietario de las tablas NODALTRA.'),{code:'UNSAFE_DATABASE_ROLE',status:503});
 return {safe:true,role:role.role};
}
