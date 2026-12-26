import test from "node:test";
import assert from "node:assert/strict";
import { app } from "../src/index.mjs";
import { requireVerifiedEmail } from "../src/auth.mjs";

test("healthz responde sin inicializar PostgreSQL ni autenticación", async () => {
  const response = await app.request("/healthz", {}, {});
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, service: "nodaltra-api", status: "alive" });
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.match(response.headers.get("x-request-id") || "", /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
});

test("readyz falla cerrado y enumera recursos ausentes sin exponer secretos", async () => {
  const response = await app.request("/readyz", {}, {});
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.status, "not_configured");
  assert.ok(body.missing.includes("HYPERDRIVE"));
  assert.equal(JSON.stringify(body).includes("connectionString"), false);
});

test("el login rechaza un Origin distinto antes de contactar al proveedor", async () => {
  const response = await app.request("/api/auth/login", {
    method: "POST",
    headers: { origin: "https://attacker.invalid", "content-type": "application/json" },
    body: JSON.stringify({ email: "x@example.com", password: "not-a-real-password" })
  }, { APP_ORIGIN: "https://app.example.com" });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "ORIGIN_REJECTED");
});

test("el login falla cerrado si Supabase no está configurado", async () => {
  const response = await app.request("/api/auth/login", {
    method: "POST",
    headers: { origin: "https://app.example.com", "content-type": "application/json" },
    body: JSON.stringify({ email: "owner@example.com", password: "not-a-real-password" })
  }, { APP_ORIGIN: "https://app.example.com" });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, "AUTH_PROVIDER_NOT_CONFIGURED");
});

test("rechaza JSON malformado y cuerpos demasiado grandes", async () => {
  const malformed = await app.request("/api/auth/login", {
    method: "POST",
    headers: { origin: "https://app.example.com", "content-type": "application/json" },
    body: "{"
  }, { APP_ORIGIN: "https://app.example.com" });
  assert.equal(malformed.status, 400);
  const largeBody = "x".repeat(17 * 1024);
  const large = await app.request("/api/auth/login", {
    method: "POST",
    headers: { origin: "https://app.example.com", "content-type": "application/json" },
    body: largeBody
  }, { APP_ORIGIN: "https://app.example.com" });
  assert.equal(large.status, 413);
});
test("las respuestas de error no filtran cache ni pierden headers de seguridad", async () => {
  const response = await app.request("/api/auth/me", {}, {});
  assert.equal(response.status, 401);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  const body = await response.json();
  assert.equal(body.requestId, response.headers.get("x-request-id"));
});


test("el login aplica rate limit de Cloudflare por IP antes de contactar Supabase", async () => {
  const keys = [];
  const response = await app.request("/api/auth/login", {
    method: "POST",
    headers: {
      origin: "https://app.example.com",
      "cf-connecting-ip": "203.0.113.10",
      "content-type": "application/json"
    },
    body: JSON.stringify({ email: "owner@example.com", password: "not-a-real-password" })
  }, {
    APP_ORIGIN: "https://app.example.com",
    AUTH_LOGIN_LIMITER: {
      limit: async ({ key }) => { keys.push(key); return { success: false }; }
    }
  });
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "60");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(keys, ["auth-login:203.0.113.10"]);
  assert.equal((await response.json()).error, "RATE_LIMITED");
});

test("la indisponibilidad del rate limiter bloquea el login de forma segura", async () => {
  const response = await app.request("/api/auth/login", {
    method: "POST",
    headers: {
      origin: "https://app.example.com",
      "cf-connecting-ip": "203.0.113.11",
      "content-type": "application/json"
    },
    body: JSON.stringify({ email: "owner@example.com", password: "not-a-real-password" })
  }, {
    APP_ORIGIN: "https://app.example.com",
    AUTH_LOGIN_LIMITER: {
      limit: async () => { throw new Error("rate limiter unavailable"); }
    }
  });
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("retry-after"), "30");
  assert.equal((await response.json()).error, "RATE_LIMIT_UNAVAILABLE");
});

test("las mutaciones de terminal se limitan antes de autenticación y validan la ruta", async () => {
  const keys = [];
  const response = await app.request("/api/devices/terminal-01/revoke", {
    method: "POST",
    headers: {
      origin: "https://app.example.com",
      "cf-connecting-ip": "203.0.113.12"
    }
  }, {
    APP_ORIGIN: "https://app.example.com",
    MUTATION_LIMITER: {
      limit: async ({ key }) => { keys.push(key); return { success: false }; }
    }
  });
  assert.equal(response.status, 429);
  assert.deepEqual(keys, ["mutations:203.0.113.12"]);
});


test("el rate limit de inventario no puede omitirse enviando una solicitud sin Origin", async () => {
  const keys = [];
  const response = await app.request("/api/inventory/movements", {
    method: "POST",
    headers: { "cf-connecting-ip": "203.0.113.13", "content-type": "application/json" },
    body: JSON.stringify({})
  }, {
    MUTATION_LIMITER: {
      limit: async ({ key }) => { keys.push(key); return { success: false }; }
    }
  });
  assert.equal(response.status, 429);
  assert.deepEqual(keys, ["mutations:203.0.113.13"]);
});


