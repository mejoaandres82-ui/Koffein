import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { MIGRATION_FILES } from "../../../packages/nodaltra-postgres-command-ledger/src/postgres-runtime.mjs";

const script = fileURLToPath(new URL("../scripts/check-deploy-config.mjs", import.meta.url));
const baseEnv = {
  ...process.env,
  CLOUDFLARE_HYPERDRIVE_ID: "11111111-1111-4111-8111-111111111111",
  SUPABASE_URL: "https://upjnqzfwujoebzwekpiw.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_key_for_preflight_only",
  APP_ORIGIN: "https://nodaltra.example.com"
};

function run(overrides = {}) {
  return spawnSync(process.execPath, [script], {
    encoding: "utf8",
    env: { ...baseEnv, ...overrides }
  });
}

test("deploy preflight accepts the complete, checksum-tracked migration series", () => {
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, new RegExp(`${MIGRATION_FILES.length} migraciones versionadas disponibles`));
  assert.equal(MIGRATION_FILES.at(-1), "041_agro_supplier_quote_outreach_link.sql");
  assert.match(result.stdout, /001, 002, 003/);
  assert.match(result.stdout, /032, 033, 034, 035, 036, 037, 038, 039, 040, 041/);
  assert.equal(result.stdout.includes(baseEnv.SUPABASE_PUBLISHABLE_KEY), false);
});

test("deploy preflight rejects a Supabase secret key in the publishable-key binding", () => {
  const result = run({ SUPABASE_PUBLISHABLE_KEY: "sb_secret_do_not_use_here" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /sb_publishable_/);
});

test("deploy preflight rejects legacy or malformed API-key values for this deployment", () => {
  const result = run({ SUPABASE_PUBLISHABLE_KEY: "eyJhbGciOiJIUzI1NiJ9.fake.signature" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /sb_publishable_/);
});
test("deploy preflight normalizes a trailing slash on HTTPS origins", () => {
  const result = run({
    SUPABASE_URL: baseEnv.SUPABASE_URL + "/",
    APP_ORIGIN: baseEnv.APP_ORIGIN + "/"
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Preflight correcto/);
});
