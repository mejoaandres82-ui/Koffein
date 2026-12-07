import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const app = read("../wordpress-plugin/koffein-coffee-experience/assets/koffein-experience.js");
const css = read("../wordpress-plugin/koffein-coffee-experience/assets/koffein-experience.css");
const php = read("../wordpress-plugin/koffein-coffee-experience/koffein-coffee-experience.php");
const readme = read("../wordpress-plugin/koffein-coffee-experience/README.md");
const workflow = read("../.github/workflows/koffein-premium-experience-validation.yml");

function linearChannel(value) {
  const channel = parseInt(value, 16) / 255;
  return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
}

function luminance(hex) {
  const value = hex.replace("#", "");
  const channels = [value.slice(0, 2), value.slice(2, 4), value.slice(4, 6)].map(linearChannel);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrastRatio(a, b) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test("the hero explains origin, roasting and discovery in customer language", () => {
  assert.match(app, /Explora cafés mexicanos de especialidad, descubre cómo los tostamos y encuentra tu próxima taza favorita/);
  assert.match(app, /Explorar la carta/);
  assert.match(app, /Encuentra tu café/);
  assert.match(app, /ORIGEN MEXICANO/);
  assert.match(app, /TUESTE EN QUERÉTARO/);
  assert.match(app, /TOSTADOR ELÉCTRICO · PANELES SOLARES/);
});

test("the catalogue introduction describes the menu as a buying aid", () => {
  assert.match(app, /Descubre bebidas, alimentos y café en grano\. Consulta precio y disponibilidad en cada producto antes de pedir/);
});

test("visible purchase status reflects both stock and WooCommerce purchasability", () => {
  assert.match(app, /live\.is_in_stock === false \? "AGOTADO" : \(live\.is_purchasable === false \? "CONSULTAR EN BARRA" : "DISPONIBLE"\)/);
});

test("the copper primary action uses a legible espresso foreground", () => {
  assert.match(css, /\.kcx-button-primary\s*\{[^}]*color:\s*var\(--kcx-bg\)\s*!important/s);
  assert.ok(contrastRatio("#110e0b", "#b87945") >= 4.5, "espresso on the existing copper token must meet WCAG AA for normal text");
  assert.match(css, /\.kcx-hero-meta\s*\{[^}]*flex-wrap:\s*wrap/s);
});

test("plugin code, documentation and package workflow share version 0.3.4", () => {
  assert.match(php, /Version: 0\.3\.4/);
  assert.match(php, /const VERSION = '0\.3\.4'/);
  assert.match(readme, /\*\*Version:\*\* 0\.3\.4/);
  assert.match(workflow, /koffein-coffee-experience-v0\.3\.4\.zip/);
  assert.match(workflow, /name: koffein-coffee-experience-v0\.3\.4/);
});
