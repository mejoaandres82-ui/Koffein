import { Hono } from "hono";
import { randomUUID, createHash } from "node:crypto";
import { createPgPool, withTransaction, checkDatabase } from "./db.mjs";
import { AuthError, login, logout, readAccessToken, readRefreshToken, refresh, requireOrigin, requireUser, requireVerifiedEmail, verifyAccessToken } from "./auth.mjs";
import { AuthorizationError, authorizeScope, getUserScopes } from "./authorization.mjs";
import { HttpInputError, errorResponse, readBodyText, readJson, scopeHeaders } from "./http.mjs";
import { readKitchenOverview } from "./kitchen.mjs";
import economicNetworkApi from "./economic-network.mjs";
import { readAgroEconomicIntelligence } from "./agro-economic-intelligence.mjs";
import { readAgroLivestockIntelligence } from "./agro-livestock-intelligence.mjs";
import { executeCommandIngress } from "../../../apps/koffein-control/command-ingress.mjs";
import { createOrderSubmitHandler } from "../../../packages/nodaltra-postgres-command-ledger/src/order-submit.mjs";
import { createOrderAcceptHandler } from "../../../packages/nodaltra-postgres-command-ledger/src/order-accept.mjs";
import { createKitchenTicketLifecycleHandler } from "../../../packages/nodaltra-postgres-command-ledger/src/kitchen-ticket-lifecycle.mjs";
import { DeviceRegistryError } from "../../../packages/nodaltra-postgres-command-ledger/src/device-registry.mjs";
import { applyCatalogSnapshot, CatalogSyncError } from "../../../packages/nodaltra-postgres-command-ledger/src/catalog-sync.mjs";
import { publishOutboxBatch } from "../../../packages/nodaltra-postgres-command-ledger/src/outbox-publisher.mjs";
import { deliverKitchenOutboxEvent } from "../../../packages/nodaltra-postgres-command-ledger/src/kitchen-outbox-worker.mjs";
import { createInventoryItem, setProductRecipe, recordInventoryMovement, readInventoryOverview } from "../../../packages/nodaltra-postgres-command-ledger/src/inventory.mjs";
import { createInvitation, listInvitations, revokeInvitation, acceptInvitation } from "../../../packages/nodaltra-postgres-command-ledger/src/invitations.mjs";
import { readManagedCatalog, setCatalogSourceMode, createCatalogItem, updateCatalogItem } from "../../../packages/nodaltra-postgres-command-ledger/src/catalog-management.mjs";
import { assertBusinessModelModule, listBusinessModels, resolveBusinessModel } from "../../../packages/nodaltra-business-models/src/index.mjs";

const SECURITY_HEADERS = {
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()"
};

function rateLimitResponse(context, status, code, message, retryAfter) {
  return context.json({ error: code, message, requestId: context.get("requestId") || null }, status, {
    ...SECURITY_HEADERS,
    "x-request-id": context.get("requestId") || "unavailable",
    ...(retryAfter ? { "retry-after": String(retryAfter) } : {})
  });
}

async function enforceEdgeRateLimit(context, bindingName, keyPrefix) {
  const limiter = context.env?.[bindingName];
  if (!limiter || typeof limiter.limit !== "function") return null;

  // cf-connecting-ip is supplied by Cloudflare at the edge. Never trust a
  // client-controlled X-Forwarded-For value for rate-limit identity.
  const clientIp = context.req.header("cf-connecting-ip") || "unknown-client";
  try {
    const decision = await limiter.limit({ key: keyPrefix + ":" + clientIp });
    if (decision?.success) return null;
    return rateLimitResponse(
      context, 429, "RATE_LIMITED",
      "Demasiados intentos. Espera antes de volver a intentarlo.", 60
    );
  } catch {
    // Fail closed for protected write/auth paths if the configured limiter
    // cannot be evaluated. Missing bindings are tolerated only for local tests.
    return rateLimitResponse(
      context, 503, "RATE_LIMIT_UNAVAILABLE",
      "La protección temporal no está disponible. Intenta más tarde.", 30
    );
  }
}

export const app = new Hono();

app.use("*", async (context, next) => {
  const requestId = randomUUID();
  const startedAt = Date.now();
  const method = context.req.method.toUpperCase();
  const path = context.req.path;
  let status = null;
  let errorCode = null;
  context.set("requestId", requestId);

  const safePath = path
    .replace(/^\/api\/devices\/[^/]+\/revoke$/, "/api/devices/:deviceId/revoke")
    .replace(/^\/api\/members\/[^/]+\/suspend$/, "/api/members/:membershipId/suspend")
    .replace(/^\/api\/members\/invitations\/[^/]+\/revoke$/, "/api/members/invitations/:invitationId/revoke")
    .replace(/^\/api\/catalog\/items\/[^/]+$/, "/api/catalog/items/:itemId")
    .replace(/^\/api\/economic\/(suppliers|purchase-orders|routes|shipments|payments|marketplace\/orders)\/[^/]+(?:\/[^/]+)?$/, "/api/economic/:resource/:id");

  try {
    // Apply abuse controls independently of Origin: non-browser clients can
    // omit or forge Origin, so it must never be the rate-limit gate.
    if (method === "POST") {
      let bindingName = null;
      let keyPrefix = null;
      if (path === "/api/auth/login") {
        bindingName = "AUTH_LOGIN_LIMITER";
        keyPrefix = "auth-login";
      } else if (
        path === "/api/commands" ||
        path === "/api/platform/bootstrap" ||
        path === "/api/platform/business-model-profile" ||
        path === "/api/devices/register" ||
        path.startsWith("/api/inventory/") ||
        path.startsWith("/api/catalog/") ||
        path.startsWith("/api/economic/") ||
        path.startsWith("/api/members/invitations") ||
        /^\/api\/devices\/[^/]+\/revoke$/.test(path)
      ) {
        bindingName = "MUTATION_LIMITER";
        keyPrefix = "mutations";
      }
      if (bindingName) {
        const limited = await enforceEdgeRateLimit(context, bindingName, keyPrefix);
        if (limited) {
          status = limited.status;
          return limited;
        }
      }
    }

    await next();
    status = context.res.status;
  } catch (error) {
    errorCode = typeof error?.code === "string" ? error.code : "INTERNAL_ERROR";
    status = Number.isInteger(error?.status) ? error.status : 500;
    throw error;
  } finally {
    console.log(JSON.stringify({
      event: "http_request",
      requestId,
      method,
      path: safePath,
      status: status ?? context.res.status,
      durationMs: Date.now() - startedAt,
      ...(errorCode ? { errorCode } : {})
    }));
  }

  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (name === "cache-control" && !context.req.path.startsWith("/api/")) continue;
    context.header(name, value);
  }
  context.header("x-request-id", requestId);
});

app.onError((error, context) => errorResponse(context, error));
app.route("/api/economic", economicNetworkApi);

// Official INEGI/SIAP/SNIIM reference intelligence. Read-only for tenant users.
app.get("/api/agro/economic-intelligence", async context => {
  const user = await requireUser(context, context.env || {});
  const stateCode = String(context.req.query("state") || "MX-QRO").trim().toUpperCase();
  if (!/^MX-[A-Z]{3}$/.test(stateCode)) {
    throw new HttpInputError("INVALID_STATE_CODE", "Usa una clave geográfica con formato MX-XXX.");
  }
  const intelligence = await withAuthorizedScope(
    context.env || {},
    user,
    scopeHeaders(context),
    "operations.read",
    client => readAgroEconomicIntelligence(client, { stateCode })
  );
  return context.json(intelligence);
});

// SIAP livestock production, producer/consumer price indicators and official sources.
app.get("/api/agro/livestock", async context => {
  const user = await requireUser(context, context.env || {});
  const stateCode = String(context.req.query("state") || "MX-QRO").trim().toUpperCase();
  const municipalityCode = String(context.req.query("municipality") || "").trim();
  if (!/^MX-[A-Z]{3}$/.test(stateCode)) {
    throw new HttpInputError("INVALID_STATE_CODE", "Usa una clave geográfica con formato MX-XXX.");
  }
  if (municipalityCode && !/^\d{2}-\d{3}$/.test(municipalityCode)) {
    throw new HttpInputError("INVALID_MUNICIPALITY_CODE", "Usa una clave municipal con formato EE-MMM.");
  }
  const intelligence = await withAuthorizedScope(
    context.env || {},
    user,
    scopeHeaders(context),
    "operations.read",
    client => readAgroLivestockIntelligence(client, { stateCode, municipalityCode: municipalityCode || null })
  );
  return context.json(intelligence);
});


