import test from 'node:test';
import assert from 'node:assert/strict';
import { getMigrationChecksum, isMigrationChecksumCompatible } from '../src/migration-checksum.mjs';

const sql = 'CREATE TABLE example (id integer PRIMARY KEY);\nALTER TABLE example ADD COLUMN label text;\n';

test('migration checksum is canonical across LF and CRLF files', () => {
  const canonical = getMigrationChecksum(sql);
  assert.equal(getMigrationChecksum(sql.replace(/\n/g, '\r\n')), canonical);
  assert.ok(isMigrationChecksumCompatible(canonical, sql));
  assert.ok(isMigrationChecksumCompatible(canonical, sql.replace(/\n/g, '\r\n')));
});

test('migration checksum accepts an existing Windows UTF-8 BOM without rewriting stored history', () => {
  const bomLf = '\uFEFF' + sql;
  const bomCrlf = '\uFEFF' + sql.replace(/\n/g, '\r\n');
  assert.ok(isMigrationChecksumCompatible(getMigrationChecksum(sql), bomLf));
  assert.ok(isMigrationChecksumCompatible(getMigrationChecksum(sql), bomCrlf));
});

test('migration checksum rejects actual SQL content changes', () => {
  const canonical = getMigrationChecksum(sql);
  assert.equal(isMigrationChecksumCompatible(canonical, sql.replace('label text', 'label varchar(20)')), false);
  assert.equal(isMigrationChecksumCompatible('not-a-checksum', sql), false);
});
