import { randomUUID } from 'node:crypto';

export class OutboxDeliveryError extends Error {
  constructor(code, message, status = 500) {
    super(message); this.name = 'OutboxDeliveryError'; this.code = code; this.status = status;
  }
}

const scopeOf = context => {
  if (!context || typeof context.tenantId !== 'string' || !context.tenantId.trim() ||
      typeof context.locationId !== 'string' || !context.locationId.trim()) {
    throw new OutboxDeliveryError('OUTBOX_SCOPE_REQUIRED', 'Se requiere ámbito de tenant y sucursal.', 401);
  }
  return [context.tenantId, context.locationId];
};


async function scopedUpdate(pool, tenantId, locationId, sql, params) {
  const tx = await pool.connect();
  let open = false;
  try {
    await tx.query('BEGIN'); open = true;
    await tx.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [tenantId, locationId]);
    const result = await tx.query(sql, params);
    await tx.query('COMMIT'); open = false;
    return result;
  } catch (error) {
    if (open) { try { await tx.query('ROLLBACK'); } catch {} }
    throw error;
  } finally { await tx.release(); }
}

const safeErrorCode = error => {
  const candidate = typeof error?.code === 'string' ? error.code : 'DELIVERY_FAILED';
  return /^[A-Z0-9_.-]{1,64}$/.test(candidate) ? candidate : 'DELIVERY_FAILED';
};

/** Claims a bounded batch with SKIP LOCKED; leases allow safe recovery after worker crashes. */
export async function claimOutboxBatch(pool, { context, workerId = randomUUID(), limit = 25, leaseSeconds = 60, topics = null, now = new Date() }) {
  const [tenantId, locationId] = scopeOf(context);
  if (!pool?.connect) throw new TypeError('Se requiere un pool PostgreSQL.');
  if (typeof workerId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,79}$/.test(workerId)) throw new OutboxDeliveryError('INVALID_WORKER_ID', 'Identificador de worker inválido.');
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new OutboxDeliveryError('INVALID_BATCH_SIZE', 'El lote debe ser de 1 a 100 eventos.');
  if (!Number.isInteger(leaseSeconds) || leaseSeconds < 10 || leaseSeconds > 900) throw new OutboxDeliveryError('INVALID_LEASE', 'El lease debe ser de 10 a 900 segundos.');
  if (topics !== null && (!Array.isArray(topics) || topics.length < 1 || topics.length > 20 || topics.some(topic => typeof topic !== 'string' || !/^[a-z][a-z0-9]*(\.[a-z][a-z0-9_]*)+$/.test(topic)))) throw new OutboxDeliveryError('INVALID_TOPICS', 'La lista de topics no es válida.');
  const tx = await pool.connect();
  try {
    await tx.query('BEGIN');
    await tx.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [tenantId, locationId]);
    const result = await tx.query(`
      WITH candidates AS (
        SELECT event_id FROM nodaltra_outbox
        WHERE tenant_id=$1 AND location_id=$2 AND published_at IS NULL
          AND available_at <= $3 AND dead_lettered_at IS NULL AND (locked_until IS NULL OR locked_until <= $3)
          AND ($7::text[] IS NULL OR topic=ANY($7))
        ORDER BY created_at, event_id
        FOR UPDATE SKIP LOCKED
        LIMIT $4
      )
      UPDATE nodaltra_outbox AS o
      SET locked_by=$5, lease_token=gen_random_uuid(), locked_until=$3 + ($6 * interval '1 second'), attempts=o.attempts+1
      FROM candidates c
      WHERE o.event_id=c.event_id
      RETURNING o.event_id AS "eventId",o.topic,o.payload,o.attempts,o.lease_token AS "leaseToken",o.locked_until AS "lockedUntil"
    `, [tenantId, locationId, now, limit, workerId, leaseSeconds, topics]);
    await tx.query('COMMIT');
    return result.rows.map(row => ({ ...row, event: row.payload }));
  } catch (error) {
    try { await tx.query('ROLLBACK'); } catch {}
    throw error;
  } finally { await tx.release(); }
}

/** Marks delivery only after the downstream confirms success; lease ownership is mandatory. */
export async function markOutboxPublished(pool, { context, eventId, workerId, leaseToken, publishedAt = new Date() }) {
  const [tenantId, locationId] = scopeOf(context);
  const result = await scopedUpdate(pool, tenantId, locationId, `
    UPDATE nodaltra_outbox SET published_at=$6,locked_by=NULL,locked_until=NULL,last_error_code=NULL
    WHERE tenant_id=$1 AND location_id=$2 AND event_id=$3 AND locked_by=$4 AND lease_token=$5 AND published_at IS NULL
  `, [tenantId, locationId, eventId, workerId, leaseToken, publishedAt]);
  if (result.rowCount !== 1) throw new OutboxDeliveryError('OUTBOX_LEASE_LOST', 'El lease expiró o el evento ya fue procesado.', 409);
  return { eventId, published: true };
}