const getPool = env => createPgPool(env);

async function assertTenantModule(client, tenantId, moduleCode) {
  const result = await client.query(
    "SELECT profile_json FROM nodaltra_business_model_profiles WHERE tenant_id=$1",
    [tenantId]
  );
  return assertBusinessModelModule(result.rows[0]?.profile_json ?? null, moduleCode);
}

async function withAuthorizedScope(env, user, scope, permission, handler, requiredModule = null) {
  if (!scope.tenantId || !scope.locationId) {
    throw new AuthorizationError("SCOPE_REQUIRED", "Selecciona una organización y sucursal antes de continuar.", 400);
  }
  return withTransaction(getPool(env), async client => {
    const authorization = await authorizeScope(client, {
      userId: user.userId, tenantId: scope.tenantId, locationId: scope.locationId
    }, permission);
    if (requiredModule) await assertTenantModule(client, authorization.tenantId, requiredModule);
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

app.get("/api/platform/business-model-profile", async context => {
  const user = await requireUser(context, context.env || {});
  const result = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "operations.read", async (client, authorization) => {
    const profile = await client.query(
      "SELECT schema_version AS \"schemaVersion\",industry_code AS \"industryCode\",organization_structure AS \"organizationStructure\",revision,profile_json AS profile,\"updated_by\" AS \"updatedBy\",updated_at AS \"updatedAt\" FROM nodaltra_business_model_profiles WHERE tenant_id=$1",
      [authorization.tenantId]
    );
    const row = profile.rows[0] || null;
    return {
      configured: Boolean(row),
      revision: row ? Number(row.revision) : 0,
      profile: row ? {
        schemaVersion: row.schemaVersion,
        industryCode: row.industryCode,
        organizationStructure: row.organizationStructure,
        revision: Number(row.revision),
        profile: row.profile,
        updatedBy: row.updatedBy,
        updatedAt: row.updatedAt
      } : null
    };
  });
  return context.json({ ...result, models: listBusinessModels() });
});

app.post("/api/platform/business-model-profile", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 8 * 1024));
  if (!Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0) {
    throw new HttpInputError("INVALID_PROFILE_REVISION", "Se requiere la revisión actual del modelo de negocio.");
  }

  const resolved = resolveBusinessModel({
    industryCode: body.industryCode,
    organizationStructure: body.organizationStructure,
    enabledModules: body.enabledModules,
    settings: body.settings
  });

  const result = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "platform.organization.manage", async (client, authorization) => {
    const prior = await client.query(
      "SELECT revision FROM nodaltra_business_model_profiles WHERE tenant_id=$1 FOR UPDATE",
      [authorization.tenantId]
    );
    let revision = body.expectedRevision + 1;

    if (prior.rowCount) {
      const currentRevision = Number(prior.rows[0].revision);
      if (!Number.isSafeInteger(currentRevision) || currentRevision !== body.expectedRevision) {
        throw new HttpInputError("PROFILE_VERSION_CONFLICT", "El modelo cambió desde que abriste esta configuración. Actualiza los datos antes de guardar.", 409);
      }
      const updated = await client.query(
        "UPDATE nodaltra_business_model_profiles SET schema_version=$2,industry_code=$3,organization_structure=$4,revision=$5,profile_json=$6::jsonb,updated_by=$7,updated_at=now() WHERE tenant_id=$1 AND revision=$8 RETURNING revision",
        [authorization.tenantId,resolved.schemaVersion,resolved.industryCode,resolved.organizationStructure,revision,JSON.stringify(resolved),user.userId,currentRevision]
      );
      if (!updated.rowCount) throw new HttpInputError("PROFILE_VERSION_CONFLICT", "El modelo cambió en otra sesión. Actualiza antes de guardar.", 409);
    } else {
      if (body.expectedRevision !== 0) {
        throw new HttpInputError("PROFILE_VERSION_CONFLICT", "El modelo todavía no existe o fue creado en otra sesión. Actualiza antes de guardar.", 409);
      }
      const inserted = await client.query(
        "INSERT INTO nodaltra_business_model_profiles(tenant_id,schema_version,industry_code,organization_structure,revision,profile_json,updated_by) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7) ON CONFLICT(tenant_id) DO NOTHING RETURNING revision",
        [authorization.tenantId,resolved.schemaVersion,resolved.industryCode,resolved.organizationStructure,revision,JSON.stringify(resolved),user.userId]
      );
      if (!inserted.rowCount) throw new HttpInputError("PROFILE_VERSION_CONFLICT", "El modelo fue creado en otra sesión. Actualiza antes de guardar.", 409);
    }

    await client.query(
      "INSERT INTO nodaltra_business_model_profile_revisions(tenant_id,revision,schema_version,profile_json,changed_by) VALUES($1,$2,$3,$4::jsonb,$5)",
      [authorization.tenantId,revision,resolved.schemaVersion,JSON.stringify(resolved),user.userId]
    );
    return { revision, profile: resolved };
  });

  return context.json({ ok: true, ...result });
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
  const roles = [
    { roleId, code: "owner", name: "Propietario", permissions: ["operations.read", "operations.manage", "team.manage", "platform.organization.manage", "catalog.manage", "procurement.read", "procurement.manage", "logistics.read", "logistics.manage", "finance.read", "finance.manage", "b2b.read", "b2b.manage"] },
    { roleId: randomUUID(), code: "manager", name: "Gerente", permissions: ["operations.read", "operations.manage", "team.manage", "catalog.manage", "procurement.read", "procurement.manage", "logistics.read", "logistics.manage", "finance.read", "finance.manage", "b2b.read", "b2b.manage"] },
    { roleId: randomUUID(), code: "operator", name: "Operador", permissions: ["operations.read", "operations.manage", "procurement.read", "logistics.read", "finance.read", "b2b.read"] },
    { roleId: randomUUID(), code: "viewer", name: "Solo lectura", permissions: ["operations.read", "procurement.read", "logistics.read", "finance.read", "b2b.read"] }
  ];
  await withTransaction(getPool(context.env || {}), async client => {
    await client.query("SELECT set_config('app.user_id',$1,true)", [user.userId]);
    const state = await client.query("SELECT bootstrapped_at FROM nodaltra_platform_state WHERE singleton_id=1 FOR UPDATE");
    if (!state.rowCount || state.rows[0].bootstrapped_at) {
      throw new AuthError("PLATFORM_ALREADY_BOOTSTRAPPED", "La configuración inicial ya fue completada.", 409);
    }
    await client.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [tenantId, locationId]);
    await client.query("INSERT INTO nodaltra_tenants(tenant_id,name,status) VALUES($1,$2,'active')", [tenantId, tenantName]);
    await client.query("INSERT INTO nodaltra_locations(tenant_id,location_id,name,status) VALUES($1,$2,$3,'active')", [tenantId, locationId, locationName]);
    await client.query("INSERT INTO nodaltra_catalog_control(tenant_id,location_id,source_mode) VALUES($1,$2,'manual')", [tenantId, locationId]);
    await client.query(
      "INSERT INTO nodaltra_memberships(tenant_id,membership_id,user_id,email,display_name,status) VALUES($1,$2,$3,$4,$5,'active')",
      [tenantId, membershipId, user.userId, user.email, user.displayName]
    );
    for (const role of roles) {
      await client.query(
        "INSERT INTO nodaltra_roles(tenant_id,role_id,code,name,is_system) VALUES($1,$2,$3,$4,true)",
        [tenantId,role.roleId,role.code,role.name]
      );
      for (const code of role.permissions) {
        await client.query(
          "INSERT INTO nodaltra_role_permissions(tenant_id,role_id,permission_code) VALUES($1,$2,$3)",
          [tenantId,role.roleId,code]
        );
      }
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
    authorizeCommand: async (client, commandContext, envelope) => {
      await authorizeScope(client, {
        userId: commandContext.userId,
        tenantId: commandContext.tenantId,
        locationId: commandContext.locationId
      }, "operations.manage");
      const commandType = envelope.commandType;
      const requiredModule = typeof commandType === "string" && commandType.startsWith("kitchen.ticket.")
        ? "kitchen_kds"
        : "orders_basic";
      await assertTenantModule(client, commandContext.tenantId, requiredModule);
      if (commandType === "order.accept") {
        await assertTenantModule(client, commandContext.tenantId, "inventory_ingredient_ledger");
      }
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
  }, "kitchen_kds");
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


function publicMenuTokenHash(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}
function validPublicMenuSlug(value) {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]{2,47}$/.test(value);
}
function requirePublicMenuOrigin(context, env) {
  const origin = context.req.header("origin");
  let expected = "";
  try { expected = new URL(env?.KOFFEIN_MENU_URL || "").origin; } catch {}
  if (!expected || origin !== expected) throw new AuthorizationError("PUBLIC_MENU_ORIGIN_REJECTED", "El origen del menú QR no está autorizado.", 403);
}

