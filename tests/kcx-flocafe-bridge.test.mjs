import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const php = read("../wordpress-plugin/koffein-coffee-experience/includes/class-kcx-flocafe-bridge.php");
const entry = read("../wordpress-plugin/koffein-coffee-experience/koffein-coffee-experience.php");
const premiumWorkflow = read("../.github/workflows/koffein-premium-experience-validation.yml");

test("the FloCafe bridge is bootstrapped from the installable WordPress plugin", () => {
  assert.match(entry, /includes\/class-kcx-flocafe-bridge\.php/);
  assert.match(entry, /KCX_FloCafe_Bridge::init\(\)/);
});

test("all bridge mutations are staff-only admin-post actions protected by nonces", () => {
  for (const action of [
    "admin_post_kcx_flocafe_save_settings",
    "admin_post_kcx_flocafe_post_movement",
    "admin_post_kcx_flocafe_retry_posting",
    "admin_post_kcx_flocafe_process_pending",
  ]) {
    assert.ok(php.includes(action), "missing admin action: " + action);
  }
  assert.match(php, /const CAPABILITY = 'manage_woocommerce'/);
  assert.match(php, /check_admin_referer\('kcx_flocafe_post_movement'\)/);
  assert.match(php, /check_admin_referer\('kcx_flocafe_save_settings'\)/);
});

test("API credentials are encrypted at rest and never exposed through the public plugin bootstrap", () => {
  assert.match(php, /openssl_encrypt\([\s\S]*'aes-256-gcm'/);
  assert.match(php, /openssl_decrypt\([\s\S]*'aes-256-gcm'/);
  assert.match(php, /wp_salt\('auth'\)/);
  assert.match(php, /'api_key_encrypted'/);
  assert.doesNotMatch(entry, /api_key_encrypted|supplies:write/);
});

test("the bridge requires HTTPS, verifies TLS and disables bearer-authenticated redirects", () => {
  assert.match(php, /strtolower\(\$parts\['scheme'\]\) !== 'https'/);
  assert.match(php, /'sslverify' => true/);
  assert.match(php, /'redirection' => 0/);
  assert.match(php, /'Authorization' => 'Bearer ' \./);
  assert.match(php, /'Idempotency-Key' => \$posting->idempotency_key/);
  assert.match(php, /\/api\/integrations\/v1\/supplies\//);
});

test("the outbox persists exact JSON and derives a stable key from supply, operation and source reference", () => {
  assert.match(php, /CREATE TABLE \{\$table\}[\s\S]*request_json longtext NOT NULL/);
  assert.match(php, /UNIQUE KEY idempotency_key/);
  assert.match(php, /'status' => 'queued'/);
  assert.match(php, /'source_reference' => \$validated\['source_reference'\]/);
  assert.match(php, /private static function idempotency_key\(\$validated\)[\s\S]*return hash\('sha256', \$identity\)/);
  assert.match(php, /duplicate_source_reference/);
  assert.match(php, /private static function schedule_pending_postings/);
});

test("receipt and supplier-return payloads match the FloCafe API schema", () => {
  assert.match(php, /'movement_type' => 'receive'[\s\S]*'total_cost_minor' => \$amount_minor/);
  assert.match(php, /'movement_type' => 'adjustment'[\s\S]*'quantity' => -\$quantity[\s\S]*'credit_total_minor' => \$amount_minor/);
  assert.match(php, /scope supplies:write/);
  assert.match(php, /strlen\(\$unit\) > 16/);
});

test("only transport failures, 429 and 5xx retry; permanent 4xx outcomes require review", () => {
  assert.match(php, /if \(\$http_status === 429 \|\| \$http_status >= 500\)/);
  assert.match(php, /'status' => 'needs_review'/);
  assert.match(php, /no habrá reintento automático/);
  assert.match(php, /misma clave idempotente/);
});

test("the connector does not infer raw-material receipts from WooCommerce stock changes", () => {
  assert.match(php, /not a WooCommerce stock synchronizer/i);
  assert.doesNotMatch(php, /woocommerce_update_product_stock|woocommerce_product_set_stock/);
});

test("the premium build lints the bridge and packages the new release version", () => {
  assert.match(premiumWorkflow, /php -l wordpress-plugin\/koffein-coffee-experience\/includes\/class-kcx-flocafe-bridge\.php/);
  assert.match(premiumWorkflow, /tests\/kcx-flocafe-bridge\.test\.mjs/);
  assert.match(premiumWorkflow, /v0\.3\.5/);
});
