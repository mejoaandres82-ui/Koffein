import { createHash, randomBytes, randomUUID } from 'node:crypto';

function fail(code, message, status = 422) {
  return Object.assign(new Error(message), { code, status });
}
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const digest = token => createHash('sha256').update(token).digest('hex');

function normalizeEmail(value) {
  if (typeof value !== 'string') throw fail('INVALID_INVITATION_EMAIL', 'Indica un correo electrónico válido.');
  const email = value.trim().toLowerCase();
  if (email.length < 3 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw fail('INVALID_INVITATION_EMAIL', 'Indica un correo electrónico válido.');
  }
  return email;
}

/** Creates a 256-bit, single-use invitation. Only its SHA-256 digest is persisted. */
export async function createInvitation(tx, {
  tenantId, locationId, userId, email, roleId, scopeType = 'location',
  scopeId = locationId, appOrigin, permissions = [], now = () => new Date()
}) {
  const normalizedEmail = normalizeEmail(email);
  if (!uuid(roleId) || !['tenant','location'].includes(scopeType)) throw fail('INVALID_INVITATION', 'El rol o alcance de la invitación no es válido.');
  if (scopeType === 'tenant') scopeId = '*';
  else if (typeof scopeId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(scopeId)) throw fail('INVALID_INVITATION_SCOPE', 'La sucursal de la invitación no es válida.');
  if (typeof appOrigin !== 'string') throw fail('INVITATION_ORIGIN_UNAVAILABLE', 'El origen de la aplicación no está configurado.', 503);
  let origin;
  try { origin = new URL(appOrigin); } catch { throw fail('INVITATION_ORIGIN_UNAVAILABLE', 'El origen de la aplicación no está configurado.', 503); }
  if (origin.protocol !== 'https:' || origin.origin !== appOrigin.replace(/\/+$/, '')) throw fail('INVITATION_ORIGIN_UNAVAILABLE', 'El origen de invitación debe ser HTTPS.', 503);

  const role = await tx.query('SELECT role_id,code FROM nodaltra_roles WHERE tenant_id=$1 AND role_id=$2',[tenantId,roleId]);
  if (!role.rowCount) throw fail('INVITATION_ROLE_NOT_FOUND', 'El rol no existe en esta organización.', 404);
  const targetPermissions = await tx.query(
    'SELECT permission_code FROM nodaltra_role_permissions WHERE tenant_id=$1 AND role_id=$2',
    [tenantId,roleId]
  );
  const allowed = new Set(Array.isArray(permissions) ? permissions : []);
  if (targetPermissions.rows.some(row => !allowed.has(row.permission_code))) {
    throw fail('INVITATION_PERMISSION_ESCALATION', 'No puedes asignar permisos que tu cuenta no posee.', 403);
  }
  if (scopeType === 'location') {
    const location = await tx.query("SELECT location_id FROM nodaltra_locations WHERE tenant_id=$1 AND location_id=$2 AND status='active'",[tenantId,scopeId]);
    if (!location.rowCount) throw fail('INVITATION_LOCATION_NOT_FOUND', 'La sucursal no existe o está suspendida.', 404);
  }

  const token = randomBytes(32).toString('base64url');
  const invitationId = randomUUID();
  const createdAt = now();
  const expiresAt = new Date(createdAt.getTime() + 7 * 24 * 60 * 60 * 1000);
  await tx.query(
    'INSERT INTO nodaltra_invitations(tenant_id,invitation_id,email,token_hash,role_id,scope_type,scope_id,invited_by,expires_at,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
    [tenantId,invitationId,normalizedEmail,digest(token),roleId,scopeType,scopeId,userId,expiresAt,createdAt]
  );
  const inviteUrl = new URL(role.rows[0].code === 'producer' ? '/campo' : '/invite', origin);
  // Keep the bearer token in the URL fragment: browsers do not send fragments
  // in HTTP requests or Referer headers.
  inviteUrl.hash = new URLSearchParams({
    tenantId,
    locationId: scopeType === 'location' ? scopeId : locationId,
    token
  }).toString();
  return { invitationId, email: normalizedEmail, scopeType, scopeId, expiresAt: expiresAt.toISOString(), inviteUrl: inviteUrl.toString() };
}

