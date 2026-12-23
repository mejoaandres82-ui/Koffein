import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { MIGRATION_FILES } from '../src/postgres-runtime.mjs';
const databaseUrl = process.env.NODALTRA_TEST_DATABASE_URL;

test('PostgreSQL 16 migrations enforce tenant/location RLS and immutable domain events', { skip: !databaseUrl }, async () => {
  const { Pool } = await import('pg');
  const admin = new Pool({ connectionString: databaseUrl });
  const appUrl = new URL(databaseUrl);
  appUrl.username = 'nodaltra_app';
  appUrl.password = 'nodaltra_app_test_password';
  const app = new Pool({ connectionString: appUrl.toString() });
  try {
    const { runMigrations, assertMigrationsCurrent, assertRuntimeRoleSafe } = await import('../src/postgres-runtime.mjs');
    // Supabase exposes these predefined API roles. Recreate their existence in the
    // vanilla PostgreSQL CI service so the hardening migration exercises the same ACL surface.
    await admin.query(`
      DO $roles$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nodaltra_app') THEN CREATE ROLE nodaltra_app NOLOGIN NOSUPERUSER NOBYPASSRLS; END IF;
      END
      $roles$;
    `);
    const migrationResult = await runMigrations(admin);
    assert.equal(migrationResult.applied.length, MIGRATION_FILES.length);
    assert.deepEqual(migrationResult.versions, MIGRATION_FILES);
    assert.deepEqual(await assertMigrationsCurrent(admin), { ready: true, migrations: MIGRATION_FILES.length });
    await admin.query("ALTER ROLE nodaltra_app LOGIN PASSWORD 'nodaltra_app_test_password'");
    await runMigrations(admin,{appRole:'nodaltra_app'});
    assert.deepEqual(await assertRuntimeRoleSafe(app), { safe: true, role: 'nodaltra_app' });
    assert.deepEqual(await assertMigrationsCurrent(app), { ready: true, migrations: MIGRATION_FILES.length });
    const agroPrivileges = await admin.query(`
      SELECT
        has_table_privilege('anon','public.nodaltra_agro_ref_sources','SELECT') AS anon_read,
        has_table_privilege('anon','public.nodaltra_agro_ref_sources','INSERT') AS anon_insert,
        has_table_privilege('anon','public.nodaltra_agro_ref_sources','TRUNCATE') AS anon_truncate,
        has_table_privilege('authenticated','public.nodaltra_agro_ref_indicators','UPDATE') AS authenticated_update,
        has_table_privilege('service_role','public.nodaltra_agro_ref_market_quotes','DELETE') AS service_delete,
        has_table_privilege('nodaltra_app','public.nodaltra_agro_ref_sources','SELECT') AS app_read,
        has_table_privilege('nodaltra_app','public.nodaltra_agro_ref_sources','INSERT') AS app_insert,
        has_table_privilege('nodaltra_agro_ingest','public.nodaltra_agro_ref_ingestion_runs','INSERT') AS ingest_insert,
        has_table_privilege('nodaltra_agro_ingest','public.nodaltra_agro_ref_sources','INSERT') AS ingest_source_insert
    `);
    assert.deepEqual(agroPrivileges.rows[0], {
      anon_read: true, anon_insert: false, anon_truncate: false,
      authenticated_update: false, service_delete: false,
      app_read: true, app_insert: false, ingest_insert: true, ingest_source_insert: false
    });
    const ingestRole = await admin.query("SELECT rolsuper,rolbypassrls,rolcanlogin FROM pg_roles WHERE rolname='nodaltra_agro_ingest'");
    assert.deepEqual(ingestRole.rows[0], { rolsuper: false, rolbypassrls: false, rolcanlogin: false });
    assert.ok(Number((await app.query("SELECT count(*) FROM nodaltra_agro_ref_sources")).rows[0].count) > 0);
    await admin.query("GRANT nodaltra_agro_ingest TO postgres WITH SET TRUE");
    const ingestClient = await admin.connect();
    try {
      await ingestClient.query("BEGIN");
      await ingestClient.query("SET LOCAL ROLE nodaltra_agro_ingest");
      await ingestClient.query("INSERT INTO nodaltra_agro_ref_ingestion_runs(source_code,reference_year,source_sha256,source_bytes,status) VALUES ('SIAP_PECUARIO_MUNI',2025,repeat('a',64),1000,'running')");
      assert.equal(Number((await ingestClient.query("SELECT count(*) FROM nodaltra_agro_ref_ingestion_runs")).rows[0].count), 1);
      await ingestClient.query("ROLLBACK");
    } catch (error) {
      try { await ingestClient.query("ROLLBACK"); } catch {}
      throw error;
    } finally {
      ingestClient.release();
    }
    const anonClient = await admin.connect();
    try {
      await anonClient.query("BEGIN");
      await anonClient.query("SET LOCAL ROLE anon");
      assert.ok(Number((await anonClient.query("SELECT count(*) FROM nodaltra_agro_ref_sources")).rows[0].count) > 0);
      await anonClient.query("ROLLBACK");
    } catch (error) {
      try { await anonClient.query("ROLLBACK"); } catch {}
      throw error;
    } finally {
      anonClient.release();
    }
    const protectedSystemState = await app.query("SELECT (SELECT count(*) FROM nodaltra_platform_state) AS platform_rows, (SELECT count(*) FROM nodaltra_schema_migrations) AS migration_rows");
    assert.equal(Number(protectedSystemState.rows[0].platform_rows), 1);
    assert.equal(Number(protectedSystemState.rows[0].migration_rows), MIGRATION_FILES.length);
    const platformBootstrapClient = await app.connect();
    try {
      await platformBootstrapClient.query("BEGIN");
      const bootstrapState = await platformBootstrapClient.query("SELECT bootstrapped_at FROM nodaltra_platform_state WHERE singleton_id=1 FOR UPDATE");
      assert.equal(bootstrapState.rowCount, 1);
      await platformBootstrapClient.query("UPDATE nodaltra_platform_state SET bootstrapped_at=now(),tenant_id='rls-probe' WHERE singleton_id=1");
      await platformBootstrapClient.query("ROLLBACK");
    } catch (error) {
      try { await platformBootstrapClient.query("ROLLBACK"); } catch {}
      throw error;
    } finally {
      platformBootstrapClient.release();
    }
    const exposedDefinerFunctions = await admin.query(`
      SELECT
        has_function_privilege('anon','public.nodaltra_list_dispatch_scopes(integer)','EXECUTE') AS anon_dispatch,
        has_function_privilege('authenticated','public.nodaltra_list_dispatch_scopes(integer)','EXECUTE') AS authenticated_dispatch,
        has_function_privilege('anon','public.nodaltra_list_members(text,text,uuid,boolean,integer)','EXECUTE') AS anon_members,
        has_function_privilege('anon','public.nodaltra_suspend_member(text,text,uuid,uuid)','EXECUTE') AS anon_suspend
    `);
    assert.deepEqual(exposedDefinerFunctions.rows[0], {
      anon_dispatch: false, authenticated_dispatch: false, anon_members: false, anon_suspend: false
    });
    const userA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const userB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    await admin.query("INSERT INTO nodaltra_tenants(tenant_id,name) VALUES ('tenant-a','Tenant A'),('tenant-b','Tenant B'),('tenant-c','Tenant C')");
    const modelProfile = { schemaVersion:1, industryCode:"restaurant", organizationStructure:"single_location", enabledModules:["identity_access","catalog_basic","orders_basic","kitchen_kds","inventory_ingredient_ledger"], settings:{ currencyCode:"MXN", timeZone:"America/Mexico_City", channels:["counter","pickup"], inventoryMode:"ingredients" } };
    await admin.query("INSERT INTO nodaltra_business_model_profiles(tenant_id,schema_version,industry_code,organization_structure,revision,profile_json,updated_by) VALUES ('tenant-a',1,'restaurant','single_location',1,$1::jsonb,$2)",[JSON.stringify(modelProfile),'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa']);
    await admin.query("INSERT INTO nodaltra_business_model_profile_revisions(tenant_id,revision,schema_version,profile_json,changed_by) VALUES ('tenant-a',1,1,$1::jsonb,$2)",[JSON.stringify(modelProfile),'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa']);

    const protectedTables = ['nodaltra_devices','nodaltra_aggregate_versions','nodaltra_command_receipts','nodaltra_domain_events','nodaltra_outbox','nodaltra_catalog_items','nodaltra_orders','nodaltra_order_lines','nodaltra_catalog_sync_state','nodaltra_consumer_inbox','nodaltra_kitchen_tickets','nodaltra_kitchen_ticket_lines','nodaltra_kitchen_ticket_transitions','nodaltra_tenants','nodaltra_locations','nodaltra_memberships','nodaltra_roles','nodaltra_role_permissions','nodaltra_membership_role_bindings','nodaltra_inventory_items','nodaltra_inventory_balances','nodaltra_product_recipes','nodaltra_product_recipe_lines','nodaltra_inventory_movements','nodaltra_invitations','nodaltra_catalog_control','nodaltra_business_model_profiles','nodaltra_business_model_profile_revisions','nodaltra_supplier_accounts','nodaltra_supplier_items','nodaltra_purchase_orders','nodaltra_purchase_order_lines','nodaltra_goods_receipts','nodaltra_goods_receipt_lines','nodaltra_carriers','nodaltra_logistics_routes','nodaltra_shipments','nodaltra_route_stops','nodaltra_shipment_events','nodaltra_payment_records','nodaltra_payment_events','nodaltra_reconciliation_batches','nodaltra_reconciliation_lines','nodaltra_b2b_listings','nodaltra_b2b_orders','nodaltra_b2b_order_lines','nodaltra_b2b_order_events','nodaltra_platform_state','nodaltra_schema_migrations','nodaltra_agro_ref_sources','nodaltra_agro_ref_indicators','nodaltra_agro_ref_market_quotes','nodaltra_agro_ref_livestock_production','nodaltra_agro_ref_ingestion_runs','nodaltra_agro_production_units','nodaltra_agro_production_cycles','nodaltra_agro_lots','nodaltra_agro_loss_events','nodaltra_agro_quality_checks','nodaltra_agro_traceability_events','nodaltra_agro_supply_offers','nodaltra_agro_demand_requests','nodaltra_agro_matches','nodaltra_agro_order_reservations','nodaltra_agro_fulfillments','nodaltra_agro_herd_batches','nodaltra_agro_animals','nodaltra_agro_livestock_health_events','nodaltra_agro_livestock_feed_records','nodaltra_agro_livestock_weight_records','nodaltra_agro_livestock_reproduction_events','nodaltra_agro_livestock_movements'];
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
    await admin.query("INSERT INTO nodaltra_locations(tenant_id,location_id,name) VALUES ('tenant-a','location-a','Location A'),('tenant-a','location-a2','Location A2'),('tenant-b','location-b','Location B'),('tenant-c','location-c','Location C')");
    await admin.query("INSERT INTO nodaltra_memberships(tenant_id,membership_id,user_id,email,display_name) VALUES ('tenant-a','11111111-1111-4111-8111-111111111111',$1,'a@example.com','User A'),('tenant-b','22222222-2222-4222-8222-222222222222',$2,'b@example.com','User B')",[userA,userB]);
    await admin.query(
      "INSERT INTO nodaltra_supplier_accounts(tenant_id,location_id,supplier_id,display_name,status,verification_status,created_by) VALUES ('tenant-a','location-a','88888888-8888-4888-8888-888888888888','Supplier A','active','pending',$1)",
      [userA]
    );
    await admin.query(
      "INSERT INTO nodaltra_b2b_listings(tenant_id,location_id,listing_id,title,description,category,unit,price_minor,currency,minimum_quantity,available_quantity,region,status,published,created_by) VALUES ('tenant-b','location-b','99999999-9999-4999-8999-999999999999','Coffee beans wholesale','Green coffee','Coffee','kg',2000,'MXN',1,100,'Queretaro','active',true,$1)",
      [userB]
    );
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
      // Buyer-side creation is scoped to tenant A and the selected location.
      await client.query(
        "INSERT INTO nodaltra_b2b_orders(buyer_tenant_id,buyer_location_id,seller_tenant_id,seller_location_id,order_id,listing_id,status,item_snapshot,quantity,unit_price_minor,total_minor,currency,idempotency_key,created_by) VALUES ('tenant-a','location-a','tenant-b','location-b','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','99999999-9999-4999-8999-999999999999','submitted',$1::jsonb,2,2000,4000,'MXN','b2b-order-test-key-001',$2)",
        [JSON.stringify({title:"Coffee beans wholesale",unit:"kg"}),userA]
      );
      await client.query(
        "INSERT INTO nodaltra_b2b_order_lines(buyer_tenant_id,buyer_location_id,seller_tenant_id,seller_location_id,order_id,line_id,listing_id,title_snapshot,quantity,unit,unit_price_minor,line_total_minor,currency) VALUES ('tenant-a','location-a','tenant-b','location-b','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1','99999999-9999-4999-8999-999999999999','Coffee beans wholesale',2,'kg',2000,4000,'MXN')"
      );
      const supplierVisible = await client.query("SELECT supplier_id FROM nodaltra_supplier_accounts");
      assert.deepEqual(supplierVisible.rows.map(row=>row.supplier_id),['88888888-8888-4888-8888-888888888888']);
      const publicListingVisible = await client.query("SELECT listing_id FROM nodaltra_b2b_listings WHERE published=true");
      assert.deepEqual(publicListingVisible.rows.map(row=>row.listing_id),['99999999-9999-4999-8999-999999999999'],'published listings are searchable across tenants');
      const buyerOrderVisible = await client.query("SELECT order_id FROM nodaltra_b2b_orders");
      assert.deepEqual(buyerOrderVisible.rows.map(row=>row.order_id),['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1']);
      const buyerLineVisible = await client.query("SELECT line_id FROM nodaltra_b2b_order_lines");
      assert.deepEqual(buyerLineVisible.rows.map(row=>row.line_id),['bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1']);
      // Seller can read the transaction, but cannot modify the buyer's note.
      await client.query("SELECT set_config('app.tenant_id','tenant-b',true),set_config('app.location_id','location-b',true),set_config('app.user_id',$1,true)",[userB]);
      const sellerOrderVisible = await client.query("SELECT order_id FROM nodaltra_b2b_orders");
      assert.deepEqual(sellerOrderVisible.rows.map(row=>row.order_id),['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1']);
      await client.query("UPDATE nodaltra_b2b_orders SET status='accepted',seller_note='Accepted' WHERE order_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'");
      await client.query('SAVEPOINT seller_cannot_edit_buyer_note');
      await assert.rejects(
        () => client.query("UPDATE nodaltra_b2b_orders SET buyer_note='Tampered' WHERE order_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'"),
        error => error.code === '42501'
      );
      await client.query('ROLLBACK TO SAVEPOINT seller_cannot_edit_buyer_note');
      await client.query("SELECT set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true),set_config('app.user_id',$1,true)",[userA]);
      await client.query("UPDATE nodaltra_b2b_orders SET status='cancelled',buyer_note='Cancelled by buyer' WHERE order_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'");
      await client.query('SAVEPOINT buyer_cannot_edit_seller_note');
      await assert.rejects(
        () => client.query("UPDATE nodaltra_b2b_orders SET seller_note='Tampered' WHERE order_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'"),
        error => error.code === '42501'
      );
      await client.query('ROLLBACK TO SAVEPOINT buyer_cannot_edit_seller_note');

      await client.query("SELECT set_config('app.tenant_id','tenant-c',true),set_config('app.location_id','location-c',true),set_config('app.user_id',$1,true)",[userA]);
      const unrelatedSuppliers = await client.query("SELECT supplier_id FROM nodaltra_supplier_accounts");
      const unrelatedOrders = await client.query("SELECT order_id FROM nodaltra_b2b_orders");
      const unrelatedLines = await client.query("SELECT line_id FROM nodaltra_b2b_order_lines");
      const unrelatedPublicListings = await client.query("SELECT listing_id FROM nodaltra_b2b_listings WHERE published=true");
      assert.equal(unrelatedSuppliers.rowCount,0,'unrelated tenant cannot read private supplier data');
      assert.equal(unrelatedOrders.rowCount,0,'unrelated tenant cannot read B2B transaction envelopes');
      assert.equal(unrelatedLines.rowCount,0,'unrelated tenant cannot read B2B line snapshots');
      assert.equal(unrelatedPublicListings.rowCount,1,'unrelated tenant can browse only intentionally published listing data');
      await client.query("SELECT set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true),set_config('app.user_id',$1,true)",[userA]);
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

    // Cross-tenant B2B orders reserve a real production lot atomically.
    const sellerUnit='10000000-0000-4000-8000-000000000001';
    const lotId='20000000-0000-4000-8000-000000000001';
    const listingId='30000000-0000-4000-8000-000000000001';
    const offerId='40000000-0000-4000-8000-000000000001';
    const demandId='50000000-0000-4000-8000-000000000001';
    const matchId='60000000-0000-4000-8000-000000000001';
    await admin.query(
      "UPDATE nodaltra_business_model_profiles SET industry_code='crop_producer',profile_json=$1::jsonb,updated_by=$2,updated_at=now() WHERE tenant_id='tenant-a'",
      [JSON.stringify({schemaVersion:1,industryCode:'crop_producer',organizationStructure:'single_location',enabledModules:['identity_access','agro_production','agro_marketplace','agro_traceability','b2b_network'],settings:{currencyCode:'MXN',timeZone:'America/Mexico_City',channels:['wholesale'],inventoryMode:'none'}}),userA]
    );
    await admin.query(
      "INSERT INTO nodaltra_agro_production_units(tenant_id,location_id,production_unit_id,code,name,unit_type,state_code,state_name,municipality_code,municipality_name,created_by) VALUES ('tenant-b','location-b',$1,'FARM-01','Rancho B','farm','MX-QRO','Querétaro','22-014','Querétaro',$2)",
      [sellerUnit,userB]
    );
    await admin.query(
      "INSERT INTO nodaltra_agro_lots(tenant_id,location_id,production_lot_id,production_unit_id,lot_code,product_category,product_code,product_name,quantity_produced,quantity_available,quantity_unit,currency,state_code,municipality_code,municipality_name,created_by) VALUES ('tenant-b','location-b',$1,$2,'TOM-LOT-01','crop','tomato','Tomate',100,100,'kg','MXN','MX-QRO','22-014','Querétaro',$3)",
      [lotId,sellerUnit,userB]
    );
    await admin.query(
      "INSERT INTO nodaltra_b2b_listings(tenant_id,location_id,listing_id,title,description,category,unit,price_minor,currency,minimum_quantity,available_quantity,region,status,published,created_by) VALUES ('tenant-b','location-b',$1,'Tomate','Tomate de lote trazable','crop','kg',2000,'MXN',10,100,'Querétaro','active',true,$2)",
      [listingId,userB]
    );
    await admin.query(
      "INSERT INTO nodaltra_agro_supply_offers(seller_tenant_id,seller_location_id,supply_offer_id,production_lot_id,listing_id,product_category,product_code,product_name,quantity_offered,quantity_available,minimum_quantity,quantity_unit,price_minor,currency,state_code,municipality_code,municipality_name,quality_status,status) VALUES ('tenant-b','location-b',$1,$2,$3,'crop','tomato','Tomate',100,100,10,'kg',2000,'MXN','MX-QRO','22-014','Querétaro','verified','published')",
      [offerId,lotId,listingId]
    );
    await admin.query(
      "INSERT INTO nodaltra_agro_demand_requests(buyer_tenant_id,buyer_location_id,demand_id,product_category,product_code,product_name,quantity_requested,quantity_unit,target_price_minor,currency,destination_state_code,destination_municipality_code,destination_municipality_name,visibility,created_by) VALUES ('tenant-a','location-a',$1,'crop','tomato','Tomate',50,'kg',2500,'MXN','MX-QRO','22-014','Querétaro','private',$2)",
      [demandId,userA]
    );
    await admin.query(
      "INSERT INTO nodaltra_agro_matches(buyer_tenant_id,buyer_location_id,match_id,demand_id,seller_tenant_id,seller_location_id,supply_offer_id,match_score,score_breakdown,status) VALUES ('tenant-a','location-a',$1,$2,'tenant-b','location-b',$3,100,'{\"product\":40,\"region\":25,\"price\":15,\"quantity\":10,\"delivery\":10}'::jsonb,'suggested')",
      [matchId,demandId,offerId]
    );
    const insertB2bOrder = async (orderId,key,quantity) => {
      const client=await app.connect();
      try {
        await client.query('BEGIN');
        await client.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[userA]);
        await client.query(
          "INSERT INTO nodaltra_b2b_orders(buyer_tenant_id,buyer_location_id,seller_tenant_id,seller_location_id,order_id,listing_id,status,item_snapshot,quantity,unit_price_minor,total_minor,currency,idempotency_key,created_by) VALUES ('tenant-a','location-a','tenant-b','location-b',$1,$2,'submitted','{\"title\":\"Tomate\",\"unit\":\"kg\"}'::jsonb,$3,2000,$4,'MXN',$5,$6)",
          [orderId,listingId,quantity,Math.round(Number(quantity)*2000),key,userA]
        );
        await client.query('COMMIT');
      } catch(error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
    };
    await insertB2bOrder('70000000-0000-4000-8000-000000000001','agro-order-001',10);
    const reservationClient = await app.connect();
    let reservationId;
    try {
      await reservationClient.query('BEGIN');
      await reservationClient.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[userA]);
      const reserved = await reservationClient.query(
        "SELECT public.nodaltra_agro_reserve_order('tenant-a','location-a',$1,$2,10,$3,$4) AS reservation_id",
        ['70000000-0000-4000-8000-000000000001',listingId,demandId,matchId]
      );
      reservationId=reserved.rows[0].reservation_id;
      await reservationClient.query('COMMIT');
    } catch(error) { await reservationClient.query('ROLLBACK'); throw error; }
    finally { reservationClient.release(); }
    let reservedState = await admin.query(
      "SELECT l.quantity_available::text AS lot_available,l.quantity_reserved::text AS lot_reserved,o.quantity_available::text AS offer_available,b.available_quantity::text AS listing_available,d.quantity_committed::text AS demand_committed,m.status AS match_status,r.status AS reservation_status FROM nodaltra_agro_lots l JOIN nodaltra_agro_supply_offers o ON o.supply_offer_id=$1 JOIN nodaltra_b2b_listings b ON b.listing_id=$2 JOIN nodaltra_agro_demand_requests d ON d.demand_id=$3 JOIN nodaltra_agro_matches m ON m.match_id=$4 JOIN nodaltra_agro_order_reservations r ON r.reservation_id=$5 WHERE l.production_lot_id=$6",
      [offerId,listingId,demandId,matchId,reservationId,lotId]
    );
    assert.deepEqual(reservedState.rows[0],{lot_available:'90.000000',lot_reserved:'10.000000',offer_available:'90.000000',listing_available:'90.000000',demand_committed:'10.000000',match_status:'ordered',reservation_status:'reserved'});
    const cancelOrderClient = await app.connect();
    try {
      await cancelOrderClient.query('BEGIN');
      await cancelOrderClient.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[userA]);
      await cancelOrderClient.query("UPDATE nodaltra_b2b_orders SET status='cancelled' WHERE buyer_tenant_id='tenant-a' AND buyer_location_id='location-a' AND order_id='70000000-0000-4000-8000-000000000001'");
      await cancelOrderClient.query('COMMIT');
    } catch(error) { await cancelOrderClient.query('ROLLBACK'); throw error; }
    finally { cancelOrderClient.release(); }
    const releaseClient=await app.connect();
    try{
      await releaseClient.query('BEGIN');
      await releaseClient.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[userA]);
      const released=await releaseClient.query("SELECT public.nodaltra_agro_apply_order_transition('tenant-a','location-a',$1) AS result",['70000000-0000-4000-8000-000000000001']);
      assert.equal(released.rows[0].result,'released');
      await releaseClient.query('COMMIT');
    }catch(error){await releaseClient.query('ROLLBACK');throw error;}
    finally{releaseClient.release();}
    const afterRelease=await admin.query(
      "SELECT l.quantity_available::text AS lot_available,l.quantity_reserved::text AS lot_reserved,o.quantity_available::text AS offer_available,b.available_quantity::text AS listing_available,d.quantity_committed::text AS demand_committed,m.status AS match_status,r.status AS reservation_status FROM nodaltra_agro_lots l JOIN nodaltra_agro_supply_offers o ON o.supply_offer_id=$1 JOIN nodaltra_b2b_listings b ON b.listing_id=$2 JOIN nodaltra_agro_demand_requests d ON d.demand_id=$3 JOIN nodaltra_agro_matches m ON m.match_id=$4 JOIN nodaltra_agro_order_reservations r ON r.reservation_id=$5 WHERE l.production_lot_id=$6",
      [offerId,listingId,demandId,matchId,reservationId,lotId]
    );
    assert.deepEqual(afterRelease.rows[0],{lot_available:'100.000000',lot_reserved:'0.000000',offer_available:'100.000000',listing_available:'100.000000',demand_committed:'0.000000',match_status:'suggested',reservation_status:'released'});
    await insertB2bOrder('70000000-0000-4000-8000-000000000002','agro-order-002',10);
    const secondReservation=await app.connect();
    let reservationTwo;
    try{
      await secondReservation.query('BEGIN');
      await secondReservation.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[userA]);
      reservationTwo=(await secondReservation.query("SELECT public.nodaltra_agro_reserve_order('tenant-a','location-a',$1,$2,10,$3,$4) AS reservation_id",['70000000-0000-4000-8000-000000000002',listingId,demandId,matchId])).rows[0].reservation_id;
      await secondReservation.query('COMMIT');
    }catch(error){await secondReservation.query('ROLLBACK');throw error;}
    finally{secondReservation.release();}
    const sellerAcceptClient = await app.connect();
    try {
      await sellerAcceptClient.query('BEGIN');
      await sellerAcceptClient.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-b',true),set_config('app.location_id','location-b',true)",[userB]);
      const accepted=await sellerAcceptClient.query(
        "UPDATE nodaltra_b2b_orders SET status='accepted',decided_by=$1,decided_at=now() WHERE buyer_tenant_id='tenant-a' AND buyer_location_id='location-a' AND order_id='70000000-0000-4000-8000-000000000002' RETURNING status,seller_tenant_id,seller_location_id",
        [userB]
      );
      assert.equal(accepted.rowCount,1,'Seller tenant/location must be allowed to accept its bilateral order.');
      assert.equal(accepted.rows[0].status,'accepted');
      const reservationState=await sellerAcceptClient.query(
        "SELECT r.status AS reservation_status,o.status AS order_status FROM nodaltra_agro_order_reservations r JOIN nodaltra_b2b_orders o ON o.buyer_tenant_id=r.buyer_tenant_id AND o.buyer_location_id=r.buyer_location_id AND o.order_id=r.order_id WHERE r.buyer_tenant_id='tenant-a' AND r.buyer_location_id='location-a' AND r.order_id='70000000-0000-4000-8000-000000000002' AND r.reservation_id=$1",
        [reservationTwo]
      );
      assert.deepEqual(reservationState.rows,[{reservation_status:'reserved',order_status:'accepted'}]);
      await sellerAcceptClient.query('COMMIT');
    } catch(error) { await sellerAcceptClient.query('ROLLBACK'); throw error; }
    finally { sellerAcceptClient.release(); }

    const shipmentId='80000000-0000-4000-8000-000000000001';
    const shipmentClient=await app.connect();
    try {
      await shipmentClient.query('BEGIN');
      await shipmentClient.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-b',true),set_config('app.location_id','location-b',true)",[userB]);
      await shipmentClient.query(
        "INSERT INTO nodaltra_shipments(tenant_id,location_id,shipment_id,source_type,source_id,direction,status,tracking_number,recipient_name,address_snapshot,idempotency_key,created_by) VALUES('tenant-b','location-b',$1,'b2b_order','70000000-0000-4000-8000-000000000002','outbound','ready','NOD-TRACK-002','Buyer A','{\"address\":\"Destino comprador\",\"city\":\"Queretaro\"}'::jsonb,'shipment-agro-0002',$2)",
        [shipmentId,userB]
      );
      const reservationBeforeFulfillment=await shipmentClient.query(
        "SELECT r.status AS reservation_status,o.status AS order_status,r.seller_tenant_id,r.seller_location_id,r.production_lot_id::text AS production_lot_id,r.quantity::text AS reserved_quantity,l.product_name,l.lot_code,l.quantity_unit FROM nodaltra_agro_order_reservations r JOIN nodaltra_b2b_orders o ON o.buyer_tenant_id=r.buyer_tenant_id AND o.buyer_location_id=r.buyer_location_id AND o.order_id=r.order_id JOIN nodaltra_agro_lots l ON l.tenant_id=r.seller_tenant_id AND l.location_id=r.seller_location_id AND l.production_lot_id=r.production_lot_id WHERE r.buyer_tenant_id='tenant-a' AND r.buyer_location_id='location-a' AND r.order_id='70000000-0000-4000-8000-000000000002' AND r.reservation_id=$1",
        [reservationTwo]
      );
      const reservationSnapshot=reservationBeforeFulfillment.rows[0];
      assert.equal(reservationSnapshot?.reservation_status,'reserved');
      assert.equal(reservationSnapshot?.order_status,'accepted');
      assert.equal(reservationSnapshot?.seller_tenant_id,'tenant-b');
      assert.equal(reservationSnapshot?.seller_location_id,'location-b');
      assert.equal(Number(reservationSnapshot?.reserved_quantity),10);
      assert.ok(reservationSnapshot?.production_lot_id,'The reservation must identify its canonical production lot.');
      await shipmentClient.query(
        "INSERT INTO nodaltra_agro_fulfillments(seller_tenant_id,seller_location_id,fulfillment_id,buyer_tenant_id,buyer_location_id,order_id,reservation_id,production_lot_id,shipment_id,product_name,lot_code,quantity,quantity_unit,tracking_number,idempotency_key,created_by) VALUES('tenant-b','location-b',$1,'tenant-a','location-a','70000000-0000-4000-8000-000000000002',$2,$3,$4,$5,$6,10,$7,'NOD-TRACK-002','fulfillment-agro-0002',$8)",
        ['90000000-0000-4000-8000-000000000001',reservationTwo,reservationSnapshot.production_lot_id,shipmentId,reservationSnapshot.product_name,reservationSnapshot.lot_code,reservationSnapshot.quantity_unit,userB]
      );
      await shipmentClient.query('COMMIT');
    } catch(error) { await shipmentClient.query('ROLLBACK'); throw error; }
    finally { shipmentClient.release(); }

    const buyerFulfillmentClient=await app.connect();
    try {
      await buyerFulfillmentClient.query('BEGIN');
      await buyerFulfillmentClient.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[userA]);
      const visible=await buyerFulfillmentClient.query("SELECT status,tracking_number FROM nodaltra_agro_fulfillments WHERE order_id='70000000-0000-4000-8000-000000000002'");
      assert.deepEqual(visible.rows,[{status:'ready',tracking_number:'NOD-TRACK-002'}]);
      const forbidden=await buyerFulfillmentClient.query("UPDATE nodaltra_agro_fulfillments SET status='delivered' WHERE order_id='70000000-0000-4000-8000-000000000002' RETURNING fulfillment_id");
      assert.equal(forbidden.rowCount,0,'buyer may read fulfillment but only seller logistics may advance shipment status');
      await buyerFulfillmentClient.query('COMMIT');
    } catch(error) { await buyerFulfillmentClient.query('ROLLBACK'); throw error; }
    finally { buyerFulfillmentClient.release(); }

    const sellerProgressClient = await app.connect();
    try {
      await sellerProgressClient.query('BEGIN');
      await sellerProgressClient.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-b',true),set_config('app.location_id','location-b',true)",[userB]);
      for (const status of ['processing','ready','dispatched','delivered']) {
        await sellerProgressClient.query(
          "UPDATE nodaltra_b2b_orders SET status=$1 WHERE buyer_tenant_id='tenant-a' AND buyer_location_id='location-a' AND order_id='70000000-0000-4000-8000-000000000002'",
          [status]
        );
      }
      for (const status of ['dispatched','in_transit','delivered']) {
        await sellerProgressClient.query(
          "UPDATE nodaltra_shipments SET status=$1,updated_at=now() WHERE tenant_id='tenant-b' AND location_id='location-b' AND shipment_id=$2",
          [status,shipmentId]
        );
      }
      await sellerProgressClient.query('COMMIT');
    } catch(error) { await sellerProgressClient.query('ROLLBACK'); throw error; }
    finally { sellerProgressClient.release(); }

    const completeOrderClient = await app.connect();
    try {
      await completeOrderClient.query('BEGIN');
      await completeOrderClient.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[userA]);
      await completeOrderClient.query("UPDATE nodaltra_b2b_orders SET status='completed' WHERE buyer_tenant_id='tenant-a' AND buyer_location_id='location-a' AND order_id='70000000-0000-4000-8000-000000000002'");
      await completeOrderClient.query('COMMIT');
    } catch(error) { await completeOrderClient.query('ROLLBACK'); throw error; }
    finally { completeOrderClient.release(); }
    const completeClient=await app.connect();
    try{
      await completeClient.query('BEGIN');
      await completeClient.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[userA]);
      const completed=await completeClient.query("SELECT public.nodaltra_agro_apply_order_transition('tenant-a','location-a',$1) AS result",['70000000-0000-4000-8000-000000000002']);
      assert.equal(completed.rows[0].result,'fulfilled');
      await completeClient.query('COMMIT');
    }catch(error){await completeClient.query('ROLLBACK');throw error;}
    finally{completeClient.release();}
    const settled=await admin.query("SELECT quantity_available::text AS available,quantity_reserved::text AS reserved,quantity_sold::text AS sold FROM nodaltra_agro_lots WHERE production_lot_id=$1",[lotId]);
    assert.deepEqual(settled.rows[0],{available:'90.000000',reserved:'0.000000',sold:'10.000000'});
    const fulfilled=await admin.query("SELECT status,tracking_number FROM nodaltra_agro_fulfillments WHERE order_id='70000000-0000-4000-8000-000000000002'");
    assert.deepEqual(fulfilled.rows,[{status:'delivered',tracking_number:'NOD-TRACK-002'}]);
    await insertB2bOrder('70000000-0000-4000-8000-000000000003','agro-order-003',100);
    const overflow=await app.connect();
    try{
      await overflow.query('BEGIN');
      await overflow.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[userA]);
      await assert.rejects(
        () => overflow.query("SELECT public.nodaltra_agro_reserve_order('tenant-a','location-a',$1,$2,100,$3,NULL)",['70000000-0000-4000-8000-000000000003',listingId,demandId]),
        error=>error.code==='23514'
      );
      await overflow.query('ROLLBACK');
    }catch(error){try{await overflow.query('ROLLBACK');}catch{} throw error;}
    finally{overflow.release();}
    const noOversell=await admin.query("SELECT quantity_available::text AS available,quantity_reserved::text AS reserved,quantity_sold::text AS sold FROM nodaltra_agro_lots WHERE production_lot_id=$1",[lotId]);
    assert.deepEqual(noOversell.rows[0],{available:'90.000000',reserved:'0.000000',sold:'10.000000'});

    // Operational livestock proof: tenant/location scope, append-only event records
    // and transactional headcount changes after mortality, birth and transfer.
    const herdUnitA='11000000-0000-4000-8000-000000000001';
    const herdUnitB='11000000-0000-4000-8000-000000000002';
    const herdA='12000000-0000-4000-8000-000000000001';
    const herdB='12000000-0000-4000-8000-000000000002';
    await admin.query(
      "INSERT INTO nodaltra_agro_production_units(tenant_id,location_id,production_unit_id,code,name,unit_type,state_code,state_name,municipality_code,municipality_name,created_by) VALUES('tenant-a','location-a',$1,'RANCH-A','Hato A','ranch','MX-QRO','Querétaro','22-014','Querétaro',$3),('tenant-a','location-a',$2,'RANCH-B','Hato B','ranch','MX-QRO','Querétaro','22-014','Querétaro',$3)",
      [herdUnitA,herdUnitB,userA]
    );
    const livestockClient=await app.connect();
    try{
      await livestockClient.query('BEGIN');
      await livestockClient.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-a',true),set_config('app.location_id','location-a',true)",[userA]);
      await livestockClient.query(
        "INSERT INTO nodaltra_agro_herd_batches(tenant_id,location_id,herd_batch_id,production_unit_id,batch_code,species_code,species_name,breed_or_line,production_purpose,animal_count,opening_animal_count,average_live_weight_kg,started_on,created_by) VALUES('tenant-a','location-a',$1,$2,'HERD-A','BOVINE','Bovino','Angus','meat',12,12,270,'2026-12-01',$3),('tenant-a','location-a',$4,$5,'HERD-B','BOVINE','Bovino','Angus','meat',0,0,NULL,'2026-12-01',$3)",
        [herdA,herdUnitA,userA,herdB,herdUnitB]
      );
      await livestockClient.query(
        "INSERT INTO nodaltra_agro_livestock_health_events(tenant_id,location_id,health_event_id,herd_batch_id,event_type,animals_affected,severity,occurred_at,idempotency_key,actor_id) VALUES('tenant-a','location-a','14000000-0000-4000-8000-000000000001',$1,'mortality',2,'high','2026-12-20T09:00:00Z','livestock-mortality-a1',$2)",
        [herdA,userA]
      );
      await livestockClient.query("UPDATE nodaltra_agro_herd_batches SET animal_count=animal_count-2 WHERE tenant_id='tenant-a' AND location_id='location-a' AND herd_batch_id=$1",[herdA]);
      await livestockClient.query(
        "INSERT INTO nodaltra_agro_livestock_feed_records(tenant_id,location_id,feed_record_id,herd_batch_id,feed_type,quantity,quantity_unit,cost_minor,currency,fed_at,idempotency_key,actor_id) VALUES('tenant-a','location-a','15000000-0000-4000-8000-000000000001',$1,'Forraje',40,'kg',120000,'MXN','2026-12-21T12:00:00Z','livestock-feed-a1',$2)",
        [herdA,userA]
      );
      await livestockClient.query(
        "INSERT INTO nodaltra_agro_livestock_weight_records(tenant_id,location_id,weight_record_id,herd_batch_id,animals_sampled,average_weight_kg,method,measured_at,idempotency_key,actor_id) VALUES('tenant-a','location-a','16000000-0000-4000-8000-000000000001',$1,10,282,'Báscula calibrada','2026-12-22T08:00:00Z','livestock-weight-a1',$2)",
        [herdA,userA]
      );
      await livestockClient.query("UPDATE nodaltra_agro_herd_batches SET average_live_weight_kg=282 WHERE tenant_id='tenant-a' AND location_id='location-a' AND herd_batch_id=$1",[herdA]);
      await livestockClient.query(
        "INSERT INTO nodaltra_agro_livestock_reproduction_events(tenant_id,location_id,reproduction_event_id,herd_batch_id,event_type,animals_involved,offspring_count,occurred_at,idempotency_key,actor_id) VALUES('tenant-a','location-a','17000000-0000-4000-8000-000000000001',$1,'birth',1,2,'2026-12-22T11:00:00Z','livestock-birth-a1',$2)",
        [herdA,userA]
      );
      await livestockClient.query("UPDATE nodaltra_agro_herd_batches SET animal_count=animal_count+2 WHERE tenant_id='tenant-a' AND location_id='location-a' AND herd_batch_id=$1",[herdA]);
      await livestockClient.query(
        "INSERT INTO nodaltra_agro_livestock_movements(tenant_id,location_id,movement_id,source_herd_batch_id,destination_herd_batch_id,movement_type,animals_moved,destination_snapshot,external_document_status,moved_at,idempotency_key,actor_id) VALUES('tenant-a','location-a','18000000-0000-4000-8000-000000000001',$1,$2,'transfer',3,'{}'::jsonb,'evidence_recorded','2026-12-22T15:00:00Z','livestock-transfer-a1',$3)",
        [herdA,herdB,userA]
      );
      await livestockClient.query("UPDATE nodaltra_agro_herd_batches SET animal_count=animal_count-3 WHERE tenant_id='tenant-a' AND location_id='location-a' AND herd_batch_id=$1",[herdA]);
      await livestockClient.query("UPDATE nodaltra_agro_herd_batches SET animal_count=animal_count+3 WHERE tenant_id='tenant-a' AND location_id='location-a' AND herd_batch_id=$1",[herdB]);
      const herdCounts=await livestockClient.query("SELECT batch_code,animal_count,average_live_weight_kg::text AS average_weight FROM nodaltra_agro_herd_batches WHERE tenant_id='tenant-a' AND location_id='location-a' AND herd_batch_id=ANY($1::uuid[]) ORDER BY batch_code",[[herdA,herdB]]);
      assert.deepEqual(herdCounts.rows,[
        {batch_code:'HERD-A',animal_count:9,average_weight:'282.000000'},
        {batch_code:'HERD-B',animal_count:3,average_weight:null}
      ]);
      await livestockClient.query('COMMIT');
    }catch(error){await livestockClient.query('ROLLBACK');throw error;}
    finally{livestockClient.release();}

    const otherTenantLivestock=await app.connect();
    try{
      await otherTenantLivestock.query('BEGIN');
      await otherTenantLivestock.query("SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id','tenant-b',true),set_config('app.location_id','location-b',true)",[userB]);
      const invisible=await otherTenantLivestock.query("SELECT herd_batch_id FROM nodaltra_agro_herd_batches WHERE tenant_id='tenant-a' AND location_id='location-a'");
      assert.equal(invisible.rowCount,0,'Another tenant cannot read this herd.');
      await otherTenantLivestock.query('COMMIT');
    }catch(error){await otherTenantLivestock.query('ROLLBACK');throw error;}
    finally{otherTenantLivestock.release();}

    await assert.rejects(() => admin.query("UPDATE nodaltra_agro_livestock_health_events SET notes='tampered' WHERE health_event_id='14000000-0000-4000-8000-000000000001'"),error=>error.code==='55000');
    await assert.rejects(() => admin.query("DELETE FROM nodaltra_agro_livestock_feed_records WHERE feed_record_id='15000000-0000-4000-8000-000000000001'"),error=>error.code==='55000');
    const livestockPrivileges=await admin.query("SELECT has_table_privilege('nodaltra_app','public.nodaltra_agro_herd_batches','INSERT') AS herd_insert,has_table_privilege('nodaltra_app','public.nodaltra_agro_livestock_health_events','INSERT') AS health_insert,has_table_privilege('nodaltra_app','public.nodaltra_agro_livestock_health_events','UPDATE') AS health_update,has_table_privilege('nodaltra_app','public.nodaltra_agro_livestock_health_events','DELETE') AS health_delete,has_table_privilege('nodaltra_app','public.nodaltra_agro_livestock_health_events','TRUNCATE') AS health_truncate");
    const fulfillmentGuard=await admin.query("SELECT prosecdef,proconfig FROM pg_proc WHERE oid='public.nodaltra_agro_guard_fulfillment()'::regprocedure");
    assert.equal(fulfillmentGuard.rows[0]?.prosecdef,true,"Fulfillment trigger must lock bilateral reservations under its bounded definer privileges.");
    assert.ok(fulfillmentGuard.rows[0]?.proconfig?.some(value=>value.includes("search_path=pg_catalog, public")),"Fulfillment trigger must pin a trusted search_path.");
    const reservationWrite=await admin.query("SELECT has_table_privilege('nodaltra_app','public.nodaltra_agro_order_reservations','INSERT') AS app_can_insert_reservation,has_table_privilege('nodaltra_app','public.nodaltra_agro_order_reservations','UPDATE') AS app_can_update_reservation,has_table_privilege('nodaltra_app','public.nodaltra_agro_order_reservations','DELETE') AS app_can_delete_reservation");
    assert.deepEqual(reservationWrite.rows[0],{
      app_can_insert_reservation:false,
      app_can_update_reservation:false,
      app_can_delete_reservation:false
    },"Reservations must be created and transitioned only through guarded security-definer domain functions.");

    assert.deepEqual(livestockPrivileges.rows[0],{herd_insert:true,health_insert:true,health_update:false,health_delete:false,health_truncate:false});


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
