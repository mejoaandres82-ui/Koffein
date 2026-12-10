import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFile(path.join(root, file), 'utf8');

test('KDS is a separate authenticated screen, not the local demo board', async () => {
  const html = await read('kds.html');
  const index = await read('index.html');
  const js = await read('kds.js');
  assert.match(html, /data-control-branch-id="\*"/);
  assert.match(html, /kds\.js/);
  assert.match(index, /href="kds\.html"/);
  assert.match(js, /initializeAuth/);
  assert.match(js, /\/api\/kitchen\/tickets/);
  assert.doesNotMatch(js, /koffein-control-local-v1|seedState\(/);
});

test('KDS commands carry the server-ledger aggregate version and never client actor/scope', async () => {
  const js = await read('kds.js');
  assert.match(js, /aggregateType:'kitchen_ticket'/);
  assert.match(js, /expectedVersion:Number\(ticket\.aggregateVersion\|\|0\)/);
  assert.match(js, /requestId:crypto\.randomUUID\(\)/);
  assert.match(js, /payload:\{\}/);
  assert.doesNotMatch(js, /actorId:|tenantId:|locationId:|userId:/);
});

test('ticket API returns the version used for optimistic concurrency', async () => {
  const server = await read('server.mjs');
  assert.match(server, /COALESCE\(av\.version,0\)::bigint AS "aggregateVersion"/);
  assert.match(server, /av\.aggregate_type='kitchen_ticket'/);
  assert.match(server, /av\.aggregate_id=t\.ticket_id::text/);
  assert.match(server, /GROUP BY t\.tenant_id,t\.location_id,t\.ticket_id,av\.version/);
});

test('KDS scope selection can cover every location authorized to the signed-in user', async () => {
  const html = await read('kds.html');
  const auth = await read('auth-ui.mjs');
  assert.match(html, /data-control-branch-id="\*"/);
  assert.match(auth, /branchId === '\*'/);
});

test('KDS has responsive layout and only exposes valid kitchen transitions', async () => {
  const css = await read('kds.css');
  const js = await read('kds.js');
  for (const transition of ['kitchen.ticket.start','kitchen.ticket.ready','kitchen.ticket.serve']) assert.ok(js.includes(transition));
  assert.match(css, /@media\(max-width:680px\)/);
  assert.match(css, /\.kds-board\{grid-template-columns:1fr\}/);
});
