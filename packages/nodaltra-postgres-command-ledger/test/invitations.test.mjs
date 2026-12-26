import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { acceptInvitation, createInvitation, listInvitations, revokeInvitation } from '../src/invitations.mjs';

const base = {
  tenantId: 'tenant-a', locationId: 'location-a',
  userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
};
const roleId = '33333333-3333-4333-8333-333333333333';

test('creates a 256-bit invitation and stores only its digest in a URL fragment', async () => {
  const calls = [];
  const tx = { async query(sql, params = []) {
    calls.push({ sql, params });
    if (sql.includes('SELECT role_id,code FROM nodaltra_roles')) return { rowCount: 1, rows: [{ role_id: roleId, code: 'operator' }] };
    if (sql.includes('SELECT permission_code FROM nodaltra_role_permissions')) return { rowCount: 1, rows: [{ permission_code: 'operations.read' }] };
    if (sql.includes('SELECT location_id FROM nodaltra_locations')) return { rowCount: 1, rows: [{ location_id: 'location-a' }] };
    return { rowCount: 1, rows: [] };
  }};
  const invitation = await createInvitation(tx, {
    ...base, email: ' Staff@Example.com ', roleId, scopeType: 'location',
    appOrigin: 'https://app.example.com', permissions: ['operations.read'],
    now: () => new Date('2026-12-10T12:00:00.000Z')
  });
  const url = new URL(invitation.inviteUrl);
  const params = new URLSearchParams(url.hash.slice(1));
  const token = params.get('token');
  assert.equal(invitation.email, 'staff@example.com');
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(url.search, '');
  assert.equal(params.get('tenantId'), 'tenant-a');
  assert.equal(params.get('locationId'), 'location-a');
  const insert = calls.find(call => call.sql.includes('INSERT INTO nodaltra_invitations'));
  assert.ok(insert);
  assert.equal(insert.params[2], 'staff@example.com');
  assert.equal(insert.params[3], createHash('sha256').update(token).digest('hex'));
  assert.notEqual(insert.params[3], token);
});

test('producer invitation opens the simple field portal directly', async () => {
  const tx = { async query(sql) {
    if (sql.includes('SELECT role_id,code FROM nodaltra_roles')) return { rowCount:1, rows:[{role_id:roleId,code:'producer'}] };
    if (sql.includes('SELECT permission_code FROM nodaltra_role_permissions')) return { rowCount:1, rows:[{permission_code:'field.intake.submit'}] };
    if (sql.includes('SELECT location_id FROM nodaltra_locations')) return { rowCount:1, rows:[{location_id:'location-a'}] };
    return { rowCount:1, rows:[] };
  }};
  const invitation = await createInvitation(tx,{
    ...base,email:'producer@example.com',roleId,scopeType:'location',
    appOrigin:'https://app.example.com',permissions:['field.intake.submit']
  });
  const url = new URL(invitation.inviteUrl);
  assert.equal(url.pathname,'/campo');
  assert.equal(new URLSearchParams(url.hash.slice(1)).has('token'),true);
});

test('producer invitation opens the simple field portal directly', async () => {
  const tx = { async query(sql) {
    if (sql.includes('SELECT role_id,code FROM nodaltra_roles')) return { rowCount:1, rows:[{role_id:roleId,code:'producer'}] };
    if (sql.includes('SELECT permission_code FROM nodaltra_role_permissions')) return { rowCount:1, rows:[{permission_code:'field.intake.submit'}] };
    if (sql.includes('SELECT location_id FROM nodaltra_locations')) return { rowCount:1, rows:[{location_id:'location-a'}] };
    return { rowCount:1, rows:[] };
  }};
  const invitation = await createInvitation(tx,{
    ...base,email:'producer@example.com',roleId,scopeType:'location',
    appOrigin:'https://app.example.com',permissions:['field.intake.submit']
  });
  const url = new URL(invitation.inviteUrl);
  assert.equal(url.pathname,'/campo');
  assert.equal(new URLSearchParams(url.hash.slice(1)).has('token'),true);
});

test('does not allow an inviter to assign permissions they do not hold', async () => {
  const tx = { async query(sql) {
    if (sql.includes('SELECT role_id,code FROM nodaltra_roles')) return { rowCount: 1, rows: [{ role_id: roleId, code: 'operator' }] };
    if (sql.includes('SELECT permission_code FROM nodaltra_role_permissions')) return { rowCount: 1, rows: [{ permission_code: 'platform.organization.manage' }] };
    return { rowCount: 1, rows: [] };
  }};
  await assert.rejects(() => createInvitation(tx, {
    ...base, email: 'staff@example.com', roleId, appOrigin: 'https://app.example.com',
    permissions: ['operations.manage']
  }), { code: 'INVITATION_PERMISSION_ESCALATION', status: 403 });
});

