import { Hono } from "hono";
import { randomUUID } from "node:crypto";
import { createPgPool, withTransaction, checkDatabase } from "./db.mjs";
import { AuthError, login, logout, readAccessToken, readRefreshToken, refresh, requireOrigin, requireUser, verifyAccessToken } from "./auth.mjs";
import { AuthorizationError, authorizeScope, getUserScopes } from "./authorization.mjs";
import { HttpInputError, errorResponse, readBodyText, readJson, scopeHeaders } from "./http.mjs";
import { readKitchenOverview } from "./kitchen.mjs";
import { executeCommandIngress } from "../../../apps/koffein-control/command-ingress.mjs";
import { createOrderSubmitHandler } from "../../../packages/nodaltra-postgres-command-ledger/src/order-submit.mjs";
import { createOrderAcceptHandler } from "../../../packages/nodaltra-postgres-command-ledger/src/order-accept.mjs";
import { createKitchenTicketLifecycleHandler } from "../../../packages/nodaltra-postgres-command-ledger/src/kitchen-ticket-lifecycle.mjs";
import { DeviceRegistryError } from "../../../packages/nodaltra-postgres-command-ledger/src/device-registry.mjs";
import { applyCatalogSnapshot, CatalogSyncError } from "../../../packages/nodaltra-postgres-command-ledger/src/catalog-sync.mjs";
import { publishOutboxBatch } from "../../../packages/nodaltra-postgres-command-ledger/src/outbox-publisher.mjs";
import { deliverKitchenOutboxEvent } from "../../../packages/nodaltra-postgres-command-ledger/src/kitchen-outbox-worker.mjs";

export const app = new Hono();

app.use("*", async (context, next) => {
  await next();
  context.header("x-content-type-options", "nosniff");
  context.header("x-frame-options", "DENY");
  context.header("referrer-policy", "strict-origin-when-cross-origin");
  context.header("permissions-policy", "camera=(), microphone=(), geolocation=()");
  if (context.req.path.startsWith("/api/")) context.header("cache-control", "no-store");
});

app.onError((error, context) => errorResponse(context, error));

const getPool = env => createPgPool(env);

async function withAuthorizedScope(env, user, scope, permission, handler) {
  if (!scope.tenantId || !scope.locationId) {
    throw new AuthorizationError("SCOPE_REQUIRED", "Selecciona una organización y sucursal antes de continuar.", 400);
  }
  return withTransaction(getPool(env), async client => {
    const authorization = await authorizeScope(client, {
      userId: user.userId, tenantId: scope.tenantId, locationId: scope.locationId
    }, permission);
    return handler(client, authorization);
  });
}

function ensureBodyObject(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpInputError("INVALID_BODY", "El cuerpo debe ser un objeto JSON.");
  }
  return body;
}

function constantTimeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string") return false;
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  const size = Math.max(a.length, b.length);
  let mismatch = a.length ^ b.length;
  for (let i = 0; i < size; i++) mismatch |= (a[i] || 0) ^ (b[i] || 0);
  return mismatch === 0;
}

app.get("/healthz", context => context.json({ ok: true, service: "nodaltra-api", status: "alive" }));
app.get("/api/healthz", context => context.json({ ok: true, service: "nodaltra-api", status: "alive" }));

app.get("/readyz", async context => {
  const env = context.env || {};
  if (!env.HYPERDRIVE?.connectionString || !env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY || !env.APP_ORIGIN) {
    return context.json({ ok: false, status: "not_configured", missing: [
      ...(!env.HYPERDRIVE?.connectionString ? ["HYPERDRIVE"] : []),
      ...(!env.SUPABASE_URL ? ["SUPABASE_URL"] : []),
      ...(!env.SUPABASE_PUBLISHABLE_KEY ? ["SUPABASE_PUBLISHABLE_KEY"] : []),
      ...(!env.APP_ORIGIN ? ["APP_ORIGIN"] : [])
    ] }, 503);
  }
  try {
    await checkDatabase(getPool(env));
    return context.json({ ok: true, status: "ready" });
  } catch {
    return context.json({ ok: false, status: "database_unavailable" }, 503);
  }
});

app.get("/api/auth/bootstrap-status", async context => {
  const pool = getPool(context.env || {});
  const result = await withTransaction(pool, client => client.query(
    "SELECT bootstrapped_at FROM nodaltra_platform_state WHERE singleton_id=1"
  ));
  const bootstrapped = Boolean(result.rows[0]?.bootstrapped_at);
  return context.json({
    authRequired: true,
    required: false,
    configured: Boolean(context.env?.SUPABASE_URL && context.env?.SUPABASE_PUBLISHABLE_KEY),
    available: false,
    bootstrapRequired: !bootstrapped,
    bootstrapAvailable: !bootstrapped && typeof context.env?.BOOTSTRAP_SECRET === "string" && context.env.BOOTSTRAP_SECRET.length >= 32
  });
});

