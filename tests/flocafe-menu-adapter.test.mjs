import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildMenuImport, serializeCsv, writeMenuImport } from "../integrations/flocafe/tools/build-menu-import.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MENU_PATH = path.join(ROOT, "catalog", "koffein-digital-menu.v15.json");
const menu = JSON.parse(readFileSync(MENU_PATH, "utf8"));

function parseCsv(source) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (char === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += char;
  }
  if (quoted) throw new Error("Unclosed CSV quote");
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

test("V15 has 62 records and FloCafe-compatible product columns", () => {
  const built = buildMenuImport(menu);
  const rows = parseCsv(built.productsCsv);
  assert.equal(menu.product_count, 62);
  assert.equal(rows.length, 63);
  assert.deepEqual(rows[0], [
    "id","sku","name","category","category_parent","price","description","cost",
    "tax_category","tax_behavior","cashback_percent","tags","is_active"
  ]);
  assert.equal(new Set(rows.slice(1).map(row => row[1])).size, 62);
});

test("only transcribed single-price rows are active and only in DEMO", () => {
  const built = buildMenuImport(menu);
  const rows = parseCsv(built.productsCsv).slice(1);
  const active = rows.filter(row => row[12] === "yes");
  const inactive = rows.filter(row => row[12] === "no");
  assert.equal(active.length, 46);
  assert.equal(inactive.length, 16);
  for (const row of active) {
    assert.ok(Number(row[5]) > 0);
    assert.match(row[11], /SIMULATION/);
    assert.match(row[11], /UNCONFIRMED/);
    assert.match(row[6], /DEMO ONLY/);
  }
  for (const row of inactive) {
    assert.equal(row[5], "0.00");
    assert.match(row[11], /OWNER_REVIEW_REQUIRED/);
  }
  assert.equal(built.summary.liveImportAllowed, false);
});

test("no costs, recipes or tax categories are fabricated", () => {
  const rows = parseCsv(buildMenuImport(menu).productsCsv).slice(1);
  for (const row of rows) {
    assert.equal(row[7], "");
    assert.equal(row[8], "");
    assert.equal(row[9], "");
    assert.equal(row[10], "");
  }
});

test("category import preserves the four V15 segments and parent/child categories", () => {
  const rows = parseCsv(buildMenuImport(menu).categoriesCsv);
  const roots = rows.slice(1).filter(row => row[1] === "");
  const children = rows.slice(1).filter(row => row[1] !== "");
  assert.deepEqual(roots.map(row => row[0]), ["Bebidas","Alimentos","Café en grano","Extras"]);
  assert.ok(children.length > 0);
  assert.ok(children.every(row => roots.some(root => root[0] === row[1])));
});

test("CSV serializer handles quotes, accents and spreadsheet-formula payloads", () => {
  const csv = serializeCsv([["name","description"],["Café",'Doble, "intenso"'],["Item",'=HYPERLINK("x")']]);
  const rows = parseCsv(csv);
  assert.deepEqual(rows[1], ["Café",'Doble, "intenso"']);
  assert.ok(rows[2][1].startsWith("'="));
});

test("writer creates a deterministic bundle in an isolated temporary directory", () => {
  const target = mkdtempSync(path.join(os.tmpdir(), "koffein-flocafe-demo-"));
  try {
    const summary = writeMenuImport(MENU_PATH, target);
    const products = readFileSync(path.join(target, "products.csv"), "utf8");
    const categories = readFileSync(path.join(target, "categories.csv"), "utf8");
    const storedSummary = JSON.parse(readFileSync(path.join(target, "summary.json"), "utf8"));
    assert.equal(summary.activeDemoProducts, 46);
    assert.equal(summary.inactiveNeedsReview, 16);
    assert.equal(summary.liveImportAllowed, false);
    assert.ok(products.includes("KFX-CAPPUCCINO"));
    assert.ok(categories.includes("Bebidas"));
    assert.deepEqual(storedSummary, summary);
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
});


test("integration preserves FloCafe's protected Demo seed workflow", () => {
  const demoPolicy = readFileSync(
    new URL("../upstream/flocafe/docs/architecture/demo-mode.md", import.meta.url),
    "utf8"
  );
  assert.ok(demoPolicy.includes("Copy of this store"));
  assert.ok(demoPolicy.includes("403") && demoPolicy.includes("demo_mode"));
  assert.ok(demoPolicy.includes("own database and folder"));
});


test("Koffein CSV headers match the pinned FloCafe upstream import templates", () => {
  const upstreamCsv = readFileSync(
    new URL("../upstream/flocafe/main/routes/menu-csv.ts", import.meta.url),
    "utf8"
  );
  assert.ok(upstreamCsv.includes("'name,parent,description,color,icon,sort_order'"));
  assert.ok(upstreamCsv.includes("'id,sku,name,category,category_parent,price,description,cost,tax_category,tax_behavior,cashback_percent,tags,is_active'"));
});
