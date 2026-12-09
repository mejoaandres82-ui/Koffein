import { validateBackupPayload } from '../backup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFile(path.join(root, file), 'utf8');

test('app shell exposes all nine operational workspaces', async () => {
  const html = await read('index.html');
  for (const view of ['resumen','servicio','cocina','inventario','compras','recetas','caja','auditoria','manual']) {
    assert.match(html, new RegExp(`data-view="${view}"`), `missing ${view} workspace`);
  }
  assert.match(html, /MODO DEMO/);
  assert.match(html, /No registra cobros reales/);
});

test('PWA manifest and offline cache assets exist', async () => {
  const manifest = JSON.parse(await read('manifest.webmanifest'));
  assert.equal(manifest.name, 'Koffein Control');
  assert.ok(manifest.icons.some(icon => icon.src === 'icon.svg' && icon.sizes === 'any'));
  const worker = await read('sw.js');
  for (const asset of ['./index.html','./styles.css','./app.js','./manifest.webmanifest','./icon.svg']) {
    assert.ok(worker.includes(asset), `offline cache missing ${asset}`);
    await access(path.join(root, asset.slice(2)));
  }
});

test('operational rules are explicit in the local runtime', async () => {
  const app = await read('app.js');
  assert.match(app, /Stock insuficiente/);
  assert.match(app, /accepted\+rejected>outstanding/);
  assert.match(app, /if\(accepted>0\) stockMove/);
  assert.match(app, /paymentState='captured'/);
  assert.match(app, /No envía tickets a impresoras/);
  assert.match(app, /no se movió dinero real/);
  assert.match(app, /cashShifts\.unshift/);
  assert.match(app, /button\('Exportar respaldo','export-backup'/);
});

test('local app has no external payment, cloud database, or analytics client', async () => {
  const app = await read('app.js');
  assert.doesNotMatch(app, /stripe|paypal|firebase|supabase|segment\.com/i);
  assert.match(app, /indexedDB\.open/);
  assert.match(app, /localStorage/);
});

test('backup parser accepts a complete Koffein state and returns an isolated copy', () => {
  const fields = ['ingredients','suppliers','recipes','products','orders','purchaseOrders','stockMovements','cashMovements','cashShifts','wasteRecords','audit'];
  const state = { schemaVersion:1, branchId:'branch-test', branchName:'Test' };
  for (const field of fields) state[field] = [];
  state.ingredients.push({id:'ing-1',stock:4});
  const restored = validateBackupPayload({format:'koffein-control-local-backup',version:1,state});
  assert.deepEqual(restored,state);
  assert.notEqual(restored,state);
});

test('backup parser rejects incompatible, incomplete and unsafe inventory states', () => {
  assert.throws(() => validateBackupPayload({format:'other',version:1,state:{}}), /Formato/);
  assert.throws(() => validateBackupPayload({format:'koffein-control-local-backup',version:1,state:{schemaVersion:1}}), /sucursal/);
  const state = {schemaVersion:1,branchId:'b',branchName:'Test'};
  for (const field of ['ingredients','suppliers','recipes','products','orders','purchaseOrders','stockMovements','cashMovements','cashShifts','wasteRecords','audit']) state[field] = [];
  state.ingredients.push({id:'bad-stock',stock:-2});
  assert.throws(() => validateBackupPayload({format:'koffein-control-local-backup',version:1,state}), /existencias inválidas/);
});

test('operational mutations use a draft before publishing state', async () => {
  const app = await read('app.js');
  assert.match(app, /const draft = clone\(state\);/);
  assert.match(app, /mutate\(draft\);/);
  assert.match(app, /state = draft;/);
  assert.match(app, /readBackupFile/);
});


test('browser workspace persists through SQLite API and rejects writes when disconnected', async () => {
  const app = await read('app.js');
  assert.match(app, /fetch\('\/api\/workspace'/);
  assert.match(app, /fetch\(`\/api\/workspace\?/);
  assert.match(app, /expectedVersion:workspaceVersion/);
  assert.match(app, /SQLite local está desconectado/);
  assert.match(app, /state = previous; throw error;/);
});


test('service worker never caches live API responses and rotates its asset cache', async () => {
  const worker = await read('sw.js');
  assert.match(worker, /koffein-control-mvp-v3/);
  assert.match(worker, /requestUrl\.pathname\.startsWith\('\/api\/'\)/);
});