app.post("/api/auth/login", async context => {
  requireOrigin(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 16 * 1024));
  const result = await login(context, context.env || {}, { email: body.email, password: body.password });
  const scopes = await withTransaction(getPool(context.env || {}), client => getUserScopes(client, result.user.id));
  return context.json({ ...result, scopes });
});

app.post("/api/auth/refresh", async context => {
  requireOrigin(context, context.env || {});
  return context.json(await refresh(context, context.env || {}, readRefreshToken(context.req.raw)));
});

app.post("/api/auth/logout", async context => {
  requireOrigin(context, context.env || {});
  const token = readAccessToken(context.req.raw);
  let accessToken = token;
  if (token) {
    try { await verifyAccessToken(token, context.env || {}); } catch { accessToken = null; }
  }
  return context.json(await logout(context, context.env || {}, accessToken, readRefreshToken(context.req.raw)));
});

app.get("/api/auth/me", async context => {
  const user = await requireUser(context, context.env || {});
  const scopes = await withTransaction(getPool(context.env || {}), client => getUserScopes(client, user.userId));
  return context.json({ user: { id: user.userId, email: user.email, displayName: user.displayName }, scopes });
});

app.get("/api/auth/scopes", async context => {
  const user = await requireUser(context, context.env || {});
  const scopes = await withTransaction(getPool(context.env || {}), client => getUserScopes(client, user.userId));
  return context.json({ scopes });
});

app.post("/api/platform/bootstrap", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 8 * 1024));
  const secret = context.env?.BOOTSTRAP_SECRET;
  if (typeof secret !== "string" || secret.length < 32 || !constantTimeEqual(secret, body.bootstrapToken)) {
    throw new AuthError("BOOTSTRAP_UNAVAILABLE", "El alta inicial no está disponible.", 403);
  }
  const tenantName = typeof body.tenantName === "string" ? body.tenantName.trim() : "";
  const locationName = typeof body.locationName === "string" ? body.locationName.trim() : "";
  if (!tenantName || tenantName.length > 160 || !locationName || locationName.length > 160) {
    throw new HttpInputError("INVALID_BOOTSTRAP", "Indica un nombre de organización y sucursal válidos.");
  }
  const tenantId = "tenant-" + randomUUID();
  const locationId = "location-" + randomUUID();
  const membershipId = randomUUID();
  const roleId = randomUUID();
  const bindingId = randomUUID();
  const allowed = ["operations.read", "operations.manage", "platform.organization.manage"];
  await withTransaction(getPool(context.env || {}), async client => {
    await client.query("SELECT set_config('app.user_id',$1,true)", [user.userId]);
    const state = await client.query("SELECT bootstrapped_at FROM nodaltra_platform_state WHERE singleton_id=1 FOR UPDATE");
    if (!state.rowCount || state.rows[0].bootstrapped_at) {
      throw new AuthError("PLATFORM_ALREADY_BOOTSTRAPPED", "La configuración inicial ya fue completada.", 409);
    }
    await client.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [tenantId, locationId]);
    await client.query("INSERT INTO nodaltra_tenants(tenant_id,name,status) VALUES($1,$2,'active')", [tenantId, tenantName]);
    await client.query("INSERT INTO nodaltra_locations(tenant_id,location_id,name,status) VALUES($1,$2,$3,'active')", [tenantId, locationId, locationName]);
    await client.query(
      "INSERT INTO nodaltra_memberships(tenant_id,membership_id,user_id,email,display_name,status) VALUES($1,$2,$3,$4,$5,'active')",
      [tenantId, membershipId, user.userId, user.email, user.displayName]
    );
    await client.query("INSERT INTO nodaltra_roles(tenant_id,role_id,code,name,is_system) VALUES($1,$2,'owner','Propietario',true)", [tenantId, roleId]);
    for (const code of allowed) {
      await client.query("INSERT INTO nodaltra_role_permissions(tenant_id,role_id,permission_code) VALUES($1,$2,$3)", [tenantId, roleId, code]);
    }
    await client.query(
      "INSERT INTO nodaltra_membership_role_bindings(tenant_id,binding_id,membership_id,role_id,scope_type,scope_id) VALUES($1,$2,$3,$4,'tenant','*')",
      [tenantId, bindingId, membershipId, roleId]
    );
    await client.query("UPDATE nodaltra_platform_state SET bootstrapped_at=now(),tenant_id=$1,created_by=$2 WHERE singleton_id=1", [tenantId, user.userId]);
  });
  return context.json({ ok: true, tenantId, locationId, message: "Plataforma inicializada. Retira el secreto de bootstrap del entorno." }, 201);
});