app.get("/api/public/menus/:slug", async context => {
  const slug = context.req.param("slug");
  if (!validPublicMenuSlug(slug)) throw new HttpInputError("INVALID_PUBLIC_MENU_SLUG", "El identificador del menú no es válido.");
  const pool = getPool(context.env || {});
  const access = await withTransaction(pool, async client => {
    const result = await client.query("SELECT tenant_id AS \"tenantId\",location_id AS \"locationId\" FROM nodaltra_public_menu_access WHERE public_slug=$1 AND enabled=true", [slug]);
    return result.rows[0] || null;
  });
  if (!access) throw new AuthorizationError("PUBLIC_MENU_NOT_FOUND", "Este menú no está disponible.", 404);
  const products = await withTransaction(pool, async client => {
    await client.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [access.tenantId, access.locationId]);
    await assertTenantModule(client, access.tenantId, "catalog_basic");
    const result = await client.query(
      "SELECT item_id AS \"productId\",name,category,description,station,price_minor AS \"priceMinor\",currency,status FROM nodaltra_catalog_items WHERE tenant_id=$1 AND location_id=$2 AND status='active' ORDER BY category,name LIMIT 500",
      [access.tenantId, access.locationId]
    );
    return result.rows;
  });
  return context.json({ slug, currency: products[0]?.currency || "MXN", products });
});

app.post("/api/public/menus/:slug/orders", async context => {
  const limited = await enforceEdgeRateLimit(context, "MUTATION_LIMITER", "public-menu-order");
  if (limited) return limited;
  requirePublicMenuOrigin(context, context.env || {});
  const slug = context.req.param("slug");
  if (!validPublicMenuSlug(slug)) throw new HttpInputError("INVALID_PUBLIC_MENU_SLUG", "El identificador del menú no es válido.");
  const body = ensureBodyObject(await readJson(context, 16 * 1024));
  const token = context.req.header("x-menu-access-token") || "";
  if (!/^[a-f0-9]{64}$/i.test(token)) throw new AuthorizationError("PUBLIC_MENU_TOKEN_INVALID", "El enlace de pedido no es válido.", 403);
  const pool = getPool(context.env || {});
  const access = await withTransaction(pool, async client => {
    const result = await client.query(
      "SELECT tenant_id AS \"tenantId\",location_id AS \"locationId\",device_id AS \"deviceId\",access_token_hash AS \"tokenHash\" FROM nodaltra_public_menu_access WHERE public_slug=$1 AND enabled=true",
      [slug]
    );
    const row = result.rows[0];
    if (!row || !constantTimeEqual(publicMenuTokenHash(token), row.tokenHash)) {
      throw new AuthorizationError("PUBLIC_MENU_TOKEN_INVALID", "El enlace de pedido no es válido o fue revocado.", 403);
    }
    await client.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [row.tenantId, row.locationId]);
    await assertTenantModule(client, row.tenantId, "orders_basic");
    return row;
  });
  const orderType = body.orderType || (typeof body.tableReference === "string" && body.tableReference.trim() ? "dine_in" : "pickup");
  if (!["dine_in","pickup"].includes(orderType)) throw new HttpInputError("INVALID_PUBLIC_ORDER_TYPE", "El pedido QR solo admite consumo en local o para llevar.");
  if (typeof body.requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)) {
    throw new HttpInputError("INVALID_PUBLIC_ORDER_REQUEST", "Se requiere un identificador de pedido válido.");
  }
  if (typeof body.occurredAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(body.occurredAt) || Number.isNaN(Date.parse(body.occurredAt))) {
    throw new HttpInputError("INVALID_PUBLIC_ORDER_REQUEST", "La fecha de pedido no es válida.");
  }
  const envelope = {
    schemaVersion: 1, requestId: body.requestId, deviceId: access.deviceId,
    aggregateType: "order", aggregateId: body.requestId, expectedVersion: 0,
    commandType: "order.submit", occurredAt: body.occurredAt,
    payload: {
      items: body.items, channel: "menu_qr", orderType,
      tableReference: typeof body.tableReference === "string" ? body.tableReference.trim() : "",
      notes: typeof body.notes === "string" ? body.notes.trim() : ""
    }
  };
  const result = await executeCommandIngress({
    pool,
    context: { userId: "public-menu:" + body.requestId, tenantId: access.tenantId, locationId: access.locationId },
    body: envelope,
    handlers: { "order.submit": createOrderSubmitHandler() }
  });
  return context.json({ ok: true, order: result.data, requestId: result.requestId, replayed: result.replayed === true }, result.outcome === "accepted" ? 201 : 409);
});

app.get("/api/catalog/manage", async context => {
  const user = await requireUser(context, context.env || {});
  const catalog = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => readManagedCatalog(client, authorization), "catalog_basic");
  return context.json(catalog);
});


app.get("/api/catalog/public-access", async context => {
  const user = await requireUser(context, context.env || {});
  const access = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => {
    const result = await client.query(
      "SELECT public_slug AS \"publicSlug\",enabled,created_at AS \"createdAt\" FROM nodaltra_public_menu_access WHERE tenant_id=$1 AND location_id=$2",
      [authorization.tenantId, authorization.locationId]
    );
    return result.rows[0] || null;
  }, "catalog_basic");
  return context.json({ access });
});

app.post("/api/catalog/public-access", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 4 * 1024));
  if (!validPublicMenuSlug(body.slug)) throw new HttpInputError("INVALID_PUBLIC_MENU_SLUG", "Usa un identificador de 3 a 48 caracteres: letras minúsculas, números y guiones.");
  const tokenBytes = new Uint8Array(32);
  crypto.getRandomValues(tokenBytes);
  const token = Array.from(tokenBytes, value => value.toString(16).padStart(2, "0")).join("");
  const tokenHash = publicMenuTokenHash(token);
  const deviceId = "public-menu-" + randomUUID();
  try {
    await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => {
      const prior = await client.query("SELECT device_id FROM nodaltra_public_menu_access WHERE tenant_id=$1 AND location_id=$2 FOR UPDATE", [authorization.tenantId, authorization.locationId]);
      if (prior.rowCount) await client.query("UPDATE nodaltra_devices SET status='revoked',revoked_at=now() WHERE tenant_id=$1 AND location_id=$2 AND device_id=$3 AND status='active'", [authorization.tenantId, authorization.locationId, prior.rows[0].device_id]);
      await client.query("INSERT INTO nodaltra_devices(tenant_id,device_id,location_id,status) VALUES($1,$2,$3,'active')", [authorization.tenantId, deviceId, authorization.locationId]);
      await client.query(
        "INSERT INTO nodaltra_public_menu_access(tenant_id,location_id,public_slug,access_token_hash,device_id,enabled,updated_at) VALUES($1,$2,$3,$4,$5,true,now()) " +
        "ON CONFLICT(tenant_id,location_id) DO UPDATE SET public_slug=EXCLUDED.public_slug,access_token_hash=EXCLUDED.access_token_hash,device_id=EXCLUDED.device_id,enabled=true,updated_at=now()",
        [authorization.tenantId, authorization.locationId, body.slug, tokenHash, deviceId]
      );
    }, "catalog_basic");
  } catch (error) {
    if (error?.code === "23505") throw new AuthorizationError("PUBLIC_MENU_SLUG_IN_USE", "Ese identificador ya está asignado a otra sucursal.", 409);
    throw error;
  }
  const baseUrl = String(context.env?.KOFFEIN_MENU_URL || "").replace(/\/+$/, "");
  if (!baseUrl) throw new HttpInputError("PUBLIC_MENU_URL_NOT_CONFIGURED", "Falta configurar KOFFEIN_MENU_URL en el Worker.", 503);
  const menuUrl = new URL(baseUrl);
  menuUrl.searchParams.set("menu", body.slug);
  menuUrl.searchParams.set("access", token);
  return context.json({ ok: true, slug: body.slug, enabled: true, menuUrl: menuUrl.toString() }, 201);
});

