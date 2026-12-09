import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { ControlStore, ControlStoreError } from './sqlite-store.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml'
};
const MAX_BODY_BYTES = 64 * 1024;

function sendJson(response, status, body) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer'
  });
  response.end(JSON.stringify(body));
}

async function readJson(request, maxBytes = MAX_BODY_BYTES) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) throw new ControlStoreError('BODY_TOO_LARGE', `El cuerpo supera el límite de ${Math.floor(maxBytes / 1024)} KB.`, 413);
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new ControlStoreError('INVALID_JSON', 'El cuerpo no contiene JSON válido.'); }
}

function assertLocalRequest(request, host, port) {
  const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`]);
  if (!allowedHosts.has(request.headers.host)) throw new ControlStoreError('HOST_REJECTED', 'Host no permitido.', 403);
  if (['POST','PUT','PATCH','DELETE'].includes(request.method)) {
    const origin = request.headers.origin;
    const allowedOrigins = new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`, `http://[::1]:${port}`]);
    if (!origin || !allowedOrigins.has(origin)) throw new ControlStoreError('ORIGIN_REJECTED', 'Origen no permitido para modificar datos.', 403);
  }
}

export function createControlServer({ host = '127.0.0.1', port = 4173, store, databasePath } = {}) {
  const controlStore = store || new ControlStore(databasePath || path.join(homedir(), '.koffein-control', 'control.sqlite'));
  let effectivePort = port;
  const server = http.createServer(async (request, response) => {
    try {
      assertLocalRequest(request, host, effectivePort);
      const url = new URL(request.url || '/', `http://${request.headers.host}`);
      if (url.pathname.startsWith('/api/')) {
        if (request.method === 'GET' && url.pathname === '/api/health') {
          return sendJson(response, 200, { ok: true, storage: 'sqlite', ...controlStore.health() });
        }
        if (request.method === 'GET' && url.pathname === '/api/operations') {
          const branchId = url.searchParams.get('branchId');
          if (!branchId) throw new ControlStoreError('BRANCH_REQUIRED', 'Indica branchId.');
          const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 50));
          return sendJson(response, 200, controlStore.getOperations(branchId, limit));
        }
        if (request.method === 'GET' && url.pathname === '/api/workspace') {
          const branchId = url.searchParams.get('branchId');
          const branchName = url.searchParams.get('branchName');
          if (!branchId || !branchName) throw new ControlStoreError('BRANCH_REQUIRED', 'Indica branchId y branchName.');
          return sendJson(response, 200, controlStore.getWorkspace({ branchId, branchName }));
        }
        if (request.method === 'PUT' && url.pathname === '/api/workspace') {
          const body = await readJson(request, 2 * 1024 * 1024 + 16 * 1024);
          return sendJson(response, 200, { ok:true, ...controlStore.saveWorkspace(body) });
        }
        if (request.method === 'POST' && url.pathname === '/api/operations') {
          const result = controlStore.appendOperation(await readJson(request));
          return sendJson(response, result.replayed ? 200 : 201, { ok: true, ...result });
        }
        response.writeHead(404, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify({ error: 'API_ROUTE_NOT_FOUND' }));
        return;
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { allow: 'GET, HEAD' }).end('Method not allowed');
        return;
      }
      const pathname = decodeURIComponent(url.pathname);
      const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const target = path.resolve(root, relative);
      if (!target.startsWith(`${root}${path.sep}`) && target !== path.join(root, 'index.html')) {
        response.writeHead(403).end('Forbidden');
        return;
      }
      const data = await readFile(target);
      response.writeHead(200, {
        'content-type': types[path.extname(target)] || 'application/octet-stream',
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer'
      });
      if (request.method === 'HEAD') response.end();
      else response.end(data);
    } catch (error) {
      if (error instanceof ControlStoreError) return sendJson(response, error.status, { error: error.code, message: error.message });
      if (error?.code === 'ENOENT') return response.writeHead(404).end('Not found');
      return sendJson(response, 500, { error: 'INTERNAL_ERROR', message: 'No se pudo completar la operación.' });
    }
  });
  server.on('listening', () => { effectivePort = server.address().port; });
  return { server, store: controlStore };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 4173);
  const databasePath = process.env.KOFFEIN_CONTROL_DB || path.join(homedir(), '.koffein-control', 'control.sqlite');
  const { server, store } = createControlServer({ host, port, databasePath });
  server.listen(port, host, () => {
    process.stdout.write(`Koffein Control local at http://${host}:${port}\\nSQLite: ${databasePath}\\n`);
  });
  const shutdown = () => { server.close(() => { store.close(); process.exit(0); }); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