test("la aceptación de invitaciones usa el proyecto y la publishable key de Supabase en el encabezado correcto", async () => {
  const originalFetch = globalThis.fetch;
  const accessToken = "x".repeat(80);
  const publishableKey = "sb_publishable_test_key_for_auth_header";
  let observedUrl = "";
  let observedHeaders = null;
  globalThis.fetch = async (url, init = {}) => {
    observedUrl = String(url);
    observedHeaders = new Headers(init.headers || {});
    return new Response(JSON.stringify({
      email: "staff@example.com",
      email_confirmed_at: "2026-12-10T12:00:00.000Z"
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const context = { req: { raw: new Request("https://app.example.com/api/members/invitations/accept", {
      headers: { authorization: "Bearer " + accessToken }
    }) } };
    const email = await requireVerifiedEmail(context, {
      SUPABASE_URL: "https://upjnqzfwujoebzwekpiw.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: publishableKey
    }, { email: "staff@example.com" });
    assert.equal(email, "staff@example.com");
    assert.equal(observedUrl, "https://upjnqzfwujoebzwekpiw.supabase.co/auth/v1/user");
    assert.equal(observedHeaders.get("apikey"), publishableKey);
    assert.equal(observedHeaders.get("authorization"), "Bearer " + accessToken);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rechaza invitación cuando el correo de Supabase no está confirmado o no coincide", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    email: "staff@example.com",
    email_confirmed_at: null
  }), { status: 200, headers: { "content-type": "application/json" } });
  try {
    const context = { req: { raw: new Request("https://app.example.com/api/members/invitations/accept", {
      headers: { authorization: "Bearer " + "x".repeat(80) }
    }) } };
    await assert.rejects(() => requireVerifiedEmail(context, {
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "public-key"
    }, { email: "staff@example.com" }), { code: "EMAIL_NOT_VERIFIED", status: 403 });
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("las invitaciones también están limitadas en el borde antes de validar Origin o sesión", async () => {
  const keys = [];
  const response = await app.request("/api/members/invitations/accept", {
    method: "POST",
    headers: { "cf-connecting-ip": "203.0.113.14", "content-type": "application/json" },
    body: JSON.stringify({})
  }, {
    MUTATION_LIMITER: {
      limit: async ({ key }) => { keys.push(key); return { success: false }; }
    }
  });
  assert.equal(response.status, 429);
  assert.deepEqual(keys, ["mutations:203.0.113.14"]);
});


test("el catálogo de modelos de negocio exige una sesión autenticada", async () => {
  const response = await app.request("/api/platform/business-model-profile", {}, {});
  assert.equal(response.status, 401);
  assert.equal((await response.json() ).error, "AUTHENTICATION_REQUIRED");
});

test("los cambios del modelo empresarial se limitan en el borde antes de autenticación", async () => {
  const keys = [];
  const response = await app.request("/api/platform/business-model-profile", {
    method: "POST",
    headers: {
      origin: "https://app.example.com",
      "cf-connecting-ip": "203.0.113.31",
      "content-type": "application/json"
    },
    body: JSON.stringify({ expectedRevision: 0, industryCode: "restaurant" })
  }, {
    APP_ORIGIN: "https://app.example.com",
    MUTATION_LIMITER: {
      limit: async ({ key }) => { keys.push(key); return { success: false }; }
    }
  });
  assert.equal(response.status, 429);
  assert.deepEqual(keys, ["mutations:203.0.113.31"]);
  assert.equal((await response.json()).error, "RATE_LIMITED");
});

test("la actualización del perfil rechaza un Origin ajeno antes de consultar la sesión", async () => {
  const response = await app.request("/api/platform/business-model-profile", {
    method: "POST",
    headers: {
      origin: "https://attacker.invalid",
      "content-type": "application/json"
    },
    body: JSON.stringify({ expectedRevision: 0, industryCode: "restaurant" })
  }, { APP_ORIGIN: "https://app.example.com" });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "ORIGIN_REJECTED");
});


test("los dominios económicos privados exigen autenticación", async () => {
  const response = await app.request("/api/economic/suppliers", {}, {});
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, "AUTHENTICATION_REQUIRED");
});

test("las mutaciones de la red económica se limitan antes de sesión y Origin", async () => {
  const keys = [];
  const response = await app.request("/api/economic/payments", {
    method: "POST",
    headers: { "cf-connecting-ip": "203.0.113.77", "content-type": "application/json" },
    body: JSON.stringify({})
  }, {
    MUTATION_LIMITER: {
      limit: async ({ key }) => { keys.push(key); return { success: false }; }
    }
  });
  assert.equal(response.status, 429);
  assert.deepEqual(keys, ["mutations:203.0.113.77"]);
  assert.equal((await response.json()).error, "RATE_LIMITED");
});

test("el marketplace público falla cerrado cuando PostgreSQL no está configurado", async () => {
  const response = await app.request("/api/economic/marketplace/listings", {}, {});
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, "DATABASE_UNAVAILABLE");
});

test("una transición de orden de compra acepta POST vacío sin parsear JSON innecesario", async () => {
  const response = await app.request("/api/economic/purchase-orders/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/submit", {
    method: "POST",
    headers: { origin: "https://app.example.com" }
  }, { APP_ORIGIN: "https://app.example.com" });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, "AUTHENTICATION_REQUIRED");
});


test("las nuevas solicitudes de Acompaña usan el rate limit de mutaciones antes de autenticar", async () => {
  const keys = [];
  const response = await app.request("/api/field/intakes", {
    method: "POST",
    headers: {
      origin: "https://app.example.com",
      "cf-connecting-ip": "203.0.113.12",
      "content-type": "application/json"
    },
    body: JSON.stringify({})
  }, {
    APP_ORIGIN: "https://app.example.com",
    MUTATION_LIMITER: {
      limit: async ({ key }) => { keys.push(key); return { success: false }; }
    }
  });
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "60");
  assert.deepEqual(keys, ["mutations:203.0.113.12"]);
});
