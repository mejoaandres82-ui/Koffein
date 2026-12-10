const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const COMMAND_PATTERN = /^[a-z][a-z0-9]*(\.[a-z][a-z0-9_]*)+$/;
const AGGREGATE_TYPES = new Set([
  'order',
  'table_session',
  'kitchen_ticket',
  'inventory_item',
  'cash_session',
  'purchase_order',
  'supplier'
]);
const ALLOWED_KEYS = new Set([
  'schemaVersion',
  'requestId',
  'deviceId',
  'aggregateType',
  'aggregateId',
  'expectedVersion',
  'commandType',
  'occurredAt',
  'clientSequence',
  'payload'
]);
const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const DEFAULT_MAX_PAYLOAD_BYTES = 64 * 1024;

export class CommandEnvelopeError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'CommandEnvelopeError';
    this.code = code;
  }
}

function fail(code, message) {
  throw new CommandEnvelopeError(code, message);
}

function isJsonValue(value, seen = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object' || seen.has(value)) return false;
  seen.add(value);

  if (Array.isArray(value)) {
    const valid = value.every(item => isJsonValue(item, seen));
    seen.delete(value);
    return valid;
  }

  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return false;
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key) || !isJsonValue(value[key], seen)) return false;
  }
  seen.delete(value);
  return true;
}

function assertIdentifier(value, field) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 128 || !IDENTIFIER_PATTERN.test(value)) {
    fail('INVALID_COMMAND_ENVELOPE', `${field} no tiene un formato válido.`);
  }
}

function assertCanonicalTimestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    fail('INVALID_COMMAND_ENVELOPE', 'occurredAt debe ser una fecha ISO-8601 UTC canónica.');
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.toISOString() !== value) {
    fail('INVALID_COMMAND_ENVELOPE', 'occurredAt no representa una fecha válida.');
  }
}

/**
 * Validates a transport-neutral command request.
 * Tenant, branch, actor and permission data are intentionally forbidden:
 * the receiving server must derive them from the authenticated session.
 */
export function validateCommandEnvelope(input, { maxPayloadBytes = DEFAULT_MAX_PAYLOAD_BYTES } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    fail('INVALID_COMMAND_ENVELOPE', 'El comando debe ser un objeto JSON.');
  }
  const inputPrototype = Object.getPrototypeOf(input);
  if (inputPrototype !== Object.prototype && inputPrototype !== null) {
    fail('INVALID_COMMAND_ENVELOPE', 'El sobre debe ser un objeto JSON plano.');
  }

  for (const key of Object.keys(input)) {
    if (!ALLOWED_KEYS.has(key)) {
      fail('UNTRUSTED_COMMAND_FIELD', `El campo "${key}" no está permitido en el sobre del comando.`);
    }
  }

  const required = [
    'schemaVersion', 'requestId', 'deviceId', 'aggregateType', 'aggregateId',
    'expectedVersion', 'commandType', 'occurredAt', 'payload'
  ];
  for (const key of required) {
    if (!Object.hasOwn(input, key)) fail('INVALID_COMMAND_ENVELOPE', `Falta el campo requerido: ${key}.`);
  }

  if (input.schemaVersion !== 1) fail('UNSUPPORTED_COMMAND_SCHEMA', 'La versión del sobre no está soportada.');
  if (typeof input.requestId !== 'string' || !UUID_PATTERN.test(input.requestId)) {
    fail('INVALID_COMMAND_ENVELOPE', 'requestId debe ser un UUID válido.');
  }
  assertIdentifier(input.deviceId, 'deviceId');
  if (!AGGREGATE_TYPES.has(input.aggregateType)) fail('INVALID_COMMAND_ENVELOPE', 'aggregateType no está soportado.');
  assertIdentifier(input.aggregateId, 'aggregateId');

  if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 0) {
    fail('INVALID_COMMAND_ENVELOPE', 'expectedVersion debe ser un entero seguro no negativo.');
  }
  if (typeof input.commandType !== 'string' || input.commandType.length > 100 || !COMMAND_PATTERN.test(input.commandType)) {
    fail('INVALID_COMMAND_ENVELOPE', 'commandType debe usar el formato dominio.accion.');
  }
  assertCanonicalTimestamp(input.occurredAt);

  if (Object.hasOwn(input, 'clientSequence') && (!Number.isSafeInteger(input.clientSequence) || input.clientSequence < 1)) {
    fail('INVALID_COMMAND_ENVELOPE', 'clientSequence debe ser un entero seguro positivo.');
  }

  if (!input.payload || typeof input.payload !== 'object' || Array.isArray(input.payload) || !isJsonValue(input.payload)) {
    fail('INVALID_COMMAND_PAYLOAD', 'payload debe ser un objeto JSON plano y seguro.');
  }
  let payloadBytes;
  try {
    payloadBytes = new TextEncoder().encode(JSON.stringify(input.payload)).byteLength;
  } catch {
    fail('INVALID_COMMAND_PAYLOAD', 'payload no puede serializarse como JSON.');
  }
  if (payloadBytes > maxPayloadBytes) fail('COMMAND_PAYLOAD_TOO_LARGE', 'payload supera el tamaño permitido.');

  return input;
}

export function parseCommandEnvelope(serialized, options) {
  let value;
  try {
    value = typeof serialized === 'string' ? JSON.parse(serialized) : serialized;
  } catch {
    fail('INVALID_COMMAND_JSON', 'El comando no contiene JSON válido.');
  }
  return validateCommandEnvelope(value, options);
}
