import { createHmac, timingSafeEqual } from 'node:crypto';

export class CatalogSyncError extends Error {
  constructor(code, message, status = 400) { super(message); this.name = 'CatalogSyncError'; this.code = code; this.status = status; }
}
const ID = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,79}$/;
const CURRENCIES = new Set(['MXN', 'USD']);
export function validateCatalogPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !ID.test(payload.catalogVersion || '') || !Array.isArray(payload.items) || payload.items.length > 5000)
    throw new CatalogSyncError('INVALID_CATALOG', 'Versión o lista de catálogo inválida.');
  const seen = new Set();
  const items = payload.items.map(item => {
    if (!item || typeof item !== 'object' || !ID.test(item.itemId || '') || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 180
      || !Number.isSafeInteger(item.priceMinor) || item.priceMinor < 0 || !CURRENCIES.has(item.currency)
      || !['active', 'inactive'].includes(item.status)) throw new CatalogSyncError('INVALID_CATALOG_ITEM', 'Un artículo del catálogo no cumple el contrato.');
    if (seen.has(item.itemId)) throw new CatalogSyncError('DUPLICATE_CATALOG_ITEM', 'El catálogo contiene identificadores duplicados.');
    seen.add(item.itemId);
    return { itemId: item.itemId, name: item.name.trim(), priceMinor: item.priceMinor, currency: item.currency, status: item.status };
  });
  return { catalogVersion: payload.catalogVersion, items };
}
export function verifyCatalogSignature({ rawBody, timestamp, signature, secret, now = Date.now(), toleranceMs = 5 * 60 * 1000 }) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) throw new CatalogSyncError('SYNC_NOT_CONFIGURED', 'La integración requiere un secreto de al menos 32 bytes.', 503);
  const ts = Number(timestamp);
  if (!Number.isSafeInteger(ts) || Math.abs(now - ts) > toleranceMs) throw new CatalogSyncError('STALE_SYNC_SIGNATURE', 'La firma está fuera de la ventana permitida.', 401);
  const expected = createHmac('sha256', secret).update(String(ts)).update('.').update(rawBody).digest('hex');
  const supplied = typeof signature === 'string' ? signature.replace(/^sha256=/, '') : '';
  if (!/^[a-f0-9]{64}$/i.test(supplied) || !timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(supplied, 'hex')))
    throw new CatalogSyncError('INVALID_SYNC_SIGNATURE', 'Firma de sincronización inválida.', 401);
  return true;
}

/** Trusted integration adapter only. tenant/location are resolved by server-side integration config, never payload fields. */
export async function applyCatalogSnapshot(pool, { tenantId, locationId, rawBody, timestamp, signature, secret, now = Date.now() }) {
  verifyCatalogSignature({ rawBody, timestamp, signature, secret, now });
  let payload;
  try { payload = validateCatalogPayload(JSON.parse(rawBody)); }
  catch (error) { if (error instanceof CatalogSyncError) throw error; throw new CatalogSyncError('INVALID_CATALOG_JSON', 'El cuerpo no contiene JSON válido.'); }
  if (!pool?.connect || !tenantId || !locationId) throw new TypeError('Pool y ámbito de integración son obligatorios.');
  const tx = await pool.connect();
  try {
    await tx.query('BEGIN');
    await tx.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [tenantId, locationId]);
    const ownership = await tx.query('SELECT source_mode FROM nodaltra_catalog_control WHERE tenant_id=$1 AND location_id=$2 FOR UPDATE', [tenantId, locationId]);
    if (ownership.rowCount && ownership.rows[0].source_mode !== 'external') throw new CatalogSyncError('CATALOG_SOURCE_MANUAL', 'La sucursal administra su catálogo en NODALTRA; la sincronización externa está deshabilitada.', 409);
    const current = await tx.query('SELECT catalog_version FROM nodaltra_catalog_sync_state WHERE tenant_id=$1 AND location_id=$2 FOR UPDATE', [tenantId, locationId]);
    if (current.rowCount && current.rows[0].catalog_version >= payload.catalogVersion)
      throw new CatalogSyncError('STALE_CATALOG_VERSION', 'La versión recibida no es posterior a la versión aplicada.', 409);
    // Treat each payload as a complete snapshot: unseen SKUs become inactive in the same transaction.
    await tx.query(`UPDATE nodaltra_catalog_items SET status='inactive',catalog_version=$3,updated_at=now() WHERE tenant_id=$1 AND location_id=$2`, [tenantId, locationId, payload.catalogVersion]);
    for (const item of payload.items) {
      await tx.query(`INSERT INTO nodaltra_catalog_items(tenant_id,location_id,item_id,name,price_minor,currency,status,catalog_version,updated_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,now())
        ON CONFLICT(tenant_id,location_id,item_id) DO UPDATE SET name=EXCLUDED.name,price_minor=EXCLUDED.price_minor,currency=EXCLUDED.currency,status=EXCLUDED.status,catalog_version=EXCLUDED.catalog_version,updated_at=now()`,
      [tenantId, locationId, item.itemId, item.name, item.priceMinor, item.currency, item.status, payload.catalogVersion]);
    }
    await tx.query(`INSERT INTO nodaltra_catalog_sync_state(tenant_id,location_id,catalog_version,item_count,applied_at)
      VALUES($1,$2,$3,$4,now()) ON CONFLICT(tenant_id,location_id) DO UPDATE SET catalog_version=EXCLUDED.catalog_version,item_count=EXCLUDED.item_count,applied_at=now()`,
    [tenantId, locationId, payload.catalogVersion, payload.items.length]);
    await tx.query('COMMIT');
    return { catalogVersion: payload.catalogVersion, itemCount: payload.items.length };
  } catch (error) { try { await tx.query('ROLLBACK'); } catch {} throw error; }
  finally { await tx.release(); }
}
