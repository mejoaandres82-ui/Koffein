import { createHash } from 'node:crypto';

const sha256 = value => createHash('sha256').update(value, 'utf8').digest('hex');

function normalizeSql(sql) {
  if (typeof sql !== 'string') throw new TypeError('El SQL de migración debe ser texto.');
  return sql.replace(/^\\uFEFF/, '').replace(/\\r\\n?/g, '\\n');
}

/**
 * Returns the stable checksum written for new migrations.
 * New records always use UTF-8 text without BOM and LF line endings.
 */
export function getMigrationChecksum(sql) {
  return sha256(normalizeSql(sql));
}

/**
 * A previous Windows checkout can produce a checksum over CRLF or a UTF-8 BOM.
 * Accept only those byte-level encoding variants; changes to SQL content remain
 * incompatible and continue to fail closed.
 */
export function isMigrationChecksumCompatible(storedChecksum, sql) {
  if (typeof storedChecksum !== 'string') return false;
  const normalized = normalizeSql(sql);
  const variants = [
    normalized,
    normalized.replace(/\\n/g, '\\r\\n'),
    '\\uFEFF' + normalized,
    '\\uFEFF' + normalized.replace(/\\n/g, '\\r\\n')
  ];
  const expected = storedChecksum.trim().toLowerCase();
  return variants.some(candidate => sha256(candidate) === expected);
}
