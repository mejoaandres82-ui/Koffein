import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { MIGRATION_FILES } from '../src/postgres-runtime.mjs';
const databaseUrl = process.env.NODALTRA_TEST_DATABASE_URL;

test('PostgreSQL 16 migrations enforce tenant/location RLS and immutable domain events', { skip: !databaseUrl }, async () => {
  const { Pool } = await import('pg');
  const admin = new Pool({ connectionString: databaseUrl });
  // The production Supabase cluster provides these platform roles. Recreate
  // their least-privilege shape in the vanilla PostgreSQL CI service.
  await admin.query(`DO $roles$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
      CREATE ROLE anon NOLOGIN NOSUPERUSER NOBYPASSRLS;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
      CREATE ROLE authenticated NOLOGIN NOSUPERUSER NOBYPASSRLS;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
      CREATE ROLE service_role NOLOGIN NOSUPERUSER NOBYPASSRLS;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nodaltra_app') THEN
      CREATE ROLE nodaltra_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
    END IF;
  END
  $roles$`);
  const appUrl = new URL(databaseUrl);
  appUrl.username = 'nodaltra_app';
  appUrl.password = 'nodaltra_app_test_password';
  const app = new Pool({ connectionString: appUrl.toString() });
  try {
    const { runMigrations, assertMigrationsCurrent, assertRuntimeRoleSafe } = await import('../src/postgres-runtime.mjs');
    const migrationResult = await runMigrations(admin);
    assert.equal(migrationResult.applied.length, MIGRATION_FILES.length);
    assert.deepEqual(migrationResult.versions, MIGRATION_FILES);
    assert.deepEqual(await assertMigrationsCurrent(admin), { ready: true, migrations: MIGRATION_FILES.length });
    const managedSupplyFlow = await admin.query(
      "SELECT status,official_url,rules,tasks FROM public.nodaltra_agro_workflow_templates WHERE workflow_code='nodaltra.managed_supply.sourcing' AND version=1"
    );
    assert.equal(managedSupplyFlow.rowCount,1,'Managed Supply workflow is seeded');
    assert.equal(managedSupplyFlow.rows[0].status,'active');
    assert.equal(managedSupplyFlow.rows[0].official_url,null,'internal service workflow is not represented as an official procedure');
    assert.equal(managedSupplyFlow.rows[0].tasks.length,17,'all sourcing controls are available as generated case tasks');
    assert.equal(managedSupplyFlow.rows[0].rules.nodaltraTakesInventoryTitle,false);
    assert.equal(managedSupplyFlow.rows[0].rules.nodaltraFinancesPurchase,false);
    assert.equal(managedSupplyFlow.rows[0].rules.buyerContractsSupplierDirectly,true);

    await admin.query("ALTER ROLE nodaltra_app LOGIN PASSWORD 'nodaltra_app_test_password' NOSUPERUSER NOBYPASSRLS");
    await runMigrations(admin,{appRole:'nodaltra_app'});
    assert.deepEqual(await assertRuntimeRoleSafe(app), { safe: true, role: 'nodaltra_app' });
    assert.deepEqual(await assertMigrationsCurrent(app), { ready: true, migrations: MIGRATION_FILES.length });
    const userA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const userB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    await admin.query("INSERT INTO nodaltra_tenants(tenant_id,name) VALUES ('tenant-a','Tenant A'),('tenant-b','Tenant B')");
    const modelProfile = { schemaVersion:1, industryCode:"restaurant", organizationStructure:"single_location", enabledModules:["identity_access","catalog_basic","orders_basic","kitchen_kds","inventory_ingredient_ledger"], settings:{ currencyCode:"MXN", timeZone:"America/Mexico_City", channels:["counter","pickup"], inventoryMode:"ingredients" } };
    await admin.query("INSERT INTO nodaltra_business_model_profiles(tenant_id,schema_version,industry_code,organization_structure,revision,profile_json,updated_by) VALUES ('tenant-a',1,'restaurant','single_location',1,$1::jsonb,$2)",[JSON.stringify(modelProfile),'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa']);
    await admin.query("INSERT INTO nodaltra_business_model_profile_revisions(tenant_id,revision,schema_version,profile_json,changed_by) VALUES ('tenant-a',1,1,$1::jsonb,$2)",[JSON.stringify(modelProfile),'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa']);

    const protectedTables = ['nodaltra_devices','nodaltra_aggregate_versions','nodaltra_command_receipts','nodaltra_domain_events','nodaltra_outbox','nodaltra_catalog_items','nodaltra_orders','nodaltra_order_lines','nodaltra_catalog_sync_state','nodaltra_consumer_inbox','nodaltra_kitchen_tickets','nodaltra_kitchen_ticket_lines','nodaltra_kitchen_ticket_transitions','nodaltra_tenants','nodaltra_locations','nodaltra_memberships','nodaltra_roles','nodaltra_role_permissions','nodaltra_membership_role_bindings','nodaltra_inventory_items','nodaltra_inventory_balances','nodaltra_product_recipes','nodaltra_product_recipe_lines','nodaltra_inventory_movements','nodaltra_invitations','nodaltra_catalog_control','nodaltra_business_model_profiles','nodaltra_business_model_profile_revisions','nodaltra_agro_supplier_quotes','nodaltra_agro_supplier_quote_events','nodaltra_agro_sourcing_specifications','nodaltra_agro_sourcing_specification_events','nodaltra_agro_forecast_runs','nodaltra_agro_climate_request_events','nodaltra_agro_supplier_outreach','nodaltra_agro_supplier_outreach_events'];
    const flags = await admin.query("SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY($1)", [protectedTables]);
    assert.equal(flags.rowCount, protectedTables.length);
    for (const row of flags.rows) {
      assert.equal(row.relrowsecurity, true, row.relname + ' RLS enabled');
      assert.equal(row.relforcerowsecurity, true, row.relname + ' FORCE RLS enabled');
    }

    await admin.query("INSERT INTO nodaltra_devices(tenant_id,device_id,location_id,status) VALUES ('tenant-a','device-a','location-a','active'),('tenant-b','device-b','location-b','active')");
    await admin.query("INSERT INTO nodaltra_catalog_items(tenant_id,location_id,item_id,name,price_minor,currency,status,catalog_version) VALUES ('tenant-a','location-a','sku-a','A',100,'MXN','active','0001'),('tenant-a','location-a2','sku-a2','A2',200,'MXN','active','0001'),('tenant-b','location-b','sku-b','B',300,'MXN','active','0001')");
    await admin.query("INSERT INTO nodaltra_catalog_sync_state(tenant_id,location_id,catalog_version,item_count) VALUES ('tenant-a','location-a','0001',1),('tenant-b','location-b','0001',1)");
    await admin.query("INSERT INTO nodaltra_inventory_items(tenant_id,location_id,ingredient_id,sku,name,base_unit) VALUES ('tenant-a','location-a','beans','BEANS','Coffee beans','g'),('tenant-b','location-b','beans-b','BEANS-B','Coffee beans B','g')");
    await admin.query("INSERT INTO nodaltra_inventory_balances(tenant_id,location_id,ingredient_id,quantity,average_unit_cost_minor) VALUES ('tenant-a','location-a','beans',1000,20),('tenant-b','location-b','beans-b',500,25)");
    await admin.query("INSERT INTO nodaltra_product_recipes(tenant_id,location_id,product_id) VALUES ('tenant-a','location-a','sku-a')");
    await admin.query("INSERT INTO nodaltra_product_recipe_lines(tenant_id,location_id,product_id,ingredient_id,quantity_per_product) VALUES ('tenant-a','location-a','sku-a','beans',18)");
    await admin.query("INSERT INTO nodaltra_inventory_movements(tenant_id,location_id,movement_id,ingredient_id,movement_type,quantity_delta,unit_cost_minor,idempotency_key,request_hash,actor_id) VALUES ('tenant-a','location-a','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','beans','receipt',1000,20,'seed:beans','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','admin')");
    await admin.query("INSERT INTO nodaltra_locations(tenant_id,location_id,name) VALUES ('tenant-a','location-a','Location A'),('tenant-a','location-a2','Location A2'),('tenant-b','location-b','Location B')");
    await admin.query(`INSERT INTO nodaltra_agro_forecast_runs
     (tenant_id,location_id,forecast_id,source_code,state_code,market_code,product_code,product_origin,quality_grade,horizon,observation_months,engine_version,forecast_status,request_sha256,series_snapshot,evaluation,created_by)
     VALUES
     ('tenant-a','location-a','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01','SNIIM_QRO','MX-QRO','QRO_MERCADO_ABASTO','tomate_saladette','Michoacán','Primera',3,1,'test','insufficient_data',repeat('a',64),'[]'::jsonb,'{}'::jsonb,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
     ('tenant-b','location-b','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01','SNIIM_QRO','MX-QRO','QRO_MERCADO_ABASTO','tomate_saladette','Michoacán','Primera',3,1,'test','insufficient_data',repeat('b',64),'[]'::jsonb,'{}'::jsonb,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')`);
     await admin.query(`INSERT INTO nodaltra_agro_climate_request_events
      (tenant_id,location_id,event_id,request_id,production_unit_id,provider_code,event_type,consent_policy_version,requested_parameters,created_by)
      VALUES
      ('tenant-a','location-a','dddddddd-dddd-4ddd-8ddd-dddddddddd01','eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01','NASA_POWER','consent_granted','climate-external-provider-v1','["T2M","PRECTOTCORR"]'::jsonb,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
      ('tenant-b','location-b','dddddddd-dddd-4ddd-8ddd-dddddddddd02','eeeeeeee-eeee-4eee-8eee-eeeeeeeeee02','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','NASA_POWER','consent_granted','climate-external-provider-v1','["T2M","PRECTOTCORR"]'::jsonb,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')`);
    await admin.query("INSERT INTO nodaltra_memberships(tenant_id,membership_id,user_id,email,display_name) VALUES ('tenant-a','11111111-1111-4111-8111-111111111111',$1,'a@example.com','User A'),('tenant-b','22222222-2222-4222-8222-222222222222',$2,'b@example.com','User B')",[userA,userB]);
    const migration015 = await readFile(new URL("../migrations/015_business_model_profiles.sql", import.meta.url), "utf8");
    await admin.query(migration015);
    const backfilledProfile = await admin.query("SELECT industry_code,organization_structure,revision,profile_json->'enabledModules' AS modules FROM nodaltra_business_model_profiles WHERE tenant_id='tenant-b'");
    assert.equal(backfilledProfile.rowCount,1,'migration 015 backfills an existing tenant with an active membership');
    assert.equal(backfilledProfile.rows[0].industry_code,'restaurant');
    assert.equal(backfilledProfile.rows[0].organization_structure,'single_location');
    assert.equal(backfilledProfile.rows[0].revision,'1');
    assert.deepEqual(backfilledProfile.rows[0].modules,["identity_access","catalog_basic","orders_basic","kitchen_kds","inventory_ingredient_ledger"]);
    const backfillHistory = await admin.query("SELECT revision FROM nodaltra_business_model_profile_revisions WHERE tenant_id='tenant-b' ORDER BY revision");
    assert.deepEqual(backfillHistory.rows.map(row=>row.revision),['1'],'backfill writes the initial immutable history snapshot');
    await admin.query("INSERT INTO nodaltra_roles(tenant_id,role_id,code,name,is_system) VALUES ('tenant-a','33333333-3333-4333-8333-333333333333','owner','Owner',true),('tenant-b','44444444-4444-4444-8444-444444444444','owner','Owner',true)");
    await admin.query("INSERT INTO nodaltra_role_permissions(tenant_id,role_id,permission_code) VALUES ('tenant-a','33333333-3333-4333-8333-333333333333','operations.read'),('tenant-a','33333333-3333-4333-8333-333333333333','operations.manage'),('tenant-a','33333333-3333-4333-8333-333333333333','team.manage'),('tenant-a','33333333-3333-4333-8333-333333333333','platform.organization.manage'),('tenant-b','44444444-4444-4444-8444-444444444444','operations.read')");
    await admin.query("INSERT INTO nodaltra_membership_role_bindings(tenant_id,binding_id,membership_id,role_id,scope_type,scope_id) VALUES ('tenant-a','55555555-5555-4555-8555-555555555555','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333','tenant','*'),('tenant-b','66666666-6666-4666-8666-666666666666','22222222-2222-4222-8222-222222222222','44444444-4444-4444-8444-444444444444','tenant','*')");
    // Managed Supply workflow -> case + all 17 required tasks + immutable event,
    // created within tenant A scope and invisible from tenant B.
    const managedCaseId = 'abababab-abab-4bab-8bab-abababababab';
    const managedClient = await app.connect();
    try {
      await managedClient.query('BEGIN');
      await managedClient.query(
        "SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",
        [userA]
      );
      const workflow = await managedClient.query(
        "SELECT workflow_code,version,tasks FROM nodaltra_agro_workflow_templates WHERE workflow_code='nodaltra.managed_supply.sourcing' AND status='active' ORDER BY version DESC LIMIT 1"
      );
      assert.equal(workflow.rowCount,1);
      const createdCase = await managedClient.query(
        "INSERT INTO nodaltra_agro_cases(tenant_id,location_id,case_id,case_type,title,description,priority,workflow_code,workflow_version,idempotency_key,created_by) VALUES ('tenant-a','location-a',$1,'commercial','Piloto Managed Supply','Abastecimiento gestionado de prueba','normal',$2,$3,'managed-supply-case-test',$4) RETURNING case_id",
        [managedCaseId,workflow.rows[0].workflow_code,workflow.rows[0].version,userA]
      );
      assert.equal(createdCase.rowCount,1);
      for (const [i,task] of workflow.rows[0].tasks.entries()) {
        await managedClient.query(
          "INSERT INTO nodaltra_agro_case_tasks(tenant_id,location_id,case_id,task_id,task_code,title,description,required,sort_order) VALUES ('tenant-a','location-a',$1,gen_random_uuid(),$2,$3,$4,$5,$6)",
          [managedCaseId,task.code,task.title,task.description||"",task.required!==false,(i+1)*10]
        );
      }
      await managedClient.query(
        "INSERT INTO nodaltra_agro_case_events(tenant_id,location_id,case_id,event_id,actor_id,event_type,payload) VALUES ('tenant-a','location-a',$1,gen_random_uuid(),$2,'case_created',$3::jsonb)",
        [managedCaseId,userA,JSON.stringify({caseType:"commercial",workflowCode:workflow.rows[0].workflow_code,generatedTasks:workflow.rows[0].tasks.length})]
      );
      const createdTasks = await managedClient.query(
        "SELECT count(*)::int AS count FROM nodaltra_agro_case_tasks WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1",
        [managedCaseId]
      );
      const createdEvents = await managedClient.query(
        "SELECT count(*)::int AS count FROM nodaltra_agro_case_events WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1",
        [managedCaseId]
      );
      assert.equal(createdTasks.rows[0].count,17);
      assert.equal(createdEvents.rows[0].count,1);

      // Buyer sourcing specification is tenant/case scoped and explicitly confirmed.

      const supplierQuoteId = 'acacacac-acac-4cac-8cac-acacacacacac';
      await managedClient.query(
        "INSERT INTO public.nodaltra_agro_sourcing_specifications(tenant_id,location_id,case_id,product_category,product_name,product_code,grade_or_standard,requested_quantity,quantity_unit,currency,packaging,destination_state_code,destination_description,delivery_from,delivery_until,version,idempotency_key,request_sha256,confirmed_by) VALUES('tenant-a','location-a',$1,'crop','Maíz blanco','MAIZ-B','Grado 2',20,'t','MXN','Granel','MX-QRO','Parque industrial Querétaro','2027-02-01','2027-02-10',1,'spec-test-key-0001',$2,$3)",
        [managedCaseId,'b'.repeat(64),userA]
      );
      await managedClient.query(
        "INSERT INTO public.nodaltra_agro_sourcing_specification_events(tenant_id,location_id,case_id,event_id,event_type,specification_version,request_sha256,details,actor_id) VALUES('tenant-a','location-a',$1,gen_random_uuid(),'specification_confirmed',1,$2,$3::jsonb,$4)",
        [managedCaseId,'b'.repeat(64),JSON.stringify({productName:'Maíz blanco',quantity:20,unit:'t'}),userA]
      );
      const outreachId = 'dededede-dede-4ded-8ded-dededededede';
      const outreachEventCreatedId = 'efefefef-efef-4fef-8fef-efefefefefef';
      const outreachEventSentId = 'f1f1f1f1-f1f1-41f1-81f1-f1f1f1f1f1f1';
      const outreachEventRespondedId = 'f2f2f2f2-f2f2-42f2-82f2-f2f2f2f2f2f2';
      const specSnapshot = {productName:'Maíz blanco',productCategory:'crop',requestedQuantity:20,quantityUnit:'t',currency:'MXN',destinationStateCode:'MX-QRO',version:1};
      const outreachSnapshotSha = 'c'.repeat(64),outreachRequestSha = 'd'.repeat(64);
      await managedClient.query(
       "INSERT INTO public.nodaltra_agro_supplier_outreach(tenant_id,location_id,case_id,outreach_id,supplier_name,supplier_contact,contact_channel,outreach_status,sourcing_spec_version,specification_sha256,specification_snapshot,response_due_at,notes,idempotency_key,request_sha256,created_by) VALUES('tenant-a','location-a',$1,$2,'Productor candidato','compras@producer.example','email','draft',1,$3,$4::jsonb,now()+interval '2 days','RFQ para maíz blanco según especificación v1.','rfq-test-key-0001',$5,$6)",
       [managedCaseId,outreachId,outreachSnapshotSha,JSON.stringify(specSnapshot),outreachRequestSha,userA]
      );
      await managedClient.query(
       "INSERT INTO public.nodaltra_agro_supplier_outreach_events(tenant_id,location_id,case_id,outreach_id,event_id,event_type,after_status,specification_version,request_sha256,details,actor_id) VALUES('tenant-a','location-a',$1,$2,$3,'outreach_created','draft',1,$4,$5::jsonb,$6)",
       [managedCaseId,outreachId,outreachEventCreatedId,outreachRequestSha,JSON.stringify({supplierName:'Productor candidato',contactChannel:'email'}),userA]
      );
      await managedClient.query('SAVEPOINT rfq_freeze_specification_guard');
      await assert.rejects(
       ()=>managedClient.query("UPDATE public.nodaltra_agro_sourcing_specifications SET product_name='Maíz modificado',version=version+1 WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1",[managedCaseId]),
       /frozen after first supplier quote or RFQ outreach/
      );
      await managedClient.query('ROLLBACK TO SAVEPOINT rfq_freeze_specification_guard');

      await managedClient.query('SAVEPOINT rfq_event_state_guard');
      await assert.rejects(
       ()=>managedClient.query("INSERT INTO public.nodaltra_agro_supplier_outreach_events(tenant_id,location_id,case_id,outreach_id,event_id,event_type,before_status,after_status,specification_version,request_sha256,details,actor_id) VALUES('tenant-a','location-a',$1,$2,gen_random_uuid(),'outreach_sent','draft','sent',1,$3,'{}'::jsonb,$4)",
        [managedCaseId,outreachId,outreachRequestSha,userA]),
       /does not match the RFQ state transition/
      );
      await managedClient.query('ROLLBACK TO SAVEPOINT rfq_event_state_guard');

      assert.equal((await managedClient.query("SELECT outreach_id FROM public.nodaltra_agro_supplier_outreach WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1",[managedCaseId])).rowCount,1);
      await managedClient.query('SAVEPOINT outreach_invalid_transition');
      await assert.rejects(
       ()=>managedClient.query("UPDATE public.nodaltra_agro_supplier_outreach SET outreach_status='responded',sent_at=now(),responded_at=now(),updated_by=$2,updated_at=now(),version=version+1 WHERE tenant_id='tenant-a' AND location_id='location-a' AND outreach_id=$1",[outreachId,userA]),
       /Invalid supplier outreach state transition/
      );
      await managedClient.query('ROLLBACK TO SAVEPOINT outreach_invalid_transition');
      await managedClient.query(
       "UPDATE public.nodaltra_agro_supplier_outreach SET outreach_status='sent',sent_at=now(),message_reference='https://mail.example/rfq/123',updated_by=$2,updated_at=now(),version=version+1 WHERE tenant_id='tenant-a' AND location_id='location-a' AND outreach_id=$1 AND version=1",
       [outreachId,userA]
      );
      await managedClient.query(
       "INSERT INTO public.nodaltra_agro_supplier_outreach_events(tenant_id,location_id,case_id,outreach_id,event_id,event_type,before_status,after_status,specification_version,request_sha256,details,actor_id) VALUES('tenant-a','location-a',$1,$2,$3,'outreach_sent','draft','sent',1,$4,$5::jsonb,$6)",
       [managedCaseId,outreachId,outreachEventSentId,outreachRequestSha,JSON.stringify({notes:'El operador confirmó el envío manual.'}),userA]
      );
      await managedClient.query('SAVEPOINT outreach_early_no_response');
      await assert.rejects(
       ()=>managedClient.query("UPDATE public.nodaltra_agro_supplier_outreach SET outreach_status='no_response',responded_at=now(),updated_by=$2,updated_at=now(),version=version+1 WHERE tenant_id='tenant-a' AND location_id='location-a' AND outreach_id=$1",[outreachId,userA]),
       /No response cannot be recorded before the response deadline/
      );
      await managedClient.query('ROLLBACK TO SAVEPOINT outreach_early_no_response');
      await managedClient.query(
       "UPDATE public.nodaltra_agro_supplier_outreach SET outreach_status='responded',responded_at=now(),updated_by=$2,updated_at=now(),version=version+1 WHERE tenant_id='tenant-a' AND location_id='location-a' AND outreach_id=$1 AND version=2",
       [outreachId,userA]
      );
      await managedClient.query(
       "INSERT INTO public.nodaltra_agro_supplier_outreach_events(tenant_id,location_id,case_id,outreach_id,event_id,event_type,before_status,after_status,specification_version,request_sha256,details,actor_id) VALUES('tenant-a','location-a',$1,$2,$3,'outreach_responded','sent','responded',1,$4,$5::jsonb,$6)",
       [managedCaseId,outreachId,outreachEventRespondedId,outreachRequestSha,JSON.stringify({notes:'El proveedor respondió por correo.'}),userA]
      );
      const finalOutreach=await managedClient.query("SELECT outreach_status,version,sourcing_spec_version FROM public.nodaltra_agro_supplier_outreach WHERE tenant_id='tenant-a' AND location_id='location-a' AND outreach_id=$1",[outreachId]);
      assert.equal(finalOutreach.rows[0].outreach_status,'responded');
      assert.equal(finalOutreach.rows[0].version,3);
      assert.equal(finalOutreach.rows[0].sourcing_spec_version,1);
      const linkedOutreachId='dededed1-dede-4ded-8ded-dededededede';
      const linkedOutreachSha='e'.repeat(64),linkedOutreachRequestSha='f'.repeat(64);
      await managedClient.query(
       "INSERT INTO public.nodaltra_agro_supplier_outreach(tenant_id,location_id,case_id,outreach_id,supplier_name,supplier_contact,contact_channel,outreach_status,sourcing_spec_version,specification_sha256,specification_snapshot,response_due_at,notes,idempotency_key,request_sha256,created_by) VALUES('tenant-a','location-a',$1,$2,'Proveedor vinculado','proveedor@linked.example','email','draft',1,$3,$4::jsonb,now()+interval '2 days','Solicitud enviada al proveedor según la especificación v1.','rfq-linked-key-0001',$5,$6)",
       [managedCaseId,linkedOutreachId,linkedOutreachSha,JSON.stringify(specSnapshot),linkedOutreachRequestSha,userA]
      );
      await managedClient.query(
       "INSERT INTO public.nodaltra_agro_supplier_outreach_events(tenant_id,location_id,case_id,outreach_id,event_id,event_type,after_status,specification_version,request_sha256,details,actor_id) VALUES('tenant-a','location-a',$1,$2,gen_random_uuid(),'outreach_created','draft',1,$3,$4::jsonb,$5)",
       [managedCaseId,linkedOutreachId,linkedOutreachRequestSha,JSON.stringify({supplierName:'Proveedor vinculado',contactChannel:'email'}),userA]
      );
      await managedClient.query(
       "UPDATE public.nodaltra_agro_supplier_outreach SET outreach_status='sent',sent_at=now(),message_reference='https://mail.example/rfq/linked',updated_by=$2,updated_at=now(),version=version+1 WHERE tenant_id='tenant-a' AND location_id='location-a' AND outreach_id=$1 AND version=1",
       [linkedOutreachId,userA]
      );
      await managedClient.query(
       "INSERT INTO public.nodaltra_agro_supplier_outreach_events(tenant_id,location_id,case_id,outreach_id,event_id,event_type,before_status,after_status,specification_version,request_sha256,details,actor_id) VALUES('tenant-a','location-a',$1,$2,gen_random_uuid(),'outreach_sent','draft','sent',1,$3,$4::jsonb,$5)",
       [managedCaseId,linkedOutreachId,linkedOutreachRequestSha,JSON.stringify({notes:'Envío manual confirmado por operador.'}),userA]
      );
      await managedClient.query('SAVEPOINT rfq_quote_supplier_mismatch');
      await assert.rejects(
       ()=>managedClient.query("INSERT INTO public.nodaltra_agro_supplier_quotes(tenant_id,location_id,case_id,quote_id,supplier_name,source_type,product_category,product_name,product_code,grade_or_standard,delivery_destination_confirmed,delivery_from,delivery_until,quantity,quantity_unit,unit_price_minor,currency,packaging,idempotency_key,request_sha256,sourcing_spec_version,specification_match_status,specification_findings,outreach_id,created_by) VALUES('tenant-a','location-a',$1,gen_random_uuid(),'Otro proveedor','direct_outreach','crop','Maíz blanco','MAIZ-B','Grado 2',true,'2027-02-02','2027-02-09',20,'t',480000,'MXN','Granel','quote-linked-mismatch-0001',$2,1,'compatible','[]'::jsonb,$3,$4)",
        [managedCaseId,'1'.repeat(64),linkedOutreachId,userA]),
       /supplier does not match/
      );
      await managedClient.query('ROLLBACK TO SAVEPOINT rfq_quote_supplier_mismatch');
      const linkedQuoteId='bdbdbdbd-bdbd-4bdb-8bdb-bdbdbdbdbdbd';
      await managedClient.query(
       "INSERT INTO public.nodaltra_agro_supplier_quotes(tenant_id,location_id,case_id,quote_id,supplier_name,source_type,product_category,product_name,product_code,grade_or_standard,delivery_destination_confirmed,delivery_from,delivery_until,quantity,quantity_unit,unit_price_minor,currency,packaging,idempotency_key,request_sha256,sourcing_spec_version,specification_match_status,specification_findings,outreach_id,created_by) VALUES('tenant-a','location-a',$1,$2,'Proveedor vinculado','direct_outreach','crop','Maíz blanco','MAIZ-B','Grado 2',true,'2027-02-02','2027-02-09',20,'t',480000,'MXN','Granel','quote-linked-test-0001',$3,1,'compatible','[]'::jsonb,$4,$5)",
       [managedCaseId,linkedQuoteId,'2'.repeat(64),linkedOutreachId,userA]
      );
      const linkedOutreachState=await managedClient.query("SELECT outreach_status,version,responded_at FROM public.nodaltra_agro_supplier_outreach WHERE tenant_id='tenant-a' AND location_id='location-a' AND outreach_id=$1",[linkedOutreachId]);
      assert.equal(linkedOutreachState.rows[0].outreach_status,'responded','a linked quote marks its sent RFQ as responded');
      assert.equal(linkedOutreachState.rows[0].version,3,'the RFQ version increments exactly once for the received quote');
      assert.ok(linkedOutreachState.rows[0].responded_at,'the RFQ response timestamp is recorded');
      const linkedEvent=await managedClient.query("SELECT event_type,before_status,after_status,details,actor_id FROM public.nodaltra_agro_supplier_outreach_events WHERE tenant_id='tenant-a' AND location_id='location-a' AND outreach_id=$1 AND event_type='outreach_responded'",[linkedOutreachId]);
      assert.equal(linkedEvent.rowCount,1,'exactly one response event is appended');
      assert.equal(linkedEvent.rows[0].before_status,'sent');
      assert.equal(linkedEvent.rows[0].after_status,'responded');
      assert.equal(linkedEvent.rows[0].details.quoteId,linkedQuoteId);
      assert.equal(linkedEvent.rows[0].actor_id,userA);
      const linkedQuote=await managedClient.query("SELECT outreach_id FROM public.nodaltra_agro_supplier_quotes WHERE tenant_id='tenant-a' AND location_id='location-a' AND quote_id=$1",[linkedQuoteId]);
      assert.equal(linkedQuote.rows[0].outreach_id,linkedOutreachId);

      await managedClient.query(
        "INSERT INTO public.nodaltra_agro_supplier_quotes(tenant_id,location_id,case_id,quote_id,supplier_name,source_type,product_category,product_name,product_code,grade_or_standard,delivery_destination_confirmed,delivery_from,delivery_until,quantity,quantity_unit,unit_price_minor,currency,packaging,idempotency_key,request_sha256,sourcing_spec_version,specification_match_status,specification_findings,created_by) VALUES('tenant-a','location-a',$1,$2,'Proveedor de prueba','direct_outreach','crop','Maíz blanco','MAIZ-B','Grado 2',true,'2027-02-02','2027-02-09',20,'t',480000,'MXN','Granel','quote-test-key-0001',$3,1,'compatible','[]'::jsonb,$4)",
        [managedCaseId,supplierQuoteId,'a'.repeat(64),userA]
      );

      await managedClient.query("UPDATE public.nodaltra_agro_supplier_quotes SET quote_valid_until='2027-02-01' WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1 AND quote_id=$2",[managedCaseId,supplierQuoteId]);
      await managedClient.query('SAVEPOINT supplier_direct_insert_selection_guard');
      await assert.rejects(
        () => managedClient.query(`INSERT INTO public.nodaltra_agro_supplier_quotes
         (tenant_id,location_id,case_id,quote_id,supplier_name,source_type,product_category,product_name,product_code,
          grade_or_standard,delivery_destination_confirmed,delivery_from,delivery_until,quote_valid_until,
          quantity,quantity_unit,unit_price_minor,currency,packaging,supplier_verification_status,
          verification_notes,verification_evidence,verified_by,verified_at,comparison_status,
          buyer_approval_reference,buyer_approved_by,buyer_approved_at,idempotency_key,request_sha256,
          sourcing_spec_version,specification_match_status,specification_findings,created_by)
         VALUES('tenant-a','location-a',$1,$2,'Proveedor insertado directamente','direct_outreach','crop',
          'Maíz blanco','MAIZ-B','Grado 2',true,'2027-02-02','2027-02-09','2027-02-01',
          20,'t',480000,'MXN','Granel','verified','Identidad revisada',
          '[{"kind":"identity","reference":"https://supplier.example/identity.pdf","sha256":"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"}]'::jsonb,
          $4,now(),'selected','https://buyer.example/approval/direct',$4,now(),
          'quote-direct-selected-0001',$3,1,'compatible','[]'::jsonb,$4)`,
          [managedCaseId,'bcbcbcbc-bcbc-4bcb-8bcb-bcbcbcbcbcbc','f'.repeat(64),userA]),
        /Supplier availability must be confirmed/
      );
      await managedClient.query('ROLLBACK TO SAVEPOINT supplier_direct_insert_selection_guard');
      await managedClient.query('SAVEPOINT supplier_spec_match_guard');
      await assert.rejects(
        () => managedClient.query("INSERT INTO public.nodaltra_agro_supplier_quotes(tenant_id,location_id,case_id,quote_id,supplier_name,source_type,product_category,product_name,product_code,grade_or_standard,delivery_destination_confirmed,delivery_from,delivery_until,quantity,quantity_unit,unit_price_minor,currency,packaging,idempotency_key,request_sha256,sourcing_spec_version,specification_match_status,specification_findings,created_by) VALUES('tenant-a','location-a',$1,$2,'Proveedor incompatible','direct_outreach','crop','Maíz blanco','MAIZ-B','Grado 2',true,'2027-02-02','2027-02-09',20,'kg',480000,'MXN','Granel','quote-test-key-0002',$3,1,'compatible','[]'::jsonb,$4)",[managedCaseId,'bcbcbcbc-bcbc-4bcb-8bcb-bcbcbcbcbcbc','c'.repeat(64),userA]),
        /category, unit or currency conflicts with buyer specification/
      );
      await managedClient.query('ROLLBACK TO SAVEPOINT supplier_spec_match_guard');
      await managedClient.query(
        "INSERT INTO public.nodaltra_agro_supplier_quote_events(tenant_id,location_id,case_id,quote_id,event_id,event_type,after_status,details,actor_id) VALUES ('tenant-a','location-a',$1,$2,gen_random_uuid(),'quote_received','received',$3::jsonb,$4)",
        [managedCaseId,supplierQuoteId,JSON.stringify({supplierName:'Proveedor de prueba'}),userA]
      );
      const quoteVisible = await managedClient.query(
        "SELECT supplier_verification_status,comparison_status FROM public.nodaltra_agro_supplier_quotes WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1 AND quote_id=$2",
        [managedCaseId,supplierQuoteId]
      );
      assert.equal(quoteVisible.rowCount,1);
      assert.equal(quoteVisible.rows[0].supplier_verification_status,'declared');
      await managedClient.query('SAVEPOINT supplier_event_update_guard');
      await assert.rejects(
        () => managedClient.query("UPDATE public.nodaltra_agro_supplier_quote_events SET after_status='selected' WHERE tenant_id='tenant-a' AND location_id='location-a' AND quote_id=$1",[supplierQuoteId]),
        /permission denied/
      );
      await managedClient.query('ROLLBACK TO SAVEPOINT supplier_event_update_guard');
      await managedClient.query('SAVEPOINT spec_event_update_guard');
      await assert.rejects(
        () => managedClient.query("UPDATE public.nodaltra_agro_sourcing_specification_events SET event_type='specification_updated' WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1",[managedCaseId]),
        /permission denied/
      );
      await managedClient.query('ROLLBACK TO SAVEPOINT spec_event_update_guard');

      // Database requires verified supplier identity and fresh evidenced availability before buyer selection.
      await managedClient.query('SAVEPOINT supplier_availability_selection_guard');
      await assert.rejects(
        () => managedClient.query(`UPDATE public.nodaltra_agro_supplier_quotes
         SET supplier_verification_status='verified',verification_notes='Identidad revisada',
          verification_evidence='[{"kind":"identity","reference":"https://supplier.example/identity.pdf","sha256":"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"}]'::jsonb,
          verified_by=$3,verified_at=now(),comparison_status='selected',
          buyer_approval_reference='https://buyer.example/approval/1',buyer_approved_by=$3,buyer_approved_at=now()
         WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1 AND quote_id=$2`,
         [managedCaseId,supplierQuoteId,userA]),
        /Supplier availability must be confirmed/
      );
      await managedClient.query('ROLLBACK TO SAVEPOINT supplier_availability_selection_guard');
      const availabilityEvidence=JSON.stringify([{kind:'stock_confirmation',reference:'https://supplier.example/availability.pdf',sha256:'d'.repeat(64)}]);
      await managedClient.query(`UPDATE public.nodaltra_agro_supplier_quotes
       SET supplier_verification_status='verified',verification_notes='Identidad revisada',
        verification_evidence='[{"kind":"identity","reference":"https://supplier.example/identity.pdf","sha256":"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"}]'::jsonb,
        verified_by=$3,verified_at=now(),
        availability_status='confirmed',availability_quantity=20,availability_checked_at=now(),
        availability_checked_by=$3,availability_notes='Proveedor reconfirmó 20 toneladas disponibles para la entrega.',
        availability_evidence=$4::jsonb,version=version+1
       WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1 AND quote_id=$2`,
       [managedCaseId,supplierQuoteId,userA,availabilityEvidence]);
      await managedClient.query(
       "INSERT INTO public.nodaltra_agro_supplier_quote_events(tenant_id,location_id,case_id,quote_id,event_id,event_type,before_status,after_status,details,actor_id) VALUES('tenant-a','location-a',$1,$2,gen_random_uuid(),'availability_changed','unconfirmed','confirmed',$3::jsonb,$4)",
       [managedCaseId,supplierQuoteId,JSON.stringify({availabilityQuantity:20,policy:'24h'}),userA]
      );
      await managedClient.query(`UPDATE public.nodaltra_agro_supplier_quotes
       SET comparison_status='selected',buyer_approval_reference='https://buyer.example/approval/1',
        buyer_approved_by=$3,buyer_approved_at=now(),version=version+1
       WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1 AND quote_id=$2`,
       [managedCaseId,supplierQuoteId,userA]);
      const selectedQuote=await managedClient.query(
       "SELECT comparison_status,availability_status FROM public.nodaltra_agro_supplier_quotes WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1 AND quote_id=$2",
       [managedCaseId,supplierQuoteId]
      );
      assert.equal(selectedQuote.rows[0].comparison_status,'selected');
      assert.equal(selectedQuote.rows[0].availability_status,'confirmed');
      await managedClient.query('SAVEPOINT supplier_availability_evidence_guard');
      await assert.rejects(
       () => managedClient.query(`UPDATE public.nodaltra_agro_supplier_quotes
        SET availability_evidence='[{"kind":"stock","reference":"https://supplier.example/availability.pdf"}]'::jsonb
        WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1 AND quote_id=$2`,
        [managedCaseId,supplierQuoteId]),
       /Availability confirmation requires HTTPS evidence with SHA-256/
      );
      await managedClient.query('ROLLBACK TO SAVEPOINT supplier_availability_evidence_guard');
      await managedClient.query('SAVEPOINT supplier_availability_future_guard');
      await assert.rejects(
       () => managedClient.query(`UPDATE public.nodaltra_agro_supplier_quotes
        SET availability_checked_at=now()+interval '1 day'
        WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1 AND quote_id=$2`,
        [managedCaseId,supplierQuoteId]),
       /Confirmed availability requires sufficient volume, actor, timestamp and notes/
      );
      await managedClient.query('ROLLBACK TO SAVEPOINT supplier_availability_future_guard');
      await managedClient.query('SAVEPOINT supplier_unavailable_evidence_guard');
      await assert.rejects(
       () => managedClient.query(`UPDATE public.nodaltra_agro_supplier_quotes
        SET comparison_status='shortlisted',buyer_approval_reference=NULL,buyer_approved_by=NULL,
         buyer_approved_at=NULL,availability_status='unavailable',availability_quantity=NULL,
         availability_checked_at=now(),availability_checked_by=$3,
         availability_notes='El proveedor informó que no hay inventario.',
         availability_evidence=$4::jsonb
        WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1 AND quote_id=$2`,
        [managedCaseId,supplierQuoteId,userA,availabilityEvidence]),
       /cannot retain availability evidence/
      );
      await managedClient.query('ROLLBACK TO SAVEPOINT supplier_unavailable_evidence_guard');
      await managedClient.query('SAVEPOINT supplier_buyer_approval_https_guard');
      await assert.rejects(
       () => managedClient.query(`UPDATE public.nodaltra_agro_supplier_quotes
        SET buyer_approval_reference='http://buyer.example/approval/invalid'
        WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1 AND quote_id=$2`,
        [managedCaseId,supplierQuoteId]),
       /Buyer approval requires an HTTPS reference/
      );
      await managedClient.query('ROLLBACK TO SAVEPOINT supplier_buyer_approval_https_guard');

      await managedClient.query(`UPDATE public.nodaltra_agro_supplier_quotes
       SET comparison_status='shortlisted',buyer_approval_reference=NULL,buyer_approved_by=NULL,
        buyer_approved_at=NULL,availability_checked_at=now()-interval '25 hours',version=version+1
       WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1 AND quote_id=$2`,
       [managedCaseId,supplierQuoteId]);
      await managedClient.query('SAVEPOINT supplier_stale_availability_guard');
      await assert.rejects(
       () => managedClient.query(`UPDATE public.nodaltra_agro_supplier_quotes
        SET comparison_status='selected',buyer_approval_reference='https://buyer.example/approval/2',
         buyer_approved_by=$3,buyer_approved_at=now()
        WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1 AND quote_id=$2`,
        [managedCaseId,supplierQuoteId,userA]),
       /within the last 24 hours/
      );
      await managedClient.query('ROLLBACK TO SAVEPOINT supplier_stale_availability_guard');

      await managedClient.query(
        "SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-b',true),set_config('app.location_id','location-b',true)",
        [userB]
      );
      const invisibleFromOtherTenant = await managedClient.query(
        "SELECT case_id FROM nodaltra_agro_cases WHERE case_id=$1",
        [managedCaseId]
      );
      assert.equal(invisibleFromOtherTenant.rowCount,0,'tenant B cannot read tenant A Managed Supply case');
      const hiddenOutreach=await managedClient.query("SELECT outreach_id FROM public.nodaltra_agro_supplier_outreach WHERE outreach_id=$1",[outreachId]);
      assert.equal(hiddenOutreach.rowCount,0,'tenant B cannot read tenant A RFQ contacts');
      const hiddenOutreachEvents=await managedClient.query("SELECT event_id FROM public.nodaltra_agro_supplier_outreach_events WHERE outreach_id=$1",[outreachId]);
      assert.equal(hiddenOutreachEvents.rowCount,0,'tenant B cannot read tenant A RFQ history');
      const hiddenSpec = await managedClient.query("SELECT case_id FROM public.nodaltra_agro_sourcing_specifications WHERE case_id=$1",[managedCaseId]);
      assert.equal(hiddenSpec.rowCount,0,'tenant B cannot read tenant A sourcing specification');
      const hiddenSpecEvent = await managedClient.query("SELECT event_id FROM public.nodaltra_agro_sourcing_specification_events WHERE case_id=$1",[managedCaseId]);
      assert.equal(hiddenSpecEvent.rowCount,0,'tenant B cannot read tenant A sourcing specification history');
      const hiddenQuote = await managedClient.query("SELECT quote_id FROM public.nodaltra_agro_supplier_quotes WHERE quote_id=$1",[supplierQuoteId]);
      assert.equal(hiddenQuote.rowCount,0,'tenant B cannot read tenant A supplier quote');
      const hiddenQuoteEvent = await managedClient.query("SELECT event_id FROM public.nodaltra_agro_supplier_quote_events WHERE quote_id=$1",[supplierQuoteId]);
      assert.equal(hiddenQuoteEvent.rowCount,0,'tenant B cannot read tenant A supplier quote history');
      await managedClient.query('COMMIT');
    } catch(error) {
      await managedClient.query('ROLLBACK');
      throw error;
    } finally {
      managedClient.release();
    }
    await assert.rejects(()=>admin.query("UPDATE public.nodaltra_agro_supplier_outreach_events SET after_status='declined' WHERE event_id='f1f1f1f1-f1f1-41f1-81f1-f1f1f1f1f1f1'"),/append-only/);
    await assert.rejects(()=>admin.query("DELETE FROM public.nodaltra_agro_supplier_outreach_events WHERE event_id='f1f1f1f1-f1f1-41f1-81f1-f1f1f1f1f1f1'"),/append-only/);
    await assert.rejects(
      () => admin.query("UPDATE public.nodaltra_agro_supplier_quote_events SET after_status='selected' WHERE tenant_id='tenant-a' AND location_id='location-a' AND quote_id=$1",['acacacac-acac-4cac-8cac-acacacacacac']),
      /append-only/
    );
    await assert.rejects(
      () => admin.query("UPDATE public.nodaltra_agro_sourcing_specification_events SET event_type='specification_updated' WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1",[managedCaseId]),
      /append-only/
    );
    await assert.rejects(
      () => admin.query("UPDATE public.nodaltra_agro_sourcing_specifications SET product_name='Changed after quote' WHERE tenant_id='tenant-a' AND location_id='location-a' AND case_id=$1",[managedCaseId]),
      /frozen after first supplier quote/
    );


    const inviteToken = 'Z'.repeat(43);
    const inviteTokenHash = createHash('sha256').update(inviteToken).digest('hex');
    await admin.query("INSERT INTO nodaltra_invitations(tenant_id,invitation_id,email,token_hash,role_id,scope_type,scope_id,invited_by,expires_at) VALUES ('tenant-a','77777777-7777-4777-8777-777777777777','new@example.com',$1,'33333333-3333-4333-8333-333333333333','location','location-a',$2,now()+interval '7 days')",[inviteTokenHash,userA]);


    const client = await app.connect();
    try {
      await client.query('BEGIN');
      const empty = await client.query('SELECT item_id FROM nodaltra_catalog_items');
      assert.equal(empty.rowCount, 0, 'unset scope sees no tenant rows');
      await client.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[userA]);
      const visibleMemberships = await client.query('SELECT tenant_id,membership_id FROM nodaltra_memberships');
      assert.equal(visibleMemberships.rowCount,1,'membership RLS only exposes the authenticated user');
      assert.equal(visibleMemberships.rows[0].tenant_id,'tenant-a');
      const { authorizeScope } = await import('../../../apps/nodaltra-api/src/authorization.mjs');
      const authorized = await authorizeScope(client,{userId:userA,tenantId:'tenant-a',locationId:'location-a'},'operations.manage');
      assert.equal(authorized.permissions.includes('operations.manage'),true);
      await assert.rejects(
        () => authorizeScope(client,{userId:userA,tenantId:'tenant-b',locationId:'location-b'},'operations.read'),
        { code:'SCOPE_NOT_AUTHORIZED' }
      );
      await client.query("SELECT set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)");
      const visible = await client.query('SELECT item_id FROM nodaltra_catalog_items ORDER BY item_id');
      assert.deepEqual(visible.rows.map(row => row.item_id), ['sku-a']);
      const visibleDevices = await client.query('SELECT device_id FROM nodaltra_devices');
      assert.deepEqual(visibleDevices.rows.map(row => row.device_id), ['device-a']);
      const visibleSync = await client.query('SELECT tenant_id FROM nodaltra_catalog_sync_state');
      assert.deepEqual(visibleSync.rows.map(row => row.tenant_id), ['tenant-a']);
      const visibleInventory = await client.query('SELECT ingredient_id FROM nodaltra_inventory_items ORDER BY ingredient_id');
      assert.deepEqual(visibleInventory.rows.map(row => row.ingredient_id), ['beans'], 'inventory RLS exposes only the active tenant/location');
      const visibleBalance = await client.query('SELECT quantity::text FROM nodaltra_inventory_balances WHERE ingredient_id=\'beans\'');
      assert.equal(visibleBalance.rows[0].quantity, '1000.000000');
      const visibleInvitations = await client.query('SELECT email FROM nodaltra_invitations');
      assert.deepEqual(visibleInvitations.rows.map(row => row.email), ['new@example.com'], 'invitation RLS exposes only the active tenant');
      const visibleModelProfile = await client.query('SELECT industry_code,revision FROM nodaltra_business_model_profiles');
      assert.deepEqual(visibleModelProfile.rows.map(row => ({industry_code:row.industry_code,revision:row.revision})),[{industry_code:'restaurant',revision:'1'}],'business model configuration is tenant scoped');
      const visibleModelRevisions = await client.query('SELECT revision FROM nodaltra_business_model_profile_revisions ORDER BY revision');
      assert.deepEqual(visibleModelRevisions.rows.map(row=>row.revision),['1'],'profile history is tenant scoped');
      await client.query('SAVEPOINT tenant_violation');
      await assert.rejects(
        () => client.query("INSERT INTO nodaltra_catalog_items(tenant_id,location_id,item_id,name,price_minor,currency,status,catalog_version) VALUES ('tenant-b','location-b','forbidden','Forbidden',1,'MXN','active','0001')"),
        error => error.code === '42501'
      );
      await client.query('ROLLBACK TO SAVEPOINT tenant_violation');
      await client.query('SAVEPOINT location_violation');
      await assert.rejects(
        () => client.query("INSERT INTO nodaltra_devices(tenant_id,device_id,location_id,status) VALUES ('tenant-a','wrong-location','location-a2','active')"),
        error => error.code === '42501'
      );
      await client.query('ROLLBACK TO SAVEPOINT location_violation');
      await client.query('SAVEPOINT inventory_tenant_violation');
      await assert.rejects(
        () => client.query("INSERT INTO nodaltra_inventory_items(tenant_id,location_id,ingredient_id,sku,name,base_unit) VALUES ('tenant-b','location-b','forbidden','FORBIDDEN','Forbidden','g')"),
        error => error.code === '42501'
      );
      await client.query('ROLLBACK TO SAVEPOINT inventory_tenant_violation');
      await client.query('SAVEPOINT invitation_tenant_violation');
      await assert.rejects(
        () => client.query("INSERT INTO nodaltra_invitations(tenant_id,invitation_id,email,token_hash,role_id,scope_type,scope_id,invited_by,expires_at) VALUES ('tenant-b','88888888-8888-4888-8888-888888888888','other@example.com','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','44444444-4444-4444-8444-444444444444','tenant','*',$1,now()+interval '7 days')",[userA]),
        error => error.code === '42501'
      );
      await client.query('ROLLBACK TO SAVEPOINT invitation_tenant_violation');
      await client.query('SAVEPOINT profile_history_immutable');
      await assert.rejects(
        () => client.query("UPDATE nodaltra_business_model_profile_revisions SET profile_json='{}'::jsonb WHERE tenant_id='tenant-a' AND revision=1"),
        error => error.code === '42501'
      );
      await client.query('ROLLBACK TO SAVEPOINT profile_history_immutable');
      await client.query('SAVEPOINT profile_tenant_violation');
      await assert.rejects(
        () => client.query("INSERT INTO nodaltra_business_model_profiles(tenant_id,schema_version,industry_code,organization_structure,revision,profile_json,updated_by) VALUES ('tenant-b',1,'restaurant','single_location',1,$1::jsonb,$2)",[JSON.stringify(modelProfile),'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa']),
        error => error.code === '42501'
      );
      await client.query('ROLLBACK TO SAVEPOINT profile_tenant_violation');
      await client.query('ROLLBACK');
    } finally { client.release(); }

    // Even the privileged migration owner cannot rewrite historical profile snapshots.
    await assert.rejects(
      () => admin.query("UPDATE nodaltra_business_model_profile_revisions SET profile_json='{}'::jsonb WHERE tenant_id='tenant-a' AND revision=1"),
      error => error.code === '55000'
    );

    await admin.query("INSERT INTO nodaltra_domain_events(event_id,tenant_id,location_id,aggregate_type,aggregate_id,aggregate_version,event_type,actor_id,request_id,payload) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','tenant-a','location-a','order','order-a',1,'order.created','user-a','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','{}'::jsonb)");
    await admin.query("INSERT INTO nodaltra_domain_events(event_id,tenant_id,location_id,aggregate_type,aggregate_id,aggregate_version,event_type,actor_id,request_id,payload) VALUES ('99999999-9999-4999-8999-999999999999','tenant-a','location-a','order','order-b',1,'order.accept','user-a','cccccccc-cccc-4ccc-8ccc-cccccccccccc','{}'::jsonb)");
    await admin.query("INSERT INTO nodaltra_outbox(event_id,tenant_id,location_id,topic,payload) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','tenant-a','location-a','order.created','{}'::jsonb)");
    await admin.query("INSERT INTO nodaltra_outbox(event_id,tenant_id,location_id,topic,payload) VALUES ('99999999-9999-4999-8999-999999999999','tenant-a','location-a','order.accept','{}'::jsonb)");
    const dispatchScopes = await app.query("SELECT tenant_id,location_id FROM nodaltra_list_dispatch_scopes(1000)");
    assert.deepEqual(dispatchScopes.rows,[{tenant_id:'tenant-a',location_id:'location-a'}],'runtime dispatcher sees only active scopes with due order.accept events');
    await assert.rejects(() => app.query("SELECT * FROM nodaltra_list_dispatch_scopes(5001)"), error => error.code === '22023');
    await admin.query("UPDATE nodaltra_outbox SET published_at=now() WHERE event_id='99999999-9999-4999-8999-999999999999'");
    // Invitation acceptance is atomic, email-bound, tenant-scoped and single-use.
    const invitedUser = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const { acceptInvitation } = await import('../src/invitations.mjs');
    const invitationClient = await app.connect();
    try {
      await invitationClient.query('BEGIN');
            const acceptedInvite = await acceptInvitation(invitationClient, {
        tenantId:'tenant-a', locationId:'location-a', userId:invitedUser,
        email:'new@example.com', displayName:'New teammate', token:inviteToken
      });
      assert.equal(acceptedInvite.accepted,true);
      await invitationClient.query('COMMIT');
    } catch(error) { await invitationClient.query('ROLLBACK'); throw error; }
    finally { invitationClient.release(); }
    // Tenant-scoped member listing and owner-only suspension use narrow SQL functions.
    const memberAdmin = await app.connect();
    try {
      await memberAdmin.query('BEGIN');
      await memberAdmin.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[userA]);
      const memberList = await memberAdmin.query("SELECT * FROM public.nodaltra_list_members($1,$2,$3,true,200)",['tenant-a','location-a',userA]);
      assert.equal(memberList.rowCount,2);
      const invitedMember = memberList.rows.find(row=>row.email==='new@example.com');
      assert.ok(invitedMember);
      const suspended = await memberAdmin.query("SELECT public.nodaltra_suspend_member($1,$2,$3,$4) AS membership_id",['tenant-a','location-a',userA,invitedMember.membership_id]);
      assert.equal(suspended.rowCount,1);
      const afterSuspend = await memberAdmin.query("SELECT status FROM public.nodaltra_list_members($1,$2,$3,true,200) WHERE email='new@example.com'",['tenant-a','location-a',userA]);
      assert.equal(afterSuspend.rows[0].status,'suspended');
      await memberAdmin.query('COMMIT');
    } catch(error) { await memberAdmin.query('ROLLBACK'); throw error; }
    finally { memberAdmin.release(); }
    const invitationVerify = await app.connect();
    try {
      await invitationVerify.query('BEGIN');
      await invitationVerify.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[invitedUser]);
      const member = await invitationVerify.query("SELECT membership_id FROM nodaltra_memberships WHERE user_id=$1",[invitedUser]);
      const binding = await invitationVerify.query("SELECT role_id,scope_type,scope_id FROM nodaltra_membership_role_bindings WHERE membership_id=$1",[member.rows[0].membership_id]);
      const accepted = await invitationVerify.query("SELECT accepted_at,accepted_by FROM nodaltra_invitations WHERE invitation_id='77777777-7777-4777-8777-777777777777'");
      await invitationVerify.query('COMMIT');
      assert.equal(member.rowCount,1);
      assert.equal(binding.rowCount,1);
      assert.equal(binding.rows[0].scope_type,'location');
      assert.equal(binding.rows[0].scope_id,'location-a');
      assert.ok(accepted.rows[0].accepted_at);
      assert.equal(accepted.rows[0].accepted_by,invitedUser);
    } finally { invitationVerify.release(); }
    await assert.rejects(async () => {
      const retryClient = await app.connect();
      try {
        await retryClient.query('BEGIN');
        await acceptInvitation(retryClient, {
          tenantId:'tenant-a',locationId:'location-a',userId:invitedUser,
          email:'new@example.com',displayName:'New teammate',token:inviteToken
        });
        await retryClient.query('COMMIT');
      } catch(error) { await retryClient.query('ROLLBACK'); throw error; }
      finally { retryClient.release(); }
    }, { code:'INVITATION_INVALID_OR_EXPIRED' });

    // Inventory deduction occurs at explicit order acceptance and is replay-safe.
    await admin.query("UPDATE nodaltra_catalog_items SET inventory_tracked=true WHERE tenant_id='tenant-a' AND location_id='location-a' AND item_id='sku-a'");
    await admin.query("INSERT INTO nodaltra_orders(tenant_id,location_id,order_id,status,currency,subtotal_minor,total_minor,catalog_snapshot,created_by,device_id) VALUES ('tenant-a','location-a','order-inventory','received','MXN',200,200,'{}'::jsonb,$1,'device-a')",[userA]);
    await admin.query("INSERT INTO nodaltra_order_lines(tenant_id,location_id,order_id,line_number,item_id,quantity,item_name_snapshot,unit_price_minor,line_total_minor,currency,catalog_version) VALUES ('tenant-a','location-a','order-inventory',1,'sku-a',2,'Coffee A',100,200,'MXN','0001')");
    const inventoryContext = { tenantId:'tenant-a', locationId:'location-a', userId:userA };
    const inventoryClient = await app.connect();
    try {
      await inventoryClient.query('BEGIN');
      await inventoryClient.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[userA]);
      const { createOrderAcceptHandler } = await import('../src/order-accept.mjs');
      const { consumeOrderInventory } = await import('../src/inventory.mjs');
      const accepted = await createOrderAcceptHandler()(inventoryClient,{context:inventoryContext,envelope:{aggregateId:'order-inventory',payload:{}}});
      assert.equal(accepted.result.status,'accepted');
      await consumeOrderInventory(inventoryClient,{...inventoryContext,orderId:'order-inventory',lines:[{lineNumber:1,itemId:'sku-a',quantity:2,itemName:'Coffee A'}]});
      await inventoryClient.query('COMMIT');
    } catch(error) { await inventoryClient.query('ROLLBACK'); throw error; }
    finally { inventoryClient.release(); }
    const inventoryVerify = await app.connect();
    try {
      await inventoryVerify.query('BEGIN');
      await inventoryVerify.query("SELECT set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)");
      const balance = await inventoryVerify.query("SELECT quantity::text FROM nodaltra_inventory_balances WHERE ingredient_id='beans'");
      const consumption = await inventoryVerify.query("SELECT quantity_delta::text,source_product_id,source_recipe_version FROM nodaltra_inventory_movements WHERE reference_id='order-inventory' AND movement_type='order_consumption'");
      await inventoryVerify.query('COMMIT');
      assert.equal(balance.rows[0].quantity,'964.000000','two accepted products consume 36 grams once');
      assert.equal(consumption.rowCount,1,'retry does not append a second consumption movement');
      assert.equal(consumption.rows[0].quantity_delta,'-36.000000');
      assert.equal(consumption.rows[0].source_product_id,'sku-a');
      assert.equal(consumption.rows[0].source_recipe_version,1);
    } finally { inventoryVerify.release(); }
    // Cancelling a queued kitchen ticket atomically restores the exact consumed recipe quantities.
    const ticketId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    await admin.query("INSERT INTO nodaltra_kitchen_tickets(tenant_id,location_id,ticket_id,source_order_id,status,accepted_at) VALUES ('tenant-a','location-a',$1,'order-inventory','queued',now())",[ticketId]);
    const cancelClient = await app.connect();
    try {
      await cancelClient.query('BEGIN');
      await cancelClient.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[userA]);
      const { createKitchenTicketLifecycleHandler } = await import('../src/kitchen-ticket-lifecycle.mjs');
      const cancelled = await createKitchenTicketLifecycleHandler()(cancelClient,{
        context:inventoryContext,
        envelope:{aggregateId:ticketId,commandType:'kitchen.ticket.cancel',payload:{},requestId:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'}
      });
      assert.equal(cancelled.result.status,'cancelled');
      assert.equal(cancelled.result.inventoryMovementsReversed,1);
      await cancelClient.query('COMMIT');
    } catch(error) { await cancelClient.query('ROLLBACK'); throw error; }
    finally { cancelClient.release(); }
    const cancellationVerify = await app.connect();
    try {
      await cancellationVerify.query('BEGIN');
      await cancellationVerify.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[userA]);
      const restoredBalance = await cancellationVerify.query("SELECT quantity::text FROM nodaltra_inventory_balances WHERE ingredient_id='beans'");
      const reversal = await cancellationVerify.query("SELECT quantity_delta::text,source_product_id,source_recipe_version FROM nodaltra_inventory_movements WHERE reference_type='order_cancel' AND reference_id='order-inventory'");
      const cancelledOrder = await cancellationVerify.query("SELECT status FROM nodaltra_orders WHERE order_id='order-inventory'");
      await cancellationVerify.query('COMMIT');
      assert.equal(restoredBalance.rows[0].quantity,'1000.000000');
      assert.equal(reversal.rowCount,1);
      assert.equal(reversal.rows[0].quantity_delta,'36.000000');
      assert.equal(reversal.rows[0].source_product_id,'sku-a');
      assert.equal(reversal.rows[0].source_recipe_version,1);
      assert.equal(cancelledOrder.rows[0].status,'cancelled');
    } finally { cancellationVerify.release(); }
    const { claimOutboxBatch, markOutboxPublished } = await import('../src/outbox-publisher.mjs');
    const workerA = await claimOutboxBatch(app, { context: { tenantId: 'tenant-a', locationId: 'location-a' }, workerId: 'worker-a', limit: 5, leaseSeconds: 30 });
    assert.equal(workerA.length, 1);
    assert.equal(workerA[0].eventId, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    const workerB = await claimOutboxBatch(app, { context: { tenantId: 'tenant-a', locationId: 'location-a' }, workerId: 'worker-b', limit: 5, leaseSeconds: 30 });
    assert.equal(workerB.length, 0, 'second worker cannot claim an active lease');
    await admin.query("UPDATE nodaltra_outbox SET locked_until=now()-interval '1 second' WHERE event_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'");
    const reclaimed = await claimOutboxBatch(app, { context: { tenantId: 'tenant-a', locationId: 'location-a' }, workerId: 'worker-a', limit: 5, leaseSeconds: 30 });
    assert.equal(reclaimed.length, 1, 'expired lease can be reclaimed');
    assert.notEqual(reclaimed[0].leaseToken, workerA[0].leaseToken, 'reclaim receives a new fencing token even for the same worker id');
    await assert.rejects(() => markOutboxPublished(app, { context: { tenantId: 'tenant-a', locationId: 'location-a' }, eventId: workerA[0].eventId, workerId: 'worker-a', leaseToken: workerA[0].leaseToken }), { code: 'OUTBOX_LEASE_LOST' });
    await markOutboxPublished(app, { context: { tenantId: 'tenant-a', locationId: 'location-a' }, eventId: reclaimed[0].eventId, workerId: 'worker-a', leaseToken: reclaimed[0].leaseToken });
    const { consumeEventOnce } = await import('../src/consumer-inbox.mjs');
    const inboxEvent = { eventId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', type: 'order.created', data: { orderId: 'order-a' } };
    const inboxContext = { tenantId: 'tenant-a', locationId: 'location-a' };
    const applyInboxProjection = async (tx, payload, scope) => {
      await tx.query(`
        INSERT INTO nodaltra_aggregate_versions(tenant_id,location_id,aggregate_type,aggregate_id,version)
        VALUES($1,$2,'order',$3,1)
        ON CONFLICT(tenant_id,location_id,aggregate_type,aggregate_id)
        DO UPDATE SET version=nodaltra_aggregate_versions.version+1
      `, [scope.tenantId, scope.locationId, payload.data.orderId]);
    };
    const firstConsume = await consumeEventOnce(app, { context: inboxContext, consumerName: 'order.projection', eventId: inboxEvent.eventId, event: inboxEvent, handle: applyInboxProjection });
    const duplicateConsume = await consumeEventOnce(app, { context: inboxContext, consumerName: 'order.projection', eventId: inboxEvent.eventId, event: inboxEvent, handle: applyInboxProjection });
    assert.equal(firstConsume.duplicate, false);
    assert.equal(duplicateConsume.duplicate, true);
    const projectionClient = await app.connect();
    let projection;
    try {
      await projectionClient.query('BEGIN');
      await projectionClient.query("SELECT set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)");
      projection = await projectionClient.query("SELECT version FROM nodaltra_aggregate_versions WHERE tenant_id='tenant-a' AND location_id='location-a' AND aggregate_type='order' AND aggregate_id='order-a'");
      await projectionClient.query('COMMIT');
    } finally { projectionClient.release(); }
    assert.equal(projection.rows[0].version, '1', 'duplicate delivery does not repeat transactional projection side effects');
    await assert.rejects(() => consumeEventOnce(app, { context: inboxContext, consumerName: 'order.projection', eventId: inboxEvent.eventId, event: { ...inboxEvent, data: { orderId: 'tampered' } }, handle: applyInboxProjection }), { code: 'INBOX_EVENT_MISMATCH' });

    // Accepted order -> KDS ticket projection is atomic and deduplicated on real PostgreSQL.
    await admin.query("INSERT INTO nodaltra_orders(tenant_id,location_id,order_id,status,currency,subtotal_minor,total_minor,catalog_snapshot,created_by,device_id) VALUES ('tenant-a','location-a','order-kitchen','accepted','MXN',150,150,'{}'::jsonb,'user-a','device-a')");
    await admin.query("INSERT INTO nodaltra_order_lines(tenant_id,location_id,order_id,line_number,item_id,quantity,item_name_snapshot,unit_price_minor,line_total_minor,currency,catalog_version) VALUES ('tenant-a','location-a','order-kitchen',1,'sku-a',2,'Latte snapshot',75,150,'MXN','0001')");
    const { consumeOrderAcceptedEvent } = await import('../src/kitchen-ticket-consumer.mjs');
    const kitchenEvent = {
      eventId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', tenantId: 'tenant-a', locationId: 'location-a',
      aggregateType: 'order', aggregateId: 'order-kitchen', aggregateVersion: 2,
      eventType: 'order.accept', actorId: 'user-a', requestId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      payload: { orderId: 'order-kitchen', status: 'accepted', acceptedAt: '2026-12-10T12:00:00.000Z' }
    };
    const kitchenContext = { tenantId: 'tenant-a', locationId: 'location-a' };
    const projected = await consumeOrderAcceptedEvent(app, { context: kitchenContext, event: kitchenEvent });
    const duplicateKitchenEvent = await consumeOrderAcceptedEvent(app, { context: kitchenContext, event: kitchenEvent });
    assert.equal(projected.duplicate, false);
    assert.equal(projected.result.status, 'queued');
    assert.equal(duplicateKitchenEvent.duplicate, true);
    const kitchenClient = await app.connect();
    try {
      await kitchenClient.query('BEGIN');
      await kitchenClient.query("SELECT set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)");
      const tickets = await kitchenClient.query("SELECT ticket_id,status FROM nodaltra_kitchen_tickets WHERE source_order_id='order-kitchen'");
      const ticketLines = await kitchenClient.query("SELECT item_name_snapshot,quantity FROM nodaltra_kitchen_ticket_lines WHERE ticket_id=$1", [kitchenEvent.eventId]);
      await kitchenClient.query('COMMIT');
      assert.equal(tickets.rowCount, 1, 'one kitchen ticket per accepted order');
      assert.equal(tickets.rows[0].status, 'queued');
      assert.equal(ticketLines.rowCount, 1);
      assert.equal(ticketLines.rows[0].item_name_snapshot, 'Latte snapshot');
      assert.equal(ticketLines.rows[0].quantity, 2);
    } finally { kitchenClient.release(); }

    const { createKitchenTicketLifecycleHandler } = await import('../src/kitchen-ticket-lifecycle.mjs');
    const lifecycle = createKitchenTicketLifecycleHandler({now:()=>new Date('2026-12-10T12:05:00.000Z')});
    const lifecycleClient = await app.connect();
    try {
      await lifecycleClient.query('BEGIN');
      await lifecycleClient.query("SELECT set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true),set_config('app.actor_id','user-a',true)");
      const start = await lifecycle(lifecycleClient,{context:{...kitchenContext,userId:'user-a'},envelope:{aggregateId:kitchenEvent.eventId,commandType:'kitchen.ticket.start',payload:{},requestId:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'}});
      assert.equal(start.result.status,'preparing');
      await lifecycleClient.query('COMMIT');
    } catch(error) { await lifecycleClient.query('ROLLBACK'); throw error; }
    finally { lifecycleClient.release(); }
    const verifyKitchen = await app.connect();
    try {
      await verifyKitchen.query('BEGIN');
      await verifyKitchen.query("SELECT set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)");
      const ticket=await verifyKitchen.query("SELECT status FROM nodaltra_kitchen_tickets WHERE ticket_id=$1",[kitchenEvent.eventId]);
      const audit=await verifyKitchen.query("SELECT from_status,to_status,actor_id FROM nodaltra_kitchen_ticket_transitions WHERE ticket_id=$1",[kitchenEvent.eventId]);
      await verifyKitchen.query('COMMIT');
      assert.equal(ticket.rows[0].status,'preparing');
      assert.equal(audit.rowCount,1);
      assert.equal(audit.rows[0].from_status,'queued');
      assert.equal(audit.rows[0].to_status,'preparing');
      assert.equal(audit.rows[0].actor_id,'user-a');
    } finally { verifyKitchen.release(); }

    const forecastScope=await app.connect();
    try{await forecastScope.query('BEGIN');await forecastScope.query("SELECT set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)");
     assert.equal((await forecastScope.query("SELECT forecast_id FROM nodaltra_agro_forecast_runs")).rowCount,1,'forecast reads are tenant/location scoped');
     await forecastScope.query("SELECT set_config('app.tenant_id','tenant-b',true),set_config('app.location_id','location-b',true)");
     assert.equal((await forecastScope.query("SELECT forecast_id FROM nodaltra_agro_forecast_runs")).rowCount,1,'other location only sees its own run');
     assert.equal((await forecastScope.query("SELECT event_id FROM nodaltra_agro_climate_request_events")).rowCount,1,'climate consent events are tenant/location scoped');
     await forecastScope.query('COMMIT');
    }catch(e){await forecastScope.query('ROLLBACK');throw e;}finally{forecastScope.release();}
    await assert.rejects(()=>admin.query("UPDATE nodaltra_agro_climate_request_events SET event_type='succeeded' WHERE event_id='dddddddd-dddd-4ddd-8ddd-dddddddddd01'"),e=>e.code==='55000');
    await assert.rejects(()=>admin.query("DELETE FROM nodaltra_agro_climate_request_events WHERE event_id='dddddddd-dddd-4ddd-8ddd-dddddddddd01'"),e=>e.code==='55000');
    await assert.rejects(()=>admin.query("UPDATE nodaltra_agro_forecast_runs SET forecast_status='experimental' WHERE forecast_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01'"),e=>e.code==='55000');
    await assert.rejects(()=>admin.query("DELETE FROM nodaltra_agro_forecast_runs WHERE forecast_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01'"),e=>e.code==='55000');
    await assert.rejects(() => admin.query("UPDATE nodaltra_kitchen_ticket_transitions SET to_status='served' WHERE ticket_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'"), error => error.code === '55000');
    await assert.rejects(() => admin.query("DELETE FROM nodaltra_kitchen_ticket_transitions WHERE ticket_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'"), error => error.code === '55000');
    await assert.rejects(() => admin.query("UPDATE nodaltra_domain_events SET event_type='tampered' WHERE event_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'"), error => error.code === '55000');
    await assert.rejects(() => admin.query("DELETE FROM nodaltra_domain_events WHERE event_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'"), error => error.code === '55000');
    await assert.rejects(() => admin.query("UPDATE nodaltra_inventory_movements SET quantity_delta=0 WHERE movement_id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'"), error => error.code === '55000');
    await assert.rejects(() => admin.query("DELETE FROM nodaltra_inventory_movements WHERE movement_id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'"), error => error.code === '55000');
  } finally {
    await app.end();
    await admin.query('DROP OWNED BY nodaltra_app').catch(() => {});
    await admin.query('DROP ROLE IF EXISTS nodaltra_app').catch(() => {});
    await admin.end();
  }
});
