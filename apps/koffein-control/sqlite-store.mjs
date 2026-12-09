import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { deriveWorkspaceEvents } from './domain-intelligence.mjs';
import { ensureDomainSchema, projectWorkspaceToDomainTables } from './domain-schema.mjs';
import { ensureEnterpriseCoreSchema, ensureDemoBranchOrganization } from './enterprise-core-schema.mjs';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const ALLOWED_ACTIONS = new Set([
  'order.created', 'order.sent_to_station', 'order.started', 'order.ready',
  'order.delivered', 'payment.recorded', 'cash.opened', 'cash.movement_recorded',
  'cash.closed', 'inventory.received', 'inventory.consumed', 'inventory.wasted',
  'purchase_order.created', 'purchase_order.approved', 'purchase_order.received',
  'recipe.versioned'
]);
const MAX_PAYLOAD_BYTES = 48 * 1024;
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export class ControlStoreError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'ControlStoreError';
    this.code = code;
    this.status = status;
  }
}

export class ControlStore {
  constructor(databasePath) {
    this.databasePath = databasePath;
    mkdirSync(path.dirname(databasePath), { recursive: true });
    this.db = new DatabaseSync(databasePath);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS branches (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS branch_versions (
        branch_id TEXT PRIMARY KEY REFERENCES branches(id),
        version INTEGER NOT NULL DEFAULT 0 CHECK(version >= 0)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS operations (
        sequence INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        branch_id TEXT NOT NULL REFERENCES branches(id),
        idempotency_key TEXT NOT NULL,
        action TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        actor_id TEXT NOT NULL,
        expected_version INTEGER NOT NULL,
        resulting_version INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(branch_id, idempotency_key)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS operations_branch_sequence
        ON operations(branch_id, sequence DESC);
      CREATE TABLE IF NOT EXISTS domain_events (
        sequence INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT NOT NULL UNIQUE,
        branch_id TEXT NOT NULL REFERENCES branches(id),workspace_version INTEGER NOT NULL CHECK(workspace_version>=1),
        event_type TEXT NOT NULL,domain TEXT NOT NULL,entity_type TEXT NOT NULL,entity_fingerprint TEXT NOT NULL,
        source TEXT NOT NULL,is_demo INTEGER NOT NULL CHECK(is_demo IN (0,1)),occurred_at TEXT NOT NULL,
        UNIQUE(branch_id,workspace_version,event_type,entity_fingerprint)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS domain_events_branch_domain ON domain_events(branch_id,domain,sequence DESC);
      CREATE TABLE IF NOT EXISTS workspace_snapshots (
        branch_id TEXT PRIMARY KEY REFERENCES branches(id),
        version INTEGER NOT NULL CHECK(version >= 1),
        state_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      ) STRICT;
    `);
    ensureEnterpriseCoreSchema(this.db);
    ensureDomainSchema(this.db);
  }

  ensureBranch({ id, name }) {
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{2,80}$/.test(id)) {
      throw new ControlStoreError('INVALID_BRANCH', 'Identificador de sucursal inválido.');
    }
    if (typeof name !== 'string' || !name.trim() || name.length > 120) {
      throw new ControlStoreError('INVALID_BRANCH', 'Nombre de sucursal inválido.');
    }
    const existing = this.db.prepare('SELECT id, name FROM branches WHERE id = ?').get(id);
    if (existing) {
      if (existing.name !== name) throw new ControlStoreError('BRANCH_NAME_CONFLICT', 'La sucursal ya existe con otro nombre.', 409);
      return existing;
    }
    const now = new Date().toISOString();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const organization = ensureDemoBranchOrganization(this.db, { id, name: name.trim() });
      this.db.prepare('INSERT INTO branches(id,name,created_at,tenant_id,location_id) VALUES(?,?,?,?,?)')
        .run(id, name.trim(), now, organization.tenantId, organization.locationId);
      this.db.prepare('INSERT INTO branch_versions(branch_id,version) VALUES(?,0)').run(id);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return { id, name: name.trim() };
  }

  appendOperation(input) {
    if (!isRecord(input)) throw new ControlStoreError('INVALID_BODY', 'El cuerpo debe ser un objeto JSON.');
    const { branchId, branchName, requestId, action, payload, actorId = 'local-operator', expectedVersion } = input;
    if (typeof branchId !== 'string' || typeof branchName !== 'string') {
      throw new ControlStoreError('INVALID_BRANCH', 'Se requiere branchId y branchName.');
    }
    if (typeof requestId !== 'string' || !/^[a-zA-Z0-9._:-]{8,120}$/.test(requestId)) {
      throw new ControlStoreError('INVALID_REQUEST_ID', 'requestId debe tener entre 8 y 120 caracteres válidos.');
    }
    if (!ALLOWED_ACTIONS.has(action)) throw new ControlStoreError('UNSUPPORTED_ACTION', 'Tipo de operación no permitido.');
    if (!isRecord(payload)) throw new ControlStoreError('INVALID_PAYLOAD', 'payload debe ser un objeto JSON.');
    if (Buffer.byteLength(JSON.stringify(payload), 'utf8') > MAX_PAYLOAD_BYTES) {
      throw new ControlStoreError('PAYLOAD_TOO_LARGE', 'La operación supera el límite de 48 KB.', 413);
    }
    if (typeof actorId !== 'string' || !/^[a-zA-Z0-9_-]{2,80}$/.test(actorId)) {
      throw new ControlStoreError('INVALID_ACTOR', 'Identificador de operador inválido.');
    }
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
      throw new ControlStoreError('INVALID_VERSION', 'expectedVersion debe ser un entero no negativo.');
    }

    this.ensureBranch({ id: branchId, name: branchName });
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const prior = this.db.prepare(
        'SELECT id, action, payload_json, actor_id, resulting_version, created_at FROM operations WHERE branch_id = ? AND idempotency_key = ?'
      ).get(branchId, requestId);
      if (prior) {
        if (prior.action !== action || prior.payload_json !== JSON.stringify(payload) || prior.actor_id !== actorId) {
          throw new ControlStoreError('IDEMPOTENCY_CONFLICT', 'requestId ya fue utilizado con otro contenido.', 409);
        }
        this.db.exec('COMMIT');
        return { operation: { id:prior.id, action:prior.action, resultingVersion:prior.resulting_version, createdAt:prior.created_at }, replayed: true };
      }
      const current = this.db.prepare('SELECT version FROM branch_versions WHERE branch_id = ?').get(branchId).version;
      if (current !== expectedVersion) {
        throw new ControlStoreError('VERSION_CONFLICT', `La sucursal está en versión ${current}; recibiste ${expectedVersion}. Actualiza antes de reintentar.`, 409);
      }
      const resultingVersion = current + 1;
      const operation = {
        id: randomUUID(),
        branch_id: branchId,
        idempotency_key: requestId,
        action,
        payload_json: JSON.stringify(payload),
        actor_id: actorId,
        expected_version: current,
        resulting_version: resultingVersion,
        created_at: new Date().toISOString()
      };
      this.db.prepare(`
        INSERT INTO operations(id,branch_id,idempotency_key,action,payload_json,actor_id,expected_version,resulting_version,created_at)
        VALUES(@id,@branch_id,@idempotency_key,@action,@payload_json,@actor_id,@expected_version,@resulting_version,@created_at)
      `).run(operation);
      this.db.prepare('UPDATE branch_versions SET version = ? WHERE branch_id = ?').run(resultingVersion, branchId);
      this.db.exec('COMMIT');
      return {
        operation: {
          id: operation.id, action, branchId, actorId,
          expectedVersion: current, resultingVersion, createdAt: operation.created_at
        },
        replayed: false
      };
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  getWorkspace({ branchId, branchName }) {
    this.ensureBranch({ id:branchId, name:branchName });
    let row = this.db.prepare(
      'SELECT version, state_json, updated_at FROM workspace_snapshots WHERE branch_id = ?'
    ).get(branchId);
    if (!row) return { branchId, version:0, state:null, updatedAt:null };
    const projection=this.getDomainProjectionState(branchId);
    if(!projection||projection.workspaceVersion!==row.version){
      this.db.exec('BEGIN IMMEDIATE');
      try{
        const latest=this.db.prepare('SELECT version,state_json FROM workspace_snapshots WHERE branch_id=?').get(branchId);
        const current=this.getDomainProjectionState(branchId);
        if(latest&&(!current||current.workspaceVersion!==latest.version)){
          projectWorkspaceToDomainTables(this.db,{branchId,state:JSON.parse(latest.state_json),workspaceVersion:latest.version});
        }
        this.db.exec('COMMIT');
      }catch(error){this.db.exec('ROLLBACK');throw error;}
      row=this.db.prepare('SELECT version,state_json,updated_at FROM workspace_snapshots WHERE branch_id=?').get(branchId);
    }
    return { branchId, version:row.version, state:JSON.parse(row.state_json), updatedAt:row.updated_at };
  }

  saveWorkspace({ branchId, branchName, expectedVersion, state }) {
    if (!isRecord(state) || state.schemaVersion !== 1 || state.branchId !== branchId || state.branchName !== branchName) {
      throw new ControlStoreError('INVALID_WORKSPACE', 'El estado no corresponde a la sucursal o versión de esquema.');
    }
    const requiredArrays = ['ingredients','suppliers','recipes','products','orders','purchaseOrders','stockMovements','cashMovements','cashShifts','wasteRecords','audit'];
    if (requiredArrays.some(key => !Array.isArray(state[key]))) {
      throw new ControlStoreError('INVALID_WORKSPACE', 'El estado está incompleto: faltan colecciones operativas.');
    }
    const stateJson = JSON.stringify(state);
    if (Buffer.byteLength(stateJson, 'utf8') > 2 * 1024 * 1024) {
      throw new ControlStoreError('WORKSPACE_TOO_LARGE', 'El workspace supera el límite de 2 MB.', 413);
    }
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
      throw new ControlStoreError('INVALID_VERSION', 'expectedVersion debe ser un entero no negativo.');
    }
    this.ensureBranch({ id:branchId, name:branchName });
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const currentRow = this.db.prepare('SELECT version,state_json FROM workspace_snapshots WHERE branch_id = ?').get(branchId);
      const previousState = currentRow ? JSON.parse(currentRow.state_json) : null;
      const currentVersion = currentRow?.version ?? 0;
      if (currentVersion !== expectedVersion) {
        throw new ControlStoreError('VERSION_CONFLICT', `El workspace está en versión ${currentVersion}; recibiste ${expectedVersion}. Recarga antes de guardar.`, 409);
      }
      const nextVersion = currentVersion + 1;
      const updatedAt = new Date().toISOString();
      this.db.prepare(`
        INSERT INTO workspace_snapshots(branch_id,version,state_json,updated_at)
        VALUES(?,?,?,?)
        ON CONFLICT(branch_id) DO UPDATE SET
          version=excluded.version, state_json=excluded.state_json, updated_at=excluded.updated_at
      `).run(branchId,nextVersion,stateJson,updatedAt);
      projectWorkspaceToDomainTables(this.db,{branchId,state,workspaceVersion:nextVersion});
      const events=deriveWorkspaceEvents(previousState,state,nextVersion,updatedAt);
      const insertEvent=this.db.prepare('INSERT OR IGNORE INTO domain_events(id,branch_id,workspace_version,event_type,domain,entity_type,entity_fingerprint,source,is_demo,occurred_at) VALUES(?,?,?,?,?,?,?,?,?,?)');
      for(const event of events)insertEvent.run(randomUUID(),branchId,nextVersion,event.eventType,event.domain,event.entityType,event.entityFingerprint,event.source,event.demo?1:0,event.occurredAt);
      this.db.exec('COMMIT');
      return {branchId,version:nextVersion,updatedAt,recordedEvents:events.length};
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  getOperations(branchId, limit = 50) {
    const branch = this.db.prepare(
      'SELECT b.id, b.name, v.version FROM branches b JOIN branch_versions v ON v.branch_id = b.id WHERE b.id = ?'
    ).get(branchId);
    if (!branch) throw new ControlStoreError('BRANCH_NOT_FOUND', 'Sucursal no encontrada.', 404);
    const rows = this.db.prepare(`
      SELECT id, action, payload_json, actor_id, expected_version, resulting_version, created_at
      FROM operations WHERE branch_id = ? ORDER BY sequence DESC LIMIT ?
    `).all(branchId, limit);
    return {
      branch: { id: branch.id, name: branch.name },
      version: branch.version,
      operations: rows.map(row => ({
        id: row.id, action: row.action, payload: JSON.parse(row.payload_json),
        actorId: row.actor_id, expectedVersion: row.expected_version,
        resultingVersion: row.resulting_version, createdAt: row.created_at
      }))
    };
  }

  getDomainEventCounts(branchId) {
    if(!this.db.prepare('SELECT 1 FROM branches WHERE id=?').get(branchId))return [];
    return this.db.prepare('SELECT event_type AS eventType,domain,COUNT(*) AS count,SUM(is_demo) AS demoCount,MAX(occurred_at) AS lastOccurredAt FROM domain_events WHERE branch_id=? GROUP BY event_type,domain ORDER BY domain,event_type').all(branchId).map(row=>({...row,count:Number(row.count),demoCount:Number(row.demoCount)}));
  }
  getDomainProjectionState(branchId) {
    return this.db.prepare('SELECT workspace_version AS workspaceVersion,projected_at AS projectedAt,projection_version AS projectionVersion FROM domain_projection_state WHERE branch_id=?').get(branchId)||null;
  }

  getLatestWorkspace(branchId) {
    const row=this.db.prepare('SELECT state_json,version,updated_at FROM workspace_snapshots WHERE branch_id=?').get(branchId);
    return row?{state:JSON.parse(row.state_json),version:row.version,updatedAt:row.updated_at}:null;
  }
  health() {
    return { database: this.db.prepare('PRAGMA quick_check').get().quick_check, journalMode: this.db.prepare('PRAGMA journal_mode').get().journal_mode };
  }

  close() { this.db.close(); }
}