/** Releases a failed delivery with capped exponential backoff; the event remains durable. */
export async function rescheduleOutboxFailure(pool, { context, eventId, workerId, leaseToken, attempts, error, now = new Date(), baseDelaySeconds = 5, maxDelaySeconds = 3600, maxAttempts = 12 }) {
  const [tenantId, locationId] = scopeOf(context);
  if (!Number.isInteger(attempts) || attempts < 1) throw new OutboxDeliveryError('INVALID_ATTEMPTS', 'Contador de intentos inválido.');
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 100) throw new OutboxDeliveryError('INVALID_MAX_ATTEMPTS', 'Máximo de intentos inválido.');
  const delay = Math.min(maxDelaySeconds, baseDelaySeconds * (2 ** Math.min(attempts - 1, 20)));
  const deadLetter = attempts >= maxAttempts;
  const result = await scopedUpdate(pool, tenantId, locationId, `
    UPDATE nodaltra_outbox SET
      available_at=CASE WHEN $8 THEN available_at ELSE $5 + ($6 * interval '1 second') END,
      locked_by=NULL,lease_token=NULL,locked_until=NULL,last_error_code=$7,
      dead_lettered_at=CASE WHEN $8 THEN $5 ELSE dead_lettered_at END
    WHERE tenant_id=$1 AND location_id=$2 AND event_id=$3 AND locked_by=$4 AND lease_token=$9 AND published_at IS NULL AND dead_lettered_at IS NULL
  `, [tenantId, locationId, eventId, workerId, now, delay, safeErrorCode(error), deadLetter, leaseToken]);
  if (result.rowCount !== 1) throw new OutboxDeliveryError('OUTBOX_LEASE_LOST', 'No se pudo liberar el lease del evento.', 409);
  return deadLetter
    ? { eventId, status: 'dead_lettered', attempts }
    : { eventId, status: 'retry_scheduled', retryAt: new Date(now.getTime() + delay * 1000), delaySeconds: delay };
}

/** Returns tenant/location-scoped operational counts without exposing event payloads. */
export async function getOutboxHealth(pool, { context, now = new Date() }) {
  const [tenantId, locationId] = scopeOf(context);
  const result = await scopedUpdate(pool, tenantId, locationId, `
    SELECT
      count(*) FILTER (WHERE published_at IS NULL AND dead_lettered_at IS NULL)::integer AS pending,
      count(*) FILTER (WHERE published_at IS NULL AND dead_lettered_at IS NULL AND locked_until > $3)::integer AS leased,
      count(*) FILTER (WHERE dead_lettered_at IS NOT NULL)::integer AS dead_lettered,
      count(*) FILTER (WHERE published_at IS NOT NULL)::integer AS published,
      min(created_at) FILTER (WHERE published_at IS NULL AND dead_lettered_at IS NULL) AS oldest_pending_at
    FROM nodaltra_outbox
    WHERE tenant_id=$1 AND location_id=$2
  `, [tenantId, locationId, now]);
  const row = result.rows?.[0] ?? {};
  return {
    pending: Number(row.pending ?? 0),
    leased: Number(row.leased ?? 0),
    deadLettered: Number(row.dead_lettered ?? 0),
    published: Number(row.published ?? 0),
    oldestPendingAt: row.oldest_pending_at ?? null
  };
}

/** Renews a lease only when both worker identity and per-claim fencing token match. */
export async function renewOutboxLease(pool, { context, eventId, workerId, leaseToken, leaseSeconds = 60, now = new Date() }) {
  const [tenantId, locationId] = scopeOf(context);
  if (!Number.isInteger(leaseSeconds) || leaseSeconds < 10 || leaseSeconds > 900) throw new OutboxDeliveryError('INVALID_LEASE', 'El lease debe ser de 10 a 900 segundos.');
  const result = await scopedUpdate(pool, tenantId, locationId, `
    UPDATE nodaltra_outbox SET locked_until=$6 + ($7 * interval '1 second')
    WHERE tenant_id=$1 AND location_id=$2 AND event_id=$3 AND locked_by=$4 AND lease_token=$5
      AND published_at IS NULL AND dead_lettered_at IS NULL
  `, [tenantId, locationId, eventId, workerId, leaseToken, now, leaseSeconds]);
  if (result.rowCount !== 1) throw new OutboxDeliveryError('OUTBOX_LEASE_LOST', 'No se pudo renovar el lease.', 409);
  return { eventId, renewed: true };
}

