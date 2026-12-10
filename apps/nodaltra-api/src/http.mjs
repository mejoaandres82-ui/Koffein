export class HttpInputError extends Error {
  constructor(code, message, status = 400) {
    super(message); this.name = "HttpInputError"; this.code = code; this.status = status;
  }
}

export async function readJson(context, maxBytes = 64 * 1024) {
  const length = Number(context.req.header("content-length") || 0);
  if (length > maxBytes) throw new HttpInputError("BODY_TOO_LARGE", "El cuerpo supera el límite permitido.", 413);
  const raw = await context.req.arrayBuffer();
  if (raw.byteLength > maxBytes) throw new HttpInputError("BODY_TOO_LARGE", "El cuerpo supera el límite permitido.", 413);
  try { return JSON.parse(new TextDecoder().decode(raw)); }
  catch { throw new HttpInputError("INVALID_JSON", "El cuerpo no contiene JSON válido.", 400); }
}

export function scopeHeaders(context) {
  return {
    tenantId: context.req.header("x-nodaltra-tenant-id") || context.req.header("x-tenant-id") || "",
    locationId: context.req.header("x-nodaltra-location-id") || context.req.header("x-location-id") || ""
  };
}

export function errorResponse(context, error) {
  const status = Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599 ? error.status : 500;
  const code = typeof error?.code === "string" && /^[A-Z0-9_.-]{1,64}$/.test(error.code) ? error.code : "INTERNAL_ERROR";
  const message = status >= 500 && status !== 503 ? "No se pudo completar la operación." : String(error?.message || "No se pudo completar la solicitud.");
  return context.json({ error: code, message }, status);
}