app.post("/api/catalog/public-access/revoke", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const result = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => {
    const prior = await client.query("SELECT device_id FROM nodaltra_public_menu_access WHERE tenant_id=$1 AND location_id=$2 FOR UPDATE", [authorization.tenantId, authorization.locationId]);
    if (!prior.rowCount) return { revoked: false };
    await client.query("UPDATE nodaltra_public_menu_access SET enabled=false,updated_at=now() WHERE tenant_id=$1 AND location_id=$2", [authorization.tenantId, authorization.locationId]);
    await client.query("UPDATE nodaltra_devices SET status='revoked',revoked_at=now() WHERE tenant_id=$1 AND location_id=$2 AND device_id=$3 AND status='active'", [authorization.tenantId, authorization.locationId, prior.rows[0].device_id]);
    return { revoked: true };
  }, "catalog_basic");
  return context.json({ ok: true, ...result });
});

app.post("/api/catalog/import-menu", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 256 * 1024));
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 500) throw new HttpInputError("INVALID_MENU_IMPORT", "El catálogo debe incluir de 1 a 500 productos.");
  const result = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => {
    let imported = 0, existing = 0;
    for (const item of body.items) {
      if (!item || typeof item !== "object" || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(item.productId || "") ||
          typeof item.name !== "string" || !item.name.trim() || item.name.trim().length > 180 ||
          typeof item.category !== "string" || !item.category.trim() || item.category.length > 80 ||
          typeof item.description !== "string" || item.description.length > 1200 ||
          !Number.isSafeInteger(item.priceMinor) || item.priceMinor < 0 ||
          !["bar","kitchen","none"].includes(item.station)) {
        throw new HttpInputError("INVALID_MENU_IMPORT_ITEM", "Un platillo del catálogo no cumple los límites permitidos.");
      }
      const inserted = await client.query(
        "INSERT INTO nodaltra_catalog_items(tenant_id,location_id,item_id,name,category,description,station,price_minor,currency,status,catalog_version,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'MXN','draft','menu-v15',now()) ON CONFLICT(tenant_id,location_id,item_id) DO NOTHING RETURNING item_id",
        [authorization.tenantId, authorization.locationId, item.productId, item.name.trim(), item.category.trim(), item.description.trim(), item.station, item.priceMinor]
      );
      if (inserted.rowCount) imported += 1; else existing += 1;
    }
    return { imported, existing, total: body.items.length, importedAs: "draft" };
  }, "catalog_basic");
  return context.json({ ok: true, ...result });
});

app.post("/api/catalog/source-mode", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 4 * 1024));
  const result = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => setCatalogSourceMode(client, { ...authorization, sourceMode: body.sourceMode }), "catalog_basic");
  return context.json({ ok: true, ...result });
});

app.post("/api/catalog/items", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 8 * 1024));
  const item = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => createCatalogItem(client, { ...authorization, itemId: randomUUID(), input: body }), "catalog_basic");
  return context.json({ ok: true, item }, 201);
});

app.put("/api/catalog/items/:itemId", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 8 * 1024));
  const item = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => updateCatalogItem(client, { ...authorization, itemId: context.req.param("itemId"), input: body }), "catalog_basic");
  return context.json({ ok: true, item });
});
app.get("/api/catalog/items", async context => {
  const user = await requireUser(context, context.env || {});
  const items = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "operations.read", async (client, authorization) => {
    const result = await client.query(
      "SELECT item_id AS \"productId\",name,category,description,station,price_minor AS \"priceMinor\",currency,catalog_version AS \"catalogVersion\" FROM nodaltra_catalog_items WHERE tenant_id=$1 AND location_id=$2 AND status='active' ORDER BY category,name LIMIT 500",
      [authorization.tenantId, authorization.locationId]
    );
    return result.rows;
  }, "catalog_basic");
  return context.json({ items });
});

app.get("/api/members/roles", async context => {
  const user = await requireUser(context, context.env || {});
  const roles = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "team.manage", async (client, authorization) => {
    const result = await client.query(
      "SELECT r.role_id AS \"roleId\",r.code,r.name,COALESCE(array_agg(rp.permission_code) FILTER (WHERE rp.permission_code IS NOT NULL),'{}') AS permissions " +
      "FROM nodaltra_roles r LEFT JOIN nodaltra_role_permissions rp ON rp.tenant_id=r.tenant_id AND rp.role_id=r.role_id " +
      "WHERE r.tenant_id=$1 GROUP BY r.role_id,r.code,r.name,r.is_system ORDER BY r.is_system DESC,r.name",
      [authorization.tenantId]
    );
    return result.rows;
  });
  return context.json({ roles });
});

app.get("/api/members", async context => {
  const user = await requireUser(context, context.env || {});
  const members = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "team.manage", async (client, authorization) => {
    const canManageTenant = authorization.permissions.includes("platform.organization.manage");
    const result = await client.query(
      "SELECT * FROM public.nodaltra_list_members($1,$2,$3,$4,$5)",
      [authorization.tenantId,authorization.locationId,user.userId,canManageTenant,200]
    );
    return result.rows;
  });
  return context.json({ members });
});

app.post("/api/members/:membershipId/suspend", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const membershipId = context.req.param("membershipId");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(membershipId)) {
    throw new HttpInputError("INVALID_MEMBERSHIP_ID", "El identificador del miembro no es válido.");
  }
  const result = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "platform.organization.manage", async (client, authorization) => {
    try {
      const suspended = await client.query(
        "SELECT public.nodaltra_suspend_member($1,$2,$3,$4) AS \"membershipId\"",
        [authorization.tenantId,authorization.locationId,user.userId,context.req.param("membershipId")]
      );
      return suspended.rows[0];
    } catch (error) {
      if (error?.code === "P0002") throw new AuthorizationError("MEMBER_NOT_FOUND","El miembro no existe o ya está suspendido.",404);
      if (error?.code === "23514") throw new AuthorizationError("LAST_OWNER_PROTECTED","No se puede suspender al último propietario activo.",409);
      if (error?.code === "42501") throw new AuthorizationError("MEMBER_SUSPENSION_DENIED","No se puede suspender esta cuenta.",403);
      throw error;
    }
  });
  return context.json({ ok: true, ...result });
});

app.get("/api/members/invitations", async context => {
  const user = await requireUser(context, context.env || {});
  const invitations = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "team.manage", async (client, authorization) => {
    return listInvitations(client, { ...authorization, canManageTenant: authorization.permissions.includes("platform.organization.manage") });
  });
  return context.json({ invitations });
});

app.post("/api/members/invitations", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 8 * 1024));
  const invitation = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "team.manage", async (client, authorization) => {
    if (body.scopeType && !["tenant","location"].includes(body.scopeType)) throw new HttpInputError("INVALID_INVITATION_SCOPE", "El alcance de invitación no es válido.");
    const scopeType = body.scopeType === "tenant" ? "tenant" : "location";
    if (scopeType === "tenant" && !authorization.permissions.includes("platform.organization.manage")) {
      throw new AuthorizationError("PERMISSION_DENIED", "Solo un administrador de la organización puede invitar a todo el tenant.", 403);
    }
    return createInvitation(client, {
      ...authorization,
      userId: user.userId,
      email: body.email,
      roleId: body.roleId,
      scopeType,
      scopeId: scopeType === "tenant" ? "*" : authorization.locationId,
      appOrigin: context.env?.APP_ORIGIN,
      permissions: authorization.permissions
    });
  });
  return context.json({ ok: true, invitation }, 201);
});

app.post("/api/members/invitations/:invitationId/revoke", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const result = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "team.manage", async (client, authorization) => {
    return revokeInvitation(client, {
      tenantId: authorization.tenantId,
      locationId: authorization.locationId,
      canManageTenant: authorization.permissions.includes("platform.organization.manage"),
      invitationId: context.req.param("invitationId")
    });
  });
  return context.json({ ok: true, ...result });
});

