import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { ControlStore, ControlStoreError } from './sqlite-store.mjs';
import { SchemaStudio } from './schema-studio.mjs';
import { requestSchemaPlan } from './ai-schema-agent.mjs';
import { inspectDatabaseHealth } from './database-monitor.mjs';
import { buildBusinessIntelligence } from './domain-intelligence.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml'
};
const MAX_BODY_BYTES = 64 * 1024;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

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
    if (size > maxBytes) throw new ControlStoreError('BODY_TOO_LARGE', 'El cuerpo supera el límite permitido.', 413);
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


async function performDatabaseAudit(controlStore, schemaStudio) {
  const diagnostics = inspectDatabaseHealth(controlStore,schemaStudio);
  if (diagnostics.status === 'critical') {
    const error = new ControlStoreError('DATABASE_INTEGRITY_ALERT','La base presenta problemas de integridad. Se bloqueó la propuesta automática.',409);
    error.diagnostics = diagnostics;
    throw error;
  }
  const intelligence=buildBusinessIntelligence({schemaTables:schemaStudio.inspect().tables,eventCounts:controlStore.getDomainEventCounts('branch-queretaro-demo'),workspace:controlStore.getLatestWorkspace('branch-queretaro-demo')?.state||null,projectionState:controlStore.getDomainProjectionState('branch-queretaro-demo')});
  const goal='Audita la cobertura estructural de Koffein Control usando esquema, diagnósticos agregados y cobertura de eventos. Distingue datos demo de actividad real. No incluyas datos personales ni inventes requisitos. No propongas normalización solo por preferencia: justifica dependencias y migración. Si no hace falta migración, devuelve operations vacías. Contexto: '+JSON.stringify({database:{status:diagnostics.status,tables:diagnostics.tables,totalOperations:diagnostics.totalOperations,actionCounts:diagnostics.actionCounts,findings:diagnostics.findings},intelligence});
  const assessment = await requestSchemaPlan({goal,schema:{tables:schemaStudio.inspect().tables,diagnostics}});
  if (!assessment || !Array.isArray(assessment.operations)) throw new ControlStoreError('AI_INVALID_RESPONSE','La IA no devolvió una lista válida de operaciones.',502);
  const analysis = schemaStudio.saveAnalysis(assessment,diagnostics);
  const proposal = assessment.operations.length ? schemaStudio.saveProposal(goal,assessment) : null;
  return {ok:true,diagnostics,analysis,proposal};
}

export function createControlServer({ host = '127.0.0.1', port = 4173, store, databasePath } = {}) {
  if (!LOOPBACK_HOSTS.has(host)) {
    throw new ControlStoreError('LOCAL_BIND_REQUIRED', 'Koffein Control MVP solo puede enlazarse a loopback. No se permite exponerlo en una interfaz de red.', 403);
  }
  const controlStore = store || new ControlStore(databasePath || path.join(homedir(), '.koffein-control', 'control.sqlite'));
  const schemaStudio = new SchemaStudio(controlStore);
  let effectivePort = port;
  const server = http.createServer(async (request, response) => {
    try {
      assertLocalRequest(request, host, effectivePort);
      const url = new URL(request.url || '/', `http://${request.headers.host}`);
      if (url.pathname.startsWith('/api/')) {
        if (request.method === 'GET' && url.pathname === '/api/health') {
          return sendJson(response, 200, { ok: true, storage: 'sqlite', aiConfigured: Boolean(process.env.KOFFEIN_AI_ENDPOINT && process.env.KOFFEIN_AI_API_KEY && process.env.KOFFEIN_AI_MODEL), ...controlStore.health() });
        }
        if (request.method === 'GET' && url.pathname === '/api/database/schema') {
          return sendJson(response, 200, schemaStudio.inspect());
        }
        if (request.method === 'GET' && url.pathname === '/api/database/diagnostics') {
          return sendJson(response, 200, inspectDatabaseHealth(controlStore,schemaStudio));
        }
        if (request.method === 'GET' && url.pathname === '/api/database/intelligence') {
          const branchId=url.searchParams.get('branchId')||'branch-queretaro-demo';
          const workspace=controlStore.getLatestWorkspace(branchId);
          const intelligence=buildBusinessIntelligence({schemaTables:schemaStudio.inspect().tables,eventCounts:controlStore.getDomainEventCounts(branchId),workspace:workspace?.state||null,projectionState:controlStore.getDomainProjectionState(branchId)});
          return sendJson(response,200,{...intelligence,branchId,workspaceVersion:workspace?.version||0});
        }
        if (request.method === 'POST' && url.pathname === '/api/database/analyze') {
          const result = await performDatabaseAudit(controlStore,schemaStudio);
          return sendJson(response, result.proposal ? 201 : 200, result);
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
        if (request.method === 'POST' && url.pathname === '/api/database/proposals') {
          const body = await readJson(request);
          const goal = body?.goal;
          if (typeof goal !== 'string' || !goal.trim() || goal.length > 2000) throw new ControlStoreError('INVALID_GOAL','Describe el objetivo en máximo 2,000 caracteres.');
          const schema = schemaStudio.inspect().tables;
          const plan = await requestSchemaPlan({goal,schema});
          return sendJson(response, 201, schemaStudio.saveProposal(goal,plan));
        }
        const proposalRoute = url.pathname.match(/^\/api\/database\/proposals\/([a-f0-9-]{36})\/(apply|reject)$/i);
        if (request.method === 'POST' && proposalRoute) {
          const body = await readJson(request);
          const actor = typeof body?.actor === 'string' && /^[a-zA-Z0-9_-]{2,80}$/.test(body.actor) ? body.actor : 'local-admin';
          const result = proposalRoute[2] === 'apply'
            ? schemaStudio.applyProposal(proposalRoute[1],actor)
            : schemaStudio.rejectProposal(proposalRoute[1],actor);
          return sendJson(response, 200, result);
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
      if (error instanceof ControlStoreError || (error?.code && Number.isInteger(error.status))) {
        return sendJson(response, error.status || 400, { error: error.code, message: error.message });
      }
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
  const intervalHours = Math.min(168, Math.max(6, Number(process.env.KOFFEIN_DB_AUDIT_INTERVAL_HOURS) || 24));
  const runScheduledAudit = async () => {
    if (!process.env.KOFFEIN_AI_ENDPOINT || !process.env.KOFFEIN_AI_API_KEY || !process.env.KOFFEIN_AI_MODEL) return;
    try {
      const result = await performDatabaseAudit(store,new SchemaStudio(store));
      process.stdout.write(`[database-audit] ${result.analysis.summary}; proposal=${result.proposal ? result.proposal.id : 'none'}\\n`);
    } catch (error) {
      process.stderr.write(`[database-audit] skipped: ${error.code || 'ERROR'} ${error.message}\\n`);
    }
  };
  const initialAudit = setTimeout(runScheduledAudit, 15000);
  initialAudit.unref();
  const auditInterval = setInterval(runScheduledAudit, intervalHours * 60 * 60 * 1000);
  auditInterval.unref();
  server.listen(port, host, () => {
    process.stdout.write(`Koffein Control local at http://${host}:${port}\\nSQLite: ${databasePath}\\n`);
  });
  const shutdown = () => { server.close(() => { store.close(); process.exit(0); }); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
