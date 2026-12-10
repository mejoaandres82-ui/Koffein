import test from 'node:test';
import assert from 'node:assert/strict';
import { clearSessionCookie, readSessionCookie, serializeSessionCookie } from './http-session-cookie.mjs';

const token='A'.repeat(43);

test('session cookie is HttpOnly, strict same-site, API-scoped and host-only', () => {
  const cookie=serializeSessionCookie(token);
  assert.match(cookie,/HttpOnly/);
  assert.match(cookie,/SameSite=Strict/);
  assert.match(cookie,/Path=\/api/);
  assert.doesNotMatch(cookie,/Domain=/);
  assert.doesNotMatch(cookie,/Secure/);
  assert.equal(readSessionCookie(cookie),token);
});

test('HTTPS cookie adds Secure and logout clears it', () => {
  const cookie=serializeSessionCookie(token,{secure:true,maxAgeSeconds:60});
  assert.match(cookie,/Secure/);
  assert.match(cookie,/Max-Age=60/);
  const cleared=clearSessionCookie({secure:true});
  assert.match(cleared,/Max-Age=0/);
  assert.match(cleared,/Secure/);
  assert.equal(readSessionCookie(cleared),null);
});

test('cookie parser rejects malformed tokens and ignores similarly named cookies', () => {
  assert.equal(readSessionCookie('other=value; nodaltra_session=bad token'),null);
  assert.equal(readSessionCookie('nodaltra_session_extra='+token),null);
  assert.equal(readSessionCookie('nodaltra_session='+token+'; theme=dark'),token);
  assert.equal(readSessionCookie(undefined),null);
});

test('cookie serializer rejects invalid token and lifetime', () => {
  assert.throws(()=>serializeSessionCookie('bad token'),TypeError);
  assert.throws(()=>serializeSessionCookie(token,{maxAgeSeconds:99999999}),TypeError);
});
