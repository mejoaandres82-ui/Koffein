const required = [
  "CLOUDFLARE_HYPERDRIVE_ID",
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "APP_ORIGIN",
  "BOOTSTRAP_SECRET"
];
const missing = required.filter(name => !process.env[name]?.trim());
if (missing.length) {
  process.stderr.write(
    "No se despliega NODALTRA API: faltan " + missing.join(", ") +
    ". No se permite publicar un Worker con base o autenticación sin configurar.\\n"
  );
  process.exit(1);
}

function requireHttpsOrigin(name, value) {
  let parsed;
  try { parsed = new URL(value); } catch { parsed = null; }
  const normalized = value.replace(/\\/+$/, "");
  if (!parsed || parsed.protocol !== "https:" || parsed.origin !== normalized ||
      parsed.pathname !== "/" || parsed.search || parsed.hash || parsed.username || parsed.password) {
    process.stderr.write(name + " debe ser un origen HTTPS, sin rutas, query ni credenciales.\\n");
    process.exit(1);
  }
}
requireHttpsOrigin("SUPABASE_URL", process.env.SUPABASE_URL);
requireHttpsOrigin("APP_ORIGIN", process.env.APP_ORIGIN);

if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(process.env.CLOUDFLARE_HYPERDRIVE_ID)) {
  process.stderr.write("CLOUDFLARE_HYPERDRIVE_ID no parece un UUID Hyperdrive válido.\\n");
  process.exit(1);
}
if (new TextEncoder().encode(process.env.BOOTSTRAP_SECRET).byteLength < 32) {
  process.stderr.write("BOOTSTRAP_SECRET debe tener al menos 32 bytes.\\n");
  process.exit(1);
}
process.stdout.write("Preflight de configuración correcto. Confirma migraciones 001–009, rol runtime y disponibilidad PostgreSQL antes de desplegar.\\n");
