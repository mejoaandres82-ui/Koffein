const ARRAY_FIELDS = ['ingredients','suppliers','recipes','products','orders','purchaseOrders','stockMovements','cashMovements','cashShifts','wasteRecords','audit'];
const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const hasId = value => isRecord(value) && typeof value.id === 'string' && value.id.length > 0;

export function validateBackupPayload(payload) {
  if (!isRecord(payload)) throw new Error('El archivo no contiene un objeto de respaldo válido.');
  if (payload.format !== 'koffein-control-local-backup' || payload.version !== 1) throw new Error('Formato o versión de respaldo no compatible.');
  if (!isRecord(payload.state) || payload.state.schemaVersion !== 1) throw new Error('El respaldo no contiene un estado Koffein Control compatible.');
  const state = payload.state;
  if (typeof state.branchId !== 'string' || !state.branchId || typeof state.branchName !== 'string') throw new Error('El respaldo no identifica una sucursal válida.');
  for (const field of ARRAY_FIELDS) {
    if (!Array.isArray(state[field])) throw new Error(`El respaldo está incompleto: falta ${field}.`);
    if (state[field].length > 50000) throw new Error(`El respaldo excede el límite de registros en ${field}.`);
    if (state[field].some(item => !hasId(item))) throw new Error(`Hay registros inválidos en ${field}.`);
  }
  if (state.ingredients.some(item => !Number.isFinite(Number(item.stock)) || Number(item.stock) < 0)) throw new Error('El respaldo contiene existencias inválidas.');
  if (state.orders.some(item => !Array.isArray(item.lines) || !Number.isFinite(Number(item.totalMinor)))) throw new Error('El respaldo contiene órdenes incompletas.');
  if (state.purchaseOrders.some(item => !Array.isArray(item.lines))) throw new Error('El respaldo contiene órdenes de compra incompletas.');
  return JSON.parse(JSON.stringify(state));
}

export async function readBackupFile(file) {
  if (!file || typeof file.text !== 'function') throw new Error('Selecciona un archivo JSON de respaldo.');
  if (file.size > MAX_BACKUP_BYTES) throw new Error('El archivo supera el límite de 5 MB.');
  let payload;
  try { payload = JSON.parse(await file.text()); } catch { throw new Error('No se pudo leer el JSON. El archivo puede estar dañado.'); }
  return validateBackupPayload(payload);
}
