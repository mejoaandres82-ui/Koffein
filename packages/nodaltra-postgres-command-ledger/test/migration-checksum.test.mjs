import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { getMigrationChecksum, isMigrationChecksumCompatible } from '../src/migration-checksum.mjs';

const sql = 'CREATE TABLE example (id integer PRIMARY KEY);\nALTER TABLE example ADD COLUMN label text;\n';
const sha256 = value => createHash('sha256').update(value, 'utf8').digest('hex');

test('migration checksum is canonical and accepts legacy Windows CRLF checksums', () => {
  const canonical = getMigrationChecksum(sql);
  const crlf = sql.replace(/\n/g, '\r\n');
  assert.equal(getMigrationChecksum(crlf), canonical);
  assert.ok(isMigrationChecksumCompatible(canonical, sql));
  assert.ok(isMigrationChecksumCompatible(sha256(crlf), sql));
  assert.ok(isMigrationChecksumCompatible(sha256(crlf), crlf));
});

test('migration checksum accepts legacy UTF-8 BOM checksums without rewriting stored history', () => {
  const bomLf = '\uFEFF' + sql;
  const bomCrlf = '\uFEFF' + sql.replace(/\n/g, '\r\n');
  assert.ok(isMigrationChecksumCompatible(sha256(bomLf), sql));
  assert.ok(isMigrationChecksumCompatible(sha256(bomCrlf), sql));
});

test('migration checksum rejects actual SQL content changes', () => {
  const canonical = getMigrationChecksum(sql);
  assert.equal(isMigrationChecksumCompatible(canonical, sql.replace('label text', 'label varchar(20)')), false);
  assert.equal(isMigrationChecksumCompatible('not-a-checksum', sql), false);
});
