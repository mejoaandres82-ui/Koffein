import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const pagePath = fileURLToPath(new URL("./review-references.html", import.meta.url));
const html = fs.readFileSync(pagePath, "utf8");

test("reference review page has a runnable script with no syntax errors", () => {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(match => match[1]);
  assert.equal(scripts.length, 1);
  assert.doesNotThrow(() => new vm.Script(scripts[0], { filename: "review-references.html" }));
});

test("reference review page preserves the E2-only and no-download boundaries", () => {
  assert.match(html, /E2 · inspiration/);
  assert.match(html, /no convierte ninguna imagen en evidencia de la taza real/i);
  assert.match(html, /no descarga imágenes ni las sube al repositorio/i);
  assert.match(html, /product-intake\/research\//);
});

test("untrusted reference metadata is rendered as text, not injected HTML", () => {
  assert.match(html, /el\.textContent = value/);
  assert.match(html, /safeHttps/);
  assert.doesNotMatch(html, /innerHTML\s*=/);
  assert.match(html, /rel = "noopener noreferrer"/);
});

test("provider and license filters expose all expected review buckets", () => {
  assert.match(html, /value="openverse"/);
  assert.match(html, /value="wikimedia_commons"/);
  assert.match(html, /value="open"/);
  assert.match(html, /value="by"/);
  assert.match(html, /value="nd"/);
  assert.match(html, /value="review"/);
});
