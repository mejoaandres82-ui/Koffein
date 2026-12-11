export class AuthorizationError extends Error {
  constructor(code, message, status = 403) {
    super(message); this.name = "AuthorizationError"; this.code = code; this.status = status;
  }
}

const validId = value => typeof value === "string" && value.length > 0 && value.length <= 128 &&
  /^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(value);

export async function setRequestScope(client, { userId, tenantId, locationId }) {
  if (!validId(tenantId) || !validId(locationId) || !/^[0-9a-f-]{36}$/i.test(userId || "")) {
    throw new AuthorizationError("INVALID_SCOPE", "La organización o sucursal seleccionada no es válida.", 400);
  }
  await client.query(
    "SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id',$2,true),set_config('app.location_id',$3,true)",
    [userId, tenantId, locationId]
  );
}

export async function authorizeScope(client, { userId, tenantId, locationId }, permission = null) {
  await setRequestScope(client, { userId, tenantId, locationId });
  const result = await client.query(
    "SELECT m.membership_id AS \"membershipId\",t.tenant_id AS \"tenantId\",t.name AS \"tenantName\",l.location_id AS \"locationId\",l.name AS \"locationName\",COALESCE(array_agg(DISTINCT rp.permission_code) FILTER (WHERE rp.permission_code IS NOT NULL),'{}') AS permissions " +
    "FROM nodaltra_memberships m " +
    "JOIN nodaltra_tenants t ON t.tenant_id=m.tenant_id AND t.status='active' " +
    "JOIN nodaltra_locations l ON l.tenant_id=m.tenant_id AND l.location_id=$3 AND l.status='active' " +
    "LEFT JOIN nodaltra_membership_role_bindings b ON b.tenant_id=m.tenant_id AND b.membership_id=m.membership_id " +
    "AND ((b.scope_type='tenant' AND b.scope_id='*') OR (b.scope_type='location' AND b.scope_id=l.location_id)) " +
    "LEFT JOIN nodaltra_roles r ON r.tenant_id=b.tenant_id AND r.role_id=b.role_id " +
    "LEFT JOIN nodaltra_role_permissions rp ON rp.tenant_id=r.tenant_id AND rp.role_id=r.role_id " +
    "WHERE m.tenant_id=$1 AND m.user_id=$2 AND m.status='active' " +
    "GROUP BY m.membership_id,t.tenant_id,t.name,l.location_id,l.name",
    [tenantId, userId, locationId]
  );
  const row = result.rows?.[0];
  if (!row) throw new AuthorizationError("SCOPE_NOT_AUTHORIZED", "No tienes acceso a esta organización o sucursal.", 403);
  if (permission && !row.permissions.includes(permission)) {
    throw new AuthorizationError("PERMISSION_DENIED", "No tienes permiso para realizar esta operación.", 403);
  }
  return Object.freeze({
    membershipId: row.membershipId, tenantId: row.tenantId, tenantName: row.tenantName,
    locationId: row.locationId, locationName: row.locationName,
    permissions: Object.freeze([...row.permissions].sort())
  });
}

export async function getUserScopes(client, userId) {
  if (!/^[0-9a-f-]{36}$/i.test(userId || "")) throw new AuthorizationError("INVALID_USER", "La identidad no es válida.", 401);
  await client.query("SELECT set_config('app.user_id',$1,true)", [userId]);
  const memberships = await client.query(
    "SELECT tenant_id AS \"tenantId\",membership_id AS \"membershipId\" FROM nodaltra_memberships WHERE user_id=$1 AND status='active' ORDER BY tenant_id",
    [userId]
  );
  const scopes = [];
  for (const membership of memberships.rows) {
    await client.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id','*',true)", [membership.tenantId]);
    const locations = await client.query(
      "SELECT t.name AS \"tenantName\",l.location_id AS \"locationId\",l.name AS \"locationName\" " +
      "FROM nodaltra_tenants t JOIN nodaltra_locations l ON l.tenant_id=t.tenant_id " +
      "WHERE t.tenant_id=$1 AND t.status='active' AND l.status='active' ORDER BY l.name",
      [membership.tenantId]
    );
    for (const location of locations.rows) {
      const authorization = await authorizeScope(client, {
        userId, tenantId: membership.tenantId, locationId: location.locationId
      });
      if (authorization.permissions.length) scopes.push({
        tenantId: membership.tenantId, tenantName: location.tenantName,
        locationId: location.locationId, locationName: location.locationName,
        permissions: authorization.permissions
      });
    }
  }
  return scopes;
}