import test from "node:test";
import assert from "node:assert/strict";
import { validateHyperdriveConfiguration } from "../src/deploy-contract.mjs";

const valid = {
  id: "11111111111141118111111111111111",
  name: "nodaltra-agro-staging",
  origin: {
    scheme: "postgres",
    host: "db.xsiwxnjrfnnlujgfctsn.supabase.co",
    port: 5432,
    database: "postgres",
    user: "nodaltra_agro_runtime"
  },
  caching: { disabled: true }
};
const options = {
  id: valid.id,
  supabaseUrl: "https://xsiwxnjrfnnlujgfctsn.supabase.co"
};

test("accepts only the dedicated, cache-disabled staging Hyperdrive", () => {
  assert.deepEqual(validateHyperdriveConfiguration(valid, options), { ok: true, errors: [] });
});

test("rejects a Hyperdrive targeting a different Supabase project", () => {
  const result = validateHyperdriveConfiguration({
    ...valid, origin: { ...valid.origin, host: "db.upjnqzfwujoebzwekpiw.supabase.co" }
  }, options);
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes("HYPERDRIVE_ORIGIN_MISMATCH"));
});

test("rejects cached reads on the operational data path", () => {
  const result = validateHyperdriveConfiguration({
    ...valid, caching: { disabled: false, max_age: 60, stale_while_revalidate: 30 }
  }, options);
  assert.ok(result.errors.includes("HYPERDRIVE_CACHE_MUST_BE_DISABLED"));
});

test("rejects privileged or shared database identities", () => {
  for (const user of ["postgres", "service_role", "nodaltra_app"]) {
    const result = validateHyperdriveConfiguration({
      ...valid, origin: { ...valid.origin, user }
    }, options);
    assert.ok(result.errors.includes("HYPERDRIVE_RUNTIME_ROLE_MISMATCH"));
  }
});

test("rejects a different project URL or configuration ID", () => {
  const wrongId = validateHyperdriveConfiguration(valid, { ...options, id: "22222222222242228222222222222222" });
  assert.ok(wrongId.errors.includes("HYPERDRIVE_ID_MISMATCH"));
  const wrongUrl = validateHyperdriveConfiguration(valid, { ...options, supabaseUrl: "https://upjnqzfwujoebzwekpiw.supabase.co" });
  assert.ok(wrongUrl.errors.includes("HYPERDRIVE_ORIGIN_MISMATCH"));
});

import { isSafeAgroRuntimeRole } from "../src/deploy-contract.mjs";

const safeRole = {
  role: "nodaltra_agro_runtime",
  rolcanlogin: true,
  inherits_app_permissions: true,
  rolsuper: false,
  rolbypassrls: false,
  owns_protected_objects: false
};

test("readyz accepts only the dedicated least-privilege login role", () => {
  assert.equal(isSafeAgroRuntimeRole(safeRole), true);
});

test("readyz rejects missing login, missing grants, owner, superuser and BYPASSRLS roles", () => {
  const unsafeVariants = [
    { rolcanlogin: false },
    { inherits_app_permissions: false },
    { rolsuper: true },
    { rolbypassrls: true },
    { owns_protected_objects: true },
    { role: "nodaltra_app" }
  ];
  for (const override of unsafeVariants) {
    assert.equal(isSafeAgroRuntimeRole({ ...safeRole, ...override }), false);
  }
});
