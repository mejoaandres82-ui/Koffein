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