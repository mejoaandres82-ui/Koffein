import { readFile, stat, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, ".cloudflare", "output", "v1", "workers", "default", "assets");
const htmlPath = path.join(dist, "index.html");
const html = await readFile(htmlPath, "utf8");

function assetPath(url) {
  if (!url || !url.startsWith("/") || url.startsWith("//")) {
    throw new Error("El documento inicial debe usar assets locales del mismo origen: " + url);
  }
  const target = path.resolve(dist, "." + url);
  if (!target.startsWith(dist + path.sep)) throw new Error("Ruta de asset fuera de dist.");
  return target;
}

const scripts = [...html.matchAll(/<script\b[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*>/gi)].map(match => match[1]);
if (scripts.length === 0) throw new Error("No se encontró el entrypoint JavaScript inicial.");

async function collectAssets(directory, extension) {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      found.push(...await collectAssets(absolute, extension));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(extension)) {
      found.push(absolute);
    }
  }
  return found;
}

async function measureFiles(files) {
  let total = 0;
  for (const file of files) {
    await stat(file);
    total += gzipSync(await readFile(file), { level: 9 }).byteLength;
  }
  return total;
}

// Vite may emit styles and scripts as lazy-loaded chunks for separate routes.
// Measure every shipped browser asset, not only tags present in the HTML shell.
const scriptEntrypoints = scripts.map(assetPath);
const emittedScripts = await collectAssets(dist, ".js");
const emittedStyles = await collectAssets(dist, ".css");
if (emittedScripts.length === 0) throw new Error("No se encontraron bundles JavaScript.");
if (emittedStyles.length === 0) throw new Error("No se encontraron assets CSS.");

for (const entrypoint of scriptEntrypoints) {
  await stat(entrypoint);
}

const jsGzip = await measureFiles(emittedScripts);
const cssGzip = await measureFiles(emittedStyles);
const maxJs = 150 * 1024;
const maxCss = 30 * 1024;
process.stdout.write(JSON.stringify({
  applicationJavaScriptGzipBytes: jsGzip,
  applicationCssGzipBytes: cssGzip,
  measuredJavaScriptAssets: emittedScripts.length,
  measuredCssAssets: emittedStyles.length,
  budgets: { javascript: maxJs, css: maxCss }
}, null, 2) + "\n");

const violations = [];
if (jsGzip > maxJs) violations.push("JavaScript total de la aplicación excede 150 KB gzip.");
if (cssGzip > maxCss) violations.push("CSS total de la aplicación excede 30 KB gzip.");
if (violations.length) {
  for (const violation of violations) process.stderr.write("BUDGET ERROR: " + violation + "\n");
  process.exit(1);
}
