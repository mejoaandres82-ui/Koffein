import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const php = read("../wordpress-plugin/koffein-coffee-experience/koffein-coffee-experience.php");
const css = read("../wordpress-plugin/koffein-coffee-experience/assets/seasonal/winter-2026/winter-rituals.css");
const js = read("../wordpress-plugin/koffein-coffee-experience/assets/seasonal/winter-2026/winter-rituals.js");
const svg = read("../wordpress-plugin/koffein-coffee-experience/assets/seasonal/winter-2026/sparkles.svg");
const doc = read("../docs/WINTER_RITUALS_2026.md");
const pluginReadme = read("../wordpress-plugin/koffein-coffee-experience/README.md");

test("Winter Rituals is opt-in and configurable by a WordPress administrator", () => {
  assert.match(php, /const WINTER_OPTION = 'kcx_winter_rituals_2026_enabled'/);
  assert.match(php, /add_options_page\(/);
  assert.match(php, /register_setting\(/);
  assert.match(php, /current_user_can\('manage_options'\)/);
  assert.match(php, /get_option\(self::WINTER_OPTION, '0'\) === '1'/);
  assert.match(php, /if \(\$winter_enabled\) \{[\s\S]*?wp_enqueue_style\(self::WINTER_STYLE_HANDLE\)[\s\S]*?wp_enqueue_script\(self::WINTER_SCRIPT_HANDLE\)/);
  assert.match(php, /data-kcx-seasonal="winter-2026"/);
});
test("the seasonal initializer decorates only the existing Koffein hero", () => {
  assert.match(js, /data-kcx-seasonal="winter-2026"/);
  assert.match(js, /\.kcx-hero-copy/);
  assert.match(js, /\.kcx-hero-visual/);
  assert.match(js, /WINTER RITUALS · 2026/);
  assert.match(js, /MutationObserver/);
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|dataLayer|wc\/store/);
});
test("seasonal CSS is brand-scoped and leaves commerce controls untouched", () => {
  assert.match(css, /\.kcx-root \.kcx-app\.kcx-winter-2026/);
  assert.match(css, /#d8b78e/);
  assert.match(css, /rgba\(184,\s*121,\s*69/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.doesNotMatch(css, /\.kcx-button|\.kcx-product-card|\.kcx-cart/);
});
test("the reused SVG is locally hosted, recolored and attributed", () => {
  assert.match(svg, /stroke="#D8B78E"/);
  assert.match(doc, /Tabler Icons — sparkles/);
  assert.match(doc, /MIT License/);
  assert.match(doc, /Copyright \(c\) 2020-2026 Paweł Kuna/);
  assert.match(pluginReadme, /Settings → Koffein Experience/);
});
