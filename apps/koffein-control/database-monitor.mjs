import { createHash } from 'node:crypto';

const quote = value => '"' + String(value).replaceAll('"','""') + '"';

export function inspectDatabaseHealth(store, schemaStudio) {
  const db = store.db;
  const integrity = db.prepare('PRAGMA integrity_check').all().map(row => Object.values(row)[0]);
  const foreignKeyViolations = db.prepare('PRAGMA foreign_key_check').all();
  const schema = schemaStudio.inspect();
  const tables = schema.tables.map(table => {
    const count = Number(db.prepare('SELECT COUNT(*) AS count FROM ' + quote(table.name)).get().count);
    const foreignKeys = db.prepare('PRAGMA foreign_key_list(' + quote(table.name) + ')').all();
    const indexes = db.prepare('PRAGMA index_list(' + quote(table.name) + ')').all();
    const indexedColumns = indexes.flatMap(index => db.prepare('PRAGMA index_info(' + quote(index.name) + ')').all().map(column => column.name));
    const unindexedRelations = foreignKeys.filter(key => !indexedColumns.includes(key.from)).map(key => key.from);
    return { name:table.name, system:table.system, rowCount:count, columns:table.columns.length, unindexedRelations:[...new Set(unindexedRelations)] };
  });
  const findings = [];
  if (integrity.some(result => result !== 'ok')) findings.push({severity:'critical',code:'SQLITE_INTEGRITY',message:'SQLite reportó una inconsistencia de integridad.',details:integrity});
  if (foreignKeyViolations.length) findings.push({severity:'critical',code:'FOREIGN_KEY_VIOLATIONS',message:'Hay referencias que no cumplen las claves foráneas.',details:foreignKeyViolations.slice(0,20)});
  for (const table of tables) for (const column of table.unindexedRelations) findings.push({severity:'warning',code:'UNINDEXED_RELATION',message:'Una columna de relación no tiene un índice que comience por ella.',table:table.name,column});
  const actionCounts = db.prepare('SELECT action, COUNT(*) AS count FROM operations GROUP BY action ORDER BY action').all();
  const totalOperations = actionCounts.reduce((sum,item)=>sum+Number(item.count),0);
  const schemaHash = createHash('sha256').update(JSON.stringify(schema.tables)).digest('hex');
  return {
    status:findings.some(item=>item.severity==='critical')?'critical':findings.length?'attention':'healthy',
    scannedAt:new Date().toISOString(), schemaHash, integrity, foreignKeyViolations:foreignKeyViolations.length,
    tables, totalOperations, actionCounts, findings
  };
}
