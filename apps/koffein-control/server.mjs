import http from 'node:http';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { ensureIdentityAccessSchema, authenticatePassword, createSession, getActiveSession, revokeSession, hashPassword } from './identity-access.mjs';
import { resolveAuthorizationContext, requirePermission } from './authorization-context.mjs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { ControlStore, ControlStoreError } from './sqlite-store.mjs';
import { SchemaStudio } from './schema-studio.mjs';
import { requestSchemaPlan } from './ai-schema-agent.mjs';
import { inspectDatabaseHealth } from './database-monitor.mjs';
import { buildBusinessIntelligence } from './domain-intelligence.mjs';
import { executeCommandIngress, CommandEnvelopeError } from './command-ingress.mjs';
import { createOrderSubmitHandler } from '../../packages/nodaltra-postgres-command-ledger/src/order-submit.mjs';
import { createOrderAcceptHandler } from '../../packages/nodaltra-postgres-command-ledger/src/order-accept.mjs';
import { createKitchenTicketLifecycleHandler } from '../../packages/nodaltra-postgres-command-ledger/src/kitchen-ticket-lifecycle.mjs';
import { registerDevice, revokeDevice, DeviceRegistryError } from '../../packages/nodaltra-postgres-command-ledger/src/device-registry.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml'
};
const MAX_BODY_BYTES = 64 * 1024;
const SESSION_COOKIE = 'koffein_session';
const DEFAULT_TENANT_ID = 'tenant-koffein-demo';
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

function readCookie(request, name) {
  const header = request.headers.cookie || '';
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      try { return decodeURIComponent(part.slice(index + 1).trim()); }
      catch { return null; }
    }
  }
  return null;
}

