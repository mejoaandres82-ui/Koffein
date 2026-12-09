const DEMO_TENANT = 'tenant-koffein-demo';
const DEMO_ENTITY = 'entity-koffein-demo';
const DEMO_UNIT = 'unit-koffein-demo';
const PERMISSIONS = [
  ['platform.organization.read', 'platform', 'Consultar organización'],
  ['platform.organization.manage', 'platform', 'Administrar organización'],
  ['platform.members.read', 'identity', 'Consultar miembros'],
  ['platform.members.manage', 'identity', 'Administrar miembros'],
  ['platform.roles.read', 'identity', 'Consultar roles'],
  ['platform.roles.manage', 'identity', 'Administrar roles'],
  ['operations.read', 'operations', 'Consultar operación'],
  ['operations.manage', 'operations', 'Administrar operación']
];
const ROLES = [
  ['role-koffein-owner', 'owner', 'Propietario', ['platform.organization.read','platform.organization.manage','platform.members.read','platform.members.manage','platform.roles.read','platform.roles.manage','operations.read','operations.manage']],
  ['role-koffein-manager', 'manager', 'Gerencia', ['platform.organization.read','platform.members.read','platform.roles.read','operations.read','operations.manage']],
  ['role-koffein-operator', 'operator', 'Operación', ['platform.organization.read','operations.read']]
];

function hasColumn(db, table, column) {
  return db.prepare('PRAGMA table_info(' + table + ')').all().some(row => row.name === column);
}
function addColumn(db, table, column, definition) {
  if (!hasColumn(db, table, column)) db.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + column + ' ' + definition);
}

