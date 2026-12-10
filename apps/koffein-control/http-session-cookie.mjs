const COOKIE_NAME = 'nodaltra_session';
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,128}$/;

function cookieValue(header, name) {
  if (typeof header !== 'string') return null;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    return part.slice(separator + 1).trim();
  }
  return null;
}

export function serializeSessionCookie(token, { maxAgeSeconds = 28800, secure = false } = {}) {
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) throw new TypeError('Invalid session token.');
  if (!Number.isSafeInteger(maxAgeSeconds) || maxAgeSeconds < 0 || maxAgeSeconds > 2592000) {
    throw new TypeError('Invalid cookie max-age.');
  }
  return [
    `${COOKIE_NAME}=${token}`,
    'Path=/api',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSeconds}`,
    ...(secure ? ['Secure'] : [])
  ].join('; ');
}

export function clearSessionCookie({ secure = false } = {}) {
  return [
    `${COOKIE_NAME}=`,
    'Path=/api',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    ...(secure ? ['Secure'] : [])
  ].join('; ');
}

export function readSessionCookie(cookieHeader) {
  const token = cookieValue(cookieHeader, COOKIE_NAME);
  return typeof token === 'string' && TOKEN_PATTERN.test(token) ? token : null;
}

export const SESSION_COOKIE_POLICY = Object.freeze({
  name: COOKIE_NAME,
  httpOnly: true,
  sameSite: 'Strict',
  path: '/api',
  domain: null,
  secure: 'enabled when served over HTTPS; local loopback development uses HTTP',
  csrf: 'mutating routes must continue enforcing exact same-origin validation'
});
