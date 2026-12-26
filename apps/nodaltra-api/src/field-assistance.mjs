const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const UNITS = new Set(["kg","tonelada","costal","caja","cabeza","litro","pieza","otro"]);
const TYPES = new Set(["sale_request","production_record","transport_request","support_request"]);
const SUPPORT_TOPICS = new Set(["ventas","produccion","transporte","uso","otro"]);

export class FieldAssistanceError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = "FieldAssistanceError";
    this.code = code;
    this.status = status;
  }
}

function cleanText(value, field, max = 120, required = false) {
  if (value === undefined || value === null || value === "") {
    if (required) throw new FieldAssistanceError("FIELD_REQUIRED", "Falta completar: " + field + ".");
    return undefined;
  }
  if (typeof value !== "string") {
    throw new FieldAssistanceError("INVALID_FIELD", "El campo " + field + " no es válido.");
  }
  const normalized = value.normalize("NFC").replace(/\s+/g, " ").trim();
  if (!normalized && required) throw new FieldAssistanceError("FIELD_REQUIRED", "Falta completar: " + field + ".");
  if (normalized.length > max) throw new FieldAssistanceError("FIELD_TOO_LONG", "El campo " + field + " es demasiado largo.");
  return normalized || undefined;
}

function cleanQuantity(value) {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "number" && typeof value !== "string") {
    throw new FieldAssistanceError("INVALID_QUANTITY", "La cantidad debe ser un número mayor que cero.");
  }
  const raw = typeof value === "string" ? value.trim().replace(",", ".") : value;
  const quantity = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000_000) {
    throw new FieldAssistanceError("INVALID_QUANTITY", "La cantidad debe ser un número mayor que cero.");
  }
  return quantity;
}

function cleanDate(value, field) {
  const date = cleanText(value, field, 10, false);
  if (!date) return undefined;
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + "T00:00:00.000Z") : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new FieldAssistanceError("INVALID_DATE", "La fecha de " + field + " no es válida.");
  }
  return date;
}

function addIf(target, key, value) {
  if (value !== undefined) target[key] = value;
}

export function normalizeFieldIntake(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new FieldAssistanceError("INVALID_BODY", "La solicitud debe ser un objeto.");
  }
  if (JSON.stringify(input).length > 16_000) {
    throw new FieldAssistanceError("PAYLOAD_TOO_LARGE", "La solicitud contiene demasiada información.", 413);
  }

  const intakeId = cleanText(input.intakeId, "folio", 36, true);
  if (!UUID.test(intakeId)) throw new FieldAssistanceError("INVALID_INTAKE_ID", "El folio de la solicitud no es válido.");
  const intakeType = cleanText(input.intakeType, "tipo de solicitud", 40, true);
  if (!TYPES.has(intakeType)) throw new FieldAssistanceError("INVALID_INTAKE_TYPE", "El tipo de solicitud no está disponible.");

  const payload = {};
  if (intakeType === "support_request") {
    const topic = cleanText(input.topic, "tema", 24, true);
    if (!SUPPORT_TOPICS.has(topic)) throw new FieldAssistanceError("INVALID_SUPPORT_TOPIC", "Selecciona una opción de ayuda válida.");
    payload.topic = topic;
    addIf(payload, "details", cleanText(input.details, "detalle", 500));
  } else {
    payload.product = cleanText(input.product, "producto", 100, true);
    addIf(payload, "quantity", cleanQuantity(input.quantity));
    const unit = cleanText(input.unit, "unidad", 20);
    if (unit && !UNITS.has(unit)) throw new FieldAssistanceError("INVALID_UNIT", "La unidad seleccionada no está disponible.");
    addIf(payload, "unit", unit);
    if (intakeType === "sale_request" || intakeType === "production_record") {
      addIf(payload, "municipality", cleanText(input.municipality, "municipio", 100));
      addIf(payload, "state", cleanText(input.state, "estado", 80));
    }
    if (intakeType === "production_record") {
      addIf(payload, "observedOn", cleanDate(input.observedOn, "registro"));
    }
    if (intakeType === "transport_request") {
      addIf(payload, "originMunicipality", cleanText(input.originMunicipality, "municipio de origen", 100));
      addIf(payload, "originState", cleanText(input.originState, "estado de origen", 80));
      addIf(payload, "destinationMunicipality", cleanText(input.destinationMunicipality, "municipio de destino", 100));
      addIf(payload, "destinationState", cleanText(input.destinationState, "estado de destino", 80));
      addIf(payload, "neededOn", cleanDate(input.neededOn, "transporte"));
    }
    addIf(payload, "notes", cleanText(input.notes, "comentarios", 500));
  }

  return Object.freeze({ intakeId, intakeType, payload: Object.freeze(payload) });
}

function canonicalJson(value) {
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + canonicalJson(value[key])).join(",") + "}";
  }
  return JSON.stringify(value);
}

export async function storeFieldIntake(client, { tenantId, locationId, userId, userEmail, userName, intake }) {
  const result = await client.query(
    "INSERT INTO public.nodaltra_field_intakes (tenant_id,location_id,intake_id,created_by,created_by_email,created_by_name,intake_type,payload) " +
    "VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb) " +
    "ON CONFLICT (tenant_id,location_id,intake_id) DO NOTHING " +
    "RETURNING intake_id AS \"intakeId\",status,created_at AS \"createdAt\"",
    [tenantId, locationId, intake.intakeId, userId, userEmail, String(userName || "").slice(0, 160), intake.intakeType, JSON.stringify(intake.payload)]
  );
  if (result.rowCount) return { ...result.rows[0], duplicate: false };

  const existing = await client.query(
    "SELECT intake_id AS \"intakeId\",intake_type AS \"intakeType\",payload,status,created_at AS \"createdAt\" " +
    "FROM public.nodaltra_field_intakes " +
    "WHERE tenant_id=$1 AND location_id=$2 AND intake_id=$3 AND created_by=$4",
    [tenantId, locationId, intake.intakeId, userId]
  );
  if (!existing.rowCount) {
    throw new FieldAssistanceError("INTAKE_ID_CONFLICT", "El folio ya existe y no pertenece a esta cuenta.", 409);
  }
  const prior = existing.rows[0];
  if (prior.intakeType !== intake.intakeType || canonicalJson(prior.payload) !== canonicalJson(intake.payload)) {
    throw new FieldAssistanceError("IDEMPOTENCY_CONFLICT", "Esta solicitud ya se envió con información diferente. Regresa al inicio y prepara una nueva solicitud.", 409);
  }
  return { intakeId: prior.intakeId, status: prior.status, createdAt: prior.createdAt, duplicate: true };
}
