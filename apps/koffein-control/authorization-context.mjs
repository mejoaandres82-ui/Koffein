import { IdentityAccessError } from './identity-access.mjs';

export function resolveAuthorizationContext(db, { userId, tenantId, locationId }) {
  for (const [key, value] of Object.entries({ userId, tenantId, locationId })) {
    if (typeof value !== 'string' || !value.trim() || value.length > 128) {
      throw new IdentityAccessError('INVALID_AUTH_CONTEXT', `Contexto inválido: ${key}.`, 400);
    }
  }
  const tenant = db.prepare("SELECT id,status FROM tenants WHERE id=?").get(tenantId);
  if (!tenant || tenant.status !== 'active') {
    throw new IdentityAccessError('TENANT_UNAVAILABLE', 'La organización no está disponible.', 403);
  }
  const location = db.prepare("SELECT id,tenant_id,status FROM locations WHERE id=? AND tenant_id=?").get(locationId, tenantId);
  if (!location || location.status !== 'active') {
    throw new IdentityAccessError('LOCATION_OUT_OF_SCOPE', 'La sucursal no pertenece a esta organización o no está activa.', 403);
  }
  const membership = db.prepare(`
    SELECT id,status FROM memberships
    WHERE tenant_id=? AND user_id=? AND status='active'
  `).get(tenantId, userId);
  if (!membership) {
    throw new IdentityAccessError('MEMBERSHIP_REQUIRED', 'El usuario no tiene una membresía activa en esta organización.', 403);
  }
  const permissions = db.prepare(`
    SELECT DISTINCT rp.permission_code AS code
    FROM membership_role_bindings b
    JOIN role_permissions rp
      ON rp.tenant_id=b.tenant_id AND rp.role_id=b.role_id
    JOIN roles r
      ON r.tenant_id=b.tenant_id AND r.id=b.role_id
    WHERE b.tenant_id=? AND b.membership_id=?
      AND r.tenant_id=? AND r.is_system IN (0,1)
      AND (
        (b.scope_type='tenant' AND b.scope_id IS NULL)
        OR (b.scope_type='location' AND b.scope_id=?)
      )
  `).all(tenantId, membership.id, tenantId, locationId).map(row => row.code);
  return Object.freeze({
    userId,
    tenantId,
    locationId,
    membershipId: membership.id,
    permissions: Object.freeze([...new Set(permissions)].sort())
  });
}

export function hasPermission(context, permissionCode) {
  return Boolean(context && Array.isArray(context.permissions) && context.permissions.includes(permissionCode));
}

export function requirePermission(context, permissionCode) {
  if (!hasPermission(context, permissionCode)) {
    throw new IdentityAccessError('PERMISSION_DENIED', 'No tienes permiso para realizar esta operación.', 403);
  }
  return true;
}