app.post("/api/commands", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const scope = scopeHeaders(context);
  const body = await readJson(context, 64 * 1024);
  const handlers = {
    "order.submit": createOrderSubmitHandler(),
    "order.accept": createOrderAcceptHandler(),
    "kitchen.ticket.start": createKitchenTicketLifecycleHandler(),
    "kitchen.ticket.ready": createKitchenTicketLifecycleHandler(),
    "kitchen.ticket.serve": createKitchenTicketLifecycleHandler(),
    "kitchen.ticket.cancel": createKitchenTicketLifecycleHandler()
  };
  const result = await executeCommandIngress({
    pool: getPool(context.env || {}),
    context: { userId: user.userId, tenantId: scope.tenantId, locationId: scope.locationId },
    body,
    handlers,
    authorizeCommand: async (client, commandContext) => {
      await authorizeScope(client, {
        userId: commandContext.userId,
        tenantId: commandContext.tenantId,
        locationId: commandContext.locationId
      }, "operations.manage");
    }
  });
  return context.json({ ok: true, ...result }, result.outcome === "accepted" ? 200 : 409);
});

async function kitchen(context, requestedStatus = null) {
  const user = await requireUser(context, context.env || {});
  return withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "operations.read", async (client, authorization) => {
    return readKitchenOverview(client, {
      tenantId: authorization.tenantId,
      locationId: authorization.locationId,
      ticketStatus: requestedStatus
    });
  });
}

app.get("/api/kitchen/overview", async context => context.json(await kitchen(context)));

app.get("/api/kitchen/tickets", async context => {
  const status = context.req.query("status") || null;
  const allowed = new Set(["queued", "preparing", "ready", "served", "cancelled"]);
  if (status && !allowed.has(status)) throw new HttpInputError("INVALID_KITCHEN_STATUS", "El filtro de estado no es válido.");
  const result = await kitchen(context, status);
  return context.json({ tickets: result.tickets });
});

app.get("/api/kitchen/incoming-orders", async context => {
  const result = await kitchen(context);
  return context.json({ incomingOrders: result.incomingOrders });
});

app.get("/api/catalog/items", async context => {
  const user = await requireUser(context, context.env || {});
  const items = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "operations.read", async (client, authorization) => {
    const result = await client.query(
      "SELECT item_id AS \"productId\",name,price_minor AS \"priceMinor\",currency,catalog_version AS \"catalogVersion\" FROM nodaltra_catalog_items WHERE tenant_id=$1 AND location_id=$2 AND status='active' ORDER BY name LIMIT 500",
      [authorization.tenantId, authorization.locationId]
    );
    return result.rows;
  });
  return context.json({ items });
});

app.get("/api/orders/recent", async context => {
  const user = await requireUser(context, context.env || {});
  const orders = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "operations.read", async (client, authorization) => {
    const result = await client.query(
      "SELECT o.order_id AS \"orderId\",o.status,o.created_at AS \"createdAt\",o.total_minor AS \"totalMinor\",o.currency," +
      "COALESCE((SELECT json_agg(json_build_object('lineNumber',l.line_number,'productId',l.item_id,'name',l.item_name_snapshot,'quantity',l.quantity,'unitPriceMinor',l.unit_price_minor) ORDER BY l.line_number) FROM nodaltra_order_lines l WHERE l.tenant_id=o.tenant_id AND l.location_id=o.location_id AND l.order_id=o.order_id),'[]'::json) AS lines " +
      "FROM nodaltra_orders o WHERE o.tenant_id=$1 AND o.location_id=$2 ORDER BY o.created_at DESC LIMIT 100",
      [authorization.tenantId, authorization.locationId]
    );
    return result.rows;
  });
  return context.json({ orders });
});

app.get("/api/devices", async context => {
  const user = await requireUser(context, context.env || {});
  const devices = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "platform.organization.manage", async (client, authorization) => {
    const result = await client.query(
      "SELECT device_id AS \"deviceId\",status,registered_at AS \"registeredAt\",revoked_at AS \"revokedAt\" FROM nodaltra_devices WHERE tenant_id=$1 AND location_id=$2 ORDER BY registered_at DESC LIMIT 200",
      [authorization.tenantId, authorization.locationId]
    );
    return result.rows;
  });
  return context.json({ devices });
});

