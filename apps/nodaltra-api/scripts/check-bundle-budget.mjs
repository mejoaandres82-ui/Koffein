import { readFile, stat } from "node:fs/promises";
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
const styles = [...html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi)].map(match => match[1]);
if (scripts.length === 0) throw new Error("No se encontró el entrypoint JavaScript inicial.");
if (styles.length === 0) throw new Error("No se encontró el CSS inicial.");

async function measure(urls) {
  let total = 0;
  for (const url of urls) {
    const file = assetPath(url);
    await stat(file);
    const content = await readFile(file);
    total += gzipSync(content, { level: 9 }).byteLength;
  }
  return total;
}

const jsGzip = await measure(scripts);
const cssGzip = await measure(styles);
const maxJs = 150 * 1024;
const maxCss = 30 * 1024;
process.stdout.write(JSON.stringify({
  initialJavaScriptGzipBytes: jsGzip,
  initialCssGzipBytes: cssGzip,
  budgets: { javascript: maxJs, css: maxCss }
}, null, 2) + "\n");

const violations = [];
if (jsGzip > maxJs) violations.push("JavaScript inicial excede 150 KB gzip.");
if (cssGzip > maxCss) violations.push("CSS inicial excede 30 KB gzip.");
if (violations.length) {
  for (const violation of violations) process.stderr.write("BUDGET ERROR: " + violation + "\n");
  process.exit(1);
}