app.post("/api/members/invitations/accept", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 8 * 1024));
  if (typeof body.tenantId !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(body.tenantId) ||
      typeof body.locationId !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(body.locationId)) {
    throw new HttpInputError("INVALID_INVITATION_SCOPE", "La organización o sucursal del enlace no es válida.");
  }
  await requireVerifiedEmail(context, context.env || {}, user);
  const accepted = await withTransaction(getPool(context.env || {}), client => acceptInvitation(client, {
    tenantId: body.tenantId,
    locationId: body.locationId,
    userId: user.userId,
    email: user.email,
    displayName: user.displayName,
    token: body.token
  }));
  const scopes = await withTransaction(getPool(context.env || {}), client => getUserScopes(client, user.userId));
  return context.json({ ok: true, ...accepted, scopes });
});

app.get("/api/inventory/overview", async context => {
  const user = await requireUser(context, context.env || {});
  const inventory = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "operations.read", async (client, authorization) => {
    return readInventoryOverview(client, authorization);
  }, "inventory_ingredient_ledger");
  return context.json(inventory);
});


const getPool = env => createPgPool(env);

async function assertTenantModule(client, tenantId, moduleCode) {
  const result = await client.query(
    "SELECT profile_json FROM nodaltra_business_model_profiles WHERE tenant_id=$1",
    [tenantId]
  );
  return assertBusinessModelModule(result.rows[0]?.profile_json ?? null, moduleCode);
}

async function withAuthorizedScope(env, user, scope, permission, handler, requiredModule = null) {
  if (!scope.tenantId || !scope.locationId) {
    throw new AuthorizationError("SCOPE_REQUIRED", "Selecciona una organización y sucursal antes de continuar.", 400);
  }
  return withTransaction(getPool(env), async client => {
    const authorization = await authorizeScope(client, {
      userId: user.userId, tenantId: scope.tenantId, locationId: scope.locationId
    }, permission);
    if (requiredModule) await assertTenantModule(client, authorization.tenantId, requiredModule);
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

app.get("/api/platform/business-model-profile", async context => {
  const user = await requireUser(context, context.env || {});
  const result = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "operations.read", async (client, authorization) => {
    const profile = await client.query(
      "SELECT schema_version AS \"schemaVersion\",industry_code AS \"industryCode\",organization_structure AS \"organizationStructure\",revision,profile_json AS profile,\"updated_by\" AS \"updatedBy\",updated_at AS \"updatedAt\" FROM nodaltra_business_model_profiles WHERE tenant_id=$1",
      [authorization.tenantId]
    );
    const row = profile.rows[0] || null;
    return {
      configured: Boolean(row),
      revision: row ? Number(row.revision) : 0,
      profile: row ? {
        schemaVersion: row.schemaVersion,
        industryCode: row.industryCode,
        organizationStructure: row.organizationStructure,
        revision: Number(row.revision),
        profile: row.profile,
        updatedBy: row.updatedBy,
        updatedAt: row.updatedAt
      } : null
    };
  });
  return context.json({ ...result, models: listBusinessModels() });
});

app.post("/api/platform/business-model-profile", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 8 * 1024));
  if (!Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0) {
    throw new HttpInputError("INVALID_PROFILE_REVISION", "Se requiere la revisión actual del modelo de negocio.");
  }

  const resolved = resolveBusinessModel({
    industryCode: body.industryCode,
    organizationStructure: body.organizationStructure,
    enabledModules: body.enabledModules,
    settings: body.settings
  });

  const result = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "platform.organization.manage", async (client, authorization) => {
    const prior = await client.query(
      "SELECT revision FROM nodaltra_business_model_profiles WHERE tenant_id=$1 FOR UPDATE",
      [authorization.tenantId]
    );
    let revision = body.expectedRevision + 1;

    if (prior.rowCount) {
      const currentRevision = Number(prior.rows[0].revision);
      if (!Number.isSafeInteger(currentRevision) || currentRevision !== body.expectedRevision) {
        throw new HttpInputError("PROFILE_VERSION_CONFLICT", "El modelo cambió desde que abriste esta configuración. Actualiza los datos antes de guardar.", 409);
      }
      const updated = await client.query(
        "UPDATE nodaltra_business_model_profiles SET schema_version=$2,industry_code=$3,organization_structure=$4,revision=$5,profile_json=$6::jsonb,updated_by=$7,updated_at=now() WHERE tenant_id=$1 AND revision=$8 RETURNING revision",
        [authorization.tenantId,resolved.schemaVersion,resolved.industryCode,resolved.organizationStructure,revision,JSON.stringify(resolved),user.userId,currentRevision]
      );
      if (!updated.rowCount) throw new HttpInputError("PROFILE_VERSION_CONFLICT", "El modelo cambió en otra sesión. Actualiza antes de guardar.", 409);
    } else {
      if (body.expectedRevision !== 0) {
        throw new HttpInputError("PROFILE_VERSION_CONFLICT", "El modelo todavía no existe o fue creado en otra sesión. Actualiza antes de guardar.", 409);
      }
      const inserted = await client.query(
        "INSERT INTO nodaltra_business_model_profiles(tenant_id,schema_version,industry_code,organization_structure,revision,profile_json,updated_by) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7) ON CONFLICT(tenant_id) DO NOTHING RETURNING revision",
        [authorization.tenantId,resolved.schemaVersion,resolved.industryCode,resolved.organizationStructure,revision,JSON.stringify(resolved),user.userId]
      );
      if (!inserted.rowCount) throw new HttpInputError("PROFILE_VERSION_CONFLICT", "El modelo fue creado en otra sesión. Actualiza antes de guardar.", 409);
    }

    await client.query(
      "INSERT INTO nodaltra_business_model_profile_revisions(tenant_id,revision,schema_version,profile_json,changed_by) VALUES($1,$2,$3,$4::jsonb,$5)",
      [authorization.tenantId,revision,resolved.schemaVersion,JSON.stringify(resolved),user.userId]
    );
    return { revision, profile: resolved };
  });

  return context.json({ ok: true, ...result });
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
  const roles = [
    { roleId, code: "owner", name: "Propietario", permissions: ["operations.read", "operations.manage", "team.manage", "platform.organization.manage", "catalog.manage", "procurement.read", "procurement.manage", "logistics.read", "logistics.manage", "finance.read", "finance.manage", "b2b.read", "b2b.manage"] },
    { roleId: randomUUID(), code: "manager", name: "Gerente", permissions: ["operations.read", "operations.manage", "team.manage", "catalog.manage", "procurement.read", "procurement.manage", "logistics.read", "logistics.manage", "finance.read", "finance.manage", "b2b.read", "b2b.manage"] },
    { roleId: randomUUID(), code: "operator", name: "Operador", permissions: ["operations.read", "operations.manage", "procurement.read", "logistics.read", "finance.read", "b2b.read"] },
    { roleId: randomUUID(), code: "viewer", name: "Solo lectura", permissions: ["operations.read", "procurement.read", "logistics.read", "finance.read", "b2b.read"] }
  ];
  await withTransaction(getPool(context.env || {}), async client => {
    await client.query("SELECT set_config('app.user_id',$1,true)", [user.userId]);
    const state = await client.query("SELECT bootstrapped_at FROM nodaltra_platform_state WHERE singleton_id=1 FOR UPDATE");
    if (!state.rowCount || state.rows[0].bootstrapped_at) {
      throw new AuthError("PLATFORM_ALREADY_BOOTSTRAPPED", "La configuración inicial ya fue completada.", 409);
    }
    await client.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [tenantId, locationId]);
    await client.query("INSERT INTO nodaltra_tenants(tenant_id,name,status) VALUES($1,$2,'active')", [tenantId, tenantName]);
    await client.query("INSERT INTO nodaltra_locations(tenant_id,location_id,name,status) VALUES($1,$2,$3,'active')", [tenantId, locationId, locationName]);
    await client.query("INSERT INTO nodaltra_catalog_control(tenant_id,location_id,source_mode) VALUES($1,$2,'manual')", [tenantId, locationId]);
    await client.query(
      "INSERT INTO nodaltra_memberships(tenant_id,membership_id,user_id,email,display_name,status) VALUES($1,$2,$3,$4,$5,'active')",
      [tenantId, membershipId, user.userId, user.email, user.displayName]
    );
    for (const role of roles) {
      await client.query(
        "INSERT INTO nodaltra_roles(tenant_id,role_id,code,name,is_system) VALUES($1,$2,$3,$4,true)",
        [tenantId,role.roleId,role.code,role.name]
      );
      for (const code of role.permissions) {
        await client.query(
          "INSERT INTO nodaltra_role_permissions(tenant_id,role_id,permission_code) VALUES($1,$2,$3)",
          [tenantId,role.roleId,code]
        );
      }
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
    authorizeCommand: async (client, commandContext, envelope) => {
      await authorizeScope(client, {
        userId: commandContext.userId,
        tenantId: commandContext.tenantId,
        locationId: commandContext.locationId
      }, "operations.manage");
      const commandType = envelope.commandType;
      const requiredModule = typeof commandType === "string" && commandType.startsWith("kitchen.ticket.")
        ? "kitchen_kds"
        : "orders_basic";
      await assertTenantModule(client, commandContext.tenantId, requiredModule);
      if (commandType === "order.accept") {
        await assertTenantModule(client, commandContext.tenantId, "inventory_ingredient_ledger");
      }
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
  }, "kitchen_kds");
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


function publicMenuTokenHash(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}
function validPublicMenuSlug(value) {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]{2,47}$/.test(value);
}
function requirePublicMenuOrigin(context, env) {
  const origin = context.req.header("origin");
  let expected = "";
  try { expected = new URL(env?.KOFFEIN_MENU_URL || "").origin; } catch {}
  if (!expected || origin !== expected) throw new AuthorizationError("PUBLIC_MENU_ORIGIN_REJECTED", "El origen del menú QR no está autorizado.", 403);
}