app.post("/api/devices/register", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 8 * 1024));
  const device = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "platform.organization.manage", async (client, authorization) => {
    const deviceId = body.deviceId;
    if (typeof deviceId !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,79}$/.test(deviceId)) {
      throw new DeviceRegistryError("INVALID_DEVICE", "El identificador del dispositivo no es válido.");
    }
    const prior = await client.query(
      "SELECT status,location_id FROM nodaltra_devices WHERE tenant_id=$1 AND device_id=$2 FOR UPDATE",
      [authorization.tenantId, deviceId]
    );
    if (prior.rowCount) {
      if (prior.rows[0].location_id !== authorization.locationId) throw new DeviceRegistryError("DEVICE_SCOPE_CONFLICT", "El dispositivo ya está asociado a otra sucursal.", 409);
      if (prior.rows[0].status === "revoked") throw new DeviceRegistryError("DEVICE_REVOKED", "Un dispositivo revocado requiere un nuevo identificador.", 409);
      return { deviceId, status: "active", alreadyRegistered: true };
    }
    await client.query(
      "INSERT INTO nodaltra_devices(tenant_id,device_id,location_id,status) VALUES($1,$2,$3,'active')",
      [authorization.tenantId, deviceId, authorization.locationId]
    );
    return { deviceId, status: "active", alreadyRegistered: false };
  });
  return context.json({ ok: true, ...device }, device.alreadyRegistered ? 200 : 201);
});

app.post("/api/devices/:deviceId/revoke", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const device = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "platform.organization.manage", async (client, authorization) => {
    const deviceId = context.req.param("deviceId");
    const result = await client.query(
      "UPDATE nodaltra_devices SET status='revoked',revoked_at=now() WHERE tenant_id=$1 AND location_id=$2 AND device_id=$3 AND status='active' RETURNING device_id",
      [authorization.tenantId, authorization.locationId, deviceId]
    );
    if (!result.rowCount) throw new DeviceRegistryError("DEVICE_NOT_ACTIVE", "No existe un dispositivo activo en esta sucursal.", 404);
    return { deviceId, status: "revoked" };
  });
  return context.json({ ok: true, ...device });
});

app.post("/api/catalog/sync", async context => {
  const env = context.env || {};
  const tenantId = env.CATALOG_SYNC_TENANT_ID;
  const locationId = env.CATALOG_SYNC_LOCATION_ID;
  if (!tenantId || !locationId || !env.CATALOG_SYNC_SECRET) {
    throw new CatalogSyncError("SYNC_NOT_CONFIGURED", "La sincronización del catálogo no está configurada.", 503);
  }
  const raw = await readBodyText(context, 1024 * 1024);
  const result = await applyCatalogSnapshot(getPool(env), {
    tenantId, locationId, rawBody: raw,
    timestamp: context.req.header("x-catalog-timestamp"),
    signature: context.req.header("x-catalog-signature"),
    secret: env.CATALOG_SYNC_SECRET
  });
  return context.json({ ok: true, ...result });
});

export async function runScheduledKitchenProjection(env) {
  if (!env?.HYPERDRIVE?.connectionString || !env.NODALTRA_TENANT_ID || !env.NODALTRA_LOCATION_ID) {
    return { skipped: true, reason: "SCHEDULE_SCOPE_NOT_CONFIGURED" };
  }
  const pool = getPool(env);
  const scope = { tenantId: env.NODALTRA_TENANT_ID, locationId: env.NODALTRA_LOCATION_ID };
  return publishOutboxBatch(pool, {
    context: scope,
    workerId: "nodaltra-cron-" + randomUUID(),
    limit: 20,
    leaseSeconds: 60,
    maxAttempts: 12,
    topics: ["order.accept"],
    deliver: (event, metadata) => deliverKitchenOutboxEvent(pool, {
      context: scope, event, topic: metadata.topic
    })
  });
}

export default {
  async fetch(request, env, executionContext) {
    const pathname = new URL(request.url).pathname;
    if (pathname.startsWith("/api/") || pathname === "/healthz" || pathname === "/readyz") {
      return app.fetch(request, env, executionContext);
    }
    if (env?.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Not Found", { status: 404, headers: { "cache-control": "no-store" } });
  },
  scheduled(_controller, env, executionContext) {
    executionContext.waitUntil(runScheduledKitchenProjection(env).catch(error => {
      console.error(JSON.stringify({ event: "kitchen_projection_failed", code: error?.code || "ERROR" }));
    }));
  }
};