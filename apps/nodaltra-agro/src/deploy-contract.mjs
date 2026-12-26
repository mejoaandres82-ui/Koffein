const EXPECTED_RUNTIME_ROLE = "nodaltra_agro_runtime";

export function validateHyperdriveConfiguration(config, {
  id,
  supabaseUrl,
  runtimeRole = EXPECTED_RUNTIME_ROLE
} = {}) {
  const errors = [];
  let expectedHost = null;
  try {
    const url = new URL(supabaseUrl);
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
      errors.push("SUPABASE_URL_INVALID");
    } else {
      const projectHost = url.hostname.toLowerCase();
      if (!/^[a-z0-9-]+\.supabase\.co$/.test(projectHost)) errors.push("SUPABASE_URL_INVALID");
      else expectedHost = "db." + projectHost;
    }
  } catch {
    errors.push("SUPABASE_URL_INVALID");
  }

  if (!config || typeof config !== "object") return { ok: false, errors: [...errors, "HYPERDRIVE_CONFIG_MISSING"] };
  if (!id || config.id !== id) errors.push("HYPERDRIVE_ID_MISMATCH");
  if (config.origin?.scheme !== "postgres") errors.push("HYPERDRIVE_NOT_POSTGRES");
  if (config.origin?.host?.toLowerCase() !== expectedHost) errors.push("HYPERDRIVE_ORIGIN_MISMATCH");
  if (config.origin?.port !== 5432) errors.push("HYPERDRIVE_PORT_MISMATCH");
  if (config.origin?.database !== "postgres") errors.push("HYPERDRIVE_DATABASE_MISMATCH");
  if (config.origin?.user !== runtimeRole || config.origin?.user !== EXPECTED_RUNTIME_ROLE) errors.push("HYPERDRIVE_RUNTIME_ROLE_MISMATCH");
  if (config.caching?.disabled !== true) errors.push("HYPERDRIVE_CACHE_MUST_BE_DISABLED");

  return { ok: errors.length === 0, errors };
}

export function isSafeAgroRuntimeRole(role) {
  return Boolean(
    role &&
    role.role === EXPECTED_RUNTIME_ROLE &&
    role.rolcanlogin === true &&
    role.inherits_app_permissions === true &&
    role.rolsuper === false &&
    role.rolbypassrls === false &&
    role.owns_protected_objects === false
  );
}
