import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const script = readFileSync(path.join(ROOT, "scripts/setup-koffein-os-demo.ps1"), "utf8");
const guide = readFileSync(path.join(ROOT, "docs/KOFFEIN_OS_LOCAL_DEMO_GUIDE.md"), "utf8");

test("Windows bootstrap pins the reviewed FloCafe source and runtime version", () => {
  assert.match(script, /5efbb9e8ce332e896fed9fc355f938ed1e8aaf62/);
  assert.match(script, /22\.12\.0/);
  assert.match(script, /version -ne "3\.16\.0"/);
  assert.match(script, /license -ne "MIT"/);
});

test("bootstrap checks local service ports and does not terminate other processes", () => {
  assert.match(script, /Get-NetTCPConnection/);
  assert.match(script, /3001, 3002, 3003/);
  assert.match(script, /No process was terminated/);
  assert.doesNotMatch(script, /Stop-Process/);
  assert.doesNotMatch(script, /taskkill/);
});

test("bootstrap generates Koffein demo import before launching FloCafe", () => {
  assert.match(script, /build-menu-import\.mjs/);
  assert.match(script, /npm run dev/);
  assert.match(script, /Assert-PortsFree/);
  assert.match(guide, /Start → Copy of this store/);
  assert.match(guide, /CSV import is blocked once built-in Demo mode is active/);
});

test("runbook keeps the POS demo isolated from actual Koffein data and payments", () => {
  assert.match(guide, /no real data or credentials/i);
  assert.match(guide, /payment simulator/i);
  assert.match(guide, /does not call FloCafe or change its inventory/i);
  assert.match(guide, /Not yet connected/i);
});