app.get("/api/public/menus/:slug", async context => {
  const slug = context.req.param("slug");
  if (!validPublicMenuSlug(slug)) throw new HttpInputError("INVALID_PUBLIC_MENU_SLUG", "El identificador del menú no es válido.");
  const pool = getPool(context.env || {});
  const access = await withTransaction(pool, async client => {
    const result = await client.query("SELECT tenant_id AS \"tenantId\",location_id AS \"locationId\" FROM nodaltra_public_menu_access WHERE public_slug=$1 AND enabled=true", [slug]);
    return result.rows[0] || null;
  });
  if (!access) throw new AuthorizationError("PUBLIC_MENU_NOT_FOUND", "Este menú no está disponible.", 404);
  const products = await withTransaction(pool, async client => {
    await client.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [access.tenantId, access.locationId]);
    await assertTenantModule(client, access.tenantId, "catalog_basic");
    const result = await client.query(
      "SELECT item_id AS \"productId\",name,category,description,station,price_minor AS \"priceMinor\",currency,status FROM nodaltra_catalog_items WHERE tenant_id=$1 AND location_id=$2 AND status='active' ORDER BY category,name LIMIT 500",
      [access.tenantId, access.locationId]
    );
    return result.rows;
  });
  return context.json({ slug, currency: products[0]?.currency || "MXN", products });
});

app.post("/api/public/menus/:slug/orders", async context => {
  const limited = await enforceEdgeRateLimit(context, "MUTATION_LIMITER", "public-menu-order");
  if (limited) return limited;
  requirePublicMenuOrigin(context, context.env || {});
  const slug = context.req.param("slug");
  if (!validPublicMenuSlug(slug)) throw new HttpInputError("INVALID_PUBLIC_MENU_SLUG", "El identificador del menú no es válido.");
  const body = ensureBodyObject(await readJson(context, 16 * 1024));
  const token = context.req.header("x-menu-access-token") || "";
  if (!/^[a-f0-9]{64}$/i.test(token)) throw new AuthorizationError("PUBLIC_MENU_TOKEN_INVALID", "El enlace de pedido no es válido.", 403);
  const pool = getPool(context.env || {});
  const access = await withTransaction(pool, async client => {
    const result = await client.query(
      "SELECT tenant_id AS \"tenantId\",location_id AS \"locationId\",device_id AS \"deviceId\",access_token_hash AS \"tokenHash\" FROM nodaltra_public_menu_access WHERE public_slug=$1 AND enabled=true",
      [slug]
    );
    const row = result.rows[0];
    if (!row || !constantTimeEqual(publicMenuTokenHash(token), row.tokenHash)) {
      throw new AuthorizationError("PUBLIC_MENU_TOKEN_INVALID", "El enlace de pedido no es válido o fue revocado.", 403);
    }
    await client.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [row.tenantId, row.locationId]);
    await assertTenantModule(client, row.tenantId, "orders_basic");
    return row;
  });
  const orderType = body.orderType || (typeof body.tableReference === "string" && body.tableReference.trim() ? "dine_in" : "pickup");
  if (!["dine_in","pickup"].includes(orderType)) throw new HttpInputError("INVALID_PUBLIC_ORDER_TYPE", "El pedido QR solo admite consumo en local o para llevar.");
  if (typeof body.requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)) {
    throw new HttpInputError("INVALID_PUBLIC_ORDER_REQUEST", "Se requiere un identificador de pedido válido.");
  }
  if (typeof body.occurredAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(body.occurredAt) || Number.isNaN(Date.parse(body.occurredAt))) {
    throw new HttpInputError("INVALID_PUBLIC_ORDER_REQUEST", "La fecha de pedido no es válida.");
  }
  const envelope = {
    schemaVersion: 1, requestId: body.requestId, deviceId: access.deviceId,
    aggregateType: "order", aggregateId: body.requestId, expectedVersion: 0,
    commandType: "order.submit", occurredAt: body.occurredAt,
    payload: {
      items: body.items, channel: "menu_qr", orderType,
      tableReference: typeof body.tableReference === "string" ? body.tableReference.trim() : "",
      notes: typeof body.notes === "string" ? body.notes.trim() : ""
    }
  };
  const result = await executeCommandIngress({
    pool,
    context: { userId: "public-menu:" + body.requestId, tenantId: access.tenantId, locationId: access.locationId },
    body: envelope,
    handlers: { "order.submit": createOrderSubmitHandler() }
  });
  return context.json({ ok: true, order: result.data, requestId: result.requestId, replayed: result.replayed === true }, result.outcome === "accepted" ? 201 : 409);
});

app.get("/api/catalog/manage", async context => {
  const user = await requireUser(context, context.env || {});
  const catalog = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => readManagedCatalog(client, authorization), "catalog_basic");
  return context.json(catalog);
});


app.get("/api/catalog/public-access", async context => {
  const user = await requireUser(context, context.env || {});
  const access = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => {
    const result = await client.query(
      "SELECT public_slug AS \"publicSlug\",enabled,created_at AS \"createdAt\" FROM nodaltra_public_menu_access WHERE tenant_id=$1 AND location_id=$2",
      [authorization.tenantId, authorization.locationId]
    );
    return result.rows[0] || null;
  }, "catalog_basic");
  return context.json({ access });
});

