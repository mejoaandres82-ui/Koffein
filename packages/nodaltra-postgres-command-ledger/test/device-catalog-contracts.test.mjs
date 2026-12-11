import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { validateCatalogPayload, verifyCatalogSignature, CatalogSyncError } from '../src/catalog-sync.mjs';
import { DeviceRegistryError } from '../src/device-registry.mjs';

test('catalog rejects client-supplied invalid prices, currency, status and duplicate IDs', () => {
  assert.throws(() => validateCatalogPayload({ catalogVersion:'v1', items:[{itemId:'a',name:'A',priceMinor:1.5,currency:'MXN',status:'active'}] }), CatalogSyncError);
  assert.throws(() => validateCatalogPayload({ catalogVersion:'v1', items:[{itemId:'a',name:'A',priceMinor:100,currency:'EUR',status:'active'}] }), CatalogSyncError);
  const item={itemId:'a',name:'A',priceMinor:100,currency:'MXN',status:'active'};
  assert.throws(() => validateCatalogPayload({catalogVersion:'v1',items:[item,item]}), /duplicados/);
});
test('catalog accepts bounded integer minor-unit price and trims names', () => {
  assert.deepEqual(validateCatalogPayload({catalogVersion:'v2',items:[{itemId:'sku-1',name:' Café ',priceMinor:1250,currency:'MXN',status:'active'}]}).items[0],
    {itemId:'sku-1',name:'Café',priceMinor:1250,currency:'MXN',status:'active'});
});
test('catalog HMAC binds timestamp and raw body and rejects stale or tampered requests', () => {
  const rawBody='{"catalogVersion":"v1","items":[]}';
  const timestamp=Date.now(), secret='s'.repeat(48);
  const signature=createHmac('sha256',secret).update(String(timestamp)).update('.').update(rawBody).digest('hex');
  assert.equal(verifyCatalogSignature({rawBody,timestamp,signature,secret}),true);
  assert.throws(() => verifyCatalogSignature({rawBody:rawBody+' ',timestamp,signature,secret}), {code:'INVALID_SYNC_SIGNATURE'});
  assert.throws(() => verifyCatalogSignature({rawBody,timestamp:timestamp-600000,signature,secret}), {code:'STALE_SYNC_SIGNATURE'});
});
test('device errors expose stable API-safe codes', () => {
  const error=new DeviceRegistryError('DEVICE_REVOKED','revoked',409);
  assert.equal(error.code,'DEVICE_REVOKED');
  assert.equal(error.status,409);
});

test('catalog snapshot deactivates omitted SKUs before upserting and commits atomically', async () => {
  const { applyCatalogSnapshot } = await import('../src/catalog-sync.mjs');
  const calls=[];
  const client={query:async (sql,args)=>{calls.push({sql:String(sql).trim(),args});if(String(sql).startsWith('SELECT catalog_version')||String(sql).includes('SELECT source_mode'))return {rowCount:0,rows:[]};return {rowCount:1,rows:[]};},release(){}};
  const pool={connect:async()=>client};
  const rawBody=JSON.stringify({catalogVersion:'0002',tenantId:'attacker-tenant',locationId:'attacker-location',items:[{itemId:'sku-1',name:'Latte',priceMinor:650,currency:'MXN',status:'active'}]});
  const timestamp=Date.now(),secret='z'.repeat(40);
  const signature=createHmac('sha256',secret).update(String(timestamp)).update('.').update(rawBody).digest('hex');
  const result=await applyCatalogSnapshot(pool,{tenantId:'trusted-tenant',locationId:'trusted-location',rawBody,timestamp,signature,secret});
  assert.deepEqual(result,{catalogVersion:'0002',itemCount:1});
  const deactivate=calls.findIndex(c=>c.sql.startsWith('UPDATE nodaltra_catalog_items'));
  const upsert=calls.findIndex(c=>c.sql.startsWith('INSERT INTO nodaltra_catalog_items'));
  assert.ok(deactivate>0 && upsert>deactivate);
  assert.deepEqual(calls[1].args,['trusted-tenant','trusted-location']);
  assert.deepEqual(calls[deactivate].args,['trusted-tenant','trusted-location','0002']);
  assert.equal(calls.at(-1).sql,'COMMIT');
});

test('manual catalog ownership rejects external snapshots before any catalog mutation', async () => {
  const { applyCatalogSnapshot } = await import('../src/catalog-sync.mjs');
  const calls=[];
  const client={query:async(sql,args)=>{calls.push(String(sql).trim());if(String(sql).includes('SELECT source_mode'))return {rowCount:1,rows:[{source_mode:'manual'}]};return {rowCount:1,rows:[]};},release(){}};
  const pool={connect:async()=>client};
  const rawBody=JSON.stringify({catalogVersion:'0002',items:[]});
  const timestamp=Date.now(),secret='m'.repeat(40);
  const signature=createHmac('sha256',secret).update(String(timestamp)).update('.').update(rawBody).digest('hex');
  await assert.rejects(()=>applyCatalogSnapshot(pool,{tenantId:'tenant-a',locationId:'location-a',rawBody,timestamp,signature,secret}),{code:'CATALOG_SOURCE_MANUAL',status:409});
  assert.equal(calls.some(sql=>sql.startsWith('UPDATE nodaltra_catalog_items')),false);
  assert.equal(calls.some(sql=>sql==='COMMIT'),false);
  assert.equal(calls.at(-1),'ROLLBACK');
});
