import { MIGRATION_FILES } from "../../../packages/nodaltra-postgres-command-ledger/src/postgres-runtime.mjs";

const required = [
  "CLOUDFLARE_HYPERDRIVE_ID",
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "APP_ORIGIN"
];
const missing = required.filter(name => !process.env[name]?.trim());
if (missing.length) {
  process.stderr.write(
    "No se despliega NODALTRA API: faltan " + missing.join(", ") +
    ". No se permite publicar un Worker con base o autenticación sin configurar.\n"
  );
  process.exit(1);
}

function requireHttpsOrigin(name, value) {
  let parsed;
  try { parsed = new URL(value); } catch { parsed = null; }
  const normalized = value.replace(/\/+$/, "");
  if (!parsed || parsed.protocol !== "https:" || parsed.origin !== normalized ||
      parsed.pathname !== "/" || parsed.search || parsed.hash || parsed.username || parsed.password) {
    process.stderr.write(name + " debe ser un origen HTTPS, sin rutas, query ni credenciales.\n");
    process.exit(1);
  }
}
requireHttpsOrigin("SUPABASE_URL", process.env.SUPABASE_URL);
requireHttpsOrigin("APP_ORIGIN", process.env.APP_ORIGIN);

if (!process.env.SUPABASE_PUBLISHABLE_KEY.startsWith("sb_publishable_") ||
    process.env.SUPABASE_PUBLISHABLE_KEY.length <= "sb_publishable_".length) {
  process.stderr.write("SUPABASE_PUBLISHABLE_KEY debe ser una clave pública sb_publishable_ válida; no uses sb_secret_, service_role ni una clave JWT antigua.\n");
  process.exit(1);
}

if (!/^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(process.env.CLOUDFLARE_HYPERDRIVE_ID)) {
  process.stderr.write("CLOUDFLARE_HYPERDRIVE_ID no parece un UUID Hyperdrive válido.\n");
  process.exit(1);
}
if (process.env.BOOTSTRAP_SECRET && new TextEncoder().encode(process.env.BOOTSTRAP_SECRET).byteLength < 32) {
  process.stderr.write("BOOTSTRAP_SECRET, cuando esté configurado, debe tener al menos 32 bytes.\n");
  process.exit(1);
}
const migrationCount = MIGRATION_FILES.length;
const firstMigration = MIGRATION_FILES[0]?.slice(0, 3) || "n/a";
const lastMigration = MIGRATION_FILES.at(-1)?.slice(0, 3) || "n/a";
process.stdout.write(
  `Preflight correcto. ${migrationCount} migraciones versionadas (${firstMigration}–${lastMigration}) disponibles. ` +
  "El workflow debe aplicar las pendientes y verificar checksums/conectividad contra PostgreSQL antes de publicar. " +
  "El bootstrap inicial no forma parte de los despliegues rutinarios.\n"
);
