export class HttpInputError extends Error {
  constructor(code, message, status = 400) {
    super(message); this.name = "HttpInputError"; this.code = code; this.status = status;
  }
}

export async function readBodyText(context, maxBytes = 64 * 1024) {
  const length = Number(context.req.header("content-length") || 0);
  if (Number.isFinite(length) && length > maxBytes) {
    throw new HttpInputError("BODY_TOO_LARGE", "El cuerpo supera el límite permitido.", 413);
  }
  const stream = context.req.raw.body;
  if (!stream) return "";
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch {}
        throw new HttpInputError("BODY_TOO_LARGE", "El cuerpo supera el límite permitido.", 413);
      }
      chunks.push(part.value);
    }
  } finally {
    try { reader.releaseLock(); } catch {}
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
}

export async function readJson(context, maxBytes = 64 * 1024) {
  const raw = await readBodyText(context, maxBytes);
  try { return JSON.parse(raw); }
  catch { throw new HttpInputError("INVALID_JSON", "El cuerpo no contiene JSON válido.", 400); }
}

export function scopeHeaders(context) {
  return {
    tenantId: context.req.header("x-nodaltra-tenant-id") || context.req.header("x-tenant-id") || "",
    locationId: context.req.header("x-nodaltra-location-id") || context.req.header("x-location-id") || ""
  };
}

export function errorResponse(context, error) {
  context.header("x-content-type-options", "nosniff");
  context.header("x-frame-options", "DENY");
  context.header("referrer-policy", "strict-origin-when-cross-origin");
  context.header("permissions-policy", "camera=(), microphone=(), geolocation=()");
  context.header("cache-control", "no-store");
  const requestId = typeof context.get === "function" ? context.get("requestId") : null;
  if (requestId) context.header("x-request-id", requestId);
  const status = Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599 ? error.status : 500;
  const code = typeof error?.code === "string" && /^[A-Z0-9_.-]{1,64}$/.test(error.code) ? error.code : "INTERNAL_ERROR";
  const message = status >= 500 && status !== 503 ? "No se pudo completar la operación." : String(error?.message || "No se pudo completar la solicitud.");
  return context.json({ error: code, message, ...(requestId ? { requestId } : {}) }, status);
}