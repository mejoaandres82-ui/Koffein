import { createHash } from 'node:crypto';

export class ConsumerInboxError extends Error {
  constructor(code, message, status = 400) {
    super(message); this.name = 'ConsumerInboxError'; this.code = code; this.status = status;
  }
}

function normalizeJson(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (Array.isArray(value)) return value.map(normalizeJson);
  if (value && typeof value === 'object' && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, normalizeJson(value[key])]));
  }
  throw new ConsumerInboxError('INVALID_EVENT_PAYLOAD', 'El evento debe ser JSON válido.');
}

function eventHash(event) {
  const serialized = JSON.stringify(normalizeJson(event));
  if (Buffer.byteLength(serialized, 'utf8') > 65536) {
    throw new ConsumerInboxError('EVENT_TOO_LARGE', 'El evento excede el límite de 64 KiB.', 413);
  }
  return createHash('sha256').update(serialized).digest('hex');
}

/**
 * Runs a database-only consumer handler once per tenant/location/consumer/event.
 * Inbox receipt and handler side effects commit or roll back together.
 */
export async function consumeEventOnce(pool, {
  context, consumerName, eventId, event, handle
}) {
  if (!context || typeof context.tenantId !== 'string' || !context.tenantId.trim() ||
      typeof context.locationId !== 'string' || !context.locationId.trim()) {
    throw new ConsumerInboxError('INBOX_SCOPE_REQUIRED', 'Se requiere ámbito de tenant y sucursal.', 401);
  }
  if (typeof consumerName !== 'string' || !/^[a-z][a-z0-9._-]{1,79}$/.test(consumerName)) {
    throw new ConsumerInboxError('INVALID_CONSUMER_NAME', 'Nombre de consumidor inválido.');
  }
  if (typeof eventId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId)) {
    throw new ConsumerInboxError('INVALID_EVENT_ID', 'Identificador de evento inválido.');
  }
  if (typeof handle !== 'function') throw new TypeError('Se requiere un handler transaccional.');
  if (!pool?.connect) throw new TypeError('Se requiere un pool PostgreSQL.');
  const hash = eventHash(event);
  const client = await pool.connect();
  let open = false;
  try {
    await client.query('BEGIN'); open = true;
    await client.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [context.tenantId, context.locationId]);
    const inserted = await client.query(`
      INSERT INTO nodaltra_consumer_inbox(tenant_id,location_id,consumer_name,event_id,event_hash)
      VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(tenant_id,location_id,consumer_name,event_id) DO NOTHING
      RETURNING event_id
    `, [context.tenantId, context.locationId, consumerName, eventId, hash]);
    if (inserted.rowCount === 0) {
      const existing = await client.query(`
        SELECT event_hash FROM nodaltra_consumer_inbox
        WHERE tenant_id=$1 AND location_id=$2 AND consumer_name=$3 AND event_id=$4
      `, [context.tenantId, context.locationId, consumerName, eventId]);
      if (existing.rows[0]?.event_hash !== hash) {
        throw new ConsumerInboxError('INBOX_EVENT_MISMATCH', 'El mismo eventId llegó con contenido diferente.', 409);
      }
      await client.query('COMMIT'); open = false;
      return { duplicate: true, eventId, consumerName };
    }
    const result = await handle(client, event, { eventId, consumerName, tenantId: context.tenantId, locationId: context.locationId });
    await client.query('COMMIT'); open = false;
    return { duplicate: false, eventId, consumerName, result };
  } catch (error) {
    if (open) { try { await client.query('ROLLBACK'); } catch {} }
    throw error;
  } finally {
    await client.release();
  }
}
