const base = String(process.env.WORKER_URL || "").replace(/\/+$/, "");
if (!/^https:\/\//.test(base)) {
  throw new Error("WORKER_URL debe ser un origen HTTPS.");
}

async function request(path) {
  return fetch(base + path, {
    headers: { accept: "application/json, text/html" },
    signal: AbortSignal.timeout(10000)
  });
}

const health = await request("/healthz");
if (!health.ok) throw new Error("GET /healthz devolvió HTTP " + health.status);
const healthBody = await health.json();
if (healthBody.ok !== true || healthBody.service !== "nodaltra-api") {
  throw new Error("La respuesta de /healthz no coincide con el contrato esperado.");
}
process.stdout.write("PASS /healthz: Worker activo\n");

const shell = await request("/");
if (!shell.ok) throw new Error("GET / devolvió HTTP " + shell.status);
const html = await shell.text();
if (!html.includes('id="app"') || !html.includes("NODALTRA")) {
  throw new Error("La shell de NODALTRA no está siendo servida.");
}
process.stdout.write("PASS /: shell SPA servida\n");

let ready = false;
let lastStatus = 0;
for (let attempt = 1; attempt <= 15; attempt++) {
  const response = await request("/readyz");
  lastStatus = response.status;
  if (response.ok) {
    const body = await response.json();
    if (body.ok === true && body.status === "ready") {
      ready = true;
      break;
    }
  }
  if (attempt < 15) await new Promise(resolve => setTimeout(resolve, 4000));
}
if (!ready) {
  throw new Error("GET /readyz no confirmó PostgreSQL/Hyperdrive listo después de 60 segundos (último HTTP " + lastStatus + ").");
}
process.stdout.write("PASS /readyz: PostgreSQL accesible mediante Hyperdrive\n");
