#!/usr/bin/env node
/**
 * Applies the Koffein v141 atomic supply-posting extension to the pinned
 * FloCafe submodule. Dry-run is the default; pass --apply to write changes.
 *
 * This script never edits FloCafe main, applies a database migration to a live
 * database, commits, or pushes. It only patches a clean local FloCafe checkout.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const EXPECTED_SUBMODULE_SHA = "5efbb9e8ce332e896fed9fc355f938ed1e8aaf62";
const FEATURE_BRANCH = "feat/koffein-supply-postings-v141";
const APPLY = process.argv.includes("--apply");
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, "../../..");
const SUBMODULE_ROOT = path.join(REPO_ROOT, "upstream", "flocafe");
const EXTENSION_ROOT = SCRIPT_DIR;

function fail(message) {
  console.error("[FloCafe installer] ERROR: " + message);
  process.exit(1);
}

function git(...args) {
  return execFileSync("git", ["-C", SUBMODULE_ROOT, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"]
  }).trim();
}

function replaceExactlyOnce(source, before, after, label) {
  const count = source.split(before).length - 1;
  if (count !== 1) {
    fail(label + ": expected exactly one source anchor, found " + count +
      ". No files have been written. Review the pinned FloCafe source before adapting this installer.");
  }
  return source.replace(before, after);
}

function readUtf8(file) {
  if (!existsSync(file)) fail("Missing required source file: " + path.relative(REPO_ROOT, file));
  return readFileSync(file, "utf8").replace(/\r\n/g, "\n");
}

if (!existsSync(path.join(SUBMODULE_ROOT, ".git")) && !existsSync(path.join(SUBMODULE_ROOT, "main", "db.ts"))) {
  fail("The FloCafe submodule is missing. Initialize upstream/flocafe before running this installer.");
}

let head;
let status;
let origin;
try {
  head = git("rev-parse", "HEAD");
  status = git("status", "--porcelain", "--untracked-files=all");
  origin = git("remote", "get-url", "origin");
} catch (error) {
  fail("upstream/flocafe is not a valid Git checkout: " + String(error));
}

if (head !== EXPECTED_SUBMODULE_SHA) {
  fail("Expected FloCafe " + EXPECTED_SUBMODULE_SHA + " but found " + head +
    ". This installer is intentionally pinned; review upstream drift before adapting it.");
}
if (status) {
  fail("upstream/flocafe has local changes. Commit, stash or restore them before applying this extension.");
}
if (APPLY && /github\.com[:/]FreeOpenSourcePOS\/FloCafe(?:\.git)?$/i.test(origin)) {
  fail("origin still points to the read-only upstream repository. Create a FloCafe fork and set upstream/flocafe origin to that fork before --apply.");
}

const paths = {
  db: path.join(SUBMODULE_ROOT, "main", "db.ts"),
  routes: path.join(SUBMODULE_ROOT, "main", "routes", "integration-api.ts"),
  openapi: path.join(SUBMODULE_ROOT, "main", "services", "integrations", "openapi.ts"),
  scopes: path.join(SUBMODULE_ROOT, "shared", "integrations.ts"),
  audit: path.join(SUBMODULE_ROOT, "shared", "audit.ts"),
  service: path.join(SUBMODULE_ROOT, "main", "services", "integrations", "supply-postings.ts"),
  test: path.join(SUBMODULE_ROOT, "tests", "integration-supply-posting.test.ts")
};

const dbOriginal = readUtf8(paths.db);
const routesOriginal = readUtf8(paths.routes);
const openapiOriginal = readUtf8(paths.openapi);
const scopesOriginal = readUtf8(paths.scopes);
const auditOriginal = readUtf8(paths.audit);
const serviceBundle = readUtf8(path.join(EXTENSION_ROOT, "atomic-supply-postings.ts"));
const migration = readUtf8(path.join(EXTENSION_ROOT, "migration-v141.sql"));
const testBundle = readUtf8(path.join(EXTENSION_ROOT, "integration-supply-posting.test.ts"));

const installedMarkers = [
  routesOriginal.includes("postSupplyMovement") && routesOriginal.includes("atomic: true"),
  openapiOriginal.includes("idempotencyMode?: 'transactional-ledger-v1'"),
  scopesOriginal.includes("'supplies:write'") && scopesOriginal.includes("SENSITIVE_SCOPES"),
  auditOriginal.includes("'supply.integration_movement_posted'"),
  dbOriginal.includes("version: 141") && dbOriginal.includes("add_atomic_integration_supply_postings"),
  existsSync(paths.service) && readUtf8(paths.service) === serviceBundle,
  existsSync(paths.test) && readUtf8(paths.test) === testBundle
];
if (installedMarkers.every(Boolean)) {
  console.log("[FloCafe installer] Extension v141 is already installed in this checkout.");
  process.exit(0);
}
if (installedMarkers.some(Boolean) || existsSync(paths.service)) {
  fail("A partial v141 installation was detected. Restore the pinned source tree or complete/review the partial patch manually; refusing to guess.");
}

let db = dbOriginal;
let routes = routesOriginal;
let openapi = openapiOriginal;
let scopes = scopesOriginal;
let audit = auditOriginal;

scopes = replaceExactlyOnce(
  scopes,
  "  'inventory:write',\n  'customers:read',",
  "  'inventory:write',\n  'supplies:write',\n  'customers:read',",
  "INTEGRATION_SCOPES"
);
scopes = replaceExactlyOnce(
  scopes,
  "export const SENSITIVE_SCOPES: readonly IntegrationScope[] = ['payments:record'];",
  "export const SENSITIVE_SCOPES: readonly IntegrationScope[] = ['payments:record', 'supplies:write'];",
  "SENSITIVE_SCOPES"
);
scopes = replaceExactlyOnce(
  scopes,
  "  'inventory:write': 'inventory.manage',\n  'customers:read': 'customers.view',",
  "  'inventory:write': 'inventory.manage',\n  'supplies:write': 'supplies.manage',\n  'customers:read': 'customers.view',",
  "SCOPE_PERMISSIONS"
);

audit = replaceExactlyOnce(
  audit,
  "  'supply.stock_adjusted': action('inventory', 'notable'),",
  "  'supply.stock_adjusted': action('inventory', 'notable'),\n  'supply.integration_movement_posted': action('inventory', 'notable'),",
  "inventory audit action registry"
);

openapi = replaceExactlyOnce(
  openapi,
  "  required?: readonly string[];\n};",
  "  required?: readonly string[];\n  idempotencyMode?: 'transactional-ledger-v1';\n  durableLedgerReference?: 'integration_supply_posting';\n};",
  "ApiRoute"
);
openapi = replaceExactlyOnce(
  openapi,
  "    ...(route.scope ? { 'x-required-scope': route.scope } : {}),\n    parameters,",
  "    ...(route.scope ? { 'x-required-scope': route.scope } : {}),\n    ...(route.idempotencyMode ? { 'x-idempotency-mode': route.idempotencyMode } : {}),\n    ...(route.durableLedgerReference\n      ? { 'x-durable-ledger-reference': route.durableLedgerReference }\n      : {}),\n    parameters,",
  "OpenAPI operation metadata"
);

routes = replaceExactlyOnce(
  routes,
  "import { buildOpenApi, type ApiRoute } from '../services/integrations/openapi';",
  "import { buildOpenApi, type ApiRoute } from '../services/integrations/openapi';\nimport { postSupplyMovement } from '../services/integrations/supply-postings';",
  "integration route service import"
);
routes = replaceExactlyOnce(
  routes,
  "type Route = ApiRoute & ({ method: 'get'; read: Reader } | { write: Writer; created?: boolean });",
  "type AtomicReply = { status: number; body: unknown; replayed: boolean };\ntype AtomicWriter = (context: WriteContext, req: ApiRequest) => AtomicReply;\ntype Route = ApiRoute & (\n  | { method: 'get'; read: Reader; atomic?: false }\n  | { write: Writer; created?: boolean; atomic?: false }\n  | { write: AtomicWriter; created?: boolean; atomic: true }\n);",
  "integration Route type"
);
const atomicRoute = [
"  {",
"    method: 'post',",
"    path: '/supplies/:id/movements',",
"    scope: 'supplies:write',",
"    summary: 'Record an idempotent external supply receipt or supplier return',",
"    created: true,",
"    atomic: true,",
"    idempotencyMode: 'transactional-ledger-v1',",
"    durableLedgerReference: 'integration_supply_posting',",
"    body: {",
"      movement_type: { type: 'string', enum: ['receive', 'adjustment'] },",
"      quantity: number,",
"      unit: text,",
"      currency: { type: 'string', minLength: 3, maxLength: 3 },",
"      total_cost_minor: { type: 'integer', minimum: 0 },",
"      credit_total_minor: { type: 'integer', minimum: 0 },",
"    },",
"    required: ['movement_type', 'quantity', 'unit', 'currency'],",
"    write: (context, req) => postSupplyMovement(context, id(req), req.body),",
"  },",
"  {",
"    method: 'get',",
"    path: '/tables',"
].join("\n");
routes = replaceExactlyOnce(
  routes,
  "  {\n    method: 'get',\n    path: '/tables',",
  atomicRoute,
  "atomic supplies route insertion"
);
routes = replaceExactlyOnce(
  routes,
  "      const context: WriteContext = {\n        req,\n        key: current,\n        userId: request.apiUserId!,\n        idempotencyKey,\n      };\n      return runIdempotent(",
  "      const context: WriteContext = {\n        req,\n        key: current,\n        userId: request.apiUserId!,\n        idempotencyKey,\n      };\n      if (route.atomic) {\n        // The synchronous writer owns one SQLite transaction for claim, ledger,\n        // audit and exact response persistence. Do not wrap it in runIdempotent.\n        return Promise.resolve(route.write(context, request));\n      }\n      return runIdempotent(",
  "atomic route idempotency dispatch"
);

const migrationLiteral = JSON.stringify(migration);
const dbEntry = [
"  {",
"    version: 140,",
"    name: 'normalize_lyd_online_payment_minor_units',",
"    up: () => {",
"      db.exec(`",
"        UPDATE online_payment_attempts",
"        SET amount_minor = amount_minor || '0'",
"        WHERE UPPER(TRIM(currency)) = 'LYD'",
"          AND amount_minor GLOB '[1-9]*'",
"          AND amount_minor NOT GLOB '*[^0-9]*'",
"      `);",
"    },",
"  },",
"  {",
"    version: 141,",
"    name: 'add_atomic_integration_supply_postings',",
"    up: () => {",
"      db.exec(" + migrationLiteral + ");",
"    },",
"  },",
].join("\n");
db = replaceExactlyOnce(
  db,
  [
"  {",
"    version: 140,",
"    name: 'normalize_lyd_online_payment_minor_units',",
"    up: () => {",
"      db.exec(`",
"        UPDATE online_payment_attempts",
"        SET amount_minor = amount_minor || '0'",
"        WHERE UPPER(TRIM(currency)) = 'LYD'",
"          AND amount_minor GLOB '[1-9]*'",
"          AND amount_minor NOT GLOB '*[^0-9]*'",
"      `);",
"    },",
"  },",
].join("\n"),
  dbEntry,
  "migration v141 registry insertion"
);

const updates = [
  { file: paths.scopes, content: scopes },
  { file: paths.audit, content: audit },
  { file: paths.openapi, content: openapi },
  { file: paths.routes, content: routes },
  { file: paths.db, content: db },
  { file: paths.test, content: testBundle }
];

console.log("[FloCafe installer] Preflight passed.");
console.log("  Pinned source: " + EXPECTED_SUBMODULE_SHA);
console.log("  Submodule origin: " + origin);
console.log("  Files to change: " + updates.map(item => path.relative(SUBMODULE_ROOT, item.file)).join(", "));
console.log("  New service: " + path.relative(SUBMODULE_ROOT, paths.service));
console.log("  Migration: v141 (registered; it is not executed by this script).");

if (!APPLY) {
  console.log("\nDry run only. No files were changed.");
  console.log("After creating a FloCafe fork and setting it as submodule origin, run:");
  console.log("  node integrations/flocafe/upstream-extension/apply-to-pinned-flocafe.mjs --apply");
  process.exit(0);
}

try {
  const existingBranch = git("branch", "--list", FEATURE_BRANCH);
  if (existingBranch) {
    git("checkout", FEATURE_BRANCH);
    if (git("rev-parse", "HEAD") !== EXPECTED_SUBMODULE_SHA) {
      fail("The existing feature branch does not start at the pinned SHA; refusing to reuse it.");
    }
  } else {
    git("checkout", "-b", FEATURE_BRANCH);
  }
} catch (error) {
  fail("Could not create/check out the isolated feature branch: " + String(error));
}

for (const item of updates) writeFileSync(item.file, item.content, "utf8");
mkdirSync(path.dirname(paths.service), { recursive: true });
writeFileSync(paths.service, serviceBundle, "utf8");

console.log("\n[FloCafe installer] Applied locally on branch " + FEATURE_BRANCH + ".");
console.log("Review with: git -C upstream/flocafe diff --check");
console.log("Run the FloCafe build/tests, commit inside the submodule, and push this branch to your fork.");
console.log("Then update Koffein .gitmodules + the upstream/flocafe gitlink to your fork commit.");