app.post("/api/catalog/public-access", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 4 * 1024));
  if (!validPublicMenuSlug(body.slug)) throw new HttpInputError("INVALID_PUBLIC_MENU_SLUG", "Usa un identificador de 3 a 48 caracteres: letras minúsculas, números y guiones.");
  const tokenBytes = new Uint8Array(32);
  crypto.getRandomValues(tokenBytes);
  const token = Array.from(tokenBytes, value => value.toString(16).padStart(2, "0")).join("");
  const tokenHash = publicMenuTokenHash(token);
  const deviceId = "public-menu-" + randomUUID();
  try {
    await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => {
      const prior = await client.query("SELECT device_id FROM nodaltra_public_menu_access WHERE tenant_id=$1 AND location_id=$2 FOR UPDATE", [authorization.tenantId, authorization.locationId]);
      if (prior.rowCount) await client.query("UPDATE nodaltra_devices SET status='revoked',revoked_at=now() WHERE tenant_id=$1 AND location_id=$2 AND device_id=$3 AND status='active'", [authorization.tenantId, authorization.locationId, prior.rows[0].device_id]);
      await client.query("INSERT INTO nodaltra_devices(tenant_id,device_id,location_id,status) VALUES($1,$2,$3,'active')", [authorization.tenantId, deviceId, authorization.locationId]);
      await client.query(
        "INSERT INTO nodaltra_public_menu_access(tenant_id,location_id,public_slug,access_token_hash,device_id,enabled,updated_at) VALUES($1,$2,$3,$4,$5,true,now()) " +
        "ON CONFLICT(tenant_id,location_id) DO UPDATE SET public_slug=EXCLUDED.public_slug,access_token_hash=EXCLUDED.access_token_hash,device_id=EXCLUDED.device_id,enabled=true,updated_at=now()",
        [authorization.tenantId, authorization.locationId, body.slug, tokenHash, deviceId]
      );
    }, "catalog_basic");
  } catch (error) {
    if (error?.code === "23505") throw new AuthorizationError("PUBLIC_MENU_SLUG_IN_USE", "Ese identificador ya está asignado a otra sucursal.", 409);
    throw error;
  }
  const baseUrl = String(context.env?.KOFFEIN_MENU_URL || "").replace(/\/+$/, "");
  if (!baseUrl) throw new HttpInputError("PUBLIC_MENU_URL_NOT_CONFIGURED", "Falta configurar KOFFEIN_MENU_URL en el Worker.", 503);
  const menuUrl = new URL(baseUrl);
  menuUrl.searchParams.set("menu", body.slug);
  menuUrl.searchParams.set("access", token);
  return context.json({ ok: true, slug: body.slug, enabled: true, menuUrl: menuUrl.toString() }, 201);
});

app.post("/api/catalog/public-access/revoke", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const result = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => {
    const prior = await client.query("SELECT device_id FROM nodaltra_public_menu_access WHERE tenant_id=$1 AND location_id=$2 FOR UPDATE", [authorization.tenantId, authorization.locationId]);
    if (!prior.rowCount) return { revoked: false };
    await client.query("UPDATE nodaltra_public_menu_access SET enabled=false,updated_at=now() WHERE tenant_id=$1 AND location_id=$2", [authorization.tenantId, authorization.locationId]);
    await client.query("UPDATE nodaltra_devices SET status='revoked',revoked_at=now() WHERE tenant_id=$1 AND location_id=$2 AND device_id=$3 AND status='active'", [authorization.tenantId, authorization.locationId, prior.rows[0].device_id]);
    return { revoked: true };
  }, "catalog_basic");
  return context.json({ ok: true, ...result });
});

app.post("/api/catalog/import-menu", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 256 * 1024));
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 500) throw new HttpInputError("INVALID_MENU_IMPORT", "El catálogo debe incluir de 1 a 500 productos.");
  const result = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => {
    let imported = 0, existing = 0;
    for (const item of body.items) {
      if (!item || typeof item !== "object" || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(item.productId || "") ||
          typeof item.name !== "string" || !item.name.trim() || item.name.trim().length > 180 ||
          typeof item.category !== "string" || !item.category.trim() || item.category.length > 80 ||
          typeof item.description !== "string" || item.description.length > 1200 ||
          !Number.isSafeInteger(item.priceMinor) || item.priceMinor < 0 ||
          !["bar","kitchen","none"].includes(item.station)) {
        throw new HttpInputError("INVALID_MENU_IMPORT_ITEM", "Un platillo del catálogo no cumple los límites permitidos.");
      }
      const inserted = await client.query(
        "INSERT INTO nodaltra_catalog_items(tenant_id,location_id,item_id,name,category,description,station,price_minor,currency,status,catalog_version,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'MXN','draft','menu-v15',now()) ON CONFLICT(tenant_id,location_id,item_id) DO NOTHING RETURNING item_id",
        [authorization.tenantId, authorization.locationId, item.productId, item.name.trim(), item.category.trim(), item.description.trim(), item.station, item.priceMinor]
      );
      if (inserted.rowCount) imported += 1; else existing += 1;
    }
    return { imported, existing, total: body.items.length, importedAs: "draft" };
  }, "catalog_basic");
  return context.json({ ok: true, ...result });
});

app.post("/api/catalog/source-mode", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 4 * 1024));
  const result = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => setCatalogSourceMode(client, { ...authorization, sourceMode: body.sourceMode }), "catalog_basic");
  return context.json({ ok: true, ...result });
});

app.post("/api/catalog/items", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 8 * 1024));
  const item = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => createCatalogItem(client, { ...authorization, itemId: randomUUID(), input: body }), "catalog_basic");
  return context.json({ ok: true, item }, 201);
});

app.put("/api/catalog/items/:itemId", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 8 * 1024));
  const item = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "catalog.manage", async (client, authorization) => updateCatalogItem(client, { ...authorization, itemId: context.req.param("itemId"), input: body }), "catalog_basic");
  return context.json({ ok: true, item });
});
app.get("/api/catalog/items", async context => {
  const user = await requireUser(context, context.env || {});
  const items = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "operations.read", async (client, authorization) => {
    const result = await client.query(
      "SELECT item_id AS \"productId\",name,category,description,station,price_minor AS \"priceMinor\",currency,catalog_version AS \"catalogVersion\" FROM nodaltra_catalog_items WHERE tenant_id=$1 AND location_id=$2 AND status='active' ORDER BY category,name LIMIT 500",
      [authorization.tenantId, authorization.locationId]
    );
    return result.rows;
  }, "catalog_basic");
  return context.json({ items });
});

app.get("/api/members/roles", async context => {
  const user = await requireUser(context, context.env || {});
  const roles = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "team.manage", async (client, authorization) => {
    const result = await client.query(
      "SELECT r.role_id AS \"roleId\",r.code,r.name,COALESCE(array_agg(rp.permission_code) FILTER (WHERE rp.permission_code IS NOT NULL),'{}') AS permissions " +
      "FROM nodaltra_roles r LEFT JOIN nodaltra_role_permissions rp ON rp.tenant_id=r.tenant_id AND rp.role_id=r.role_id " +
      "WHERE r.tenant_id=$1 GROUP BY r.role_id,r.code,r.name,r.is_system ORDER BY r.is_system DESC,r.name",
      [authorization.tenantId]
    );
    return result.rows;
  });
  return context.json({ roles });
});

app.get("/api/members", async context => {
  const user = await requireUser(context, context.env || {});
  const members = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "team.manage", async (client, authorization) => {
    const canManageTenant = authorization.permissions.includes("platform.organization.manage");
    const result = await client.query(
      "SELECT * FROM public.nodaltra_list_members($1,$2,$3,$4,$5)",
      [authorization.tenantId,authorization.locationId,user.userId,canManageTenant,200]
    );
    return result.rows;
  });
  return context.json({ members });
});

app.post("/api/members/:membershipId/suspend", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const membershipId = context.req.param("membershipId");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(membershipId)) {
    throw new HttpInputError("INVALID_MEMBERSHIP_ID", "El identificador del miembro no es válido.");
  }
  const result = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "platform.organization.manage", async (client, authorization) => {
    try {
      const suspended = await client.query(
        "SELECT public.nodaltra_suspend_member($1,$2,$3,$4) AS \"membershipId\"",
        [authorization.tenantId,authorization.locationId,user.userId,context.req.param("membershipId")]
      );
      return suspended.rows[0];
    } catch (error) {
      if (error?.code === "P0002") throw new AuthorizationError("MEMBER_NOT_FOUND","El miembro no existe o ya está suspendido.",404);
      if (error?.code === "23514") throw new AuthorizationError("LAST_OWNER_PROTECTED","No se puede suspender al último propietario activo.",409);
      if (error?.code === "42501") throw new AuthorizationError("MEMBER_SUSPENSION_DENIED","No se puede suspender esta cuenta.",403);
      throw error;
    }
  });
  return context.json({ ok: true, ...result });
});

app.get("/api/members/invitations", async context => {
  const user = await requireUser(context, context.env || {});
  const invitations = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "team.manage", async (client, authorization) => {
    return listInvitations(client, { ...authorization, canManageTenant: authorization.permissions.includes("platform.organization.manage") });
  });
  return context.json({ invitations });
});

