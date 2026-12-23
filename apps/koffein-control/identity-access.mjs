import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

const SCRYPT = Object.freeze({ N: 16384, r: 8, p: 1, keyLength: 64, maxmem: 64 * 1024 * 1024 });
const SESSION_BYTES = 32;
const DEFAULT_SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;

const nowIso = value => new Date(value).toISOString();
const hashToken = token => createHash('sha256').update(token, 'utf8').digest('hex');

export class IdentityAccessError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'IdentityAccessError';
    this.code = code;
    this.status = status;
  }
}

export function ensureIdentityAccessSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_credentials (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      password_hash TEXT NOT NULL,
      password_changed_at TEXT NOT NULL,
      failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK(failed_attempts >= 0),
      locked_until TEXT
    ) STRICT;
    CREATE TABLE IF NOT EXISTS auth_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      revoked_at TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS auth_sessions_user_active
      ON auth_sessions(user_id, expires_at) WHERE revoked_at IS NULL;
  `);
}

function validatePassword(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new IdentityAccessError('INVALID_PASSWORD', `La contraseña debe tener entre ${MIN_PASSWORD_LENGTH} y ${MAX_PASSWORD_LENGTH} caracteres.`);
  }
}

export async function hashPassword(password) {
  validatePassword(password);
  const salt = randomBytes(16);
  const derived = await scryptAsync(password, salt, SCRYPT.keyLength, {
    N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: SCRYPT.maxmem
  });
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64url'), derived.toString('base64url')].join('$');
}

const DUMMY_PASSWORD_HASH = hashPassword(randomBytes(32).toString('base64url'));

export async function verifyPassword(password, encodedHash) {
  if (typeof password !== 'string' || typeof encodedHash !== 'string') return false;
  const parts = encodedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltText, expectedText] = parts;
  if (Number(n) !== SCRYPT.N || Number(r) !== SCRYPT.r || Number(p) !== SCRYPT.p) return false;
  try {
    const salt = Buffer.from(saltText, 'base64url');
    const expected = Buffer.from(expectedText, 'base64url');
    if (salt.length !== 16 || expected.length !== SCRYPT.keyLength) return false;
    const actual = await scryptAsync(password, salt, SCRYPT.keyLength, {
      N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: SCRYPT.maxmem
    });
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export async function setUserPassword(db, { userId, password }) {
  if (typeof userId !== 'string' || !userId.trim()) {
    throw new IdentityAccessError('INVALID_USER', 'Se requiere un usuario válido.');
  }
  validatePassword(password);
  const user = db.prepare('SELECT id,status FROM users WHERE id=?').get(userId);
  if (!user || user.status !== 'active') {
    throw new IdentityAccessError('USER_NOT_ACTIVE', 'El usuario no existe o no está activo.', 404);
  }
  const passwordHash = await hashPassword(password);
  const changedAt = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      INSERT INTO user_credentials(user_id,password_hash,password_changed_at,failed_attempts,locked_until)
      VALUES(?,?,?,0,NULL)
      ON CONFLICT(user_id) DO UPDATE SET
        password_hash=excluded.password_hash,
        password_changed_at=excluded.password_changed_at,
        failed_attempts=0,
        locked_until=NULL
    `).run(userId, passwordHash, changedAt);
    db.prepare(`
      UPDATE auth_sessions SET revoked_at=?
      WHERE user_id=? AND revoked_at IS NULL
    `).run(changedAt, userId);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return { userId, passwordChangedAt: changedAt };
}

