import { createRemoteJWKSet, jwtVerify } from "jose";

const ACCESS_COOKIE = "__Host-nodaltra_access";
const REFRESH_COOKIE = "__Host-nodaltra_refresh";
const ACCESS_MAX_AGE = 15 * 60;
const REFRESH_MAX_AGE = 30 * 24 * 60 * 60;
const jwksByIssuer = new Map();

export class AuthError extends Error {
  constructor(code, message, status = 401) {
    super(message);
    this.name = "AuthError";
    this.code = code;
    this.status = status;
  }
}

const cleanUrl = value => String(value || "").replace(/\/+$/, "");
const authBase = env => cleanUrl(env.SUPABASE_URL) + "/auth/v1";

function getJwks(env) {
  const base = cleanUrl(env.SUPABASE_URL);
  if (!base || !env.SUPABASE_PUBLISHABLE_KEY) {
    throw new AuthError("AUTH_PROVIDER_NOT_CONFIGURED", "La autenticación pública no está configurada.", 503);
  }
  const issuer = base + "/auth/v1";
  if (!jwksByIssuer.has(issuer)) jwksByIssuer.set(issuer, createRemoteJWKSet(new URL(issuer + "/.well-known/jwks.json")));
  return { issuer, jwks: jwksByIssuer.get(issuer) };
}

export function parseCookies(header = "") {
  const values = new Map();
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    try { values.set(part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1).trim())); } catch {}
  }
  return values;
}

export function readAccessToken(request) {
  const bearer = request.headers.get("authorization") || "";
  if (/^Bearer\s+/i.test(bearer)) return bearer.replace(/^Bearer\s+/i, "").trim();
  return parseCookies(request.headers.get("cookie") || "").get(ACCESS_COOKIE) || null;
}

export function readRefreshToken(request) {
  return parseCookies(request.headers.get("cookie") || "").get(REFRESH_COOKIE) || null;
}

export async function verifyAccessToken(token, env) {
  if (typeof token !== "string" || token.length < 40 || token.length > 8192) {
    throw new AuthError("AUTHENTICATION_REQUIRED", "Inicia sesión para continuar.");
  }
  const { issuer, jwks } = getJwks(env);
  let verified;
  try {
    verified = await jwtVerify(token, jwks, { issuer, audience: "authenticated", algorithms: ["ES256", "RS256"] });
  } catch {
    throw new AuthError("AUTHENTICATION_REQUIRED", "La sesión no es válida o expiró.");
  }
  const subject = verified.payload.sub;
  if (typeof subject !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(subject)) {
    throw new AuthError("AUTHENTICATION_REQUIRED", "La identidad de la sesión no es válida.");
  }
  return {
    userId: subject,
    email: typeof verified.payload.email === "string" ? verified.payload.email : null,
    displayName: typeof verified.payload.user_metadata?.full_name === "string"
      ? verified.payload.user_metadata.full_name
      : (typeof verified.payload.email === "string" ? verified.payload.email : "Usuario")
  };
}

async function authRequest(env, path, body, accessToken = null) {
  getJwks(env);
  const headers = { apikey: env.SUPABASE_PUBLISHABLE_KEY, "content-type": "application/json" };
  if (accessToken) headers.authorization = "Bearer " + accessToken;
  const response = await fetch(authBase(env) + path, { method: "POST", headers, body: JSON.stringify(body) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 429) throw new AuthError("AUTH_RATE_LIMITED", "El proveedor de identidad limitó temporalmente los intentos.", 429);
    if (response.status === 400 || response.status === 401) throw new AuthError("INVALID_CREDENTIALS", "Las credenciales no son válidas o la sesión expiró.", 401);
    throw new AuthError("AUTH_PROVIDER_ERROR", "El proveedor de identidad no pudo completar la solicitud.", 503);
  }
  return result;
}

function appendCookie(context, name, value, maxAge) {
  context.header("Set-Cookie", name + "=" + encodeURIComponent(value) +
    "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" + maxAge, { append: true });
}

export function clearAuthCookies(context) {
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
    context.header("Set-Cookie", name + "=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT", { append: true });
  }
}