function sessionCookie(token, expiresAt, secure) {
  const maxAge = Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000));
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}; Expires=${new Date(expiresAt).toUTCString()}${secure ? '; Secure' : ''}`;
}

function clearedSessionCookie(secure) {
  return `${SESSION_COOKIE}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secure ? '; Secure' : ''}`;
}

function sendJson(response, status, body, headers = {}) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    ...headers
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


function assertBranchScope(db, branchId, authorization) {
  if (typeof branchId !== 'string' || !branchId) throw new ControlStoreError('BRANCH_REQUIRED', 'Indica branchId.');
  const branch = db.prepare('SELECT tenant_id,location_id FROM branches WHERE id=?').get(branchId);
  if (!branch || branch.tenant_id !== authorization.tenantId || branch.location_id !== authorization.locationId) {
    throw new ControlStoreError('BRANCH_OUT_OF_SCOPE', 'La sucursal no pertenece al ámbito activo.', 404);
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

export function createControlServer({ host = '127.0.0.1', port = 4173, store, databasePath, authConfig = process.env, commandRuntime = null } = {}) {
  if (!LOOPBACK_HOSTS.has(host)) {
    throw new ControlStoreError('LOCAL_BIND_REQUIRED', 'Koffein Control MVP solo puede enlazarse a loopback. No se permite exponerlo en una interfaz de red.', 403);
  }
  const controlStore = store || new ControlStore(databasePath || path.join(homedir(), '.koffein-control', 'control.sqlite'));
  if (!controlStore.db.prepare('SELECT 1 FROM branches WHERE id=?').get('branch-queretaro-demo')) {
    controlStore.ensureBranch({ id: 'branch-queretaro-demo', name: 'Koffein · Sucursal demo' });
  }
  ensureIdentityAccessSchema(controlStore.db);
  const authRequired = authConfig.KOFFEIN_REQUIRE_AUTH === 'true';
  const schemaStudio = new SchemaStudio(controlStore);
  let effectivePort = port;
  const server = http.createServer(async (request, response) => {
    try {
      assertLocalRequest(request, host, effectivePort);
      const url = new URL(request.url || '/', `http://${request.headers.host}`);
      if (url.pathname.startsWith('/api/')) {
        const secureCookie = authConfig.KOFFEIN_COOKIE_SECURE === 'true';
        if (request.method === 'GET' && url.pathname === '/api/auth/bootstrap-status') {
          const users = controlStore.db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
          const tenantId = authConfig.KOFFEIN_BOOTSTRAP_TENANT_ID || DEFAULT_TENANT_ID;
          const locationId = authConfig.KOFFEIN_BOOTSTRAP_LOCATION_ID || '';
          const locationAvailable = Boolean(locationId && controlStore.db.prepare("SELECT 1 FROM locations WHERE id=? AND tenant_id=? AND status='active'").get(locationId,tenantId));
          const configured = typeof authConfig.KOFFEIN_BOOTSTRAP_TOKEN === 'string'
            && authConfig.KOFFEIN_BOOTSTRAP_TOKEN.length >= 32
            && locationAvailable
            && Boolean(controlStore.db.prepare("SELECT 1 FROM roles WHERE tenant_id=? AND code='owner'").get(tenantId));
          return sendJson(response, 200, { authRequired, required: users === 0, configured, available: users === 0 && configured });
        }
        if (request.method === 'POST' && url.pathname === '/api/auth/bootstrap') {
          const body = await readJson(request, 8 * 1024);
          const configuredToken = authConfig.KOFFEIN_BOOTSTRAP_TOKEN;
          const suppliedToken = typeof body?.bootstrapToken === 'string' ? body.bootstrapToken : '';
          if (typeof configuredToken !== 'string' || configuredToken.length < 32
            || Buffer.byteLength(configuredToken) !== Buffer.byteLength(suppliedToken)
            || !timingSafeEqual(Buffer.from(configuredToken), Buffer.from(suppliedToken))) {
            throw new ControlStoreError('BOOTSTRAP_UNAVAILABLE', 'El alta inicial no está disponible.', 403);
          }
          const tenantId = authConfig.KOFFEIN_BOOTSTRAP_TENANT_ID || DEFAULT_TENANT_ID;
          const locationId = authConfig.KOFFEIN_BOOTSTRAP_LOCATION_ID || '';
          const location = controlStore.db.prepare("SELECT id FROM locations WHERE id=? AND tenant_id=? AND status='active'").get(locationId, tenantId);
          const ownerRole = controlStore.db.prepare("SELECT id FROM roles WHERE tenant_id=? AND code='owner'").get(tenantId);
          if (!location || !ownerRole) throw new ControlStoreError('BOOTSTRAP_SCOPE_NOT_CONFIGURED', 'Configura una sucursal activa y el rol owner en el servidor.', 503);
          const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
          const displayName = typeof body?.displayName === 'string' ? body.displayName.trim() : '';
          const password = body?.password;
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254
            || !displayName || displayName.length > 120
            || typeof password !== 'string' || password.length < 12 || password.length > 128) {
            throw new ControlStoreError('INVALID_BOOTSTRAP_INPUT', 'Revisa correo, nombre y contraseña (12–128 caracteres).');
          }
          if (controlStore.db.prepare('SELECT 1 FROM users LIMIT 1').get()) throw new ControlStoreError('BOOTSTRAP_ALREADY_USED', 'El alta inicial ya fue utilizada.', 409);
          const passwordHash = await hashPassword(password);
          const userId = randomUUID();
          const membershipId = randomUUID();
          const now = new Date().toISOString();
          controlStore.db.exec('BEGIN IMMEDIATE');
          try {
            if (controlStore.db.prepare('SELECT 1 FROM users LIMIT 1').get()) throw new ControlStoreError('BOOTSTRAP_ALREADY_USED', 'El alta inicial ya fue utilizada.', 409);
            controlStore.db.prepare("INSERT INTO users(id,email_normalized,display_name,status,created_at,updated_at) VALUES(?,?,?,'active',?,?)").run(userId,email,displayName,now,now);
            controlStore.db.prepare("INSERT INTO memberships(id,tenant_id,user_id,status,created_at) VALUES(?,?,?,'active',?)").run(membershipId,tenantId,userId,now);
            controlStore.db.prepare("INSERT INTO membership_role_bindings(id,tenant_id,membership_id,role_id,scope_type,scope_id,created_at) VALUES(?,?,?,?,'tenant',NULL,?)").run(randomUUID(),tenantId,membershipId,ownerRole.id,now);
            controlStore.db.prepare('INSERT INTO user_credentials(user_id,password_hash,password_changed_at,failed_attempts,locked_until) VALUES(?,?,?,0,NULL)').run(userId,passwordHash,now);
            controlStore.db.exec('COMMIT');
          } catch (error) {
            controlStore.db.exec('ROLLBACK');
            throw error;
          }
          const session = createSession(controlStore.db,{userId});
          return sendJson(response,201,{ok:true,user:{id:userId,email,displayName},expiresAt:session.expiresAt},{'set-cookie':sessionCookie(session.token,session.expiresAt,secureCookie)});
        }
        if (request.method === 'POST' && url.pathname === '/api/auth/login') {
          const body = await readJson(request, 8 * 1024);
          const identity = await authenticatePassword(controlStore.db,{email:body?.email,password:body?.password});
          if (!identity) throw new ControlStoreError('INVALID_CREDENTIALS','Correo o contraseña incorrectos.',401);
          const session = createSession(controlStore.db,{userId:identity.userId});
          const user = controlStore.db.prepare('SELECT id,email_normalized,display_name FROM users WHERE id=?').get(identity.userId);
          const scopes = controlStore.db.prepare(`
            SELECT DISTINCT m.tenant_id AS tenantId,l.id AS locationId,l.name AS locationName
            FROM memberships m
            JOIN membership_role_bindings b ON b.tenant_id=m.tenant_id AND b.membership_id=m.id
            JOIN roles r ON r.tenant_id=b.tenant_id AND r.id=b.role_id
            JOIN locations l ON l.tenant_id=m.tenant_id
              AND ((b.scope_type='tenant' AND b.scope_id IS NULL) OR (b.scope_type='location' AND b.scope_id=l.id))
            WHERE m.user_id=? AND m.status='active' AND l.status='active'
            ORDER BY m.tenant_id,l.name
          `).all(identity.userId);
          return sendJson(response,200,{ok:true,user:{id:user.id,email:user.email_normalized,displayName:user.display_name},scopes,expiresAt:session.expiresAt},{'set-cookie':sessionCookie(session.token,session.expiresAt,secureCookie)});
        }
        if (request.method === 'POST' && url.pathname === '/api/auth/logout') {
          const token = readCookie(request,SESSION_COOKIE);
          if (token) revokeSession(controlStore.db,token);
          return sendJson(response,200,{ok:true},{'set-cookie':clearedSessionCookie(secureCookie)});
        }
        if (request.method === 'GET' && url.pathname === '/api/auth/me') {
          const token = readCookie(request,SESSION_COOKIE);
          const session = token ? getActiveSession(controlStore.db,token) : null;
          if (!session) throw new ControlStoreError('AUTHENTICATION_REQUIRED','Inicia sesión para continuar.',401);
          const tenantId = url.searchParams.get('tenantId');
          const locationId = url.searchParams.get('locationId');
          const user = {id:session.userId,email:session.email,displayName:session.displayName,expiresAt:session.expiresAt};
          const scopes = controlStore.db.prepare(`
            SELECT DISTINCT m.tenant_id AS tenantId,l.id AS locationId,l.name AS locationName
            FROM memberships m
            JOIN membership_role_bindings b ON b.tenant_id=m.tenant_id AND b.membership_id=m.id
            JOIN roles r ON r.tenant_id=b.tenant_id AND r.id=b.role_id
            JOIN locations l ON l.tenant_id=m.tenant_id
              AND ((b.scope_type='tenant' AND b.scope_id IS NULL) OR (b.scope_type='location' AND b.scope_id=l.id))
            WHERE m.user_id=? AND m.status='active' AND l.status='active'
            ORDER BY m.tenant_id,l.name
          `).all(session.userId);
          if (!tenantId && !locationId) return sendJson(response,200,{ok:true,user,scopes});
          if (!tenantId || !locationId) throw new ControlStoreError('AUTH_SCOPE_REQUIRED','Indica tenantId y locationId.',400);
          const authorization = resolveAuthorizationContext(controlStore.db,{userId:session.userId,tenantId,locationId});
          return sendJson(response,200,{ok:true,user,authorization});
        }
        let requestAuth = null;
        if (authRequired && !(request.method === 'GET' && url.pathname === '/api/health')) {
          const token = readCookie(request, SESSION_COOKIE);
          const session = token ? getActiveSession(controlStore.db, token) : null;
          if (!session) throw new ControlStoreError('AUTHENTICATION_REQUIRED', 'Inicia sesión para continuar.', 401);
          const tenantId = request.headers['x-tenant-id'];
          const locationId = request.headers['x-location-id'];
          const authorization = resolveAuthorizationContext(controlStore.db, {
            userId: session.userId, tenantId, locationId
          });
          const permission = url.pathname.startsWith('/api/database/')
            ? 'platform.organization.manage'
            : request.method === 'GET' ? 'operations.read' : 'operations.manage';
          requirePermission(authorization, permission);
          requestAuth = { session, authorization };
        }
        if (url.pathname.startsWith('/api/devices')) {
          if (!authRequired || !requestAuth) throw new ControlStoreError('DEVICE_API_AUTH_REQUIRED', 'La administración de dispositivos requiere autenticación obligatoria.', 503);
          requirePermission(requestAuth.authorization, 'platform.organization.manage');
          if (!commandRuntime?.pool) throw new ControlStoreError('COMMAND_RUNTIME_UNAVAILABLE', 'La persistencia PostgreSQL no está configurada.', 503);
          const scope = { tenantId: requestAuth.authorization.tenantId, locationId: requestAuth.authorization.locationId };
          if (request.method === 'GET' && url.pathname === '/api/devices') {
            const tx = await commandRuntime.pool.connect();
            try {
              await tx.query('BEGIN');
              await tx.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [scope.tenantId, scope.locationId]);
              const result = await tx.query('SELECT device_id AS "deviceId",status,registered_at AS "registeredAt",revoked_at AS "revokedAt" FROM nodaltra_devices WHERE tenant_id=$1 AND location_id=$2 ORDER BY registered_at DESC LIMIT 200', [scope.tenantId, scope.locationId]);
              await tx.query('COMMIT');
              return sendJson(response, 200, { devices: result.rows });
            } catch (error) { try { await tx.query('ROLLBACK'); } catch {} throw error; }
            finally { tx.release(); }
          }
          if (request.method === 'POST' && url.pathname === '/api/devices/register') {
            const body = await readJson(request, 8 * 1024);
            const result = await registerDevice(commandRuntime.pool, { ...scope, deviceId: body?.deviceId });
            return sendJson(response, result.alreadyRegistered ? 200 : 201, { ok: true, ...result });
          }
          const revokeMatch = url.pathname.startsWith('/api/devices/') && url.pathname.endsWith('/revoke') ? url.pathname.slice('/api/devices/'.length, -'/revoke'.length) : null;
          if (request.method === 'POST' && typeof revokeMatch === 'string') {
            const result = await revokeDevice(commandRuntime.pool, { ...scope, deviceId: revokeMatch });
            return sendJson(response, 200, { ok: true, ...result });
          }
        }
        if (request.method === 'GET' && url.pathname === '/api/kitchen/tickets') {
          if (!authRequired || !requestAuth) throw new ControlStoreError('KITCHEN_API_AUTH_REQUIRED', 'La consulta de cocina requiere autenticación obligatoria.', 503);
          if (!commandRuntime?.pool) throw new ControlStoreError('COMMAND_RUNTIME_UNAVAILABLE', 'La persistencia PostgreSQL no está configurada.', 503);
          const scope = { tenantId: requestAuth.authorization.tenantId, locationId: requestAuth.authorization.locationId };
          const status = url.searchParams.get('status');
          const allowed = new Set(['queued','preparing','ready','served','cancelled']);
          if (status && !allowed.has(status)) throw new ControlStoreError('INVALID_KITCHEN_STATUS', 'Filtro de estado no válido.', 400);
          const tx = await commandRuntime.pool.connect();
          try {
            await tx.query('BEGIN');
            await tx.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [scope.tenantId, scope.locationId]);
            const result = await tx.query(`
              SELECT t.ticket_id AS "ticketId",t.source_order_id AS "orderId",t.status,
                t.accepted_at AS "acceptedAt",t.created_at AS "createdAt",t.updated_at AS "updatedAt",
                COALESCE(av.version,0)::bigint AS "aggregateVersion",
                COALESCE(json_agg(json_build_object('lineNumber',l.line_number,'itemId',l.item_id,'name',l.item_name_snapshot,'quantity',l.quantity) ORDER BY l.line_number) FILTER (WHERE l.line_number IS NOT NULL),'[]'::json) AS lines
              FROM nodaltra_kitchen_tickets t
              LEFT JOIN nodaltra_aggregate_versions av
                ON av.tenant_id=t.tenant_id AND av.location_id=t.location_id
                AND av.aggregate_type='kitchen_ticket' AND av.aggregate_id=t.ticket_id::text
              LEFT JOIN nodaltra_kitchen_ticket_lines l
                ON l.tenant_id=t.tenant_id AND l.location_id=t.location_id AND l.ticket_id=t.ticket_id
              WHERE t.tenant_id=$1 AND t.location_id=$2 AND ($3::text IS NULL OR t.status=$3)
              GROUP BY t.tenant_id,t.location_id,t.ticket_id,av.version
              ORDER BY CASE t.status WHEN 'queued' THEN 0 WHEN 'preparing' THEN 1 WHEN 'ready' THEN 2 ELSE 3 END,t.accepted_at
              LIMIT 200
            `, [scope.tenantId, scope.locationId, status]);
            await tx.query('COMMIT');
            return sendJson(response, 200, { tickets: result.rows });
          } catch (error) { try { await tx.query('ROLLBACK'); } catch {} throw error; }
          finally { tx.release(); }
        }
        if (request.method === 'GET' && url.pathname === '/api/kitchen/incoming-orders') {
          if (!authRequired || !requestAuth) throw new ControlStoreError('KITCHEN_API_AUTH_REQUIRED', 'La consulta de cocina requiere autenticación obligatoria.', 503);
          if (!commandRuntime?.pool) throw new ControlStoreError('COMMAND_RUNTIME_UNAVAILABLE', 'La persistencia PostgreSQL no está configurada.', 503);
          const scope = { tenantId: requestAuth.authorization.tenantId, locationId: requestAuth.authorization.locationId };
          const tx = await commandRuntime.pool.connect();
          try {
            await tx.query('BEGIN');
            await tx.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [scope.tenantId, scope.locationId]);
            const result = await tx.query(`
              SELECT o.order_id AS "orderId",o.status,o.created_at AS "createdAt",
                o.total_minor AS "totalMinor",o.currency,
                COALESCE(av.version,0)::bigint AS "aggregateVersion",
                COALESCE(json_agg(json_build_object('lineNumber',l.line_number,'itemId',l.item_id,'name',l.item_name_snapshot,'quantity',l.quantity) ORDER BY l.line_number) FILTER (WHERE l.line_number IS NOT NULL),'[]'::json) AS lines
              FROM nodaltra_orders o
              LEFT JOIN nodaltra_aggregate_versions av
                ON av.tenant_id=o.tenant_id AND av.location_id=o.location_id
                AND av.aggregate_type='order' AND av.aggregate_id=o.order_id
              LEFT JOIN nodaltra_order_lines l
                ON l.tenant_id=o.tenant_id AND l.location_id=o.location_id AND l.order_id=o.order_id
              WHERE o.tenant_id=$1 AND o.location_id=$2 AND (o.status='received' OR (o.status='accepted' AND NOT EXISTS (SELECT 1 FROM nodaltra_kitchen_tickets kt WHERE kt.tenant_id=o.tenant_id AND kt.location_id=o.location_id AND kt.source_order_id=o.order_id)))
              GROUP BY o.tenant_id,o.location_id,o.order_id,av.version
              ORDER BY o.created_at ASC
              LIMIT 100
            `, [scope.tenantId, scope.locationId]);
            await tx.query('COMMIT');
            return sendJson(response, 200, { incomingOrders: result.rows });
          } catch (error) { try { await tx.query('ROLLBACK'); } catch {} throw error; }
          finally { tx.release(); }
        }
        if (request.method === 'POST' && url.pathname === '/api/commands') {
          if (!authRequired || !requestAuth) {
            throw new ControlStoreError('COMMAND_API_AUTH_REQUIRED', 'La recepción de comandos requiere autenticación obligatoria.', 503);
          }
          if (!commandRuntime?.pool) {
            throw new ControlStoreError('COMMAND_RUNTIME_UNAVAILABLE', 'La persistencia PostgreSQL o los handlers de dominio no están configurados.', 503);
          }
          const body = await readJson(request);
          const result = await executeCommandIngress({
            pool: commandRuntime.pool,
            context: {
              tenantId: requestAuth.authorization.tenantId,
              locationId: requestAuth.authorization.locationId,
              userId: requestAuth.session.userId
            },
            body,
            handlers: { 'order.submit': createOrderSubmitHandler(), 'order.accept': createOrderAcceptHandler(), 'kitchen.ticket.start': createKitchenTicketLifecycleHandler(), 'kitchen.ticket.ready': createKitchenTicketLifecycleHandler(), 'kitchen.ticket.serve': createKitchenTicketLifecycleHandler(), 'kitchen.ticket.cancel': createKitchenTicketLifecycleHandler(), ...(commandRuntime.handlers || {}) }
          });
          return sendJson(response, result.outcome === 'accepted' ? 200 : 409, { ok: true, ...result });
        }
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
          if (requestAuth) assertBranchScope(controlStore.db,branchId,requestAuth.authorization);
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
          if (requestAuth) assertBranchScope(controlStore.db,branchId,requestAuth.authorization);
          const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 50));
          return sendJson(response, 200, controlStore.getOperations(branchId, limit));
        }
        if (request.method === 'GET' && url.pathname === '/api/workspace') {
          const branchId = url.searchParams.get('branchId');
          const branchName = url.searchParams.get('branchName');
          if (!branchId || !branchName) throw new ControlStoreError('BRANCH_REQUIRED', 'Indica branchId y branchName.');
          if (requestAuth) assertBranchScope(controlStore.db,branchId,requestAuth.authorization);
          return sendJson(response, 200, controlStore.getWorkspace({ branchId, branchName }));
        }
        if (request.method === 'PUT' && url.pathname === '/api/workspace') {
          const body = await readJson(request, 2 * 1024 * 1024 + 16 * 1024);
          if (requestAuth) assertBranchScope(controlStore.db,body?.branchId,requestAuth.authorization);
          return sendJson(response, 200, { ok:true, ...controlStore.saveWorkspace(body) });
        }
        if (request.method === 'POST' && url.pathname === '/api/operations') {
          const body = await readJson(request);
          if (requestAuth) {
            assertBranchScope(controlStore.db,body?.branchId,requestAuth.authorization);
            body.actorId = requestAuth.session.userId;
          }
          const result = controlStore.appendOperation(body);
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
          const actor = requestAuth?.session.userId || (typeof body?.actor === 'string' && /^[a-zA-Z0-9_-]{2,80}$/.test(body.actor) ? body.actor : 'local-admin');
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
      if (error instanceof CommandEnvelopeError) return sendJson(response, 400, { error: error.code, message: error.message });
      if (error instanceof DeviceRegistryError) return sendJson(response, error.status, { error: error.code, message: error.message });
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
  const start = async () => {
    const host = process.env.HOST || '127.0.0.1';
    const port = Number(process.env.PORT || 4173);
    const databasePath = process.env.KOFFEIN_CONTROL_DB || path.join(homedir(), '.koffein-control', 'control.sqlite');
    let commandPool = null;
    if (process.env.DATABASE_URL) {
      if (process.env.KOFFEIN_REQUIRE_AUTH !== 'true') {
        throw Object.assign(new Error('DATABASE_URL requiere KOFFEIN_REQUIRE_AUTH=true; no se inicia un runtime PostgreSQL sin autenticación obligatoria.'), { code: 'POSTGRES_AUTH_REQUIRED' });
      }
      commandPool = await createPostgresPool({ connectionString: process.env.DATABASE_URL });
      try { await assertRuntimeRoleSafe(commandPool); await assertMigrationsCurrent(commandPool); }
      catch (error) { await commandPool.end(); throw error; }
    }
    const { server, store } = createControlServer({
      host, port, databasePath,
      commandRuntime: commandPool ? { pool: commandPool } : null
    });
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
      process.stdout.write(`Koffein Control local at http://${host}:${port}\\nSQLite: ${databasePath}\\nPostgreSQL command runtime: ${commandPool ? 'connected' : 'not configured'}\\n`);
    });
    const shutdown = () => {
      server.close(async () => {
        store.close();
        if (commandPool) await commandPool.end();
        process.exit(0);
      });
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  };
  start().catch(error => {
    process.stderr.write(`[startup] ${error.code || 'ERROR'}: ${error.message}\\n`);
    process.exitCode = 1;
  });
}
