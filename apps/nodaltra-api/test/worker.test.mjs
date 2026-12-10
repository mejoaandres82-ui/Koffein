import test from "node:test";
import assert from "node:assert/strict";
import { app } from "../src/index.mjs";

test("healthz responde sin inicializar PostgreSQL ni autenticación", async () => {
  const response = await app.request("/healthz", {}, {});
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, service: "nodaltra-api", status: "alive" });
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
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
});
