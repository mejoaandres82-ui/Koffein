import { randomUUID, createHash } from 'node:crypto';
import path from 'node:path';

const IDENTIFIER = /^[a-z][a-z0-9_]{0,62}$/i;
const TYPES = new Set(['TEXT','INTEGER','REAL','BLOB']);
const SYSTEM_TABLES = new Set(['branches','branch_versions','operations','workspace_snapshots','domain_events','schema_migrations','ai_schema_proposals','schema_audit','database_analyses','domain_projection_state']);
const fail = (code, message, status=400) => Object.assign(new Error(message), { code, status });
const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
const quote = value => '"' + value.replaceAll('"','""') + '"';

export class SchemaStudio {
  constructor(store) {
    this.db = store.db;
    this.databasePath = store.databasePath;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY, proposal_id TEXT NOT NULL UNIQUE, description TEXT NOT NULL,
        statements_json TEXT NOT NULL, applied_at TEXT NOT NULL, schema_hash TEXT NOT NULL, backup_path TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS ai_schema_proposals (
        id TEXT PRIMARY KEY, goal TEXT NOT NULL, summary TEXT NOT NULL, plan_json TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('pending','applied','rejected')),
        created_at TEXT NOT NULL, applied_at TEXT
      ) STRICT;
      CREATE TABLE IF NOT EXISTS database_analyses (
        id TEXT PRIMARY KEY, summary TEXT NOT NULL, recommendations_json TEXT NOT NULL,
        diagnostics_json TEXT NOT NULL, created_at TEXT NOT NULL, schema_hash TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS schema_audit (
        sequence INTEGER PRIMARY KEY AUTOINCREMENT, proposal_id TEXT NOT NULL,
        action TEXT NOT NULL, actor TEXT NOT NULL, details_json TEXT NOT NULL, created_at TEXT NOT NULL
      ) STRICT;
    `);
    const migrationColumns = this.db.prepare('PRAGMA table_info(schema_migrations)').all().map(column=>column.name);
    if (!migrationColumns.includes('backup_path')) {
      this.db.exec("ALTER TABLE schema_migrations ADD COLUMN backup_path TEXT NOT NULL DEFAULT ''");
    }
  }

  inspect() {
    const tables = this.db.prepare("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
    return {
      tables: tables.map(table => ({
        name: table.name,
        system: SYSTEM_TABLES.has(table.name),
        columns: this.db.prepare(`PRAGMA table_info(${quote(table.name)})`).all().map(column => ({
          name: column.name, type: column.type, notNull: Boolean(column.notnull),
          primaryKey: Boolean(column.pk), defaultValue: column.dflt_value
        }))
      })),
      migrations: this.db.prepare('SELECT id, proposal_id AS proposalId, description, applied_at AS appliedAt, schema_hash AS schemaHash, backup_path AS backupPath FROM schema_migrations ORDER BY applied_at DESC').all(),
      proposals: this.listProposals(),
      analyses: this.listAnalyses()
    };
  }

  listProposals() {
    return this.db.prepare('SELECT id, goal, summary, status, created_at AS createdAt, applied_at AS appliedAt FROM ai_schema_proposals ORDER BY created_at DESC LIMIT 30').all();
  }

  listAnalyses() {
    return this.db.prepare('SELECT id, summary, recommendations_json AS recommendationsJson, created_at AS createdAt, schema_hash AS schemaHash FROM database_analyses ORDER BY created_at DESC LIMIT 10').all().map(row => ({...row,recommendations:JSON.parse(row.recommendationsJson)}));
  }

  saveAnalysis(result, diagnostics) {
    const summary = String(result.summary || 'Análisis de base de datos').slice(0,500);
    const recommendations = Array.isArray(result.recommendations) ? result.recommendations.slice(0,10).map(item => ({
      title:String(item.title || 'Recomendación').slice(0,120),
      detail:String(item.detail || '').slice(0,500),
      priority:['low','medium','high'].includes(item.priority) ? item.priority : 'medium'
    })) : [];
    const id = randomUUID(), createdAt = new Date().toISOString();
    this.db.prepare('INSERT INTO database_analyses(id,summary,recommendations_json,diagnostics_json,created_at,schema_hash) VALUES(?,?,?,?,?,?)')
      .run(id,summary,JSON.stringify(recommendations),JSON.stringify({status:diagnostics.status,findings:diagnostics.findings}),createdAt,diagnostics.schemaHash);
    return {id,summary,recommendations,createdAt,schemaHash:diagnostics.schemaHash,diagnostics};
  }

  validatePlan(plan) {
    if (!isObject(plan) || !Array.isArray(plan.operations) || plan.operations.length < 1 || plan.operations.length > 12) {
      throw fail('INVALID_PLAN','La IA debe devolver entre 1 y 12 operaciones estructuradas.');
    }
    const operations = plan.operations.map((operation, index) => {
      if (!isObject(operation)) throw fail('INVALID_PLAN',`Operación ${index+1} inválida.`);
      if (operation.type === 'create_table') {
        const table = operation.table;
        if (!IDENTIFIER.test(table) || SYSTEM_TABLES.has(table) || this.tableExists(table)) throw fail('UNSAFE_SCHEMA_CHANGE',`Nombre de tabla no permitido o ya existente: ${table}.`);
        if (!Array.isArray(operation.columns) || operation.columns.length < 1 || operation.columns.length > 24) throw fail('INVALID_PLAN','Cada tabla requiere entre 1 y 24 columnas.');
        const seen = new Set();
        const columns = operation.columns.map(column => this.validateColumn(column, seen, true));
        if (!columns.some(column => column.primaryKey)) {
          if (seen.has('id')) throw fail('INVALID_PLAN','La columna id debe declararse como clave primaria.');
          columns.unshift({name:'id',type:'TEXT',primaryKey:true,notNull:true});
        }
        return { type:'create_table', table, columns };
      }
      if (operation.type === 'add_column') {
        const table = operation.table;
        if (!IDENTIFIER.test(table) || !this.tableExists(table) || SYSTEM_TABLES.has(table)) throw fail('UNSAFE_SCHEMA_CHANGE',`No se permite modificar la tabla ${table}.`);
        const existing = new Set(this.columns(table).map(column=>column.name));
        const column = this.validateColumn(operation.column, existing, false);
        if (column.primaryKey || column.unique) throw fail('UNSAFE_SCHEMA_CHANGE','SQLite no permite agregar PK/UNIQUE de forma segura con esta migración.');
        return { type:'add_column', table, column };
      }
      if (operation.type === 'create_index') {
        const {table,index,columns,unique=false} = operation;
        if (!IDENTIFIER.test(table) || !this.tableExists(table) || SYSTEM_TABLES.has(table) || !IDENTIFIER.test(index)) throw fail('UNSAFE_SCHEMA_CHANGE','Tabla o índice no permitido.');
        if (!Array.isArray(columns) || columns.length < 1 || columns.length > 8) throw fail('INVALID_PLAN','Índice requiere entre 1 y 8 columnas.');
        const existing = new Set(this.columns(table).map(column=>column.name));
        if (columns.some(name=>!IDENTIFIER.test(name)||!existing.has(name))) throw fail('INVALID_PLAN','El índice contiene columnas inexistentes.');
        if (this.indexExists(index)) throw fail('UNSAFE_SCHEMA_CHANGE',`El índice ${index} ya existe.`);
        return {type:'create_index',table,index,columns,unique:Boolean(unique)};
      }
      throw fail('UNSAFE_SCHEMA_CHANGE','Operación SQL no permitida. Solo CREATE TABLE, ADD COLUMN y CREATE INDEX declarativos.');
    });
    return { summary: String(plan.summary || 'Propuesta de evolución del esquema').slice(0,500), operations };
  }

  validateColumn(column, existing, creating) {
    if (!isObject(column) || !IDENTIFIER.test(column.name) || existing.has(column.name)) throw fail('INVALID_PLAN','Nombre de columna inválido o duplicado.');
    const type = String(column.type || '').toUpperCase();
    if (!TYPES.has(type)) throw fail('UNSAFE_SCHEMA_CHANGE','Tipo de columna no permitido.');
    const result = {name:column.name,type,notNull:Boolean(column.notNull),primaryKey:Boolean(column.primaryKey),unique:Boolean(column.unique)};
    if (column.default !== undefined) {
      if (!(column.default === null || typeof column.default === 'boolean' || (typeof column.default === 'number' && Number.isFinite(column.default)))) throw fail('UNSAFE_SCHEMA_CHANGE','Solo se permiten valores default escalares numéricos, booleanos o NULL.');
      result.default = column.default;
    }
    if (!creating && result.primaryKey) throw fail('UNSAFE_SCHEMA_CHANGE','No se puede agregar una clave primaria a una tabla existente.');
    existing.add(column.name);
    return result;
  }

  tableExists(name) { return Boolean(this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name)); }
  indexExists(name) { return Boolean(this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name=?").get(name)); }
  columns(table) { return this.db.prepare(`PRAGMA table_info(${quote(table)})`).all(); }

  saveProposal(goal, rawPlan) {
    if (typeof goal !== 'string' || !goal.trim() || goal.length > 2000) throw fail('INVALID_GOAL','Describe el objetivo en máximo 2,000 caracteres.');
    const plan = this.validatePlan(rawPlan);
    const id = randomUUID(), createdAt = new Date().toISOString();
    this.db.prepare('INSERT INTO ai_schema_proposals(id,goal,summary,plan_json,status,created_at) VALUES(?,?,?,?,?,?)')
      .run(id,goal.trim(),plan.summary,JSON.stringify(plan),'pending',createdAt);
    this.audit(id,'proposed','ai-schema-agent',{summary:plan.summary,operationCount:plan.operations.length});
    return {id,goal:goal.trim(),...plan,status:'pending',createdAt};
  }

  applyProposal(id, actor='local-admin') {
    const proposal = this.db.prepare('SELECT * FROM ai_schema_proposals WHERE id=?').get(id);
    if (!proposal) throw fail('PROPOSAL_NOT_FOUND','Propuesta no encontrada.',404);
    if (proposal.status !== 'pending') throw fail('PROPOSAL_NOT_PENDING','La propuesta ya fue procesada.',409);
    const plan = JSON.parse(proposal.plan_json);
    const statements = plan.operations.map(operation => this.toSql(operation));
    const schemaHash = this.schemaHash();
    const backupPath = this.createBackup();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const statement of statements) this.db.exec(statement);
      const appliedAt = new Date().toISOString();
      this.db.prepare('INSERT INTO schema_migrations(id,proposal_id,description,statements_json,applied_at,schema_hash,backup_path) VALUES(?,?,?,?,?,?,?)')
        .run(randomUUID(),id,plan.summary,JSON.stringify(statements),appliedAt,schemaHash,backupPath);
      this.db.prepare("UPDATE ai_schema_proposals SET status='applied', applied_at=? WHERE id=? AND status='pending'").run(appliedAt,id);
      this.db.prepare('INSERT INTO schema_audit(proposal_id,action,actor,details_json,created_at) VALUES(?,?,?,?,?)')
        .run(id,'applied',actor,JSON.stringify({statements}),appliedAt);
      this.db.exec('COMMIT');
      return {id,status:'applied',appliedAt,statements,backupPath};
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  rejectProposal(id, actor='local-admin') {
    const result = this.db.prepare("UPDATE ai_schema_proposals SET status='rejected' WHERE id=? AND status='pending'").run(id);
    if (!Number(result.changes)) throw fail('PROPOSAL_NOT_PENDING','La propuesta no existe o ya fue procesada.',409);
    this.audit(id,'rejected',actor,{});
    return {id,status:'rejected'};
  }

  toSql(operation) {
    if (operation.type === 'create_table') {
      const columns = operation.columns.map(column => this.columnSql(column)).join(', ');
      return `CREATE TABLE ${quote(operation.table)} (${columns}) STRICT`;
    }
    if (operation.type === 'add_column') return `ALTER TABLE ${quote(operation.table)} ADD COLUMN ${this.columnSql(operation.column)}`;
    if (operation.type === 'create_index') return `CREATE ${operation.unique?'UNIQUE ':''}INDEX ${quote(operation.index)} ON ${quote(operation.table)} (${operation.columns.map(quote).join(', ')})`;
    throw fail('UNSAFE_SCHEMA_CHANGE','Operación no permitida.');
  }

  columnSql(column) {
    let sql = `${quote(column.name)} ${column.type}`;
    if (column.primaryKey) sql += ' PRIMARY KEY';
    if (column.notNull) sql += ' NOT NULL';
    if (column.unique) sql += ' UNIQUE';
    if (column.default !== undefined) sql += column.default === null ? ' DEFAULT NULL' : ` DEFAULT ${typeof column.default==='boolean'?(column.default?1:0):column.default}`;
    return sql;
  }

  createBackup() {
    const databasePath = this.databasePath;
    if (!databasePath || databasePath === ':memory:') throw fail('BACKUP_UNAVAILABLE','No se pudo determinar la ruta de SQLite; la migración fue bloqueada.',503);
    const stamp = new Date().toISOString().replace(/[:.]/g,'-');
    const backupPath = path.join(path.dirname(databasePath), path.basename(databasePath) + '.pre-migration-' + stamp + '-' + randomUUID().slice(0,8) + '.sqlite');
    const escaped = backupPath.replaceAll("'","''");
    this.db.exec("VACUUM INTO '" + escaped + "'");
    return backupPath;
  }

  schemaHash() {
    const rows = this.db.prepare("SELECT type,name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name").all();
    return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  }

  audit(proposalId, action, actor, details) {
    this.db.prepare('INSERT INTO schema_audit(proposal_id,action,actor,details_json,created_at) VALUES(?,?,?,?,?)')
      .run(proposalId,action,actor,JSON.stringify(details),new Date().toISOString());
  }
}
