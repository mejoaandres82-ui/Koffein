const required = ["CLOUDFLARE_HYPERDRIVE_ID", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "APP_ORIGIN"];
const missing = required.filter(name => !process.env[name]?.trim());
if (missing.length) {
  process.stderr.write("No se despliega NODALTRA API: faltan " + missing.join(", ") +
    ". No existe todavía un Hyperdrive configurado en la cuenta conectada.\\n");
  process.exit(1);
}
if (!/^https:\\/\\//.test(process.env.SUPABASE_URL) || !/^https:\\/\\//.test(process.env.APP_ORIGIN)) {
  process.stderr.write("SUPABASE_URL y APP_ORIGIN deben ser orígenes HTTPS.\\n");
  process.exit(1);
}
process.stdout.write("Preflight correcto. Aún deben verificarse migraciones y rol runtime en PostgreSQL.\\n");