test('accepts only the verified email and creates membership plus scoped role binding', async () => {
  const calls = [];
  const tx = { async query(sql, params = []) {
    calls.push({ sql, params });
    if (sql.includes('SELECT location_id FROM nodaltra_locations')) return { rowCount: 1, rows: [{ location_id: 'location-a' }] };
    if (sql.includes('SELECT invitation_id,role_id,scope_type,scope_id')) return { rowCount: 1, rows: [{ invitation_id: '55555555-5555-4555-8555-555555555555', role_id: roleId, scope_type: 'location', scope_id: 'location-a' }] };
    if (sql.includes('INSERT INTO nodaltra_memberships')) return { rowCount: 1, rows: [{ membership_id: '66666666-6666-4666-8666-666666666666' }] };
    return { rowCount: 1, rows: [] };
  }};
  const result = await acceptInvitation(tx, {
    tenantId: 'tenant-a', locationId: 'location-a',
    userId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    email: 'staff@example.com', displayName: 'Staff', token: 'A'.repeat(43)
  });
  assert.equal(result.accepted, true);
  assert.ok(calls.some(call => call.sql.includes('INSERT INTO nodaltra_membership_role_bindings')));
  assert.ok(calls.some(call => call.sql.includes('SET accepted_at=now()')));
  assert.equal(calls[0].sql.includes("set_config('app.user_id'"), true);
});

test('rejects invitation tokens for a different email or location', async () => {
  const mismatch = { async query(sql) {
    if (sql.includes('SELECT location_id FROM nodaltra_locations')) return { rowCount: 1, rows: [{ location_id: 'location-a' }] };
    if (sql.includes('SELECT invitation_id,role_id,scope_type,scope_id')) return { rowCount: 0, rows: [] };
    return { rowCount: 1, rows: [] };
  }};
  await assert.rejects(() => acceptInvitation(mismatch, {
    tenantId: 'tenant-a', locationId: 'location-a',
    userId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    email: 'wrong@example.com', token: 'A'.repeat(43)
  }), { code: 'INVITATION_INVALID_OR_EXPIRED', status: 403 });

  const locationMismatch = { async query(sql) {
    if (sql.includes('SELECT location_id FROM nodaltra_locations')) return { rowCount: 1, rows: [{ location_id: 'location-b' }] };
    if (sql.includes('SELECT invitation_id,role_id,scope_type,scope_id')) return { rowCount: 1, rows: [{ invitation_id: '55555555-5555-4555-8555-555555555555', role_id: roleId, scope_type: 'location', scope_id: 'location-a' }] };
    return { rowCount: 1, rows: [] };
  }};
  await assert.rejects(() => acceptInvitation(locationMismatch, {
    tenantId: 'tenant-a', locationId: 'location-b',
    userId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    email: 'staff@example.com', token: 'A'.repeat(43)
  }), { code: 'INVITATION_SCOPE_MISMATCH', status: 403 });
});

test('cannot revoke an already used, expired or missing invitation', async () => {
  const tx = { async query() { return { rowCount: 0, rows: [] }; }};
  await assert.rejects(() => revokeInvitation(tx, {
    tenantId: 'tenant-a', invitationId: '55555555-5555-4555-8555-555555555555'
  }), { code: 'INVITATION_NOT_REVOCABLE', status: 409 });
});


test('branch managers can list tenant-wide and current-location invites but cannot revoke tenant-wide invites', async () => {
  const calls=[];
  const tx={async query(sql,params=[]){
    calls.push({sql,params});
    if(sql.includes('SELECT invitation_id AS'))return {rowCount:1,rows:[]};
    return {rowCount:0,rows:[]};
  }};
  await listInvitations(tx,{tenantId:'tenant-a',locationId:'location-a',canManageTenant:false});
  assert.match(calls[0].sql,/scope_type='tenant'/);
  assert.deepEqual(calls[0].params,['tenant-a','location-a',false]);
  await assert.rejects(()=>revokeInvitation(tx,{
    tenantId:'tenant-a',locationId:'location-a',canManageTenant:false,
    invitationId:'55555555-5555-4555-8555-555555555555'
  }),{code:'INVITATION_NOT_REVOCABLE',status:409});
  assert.match(calls[1].sql,/scope_type='location' AND scope_id=\$4/);
  assert.deepEqual(calls[1].params,['tenant-a','55555555-5555-4555-8555-555555555555',false,'location-a']);
});
