const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const TYPES = ['order', 'table_session', 'kitchen_ticket', 'inventory_item', 'cash_session', 'purchase_order', 'supplier'];
export class CommandResultError extends Error { constructor(code, message) { super(message); this.name = 'CommandResultError'; this.code = code; } }
function invalid(message) { throw new CommandResultError('INVALID_COMMAND_RESULT', message); }
function record(value) { if (!value || typeof value !== 'object' || Array.isArray(value)) return false; const p = Object.getPrototypeOf(value); return p === Object.prototype || p === null; }
function timestamp(value) { if (typeof value !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$/.test(value)) invalid('processedAt debe ser una fecha UTC canónica.'); const d = new Date(value); if (Number.isNaN(d.getTime()) || d.toISOString() !== value) invalid('processedAt no es una fecha válida.'); }
export function validateCommandResult(input) {
  if (!record(input)) invalid('El resultado debe ser un objeto JSON plano.');
  const allowed = new Set(['schemaVersion','requestId','status','processedAt','aggregateType','aggregateId','aggregateVersion','code','message','retryable']);
  for (const key of Object.keys(input)) if (!allowed.has(key)) invalid('Campo no permitido: ' + key);
  for (const key of ['schemaVersion','requestId','status','processedAt']) if (!Object.hasOwn(input,key)) invalid('Falta campo: ' + key);
  if (input.schemaVersion !== 1 || typeof input.requestId !== 'string' || !UUID_PATTERN.test(input.requestId)) invalid('Versión o requestId inválido.');
  if (!['accepted','rejected','conflict'].includes(input.status)) invalid('status inválido.');
  timestamp(input.processedAt);
  if (input.status !== 'rejected') {
    if (!TYPES.includes(input.aggregateType) || typeof input.aggregateId !== 'string' || input.aggregateId.length > 128 || !IDENTIFIER_PATTERN.test(input.aggregateId) || !Number.isSafeInteger(input.aggregateVersion) || input.aggregateVersion < 0) invalid('Identidad o versión canónica del agregado inválida.');
  } else if (Object.hasOwn(input,'aggregateVersion') && (!Number.isSafeInteger(input.aggregateVersion) || input.aggregateVersion < 0)) invalid('aggregateVersion inválida.');
  if (input.status === 'accepted') { if (['code','message','retryable'].some(k => Object.hasOwn(input,k))) invalid('accepted no debe incluir campos de error.'); }
  else {
    if (typeof input.code !== 'string' || !/^[A-Z][A-Z0-9_]{1,63}$/.test(input.code) || typeof input.message !== 'string' || input.message.length < 1 || input.message.length > 500 || typeof input.retryable !== 'boolean') invalid('Resultado de error incompleto o inválido.');
    if (input.status === 'conflict' && input.retryable !== true) invalid('Un conflicto debe reintentarse solo después de reconciliar el agregado.');
  }
  return input;
}