export async function authenticatePassword(db, { email, password, now = Date.now() }) {
  if (typeof email !== 'string' || typeof password !== 'string') return null;
  if (password.length > MAX_PASSWORD_LENGTH) {
    await verifyPassword(password.slice(0, MAX_PASSWORD_LENGTH), await DUMMY_PASSWORD_HASH);
    return null;
  }
  const candidate = password;
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || normalizedEmail.length > 254) {
    await verifyPassword(candidate, await DUMMY_PASSWORD_HASH);
    return null;
  }
  const row = db.prepare(`
    SELECT u.id AS user_id,u.status,c.password_hash,c.failed_attempts,c.locked_until
    FROM users u JOIN user_credentials c ON c.user_id=u.id
    WHERE u.email_normalized=?
  `).get(normalizedEmail);
  if (!row || row.status !== 'active' || (row.locked_until && Date.parse(row.locked_until) > now)) {
    await verifyPassword(candidate, await DUMMY_PASSWORD_HASH);
    return null;
  }
  if (!await verifyPassword(candidate, row.password_hash)) {
    const attempts = Math.min(row.failed_attempts + 1, 255);
    const lockDuration = attempts >= 5 ? Math.min(15, 2 ** Math.min(attempts - 5, 4)) * 60_000 : 0;
    const lockedUntil = lockDuration ? nowIso(now + lockDuration) : null;
    db.prepare('UPDATE user_credentials SET failed_attempts=?,locked_until=? WHERE user_id=?')
      .run(attempts, lockedUntil, row.user_id);
    return null;
  }
  db.prepare('UPDATE user_credentials SET failed_attempts=0,locked_until=NULL WHERE user_id=?').run(row.user_id);
  return { userId: row.user_id };
}

export function createSession(db, { userId, ttlMs = DEFAULT_SESSION_TTL_MS, now = Date.now() }) {
  if (typeof userId !== 'string' || !userId.trim()) {
    throw new IdentityAccessError('INVALID_USER', 'Se requiere un usuario válido.');
  }
  if (!Number.isSafeInteger(ttlMs) || ttlMs < 60_000 || ttlMs > 30 * 24 * 60 * 60 * 1000) {
    throw new IdentityAccessError('INVALID_SESSION_TTL', 'La duración de sesión debe estar entre un minuto y 30 días.');
  }
  const user = db.prepare('SELECT id,status FROM users WHERE id=?').get(userId);
  if (!user || user.status !== 'active') {
    throw new IdentityAccessError('USER_NOT_ACTIVE', 'El usuario no existe o no está activo.', 404);
  }
  const token = randomBytes(SESSION_BYTES).toString('base64url');
  const createdAt = nowIso(now);
  const expiresAt = nowIso(now + ttlMs);
  db.prepare(`
    INSERT INTO auth_sessions(id,user_id,token_hash,created_at,expires_at,last_seen_at,revoked_at)
    VALUES(?,?,?,?,?,?,NULL)
  `).run(randomUUID(), userId, hashToken(token), createdAt, expiresAt, createdAt);
  return { token, expiresAt };
}

export function getActiveSession(db, token, { now = Date.now() } = {}) {
  if (typeof token !== 'string' || token.length < 40 || token.length > 128) return null;
  const row = db.prepare(`
    SELECT s.id AS session_id,s.user_id,s.expires_at,u.email_normalized,u.display_name,u.status
    FROM auth_sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.revoked_at IS NULL
  `).get(hashToken(token));
  if (!row || row.status !== 'active' || Date.parse(row.expires_at) <= now) return null;
  db.prepare('UPDATE auth_sessions SET last_seen_at=? WHERE id=?').run(nowIso(now), row.session_id);
  return {
    sessionId: row.session_id,
    userId: row.user_id,
    email: row.email_normalized,
    displayName: row.display_name,
    expiresAt: row.expires_at
  };
}

export function revokeSession(db, token, { now = Date.now() } = {}) {
  if (typeof token !== 'string' || token.length < 40 || token.length > 128) return false;
  const result = db.prepare(`
    UPDATE auth_sessions SET revoked_at=?
    WHERE token_hash=? AND revoked_at IS NULL
  `).run(nowIso(now), hashToken(token));
  return result.changes === 1;
}

export const IDENTITY_ACCESS_POLICY = Object.freeze({
  passwordMinLength: MIN_PASSWORD_LENGTH,
  passwordMaxLength: MAX_PASSWORD_LENGTH,
  defaultSessionTtlMs: DEFAULT_SESSION_TTL_MS,
  maxSessionTtlMs: 30 * 24 * 60 * 60 * 1000,
  failedAttemptLockout: '5 intentos; bloqueo incremental hasta 15 minutos',
  sessionStorage: 'solo hash SHA-256 del token; token opaco devuelto una vez al creador',
  authorization: 'pendiente de middleware y resolución de membresía/roles'
});
