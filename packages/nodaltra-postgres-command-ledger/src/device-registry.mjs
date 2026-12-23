export class DeviceRegistryError extends Error {
  constructor(code, message, status = 400) { super(message); this.name = 'DeviceRegistryError'; this.code = code; this.status = status; }
}
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,79}$/.test(value);

export async function registerDevice(pool, { tenantId, locationId, deviceId }) {
  if (!pool?.connect) throw new TypeError('Se requiere pool PostgreSQL.');
  if (![tenantId, locationId].every(v => typeof v === 'string' && v.trim()) || !validId(deviceId))
    throw new DeviceRegistryError('INVALID_DEVICE', 'Identificador o ámbito de dispositivo inválido.');
  const tx = await pool.connect();
  try {
    await tx.query('BEGIN');
    await tx.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [tenantId, locationId]);
    const existing = await tx.query('SELECT status, location_id FROM nodaltra_devices WHERE tenant_id=$1 AND device_id=$2 FOR UPDATE', [tenantId, deviceId]);
    if (existing.rowCount) {
      if (existing.rows[0].location_id !== locationId)
        throw new DeviceRegistryError('DEVICE_SCOPE_CONFLICT', 'El dispositivo ya está asociado a otra sucursal.', 409);
      if (existing.rows[0].status === 'revoked')
        throw new DeviceRegistryError('DEVICE_REVOKED', 'Un dispositivo revocado requiere un nuevo identificador.', 409);
      await tx.query('COMMIT');
      return { deviceId, status: 'active', alreadyRegistered: true };
    }
    await tx.query("INSERT INTO nodaltra_devices(tenant_id,device_id,location_id,status) VALUES($1,$2,$3,'active')", [tenantId, deviceId, locationId]);
    await tx.query('COMMIT');
    return { deviceId, status: 'active', alreadyRegistered: false };
  } catch (error) { try { await tx.query('ROLLBACK'); } catch {} throw error; }
  finally { await tx.release(); }
}

export async function revokeDevice(pool, { tenantId, locationId, deviceId }) {
  if (!pool?.connect) throw new TypeError('Se requiere pool PostgreSQL.');
  if (![tenantId, locationId].every(v => typeof v === 'string' && v.trim()) || !validId(deviceId))
    throw new DeviceRegistryError('INVALID_DEVICE', 'Identificador o ámbito de dispositivo inválido.');
  const tx = await pool.connect();
  try {
    await tx.query('BEGIN');
    await tx.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true)", [tenantId, locationId]);
    const result = await tx.query("UPDATE nodaltra_devices SET status='revoked',revoked_at=now() WHERE tenant_id=$1 AND location_id=$2 AND device_id=$3 AND status='active' RETURNING device_id", [tenantId, locationId, deviceId]);
    await tx.query('COMMIT');
    if (!result.rowCount) throw new DeviceRegistryError('DEVICE_NOT_ACTIVE', 'No existe un dispositivo activo en esta sucursal.', 404);
    return { deviceId, status: 'revoked' };
  } catch (error) { try { await tx.query('ROLLBACK'); } catch {} throw error; }
  finally { await tx.release(); }
}
