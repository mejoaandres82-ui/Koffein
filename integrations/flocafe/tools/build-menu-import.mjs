#!/usr/bin/env node
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const DEFAULT_MENU = path.join(ROOT, "catalog", "koffein-digital-menu.v15.json");
const DEFAULT_OUT = path.join(ROOT, ".generated", "flocafe-koffein-demo");

function protectSpreadsheetText(value) {
  const text = String(value ?? "");
  return /^[\s]*[=+@-]/.test(text) ? "'" + text : text;
}

export function serializeCsv(rows) {
  return rows.map(row => row.map(value => {
    const text = protectSpreadsheetText(value);
    return '"' + text.replace(/"/g, '""') + '"';
  }).join(",")).join("\r\n") + "\r\n";
}

function tagValue(value) {
  return String(value ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export function buildMenuImport(menu) {
  if (!menu || !Array.isArray(menu.products) || menu.product_count !== menu.products.length) {
    throw new Error("V15 catalogue must contain exactly product_count products");
  }
  const ids = new Set();
  const segments = [];
  const categories = new Map();

  for (const product of menu.products) {
    if (!product.id || !product.name || !product.segment || !product.category) {
      throw new Error("Every product needs id, name, segment and category");
    }
    if (ids.has(product.id)) throw new Error("Duplicate product id: " + product.id);
    ids.add(product.id);
    if (!segments.includes(product.segment)) segments.push(product.segment);
    categories.set(product.segment + "\u0000" + product.category, {
      segment: product.segment, category: product.category
    });
  }

  const categoryRows = [["name","parent","description","color","icon","sort_order"]];
  segments.forEach((segment, index) => categoryRows.push([
    segment, "", "Koffein V15 segment — DEMO / SIMULACIÓN", "", "", index + 1
  ]));
  [...categories.values()].forEach((item, index) => categoryRows.push([
    item.category, item.segment, "Categoría V15 — DEMO / SIMULACIÓN", "", "", index + 1
  ]));

  const productRows = [[
    "id","sku","name","category","category_parent","price","description","cost",
    "tax_category","tax_behavior","cashback_percent","tags","is_active"
  ]];
  let activeDemoProducts = 0;
  let inactiveNeedsReview = 0;

  for (const product of menu.products) {
    const priceIsUsableForDemo =
      product.status === "transcribed" &&
      typeof product.price === "number" &&
      Number.isFinite(product.price) &&
      product.price > 0;
    const active = priceIsUsableForDemo;
    if (active) activeDemoProducts++;
    else inactiveNeedsReview++;

    const tags = [
      "KOFFEIN_OS_DEMO", "SIMULATION", "UNCONFIRMED",
      "SOURCE_" + tagValue(product.status),
      "SEGMENT_" + tagValue(product.segment),
      "COST_NOT_CONFIGURED", "NO_LIVE_ORDERING"
    ];
    if (!active) tags.push("OWNER_REVIEW_REQUIRED");

    const warning = active
      ? "DEMO ONLY. Precio transcrito no verificado por Koffein. Prohibido usar en ventas reales."
      : "DEMO ONLY. Registro pendiente, conflictivo o en rango. Desactivado hasta revisión del propietario.";
    const description = [String(product.description || "").trim(), warning].filter(Boolean).join(" ");

    productRows.push([
      "",
      "KFX-" + tagValue(product.id),
      product.name,
      product.category,
      product.segment,
      active ? product.price.toFixed(2) : "0.00",
      description,
      "",
      "",
      "",
      "",
      tags.join(","),
      active ? "yes" : "no"
    ]);
  }

  return {
    categoriesCsv: serializeCsv(categoryRows),
    productsCsv: serializeCsv(productRows),
    summary: {
      schemaVersion: "1.0.0",
      environment: "DEMO",
      dataLabel: "SIMULATION",
      source: "catalog/koffein-digital-menu.v15.json",
      menuVersion: menu.menu_version ?? "unknown",
      sourceProductCount: menu.products.length,
      segmentCount: segments.length,
      categoryCount: categoryRows.length - 1,
      activeDemoProducts,
      inactiveNeedsReview,
      liveImportAllowed: false,
      costsConfigured: false,
      recipesConfigured: false,
      taxCategoriesVerified: false,
      pricesVerifiedByKoffein: false
    }
  };
}

export function writeMenuImport(menuPath = DEFAULT_MENU, outDir = DEFAULT_OUT) {
  const menu = JSON.parse(readFileSync(menuPath, "utf8"));
  const bundle = buildMenuImport(menu);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, "categories.csv"), bundle.categoriesCsv, "utf8");
  writeFileSync(path.join(outDir, "products.csv"), bundle.productsCsv, "utf8");
  writeFileSync(path.join(outDir, "summary.json"), JSON.stringify(bundle.summary, null, 2) + "\n", "utf8");
  return bundle.summary;
}

function parseArgs(argv) {
  const result = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--menu") result.menu = argv[++i];
    else if (argv[i] === "--out") result.out = argv[++i];
    else if (argv[i] === "--help" || argv[i] === "-h") result.help = true;
    else throw new Error("Unknown argument: " + argv[i]);
  }
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
      console.log("Usage: node integrations/flocafe/tools/build-menu-import.mjs [--menu FILE] [--out DIRECTORY]");
      process.exit(0);
    }
    const summary = writeMenuImport(
      args.menu ? path.resolve(args.menu) : DEFAULT_MENU,
      args.out ? path.resolve(args.out) : DEFAULT_OUT
    );
    console.log(JSON.stringify(summary, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