export async function listInvitations(tx, { tenantId, locationId, canManageTenant = false }) {
  const result = await tx.query(
    'SELECT invitation_id AS "invitationId",email,role_id AS "roleId",scope_type AS "scopeType",scope_id AS "scopeId",expires_at AS "expiresAt",accepted_at AS "acceptedAt",revoked_at AS "revokedAt",created_at AS "createdAt" FROM nodaltra_invitations WHERE tenant_id=$1 AND ($3::boolean OR scope_type=\'tenant\' OR (scope_type=\'location\' AND scope_id=$2)) ORDER BY created_at DESC LIMIT 100',
    [tenantId,locationId,canManageTenant]
  );
  return result.rows;
}

export async function revokeInvitation(tx, { tenantId, invitationId, locationId, canManageTenant = false }) {
  if (!uuid(invitationId)) throw fail('INVALID_INVITATION_ID', 'El identificador de invitación no es válido.');
  const result = await tx.query(
    'UPDATE nodaltra_invitations SET revoked_at=now() WHERE tenant_id=$1 AND invitation_id=$2 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now() AND ($3::boolean OR (scope_type=\'location\' AND scope_id=$4)) RETURNING invitation_id',
    [tenantId,invitationId,canManageTenant,locationId]
  );
  if (!result.rowCount) throw fail('INVITATION_NOT_REVOCABLE', 'La invitación no existe, expiró o ya fue utilizada.', 409);
  return { invitationId, revoked: true };
}

/** Accepts an invite only for the authenticated, verified email and requested tenant scope. */
export async function acceptInvitation(tx, {
  tenantId, locationId, userId, email, displayName, token
}) {
  const normalizedEmail = normalizeEmail(email);
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw fail('INVALID_INVITATION_TOKEN', 'El enlace de invitación no es válido.', 400);
  if (!uuid(userId)) throw fail('INVALID_USER', 'La identidad autenticada no es válida.', 401);
  await tx.query(
    "SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id',$2,true),set_config('app.location_id',$3,true)",
    [userId,tenantId,locationId]
  );
  const location = await tx.query(
    "SELECT location_id FROM nodaltra_locations WHERE tenant_id=$1 AND location_id=$2 AND status='active'",
    [tenantId,locationId]
  );
  if (!location.rowCount) throw fail('INVITATION_LOCATION_NOT_FOUND', 'La sucursal seleccionada no existe o está suspendida.', 404);
  const selected = await tx.query(
    'SELECT invitation_id,role_id,scope_type,scope_id FROM nodaltra_invitations WHERE tenant_id=$1 AND token_hash=$2 AND lower(email)=lower($3) AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now() FOR UPDATE',
    [tenantId,digest(token),normalizedEmail]
  );
  if (!selected.rowCount) throw fail('INVITATION_INVALID_OR_EXPIRED', 'La invitación no existe, expiró, fue revocada o pertenece a otro correo.', 403);
  const invitation = selected.rows[0];
  if (invitation.scope_type === 'location' && invitation.scope_id !== locationId) {
    throw fail('INVITATION_SCOPE_MISMATCH', 'La invitación pertenece a otra sucursal.', 403);
  }
  const membership = await tx.query(
    "INSERT INTO nodaltra_memberships(tenant_id,membership_id,user_id,email,display_name,status) VALUES($1,$2,$3,$4,$5,'active') ON CONFLICT(tenant_id,user_id) DO UPDATE SET email=EXCLUDED.email,display_name=EXCLUDED.display_name,status='active' RETURNING membership_id",
    [tenantId,randomUUID(),userId,normalizedEmail,(typeof displayName === 'string' && displayName.trim() ? displayName.trim().slice(0,160) : normalizedEmail)]
  );
  const membershipId = membership.rows[0].membership_id;
  await tx.query(
    'INSERT INTO nodaltra_membership_role_bindings(tenant_id,binding_id,membership_id,role_id,scope_type,scope_id) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(tenant_id,membership_id,role_id,scope_type,scope_id) DO NOTHING',
    [tenantId,randomUUID(),membershipId,invitation.role_id,invitation.scope_type,invitation.scope_id]
  );
  await tx.query(
    'UPDATE nodaltra_invitations SET accepted_at=now(),accepted_by=$3 WHERE tenant_id=$1 AND invitation_id=$2',
    [tenantId,invitation.invitation_id,userId]
  );
  return { invitationId: invitation.invitation_id, membershipId, tenantId, locationId, accepted: true };
}
