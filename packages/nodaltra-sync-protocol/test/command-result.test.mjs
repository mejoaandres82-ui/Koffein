import test from 'node:test';
import assert from 'node:assert/strict';
import { CommandResultError, validateCommandResult } from '../src/command-result.mjs';
const base = { schemaVersion: 1, requestId: '550e8400-e29b-41d4-a716-446655440000', processedAt: '2026-12-09T18:31:00.000Z' };
const accepted = () => ({ ...base, status: 'accepted', aggregateType: 'order', aggregateId: 'order-1', aggregateVersion: 2 });
const rejected = () => ({ ...base, status: 'rejected', code: 'INSUFFICIENT_STOCK', message: 'No hay existencias suficientes.', retryable: false });
const conflict = () => ({ ...base, status: 'conflict', aggregateType: 'order', aggregateId: 'order-1', aggregateVersion: 3, code: 'VERSION_CONFLICT', message: 'Sincroniza la versión antes de reintentar.', retryable: true });
function invalid(value) { assert.throws(() => validateCommandResult(value), e => e instanceof CommandResultError && e.code === 'INVALID_COMMAND_RESULT'); }
test('accepts accepted, rejected and conflict outcomes', () => { assert.equal(validateCommandResult(accepted()).status,'accepted'); assert.equal(validateCommandResult(rejected()).status,'rejected'); assert.equal(validateCommandResult(conflict()).status,'conflict'); });
test('requires valid request identity and canonical server time', () => { invalid({ ...accepted(), requestId: 'bad' }); invalid({ ...accepted(), processedAt: '2026-12-09T12:31:00-06:00' }); });
test('requires canonical aggregate version for accepted and conflict', () => { const a=accepted(); delete a.aggregateVersion; invalid(a); invalid({ ...conflict(), aggregateVersion: -1 }); });
test('requires structured rejection details', () => { const r=rejected(); delete r.retryable; invalid(r); invalid({ ...rejected(), code: 'bad code' }); });
test('conflict must be retryable after reconciliation', () => invalid({ ...conflict(), retryable: false }));
test('rejects client authority and unknown fields', () => { invalid({ ...accepted(), tenantId: 'spoofed' }); invalid({ ...accepted(), permissions: ['admin'] }); });
test('accepted result cannot carry error fields', () => invalid({ ...accepted(), code: 'OK' }));