app.post("/api/members/invitations", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 8 * 1024));
  const invitation = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "team.manage", async (client, authorization) => {
    if (body.scopeType && !["tenant","location"].includes(body.scopeType)) throw new HttpInputError("INVALID_INVITATION_SCOPE", "El alcance de invitación no es válido.");
    const scopeType = body.scopeType === "tenant" ? "tenant" : "location";
    if (scopeType === "tenant" && !authorization.permissions.includes("platform.organization.manage")) {
      throw new AuthorizationError("PERMISSION_DENIED", "Solo un administrador de la organización puede invitar a todo el tenant.", 403);
    }
    return createInvitation(client, {
      ...authorization,
      userId: user.userId,
      email: body.email,
      roleId: body.roleId,
      scopeType,
      scopeId: scopeType === "tenant" ? "*" : authorization.locationId,
      appOrigin: context.env?.APP_ORIGIN,
      permissions: authorization.permissions
    });
  });
  return context.json({ ok: true, invitation }, 201);
});

app.post("/api/members/invitations/:invitationId/revoke", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const result = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "team.manage", async (client, authorization) => {
    return revokeInvitation(client, {
      tenantId: authorization.tenantId,
      locationId: authorization.locationId,
      canManageTenant: authorization.permissions.includes("platform.organization.manage"),
      invitationId: context.req.param("invitationId")
    });
  });
  return context.json({ ok: true, ...result });
});

app.post("/api/members/invitations/accept", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 8 * 1024));
  if (typeof body.tenantId !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(body.tenantId) ||
      typeof body.locationId !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(body.locationId)) {
    throw new HttpInputError("INVALID_INVITATION_SCOPE", "La organización o sucursal del enlace no es válida.");
  }
  await requireVerifiedEmail(context, context.env || {}, user);
  const accepted = await withTransaction(getPool(context.env || {}), client => acceptInvitation(client, {
    tenantId: body.tenantId,
    locationId: body.locationId,
    userId: user.userId,
    email: user.email,
    displayName: user.displayName,
    token: body.token
  }));
  const scopes = await withTransaction(getPool(context.env || {}), client => getUserScopes(client, user.userId));
  return context.json({ ok: true, ...accepted, scopes });
});

app.get("/api/inventory/overview", async context => {
  const user = await requireUser(context, context.env || {});
  const inventory = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "operations.read", async (client, authorization) => {
    return readInventoryOverview(client, authorization);
  }, "inventory_ingredient_ledger");
  return context.json(inventory);
});

app.post("/api/inventory/items", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 8 * 1024));
  const item = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "operations.manage", async (client, authorization) => {
    return createInventoryItem(client, {
      ...authorization,
      ingredientId: randomUUID(),
      sku: body.sku,
      name: body.name,
      baseUnit: body.baseUnit,
      reorderPoint: body.reorderPoint ?? '0'
    });
  }, "inventory_ingredient_ledger");
  return context.json({ ok: true, item }, 201);
});

app.post("/api/inventory/recipes", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 16 * 1024));
  const recipe = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "operations.manage", async (client, authorization) => {
    if (typeof body.productId !== "string" || !body.productId.trim()) throw new HttpInputError("INVALID_PRODUCT", "Indica un producto válido.");
    return setProductRecipe(client, {
      ...authorization,
      productId: body.productId,
      components: body.components
    });
  }, "inventory_ingredient_ledger");
  return context.json({ ok: true, recipe });
});

app.post("/api/inventory/movements", async context => {
  requireOrigin(context, context.env || {});
  const user = await requireUser(context, context.env || {});
  const body = ensureBodyObject(await readJson(context, 8 * 1024));
  const movement = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "operations.manage", async (client, authorization) => {
    const allowedTypes = new Set(["receipt", "adjustment", "waste"]);
    if (!allowedTypes.has(body.movementType)) throw new HttpInputError("INVALID_MOVEMENT_TYPE", "Tipo de movimiento no permitido.");
    if (typeof body.ingredientId !== "string" || !body.ingredientId.trim()) throw new HttpInputError("INVALID_INGREDIENT", "Indica un ingrediente válido.");
    if (typeof body.idempotencyKey !== "string" || !body.idempotencyKey.trim()) throw new HttpInputError("IDEMPOTENCY_REQUIRED", "Se requiere una clave de idempotencia.");
    const direction = body.movementType === "waste" ? "out" : body.direction;
    if (!["in", "out"].includes(direction)) throw new HttpInputError("INVALID_DIRECTION", "Indica si el movimiento es entrada o salida.");
    return recordInventoryMovement(client, {
      ...authorization,
      actorId: user.userId,
      ingredientId: body.ingredientId,
      movementType: body.movementType,
      direction,
      quantity: body.quantity,
      unitCostMinor: body.unitCostMinor ?? 0,
      idempotencyKey: body.idempotencyKey,
      referenceType: "manual",
      referenceId: body.referenceId ?? null,
      note: typeof body.note === "string" ? body.note.slice(0, 500) : null
    });
  }, "inventory_ingredient_ledger");
  return context.json({ ok: true, movement }, movement.replayed ? 200 : 201);
});

app.get("/api/orders/recent", async context => {
  const user = await requireUser(context, context.env || {});
  const orders = await withAuthorizedScope(context.env || {}, user, scopeHeaders(context), "operations.read", async (client, authorization) => {
    const result = await client.query(
      "SELECT o.order_id AS \"orderId\",o.status,o.created_at AS \"createdAt\",o.total_minor AS \"totalMinor\",o.currency,o.channel,o.order_type AS \"orderType\",o.table_reference AS \"tableReference\",o.customer_note AS \"notes\"," +
      "COALESCE((SELECT json_agg(json_build_object('lineNumber',l.line_number,'productId',l.item_id,'name',l.item_name_snapshot,'quantity',l.quantity,'unitPriceMinor',l.unit_price_minor,'station',l.station) ORDER BY l.line_number) FROM nodaltra_order_lines l WHERE l.tenant_id=o.tenant_id AND l.location_id=o.location_id AND l.order_id=o.order_id),'[]'::json) AS lines " +
      "FROM nodaltra_orders o WHERE o.tenant_id=$1 AND o.location_id=$2 ORDER BY o.created_at DESC LIMIT 100",
      [authorization.tenantId, authorization.locationId]
    );
    return result.rows;
  }, "orders_basic");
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
  await withTransaction(getPool(env), async client => {
    await client.query(
      "SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)",
      [tenantId,locationId]
    );
    await assertTenantModule(client,tenantId,"catalog_basic");
  });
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
  if (!env?.HYPERDRIVE?.connectionString) {
    return { skipped: true, reason: "DATABASE_NOT_CONFIGURED" };
  }
  const pool = getPool(env);
  // A narrowly scoped SECURITY DEFINER function returns only active
  // tenant/location identifiers that currently have due order.accept work.
  const scopes = await withTransaction(pool, async client => {
    const result = await client.query(
      "SELECT tenant_id AS \"tenantId\",location_id AS \"locationId\" FROM public.nodaltra_list_dispatch_scopes($1)",
      [1000]
    );
    return result.rows;
  });
  const workerId = "nodaltra-cron-" + randomUUID();
  const totals = { scopes: scopes.length, claimed: 0, published: 0, retryScheduled: 0, deadLettered: 0, leaseLost: 0, failedScopes: 0 };
  // Bound fan-out: Hyperdrive pools connections, but the Worker must not open
  // an unbounded number of per-scope PostgreSQL clients at once.
  const concurrency = 10;
  for (let offset = 0; offset < scopes.length; offset += concurrency) {
    const page = scopes.slice(offset, offset + concurrency);
    const batches = await Promise.all(page.map(async scope => {
      try {
        return await publishOutboxBatch(pool, {
          context: scope,
          workerId,
          limit: 20,
          leaseSeconds: 60,
          maxAttempts: 12,
          topics: ["order.accept"],
          deliver: (event, metadata) => deliverKitchenOutboxEvent(pool, {
            context: scope, event, topic: metadata.topic
          })
        });
      } catch (error) {
        return { failed: true, errorCode: typeof error?.code === "string" ? error.code : "DISPATCH_FAILED" };
      }
    }));
    for (const batch of batches) {
      if (batch.failed) { totals.failedScopes += 1; continue; }
      totals.claimed += batch.claimed;
      totals.published += batch.results.filter(item => item.status === "published").length;
      totals.retryScheduled += batch.results.filter(item => item.status === "retry_scheduled").length;
      totals.deadLettered += batch.results.filter(item => item.status === "dead_lettered").length;
      totals.leaseLost += batch.results.filter(item => item.status === "lease_lost").length;
    }
  }
  return { skipped: false, ...totals };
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