/** At-least-once delivery: downstream must deduplicate using the stable eventId key. */
export async function publishOutboxBatch(pool, { context, workerId = randomUUID(), limit = 25, leaseSeconds = 60, maxAttempts = 12, topics = null, deliver, now = new Date() }) {
  if (typeof deliver !== 'function') throw new TypeError('Se requiere un adaptador de entrega.');
  const claimed = await claimOutboxBatch(pool, { context, workerId, limit, leaseSeconds, topics, now });
  const results = [];
  for (const item of claimed) {
    try {
      let heartbeatBusy = false;
      let heartbeatFailure = null;
      let heartbeatPromise = Promise.resolve();
      const heartbeat = setInterval(() => {
        if (heartbeatBusy) return;
        heartbeatBusy = true;
        heartbeatPromise = renewOutboxLease(pool, { context, eventId: item.eventId, workerId, leaseToken: item.leaseToken, leaseSeconds })
          .catch(error => { heartbeatFailure = error; })
          .finally(() => { heartbeatBusy = false; });
      }, Math.max(1000, Math.floor(leaseSeconds * 1000 / 3)));
      heartbeat.unref?.();
      try {
        await deliver(item.event, { idempotencyKey: item.eventId, eventId: item.eventId, topic: item.topic });
      } finally {
        clearInterval(heartbeat);
        await heartbeatPromise;
      }
      if (heartbeatFailure) throw heartbeatFailure;
      await markOutboxPublished(pool, { context, eventId: item.eventId, workerId, leaseToken: item.leaseToken, publishedAt: now });
      results.push({ eventId: item.eventId, status: 'published' });
    } catch (error) {
      if (error instanceof OutboxDeliveryError && error.code === 'OUTBOX_LEASE_LOST') {
        results.push({ eventId: item.eventId, status: 'lease_lost' });
        continue;
      }
      try {
        const retry = await rescheduleOutboxFailure(pool, { context, eventId: item.eventId, workerId, leaseToken: item.leaseToken, attempts: item.attempts, error, now, maxAttempts });
        results.push({ eventId: item.eventId, ...retry });
      } catch (releaseError) {
        results.push({ eventId: item.eventId, status: 'lease_lost', errorCode: safeErrorCode(releaseError) });
      }
    }
  }
  return { workerId, claimed: claimed.length, results };
}

/** Runs until aborted. Shutdown waits for the active batch and never discards claimed rows. */
export async function runOutboxWorker(pool, {
  context, deliver, workerId = randomUUID(), limit = 1, leaseSeconds = 60,
  maxAttempts = 12, topics = null, pollIntervalMs = 1000, signal,
  onBatch = () => {}, onError = () => {}
} = {}) {
  if (typeof deliver !== 'function') throw new TypeError('Se requiere un adaptador de entrega.');
  if (!Number.isInteger(pollIntervalMs) || pollIntervalMs < 100 || pollIntervalMs > 60000) {
    throw new OutboxDeliveryError('INVALID_POLL_INTERVAL', 'El intervalo debe ser de 100 a 60000 ms.');
  }
  if (signal && typeof signal.addEventListener !== 'function') throw new TypeError('AbortSignal inválida.');
  let batches = 0;
  let published = 0;
  let failed = 0;
  const wait = () => new Promise(resolve => {
    if (signal?.aborted) return resolve();
    const timer = setTimeout(done, pollIntervalMs);
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    signal?.addEventListener('abort', done, { once: true });
  });
  while (!signal?.aborted) {
    try {
      const batch = await publishOutboxBatch(pool, { context, deliver, workerId, limit, leaseSeconds, maxAttempts, topics });
      batches += 1;
      published += batch.results.filter(item => item.status === 'published').length;
      failed += batch.results.filter(item => item.status === 'retry_scheduled' || item.status === 'dead_lettered' || item.status === 'lease_lost').length;
      await onBatch({ ...batch, totals: { batches, published, failed } });
      if (batch.claimed === 0) await wait();
    } catch (error) {
      failed += 1;
      try { await onError(error, { workerId, totals: { batches, published, failed } }); } catch {}
      await wait();
    }
  }
  return { workerId, stopped: true, totals: { batches, published, failed } };
}
