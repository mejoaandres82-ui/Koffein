import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CommandEnvelopeError,
  parseCommandEnvelope,
  validateCommandEnvelope
} from '../src/command-envelope.mjs';

const validCommand = () => ({
  schemaVersion: 1,
  requestId: '550e8400-e29b-41d4-a716-446655440000',
  deviceId: 'kiosk-queretaro-01',
  aggregateType: 'order',
  aggregateId: 'order-local-0001',
  expectedVersion: 0,
  commandType: 'order.submit',
  occurredAt: '2026-12-09T18:30:00.000Z',
  clientSequence: 1,
  payload: { lines: [{ productId: 'latte', quantity: 2 }] }
});

function assertCode(fn, code) {
  assert.throws(fn, error => error instanceof CommandEnvelopeError && error.code === code);
}

test('accepts a valid versioned command envelope', () => {
  const command = validCommand();
  assert.equal(validateCommandEnvelope(command), command);
});

test('parses serialized command JSON', () => {
  const command = validCommand();
  assert.deepEqual(parseCommandEnvelope(JSON.stringify(command)), command);
});

test('rejects unknown fields, including client-asserted tenant and actor identity', () => {
  for (const field of ['tenantId', 'branchId', 'actorId', 'userId', 'permissions']) {
    const command = { ...validCommand(), [field]: 'untrusted-value' };
    assertCode(() => validateCommandEnvelope(command), 'UNTRUSTED_COMMAND_FIELD');
  }
});

test('rejects unsupported schema versions', () => {
  assertCode(() => validateCommandEnvelope({ ...validCommand(), schemaVersion: 2 }), 'UNSUPPORTED_COMMAND_SCHEMA');
});

test('rejects malformed request identifiers and device identifiers', () => {
  assertCode(() => validateCommandEnvelope({ ...validCommand(), requestId: 'not-a-uuid' }), 'INVALID_COMMAND_ENVELOPE');
  assertCode(() => validateCommandEnvelope({ ...validCommand(), deviceId: '../other-tenant' }), 'INVALID_COMMAND_ENVELOPE');
});

test('rejects unknown aggregate types and malformed command names', () => {
  assertCode(() => validateCommandEnvelope({ ...validCommand(), aggregateType: 'tenant' }), 'INVALID_COMMAND_ENVELOPE');
  assertCode(() => validateCommandEnvelope({ ...validCommand(), commandType: 'order submit' }), 'INVALID_COMMAND_ENVELOPE');
});

test('rejects invalid expected versions and client sequence values', () => {
  assertCode(() => validateCommandEnvelope({ ...validCommand(), expectedVersion: -1 }), 'INVALID_COMMAND_ENVELOPE');
  assertCode(() => validateCommandEnvelope({ ...validCommand(), expectedVersion: 1.5 }), 'INVALID_COMMAND_ENVELOPE');
  assertCode(() => validateCommandEnvelope({ ...validCommand(), clientSequence: 0 }), 'INVALID_COMMAND_ENVELOPE');
});

test('rejects non-canonical or invalid timestamps', () => {
  assertCode(() => validateCommandEnvelope({ ...validCommand(), occurredAt: '2026-12-09T18:30:00-06:00' }), 'INVALID_COMMAND_ENVELOPE');
  assertCode(() => validateCommandEnvelope({ ...validCommand(), occurredAt: '2026-02-30T18:30:00.000Z' }), 'INVALID_COMMAND_ENVELOPE');
});

test('rejects unsafe payload values and prototype-sensitive keys', () => {
  assertCode(() => validateCommandEnvelope({ ...validCommand(), payload: { amount: Number.NaN } }), 'INVALID_COMMAND_PAYLOAD');
  const payload = JSON.parse('{"__proto__":{"admin":true}}');
  assertCode(() => validateCommandEnvelope({ ...validCommand(), payload }), 'INVALID_COMMAND_PAYLOAD');
});

test('rejects payloads above the configured byte limit', () => {
  assertCode(() => validateCommandEnvelope({ ...validCommand(), payload: { note: 'x'.repeat(100) } }, { maxPayloadBytes: 20 }), 'COMMAND_PAYLOAD_TOO_LARGE');
});

test('rejects invalid JSON and non-object envelopes', () => {
  assertCode(() => parseCommandEnvelope('{broken'), 'INVALID_COMMAND_JSON');
  assertCode(() => validateCommandEnvelope([]), 'INVALID_COMMAND_ENVELOPE');
});
