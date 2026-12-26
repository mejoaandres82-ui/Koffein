import test from "node:test";
import assert from "node:assert/strict";
import {
  FieldAssistanceError,
  normalizeFieldIntake,
  storeFieldIntake
} from "../src/field-assistance.mjs";

const intakeId = "a3c4c51e-9131-4cc0-a6c2-dad6fb95e1ce";

test("normaliza una solicitud sencilla de venta y descarta propiedades no autorizadas", () => {
  const value = normalizeFieldIntake({
    intakeId,
    intakeType: "sale_request",
    product: "  Maíz   blanco ",
    quantity: "12,5",
    unit: "costal",
    municipality: "Colón",
    notes: "Primera cosecha",
    tenantId: "attacker-tenant",
    createdBy: "attacker-user",
    arbitraryCommand: "delete"
  });
  assert.deepEqual(value.payload, {
    product: "Maíz blanco",
    quantity: 12.5,
    unit: "costal",
    municipality: "Colón",
    notes: "Primera cosecha"
  });
  assert.equal(Object.hasOwn(value, "tenantId"), false);
});

test("acepta una solicitud parcial de transporte sin inventar origen ni destino", () => {
  const value = normalizeFieldIntake({
    intakeId,
    intakeType: "transport_request",
    product: "Forraje",
    quantity: 4,
    unit: "tonelada"
  });
  assert.deepEqual(value.payload, { product: "Forraje", quantity: 4, unit: "tonelada" });
});

test("valida tema y detalle de solicitud de ayuda", () => {
  const value = normalizeFieldIntake({
    intakeId,
    intakeType: "support_request",
    topic: "uso",
    details: "No encuentro dónde registrar mi producción"
  });
  assert.deepEqual(value.payload, { topic: "uso", details: "No encuentro dónde registrar mi producción" });
});

test("rechaza tipos, folios, unidades, cantidades y fechas inválidos", () => {
  const invalid = [
    { intakeId: "bad", intakeType: "sale_request", product: "Maíz" },
    { intakeId, intakeType: "admin_command", product: "Maíz" },
    { intakeId, intakeType: "sale_request", product: "Maíz", unit: "pesos" },
    { intakeId, intakeType: "sale_request", product: "Maíz", quantity: -4 },
    { intakeId, intakeType: "sale_request", product: "Maíz", quantity: true },
    { intakeId, intakeType: "production_record", product: "Maíz", observedOn: "2026-02-31" },
    { intakeId, intakeType: "support_request", topic: "admin" }
  ];
  for (const body of invalid) assert.throws(() => normalizeFieldIntake(body), FieldAssistanceError);
});

test("exige un producto o tema para evitar solicitudes sin contexto", () => {
  assert.throws(() => normalizeFieldIntake({ intakeId, intakeType: "sale_request" }), { code: "FIELD_REQUIRED" });
});

test("rechaza payloads excesivos y texto fuera de límite", () => {
  assert.throws(() => normalizeFieldIntake({ intakeId, intakeType: "support_request", topic: "otro", details: "x".repeat(501) }), { code: "FIELD_TOO_LONG" });
  assert.throws(() => normalizeFieldIntake({ intakeId, intakeType: "support_request", topic: "otro", details: "x".repeat(16001) }), { code: "PAYLOAD_TOO_LARGE" });
});

test("guarda con parámetros, nunca acepta scope del navegador y devuelve un recibo", async () => {
  const calls = [];
  const client = { query: async (sql, params) => {
    calls.push({ sql, params });
    return { rowCount: 1, rows: [{ intakeId, status: "received", createdAt: "2026-12-26T00:00:00.000Z" }] };
  }};
  const intake = normalizeFieldIntake({ intakeId, intakeType: "production_record", product: "Frijol", quantity: 8, unit: "kg" });
  const result = await storeFieldIntake(client, {
    tenantId: "tenant-from-session",
    locationId: "location-from-session",
    userId: "9e0a8c18-e5b8-4f86-b6f8-a2e5bcb4b151",
    userEmail: "productor@example.com",
    userName: "Productor de prueba",
    intake
  });
  assert.equal(result.status, "received");
  assert.equal(result.duplicate, false);
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /VALUES \(\$1,\$2,\$3,\$4,\$5,\$6,\$7,\$8::jsonb\)/);
  assert.deepEqual(calls[0].params, [
    "tenant-from-session",
    "location-from-session",
    intakeId,
    "9e0a8c18-e5b8-4f86-b6f8-a2e5bcb4b151",
    "productor@example.com",
    "Productor de prueba",
    "production_record",
    JSON.stringify(intake.payload)
  ]);
});

test("reintentar el mismo folio y payload devuelve el recibo existente sin duplicar", async () => {
  let calls = 0;
  const saved = { intakeId, intakeType: "sale_request", payload: { product: "Maíz", quantity: 5 }, status: "received", createdAt: "2026-12-26T00:00:00.000Z" };
  const client = { query: async sql => {
    calls += 1;
    if (calls === 1) return { rowCount: 0, rows: [] };
    return { rowCount: 1, rows: [saved] };
  }};
  const intake = normalizeFieldIntake({ intakeId, intakeType: "sale_request", product: "Maíz", quantity: 5 });
  const result = await storeFieldIntake(client, { tenantId:"t", locationId:"l", userId:"9e0a8c18-e5b8-4f86-b6f8-a2e5bcb4b151", userEmail:"p@example.com", intake });
  assert.equal(result.duplicate, true);
  assert.equal(calls, 2);
});

test("reutilizar un folio con contenido distinto devuelve conflicto", async () => {
  const client = { query: async (sql) => sql.startsWith("INSERT")
    ? { rowCount: 0, rows: [] }
    : { rowCount: 1, rows: [{ intakeId, intakeType:"sale_request", payload:{ product:"Frijol" }, status:"received", createdAt:"2026-12-26T00:00:00.000Z" }] }
  };
  const intake = normalizeFieldIntake({ intakeId, intakeType:"sale_request", product:"Maíz" });
  await assert.rejects(
    storeFieldIntake(client,{tenantId:"t",locationId:"l",userId:"9e0a8c18-e5b8-4f86-b6f8-a2e5bcb4b151",userEmail:"p@example.com",intake}),
    { code:"IDEMPOTENCY_CONFLICT", status:409 }
  );
});

test("una colisión de folio de otra persona no revela el registro", async () => {
  let calls = 0;
  const client = { query: async () => {
    calls += 1;
    return calls === 1 ? { rowCount: 0, rows: [] } : { rowCount: 0, rows: [] };
  }};
  const intake = normalizeFieldIntake({ intakeId, intakeType: "sale_request", product: "Maíz" });
  await assert.rejects(
    storeFieldIntake(client, { tenantId: "t", locationId: "l", userId: "9e0a8c18-e5b8-4f86-b6f8-a2e5bcb4b151", intake }),
    { code: "INTAKE_ID_CONFLICT", status: 409 }
  );
});