export async function login(context, env, { email, password }) {
  if (typeof email !== "string" || email.trim().length < 3 || email.length > 254 ||
      typeof password !== "string" || password.length < 1 || password.length > 128) {
    throw new AuthError("INVALID_CREDENTIALS", "Las credenciales no son válidas.", 401);
  }
  const result = await authRequest(env, "/token?grant_type=password", {
    email: email.trim().toLowerCase(), password
  });
  if (!result.access_token || !result.refresh_token) throw new AuthError("AUTH_PROVIDER_ERROR", "El proveedor no devolvió una sesión válida.", 503);
  const identity = await verifyAccessToken(result.access_token, env);
  const age = Math.min(ACCESS_MAX_AGE, Math.max(60, Number(result.expires_in) || ACCESS_MAX_AGE));
  appendCookie(context, ACCESS_COOKIE, result.access_token, age);
  appendCookie(context, REFRESH_COOKIE, result.refresh_token, REFRESH_MAX_AGE);
  return { ok: true, expiresIn: age, user: { id: identity.userId, email: identity.email, displayName: identity.displayName } };
}

export async function refresh(context, env, refreshToken) {
  if (typeof refreshToken !== "string" || refreshToken.length < 20 || refreshToken.length > 8192) {
    throw new AuthError("AUTHENTICATION_REQUIRED", "La sesión expiró. Inicia sesión nuevamente.");
  }
  const result = await authRequest(env, "/token?grant_type=refresh_token", { refresh_token: refreshToken });
  if (!result.access_token || !result.refresh_token) throw new AuthError("AUTHENTICATION_REQUIRED", "La sesión expiró. Inicia sesión nuevamente.");
  await verifyAccessToken(result.access_token, env);
  const age = Math.min(ACCESS_MAX_AGE, Math.max(60, Number(result.expires_in) || ACCESS_MAX_AGE));
  appendCookie(context, ACCESS_COOKIE, result.access_token, age);
  appendCookie(context, REFRESH_COOKIE, result.refresh_token, REFRESH_MAX_AGE);
  return { ok: true, expiresIn: age };
}

export async function logout(context, env, accessToken, refreshToken = null) {
  let activeAccessToken = accessToken;
  if (!activeAccessToken && refreshToken && env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY) {
    try {
      const refreshed = await authRequest(env, "/token?grant_type=refresh_token", { refresh_token: refreshToken });
      activeAccessToken = refreshed.access_token || null;
    } catch {}
  }
  if (activeAccessToken && env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY) {
    try {
      await fetch(authBase(env) + "/logout", {
        method: "POST",
        headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: "Bearer " + activeAccessToken }
      });
    } catch {}
  }
  clearAuthCookies(context);
  return { ok: true };
}

export async function requireUser(context, env) {
  return verifyAccessToken(readAccessToken(context.req.raw), env);
}

/** Verify email ownership against Supabase Auth before accepting email-bound invitations. */
export async function requireVerifiedEmail(context, env, identity) {
  const token = readAccessToken(context.req.raw);
  if (!token || !env?.SUPABASE_URL || !env?.SUPABASE_PUBLISHABLE_KEY) {
    throw new AuthError("EMAIL_VERIFICATION_UNAVAILABLE", "No se pudo verificar el correo de la sesión.", 503);
  }
  let response;
  try {
    response = await fetch(authBase(env) + "/user", {
      method: "GET",
      headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: "Bearer " + token }
    });
  } catch {
    throw new AuthError("EMAIL_VERIFICATION_UNAVAILABLE", "No se pudo verificar el correo con el proveedor de identidad.", 503);
  }
  if (!response.ok) throw new AuthError("EMAIL_VERIFICATION_UNAVAILABLE", "No se pudo verificar el correo con el proveedor de identidad.", 503);
  const profile = await response.json().catch(() => ({}));
  const verifiedEmail = typeof profile.email === "string" ? profile.email.trim().toLowerCase() : "";
  if (!profile.email_confirmed_at || !verifiedEmail || verifiedEmail !== String(identity?.email || "").trim().toLowerCase()) {
    throw new AuthError("EMAIL_NOT_VERIFIED", "Confirma el correo de la cuenta que recibió la invitación antes de aceptarla.", 403);
  }
  return verifiedEmail;
}

export function requireOrigin(context, env) {
  const expected = typeof env.APP_ORIGIN === "string" ? env.APP_ORIGIN.replace(/\/+$/, "") : "";
  if (!expected) throw new AuthError("ORIGIN_NOT_CONFIGURED", "APP_ORIGIN no está configurado.", 503);
  if ((context.req.header("origin") || "") !== expected) {
    throw new AuthError("ORIGIN_REJECTED", "El origen de la solicitud no está permitido.", 403);
  }
}