export function ensureEnterpriseCoreSchema(db) {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec([
      "CREATE TABLE IF NOT EXISTS platform_schema_migrations(version INTEGER PRIMARY KEY,name TEXT NOT NULL,applied_at TEXT NOT NULL) STRICT",
      "CREATE TABLE IF NOT EXISTS tenants(id TEXT PRIMARY KEY,slug TEXT NOT NULL UNIQUE,name TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active' CHECK(status IN('active','suspended','closed')),created_at TEXT NOT NULL,updated_at TEXT NOT NULL) STRICT",
      "CREATE TABLE IF NOT EXISTS legal_entities(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,name TEXT NOT NULL,country_code TEXT NOT NULL CHECK(length(country_code)=2),status TEXT NOT NULL DEFAULT 'active' CHECK(status IN('active','inactive')),created_at TEXT NOT NULL,UNIQUE(tenant_id,id),UNIQUE(tenant_id,name)) STRICT",
      "CREATE TABLE IF NOT EXISTS business_units(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,legal_entity_id TEXT NOT NULL,name TEXT NOT NULL,slug TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active' CHECK(status IN('active','inactive')),created_at TEXT NOT NULL,UNIQUE(tenant_id,id),UNIQUE(tenant_id,slug),FOREIGN KEY(tenant_id,legal_entity_id) REFERENCES legal_entities(tenant_id,id) ON DELETE RESTRICT) STRICT",
      "CREATE TABLE IF NOT EXISTS locations(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,legal_entity_id TEXT NOT NULL,business_unit_id TEXT NOT NULL,code TEXT NOT NULL,name TEXT NOT NULL,location_type TEXT NOT NULL DEFAULT 'restaurant' CHECK(location_type IN('restaurant','cafe','warehouse','factory','office','other')),timezone TEXT NOT NULL DEFAULT 'America/Mexico_City',currency_code TEXT NOT NULL DEFAULT 'MXN' CHECK(length(currency_code)=3),status TEXT NOT NULL DEFAULT 'active' CHECK(status IN('active','inactive','closed')),created_at TEXT NOT NULL,UNIQUE(tenant_id,id),UNIQUE(tenant_id,code),FOREIGN KEY(tenant_id,legal_entity_id) REFERENCES legal_entities(tenant_id,id) ON DELETE RESTRICT,FOREIGN KEY(tenant_id,business_unit_id) REFERENCES business_units(tenant_id,id) ON DELETE RESTRICT) STRICT",
      "CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email_normalized TEXT NOT NULL UNIQUE,display_name TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active' CHECK(status IN('active','suspended','deleted')),created_at TEXT NOT NULL,updated_at TEXT NOT NULL) STRICT",
      "CREATE TABLE IF NOT EXISTS memberships(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,status TEXT NOT NULL DEFAULT 'invited' CHECK(status IN('invited','active','suspended','revoked')),created_at TEXT NOT NULL,UNIQUE(tenant_id,id),UNIQUE(tenant_id,user_id)) STRICT",
      "CREATE TABLE IF NOT EXISTS permissions(code TEXT PRIMARY KEY,domain TEXT NOT NULL,description TEXT NOT NULL) STRICT",
      "CREATE TABLE IF NOT EXISTS roles(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,code TEXT NOT NULL,name TEXT NOT NULL,is_system INTEGER NOT NULL DEFAULT 0 CHECK(is_system IN(0,1)),created_at TEXT NOT NULL,UNIQUE(tenant_id,id),UNIQUE(tenant_id,code)) STRICT",
      "CREATE TABLE IF NOT EXISTS role_permissions(tenant_id TEXT NOT NULL,role_id TEXT NOT NULL,permission_code TEXT NOT NULL REFERENCES permissions(code) ON DELETE RESTRICT,created_at TEXT NOT NULL,PRIMARY KEY(tenant_id,role_id,permission_code),FOREIGN KEY(tenant_id,role_id) REFERENCES roles(tenant_id,id) ON DELETE CASCADE) STRICT",
      "CREATE TABLE IF NOT EXISTS membership_role_bindings(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,membership_id TEXT NOT NULL,role_id TEXT NOT NULL,scope_type TEXT NOT NULL DEFAULT 'tenant' CHECK(scope_type IN('tenant','location')),scope_id TEXT,created_at TEXT NOT NULL,CHECK((scope_type='tenant' AND scope_id IS NULL) OR (scope_type='location' AND scope_id IS NOT NULL)),UNIQUE(tenant_id,membership_id,role_id,scope_type,scope_id),FOREIGN KEY(tenant_id,membership_id) REFERENCES memberships(tenant_id,id) ON DELETE CASCADE,FOREIGN KEY(tenant_id,role_id) REFERENCES roles(tenant_id,id) ON DELETE CASCADE,FOREIGN KEY(tenant_id,scope_id) REFERENCES locations(tenant_id,id) ON DELETE CASCADE) STRICT",
      "CREATE INDEX IF NOT EXISTS memberships_user_status ON memberships(user_id,status)",
      "CREATE INDEX IF NOT EXISTS locations_business_unit ON locations(tenant_id,business_unit_id,status)",
      "CREATE INDEX IF NOT EXISTS role_bindings_membership ON membership_role_bindings(tenant_id,membership_id)",
      "CREATE INDEX IF NOT EXISTS business_units_legal_entity ON business_units(legal_entity_id)",
      "CREATE INDEX IF NOT EXISTS locations_legal_entity ON locations(legal_entity_id)",
      "CREATE INDEX IF NOT EXISTS role_permissions_permission ON role_permissions(permission_code)",
      "CREATE UNIQUE INDEX IF NOT EXISTS role_binding_tenant_scope_unique ON membership_role_bindings(tenant_id,membership_id,role_id) WHERE scope_type='tenant'",
      "CREATE UNIQUE INDEX IF NOT EXISTS role_binding_location_scope_unique ON membership_role_bindings(tenant_id,membership_id,role_id,scope_id) WHERE scope_type='location'"
    ].join(';'));
    addColumn(db, 'branches', 'tenant_id', 'TEXT REFERENCES tenants(id)');
    addColumn(db, 'branches', 'location_id', 'TEXT REFERENCES locations(id)');

    const now = new Date().toISOString();
    db.prepare("INSERT OR IGNORE INTO tenants(id,slug,name,status,created_at,updated_at) VALUES(?,?,?,'active',?,?)")
      .run(DEMO_TENANT, 'koffein-demo', 'Koffein · entorno de demostración', now, now);
    db.prepare("INSERT OR IGNORE INTO legal_entities(id,tenant_id,name,country_code,status,created_at) VALUES(?,?,?,'MX','active',?)")
      .run(DEMO_ENTITY, DEMO_TENANT, 'Koffein · entidad demo', now);
    db.prepare("INSERT OR IGNORE INTO business_units(id,tenant_id,legal_entity_id,name,slug,status,created_at) VALUES(?,?,?,?,?,'active',?)")
      .run(DEMO_UNIT, DEMO_TENANT, DEMO_ENTITY, 'Koffein', 'koffein', now);
    for (const [code, domain, description] of PERMISSIONS) {
      db.prepare('INSERT OR IGNORE INTO permissions(code,domain,description) VALUES(?,?,?)').run(code, domain, description);
    }
    for (const [id, code, name, permissions] of ROLES) {
      db.prepare("INSERT OR IGNORE INTO roles(id,tenant_id,code,name,is_system,created_at) VALUES(?,?,?,?,1,?)")
        .run(id, DEMO_TENANT, code, name, now);
      for (const permission of permissions) {
        db.prepare('INSERT OR IGNORE INTO role_permissions(tenant_id,role_id,permission_code,created_at) VALUES(?,?,?,?)')
          .run(DEMO_TENANT, id, permission, now);
      }
    }
    for (const branch of db.prepare('SELECT id,name FROM branches ORDER BY id').all()) {
      ensureDemoBranchOrganization(db, branch);
    }
    db.exec("CREATE TRIGGER IF NOT EXISTS branches_require_platform_scope_insert BEFORE INSERT ON branches WHEN NEW.tenant_id IS NULL OR NEW.location_id IS NULL OR NOT EXISTS (SELECT 1 FROM locations WHERE id=NEW.location_id AND tenant_id=NEW.tenant_id) BEGIN SELECT RAISE(ABORT,'branch requires matching tenant and location'); END; CREATE TRIGGER IF NOT EXISTS branches_require_platform_scope_update BEFORE UPDATE OF tenant_id,location_id ON branches WHEN NEW.tenant_id IS NULL OR NEW.location_id IS NULL OR NOT EXISTS (SELECT 1 FROM locations WHERE id=NEW.location_id AND tenant_id=NEW.tenant_id) BEGIN SELECT RAISE(ABORT,'branch requires matching tenant and location'); END;");
    db.exec('CREATE INDEX IF NOT EXISTS branches_tenant ON branches(tenant_id); CREATE INDEX IF NOT EXISTS branches_location ON branches(location_id);');
    db.prepare("INSERT OR IGNORE INTO platform_schema_migrations(version,name,applied_at) VALUES(1,'enterprise-core-foundation',?)").run(now);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function ensureDemoBranchOrganization(db, { id, name }) {
  const now = new Date().toISOString();
  const locationId = 'location-' + id;
  db.prepare("INSERT OR IGNORE INTO locations(id,tenant_id,legal_entity_id,business_unit_id,code,name,location_type,timezone,currency_code,status,created_at) VALUES(?,?,?,?,?,?,'cafe','America/Mexico_City','MXN','active',?)")
    .run(locationId, DEMO_TENANT, DEMO_ENTITY, DEMO_UNIT, id, name, now);
  db.prepare('UPDATE branches SET tenant_id=?,location_id=? WHERE id=?').run(DEMO_TENANT, locationId, id);
  return { tenantId: DEMO_TENANT, locationId };
}

export const ENTERPRISE_CORE_DEMO_IDS = Object.freeze({
  tenantId: DEMO_TENANT,
  legalEntityId: DEMO_ENTITY,
  businessUnitId: DEMO_UNIT
});
