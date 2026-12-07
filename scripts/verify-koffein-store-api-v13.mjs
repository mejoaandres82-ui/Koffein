import { readFile, appendFile } from "node:fs/promises";
import { fetchStorefrontCatalog, fetchProductVariations } from "../assets/js/koffein-woocommerce-storefront.v13.mjs";

const mappingUrl = new URL("../catalog/koffein-online-store-mapping.v13.json", import.meta.url);
const mapping = JSON.parse(await readFile(mappingUrl, "utf8"));
let report;

try {
  report = await fetchStorefrontCatalog({ mapping });
} catch (error) {
  report = {
    state: "unreachable",
    checkedAt: new Date().toISOString(),
    error: error instanceof Error ? error.message : String(error),
    items: []
  };
}

const variationReports = [];
if (report.state === "connected") {
  for (const item of report.items || []) {
    if (!item.live?.id || item.live.type !== "variable") continue;
    try {
      const variationReport = await fetchProductVariations({ parentId: item.live.id });
      variationReports.push({
        mappingId: item.mappingId,
        sku: item.sku,
        ...variationReport
      });
    } catch (error) {
      variationReports.push({
        mappingId: item.mappingId,
        sku: item.sku,
        parentId: item.live.id,
        state: "variation_lookup_failed",
        count: 0,
        error: error instanceof Error ? error.message : String(error),
        variations: []
      });
    }
  }
}

const summary = [];
summary.push("## Koffein WooCommerce Store API — read-only probe");
summary.push("");
summary.push("Consulta de productos públicos por SKU. No crea carritos, pedidos ni pagos.");
summary.push("");
summary.push("| Producto | SKU | Resultado | ID padre | Variaciones | IDs de variación |");
summary.push("|---|---|---|---:|---:|---|");

if (report.items?.length) {
  for (const item of report.items) {
    summary.push(
      "| " + item.mappingId +
      " | " + item.sku +
      " | " + item.state +
      " | " + (item.live?.id ?? "—") +
      " | " + (variationReports.find(v => v.mappingId === item.mappingId)?.count ?? "—") +
      " | " + (variationReports.find(v => v.mappingId === item.mappingId)?.variations?.map(v => v.id).join(", ") || "—") + " |"
    );
  }
} else {
  summary.push("| Catálogo | — | " + report.state + " | — |");
}

summary.push("");
summary.push("Consultado: " + report.checkedAt);
summary.push("Estado de conexión: **" + report.state + "**");
if (report.error) summary.push("Detalle: " + report.error);
summary.push("");

summary.push("");
summary.push("### Variaciones públicas por producto padre");
summary.push("");
summary.push("| Producto | Estado | Cantidad | ID variación | Etiqueta/atributos | SKU variante | Stock |");
summary.push("|---|---|---:|---:|---|---|---|");
for (const group of variationReports) {
  if (!group.variations.length) {
    summary.push("| " + group.mappingId + " | " + group.state + " | 0 | — | — | — | — |");
    continue;
  }
  for (const variant of group.variations) {
    const attrs = variant.attributes.map(attribute => [attribute.name, attribute.value].filter(Boolean).join(": ")).filter(Boolean).join("; ");
    summary.push(
      "| " + group.mappingId +
      " | " + group.state +
      " | " + group.count +
      " | " + variant.id +
      " | " + (attrs || variant.label || "—") +
      " | " + (variant.sku || "—") +
      " | " + (variant.isInStock === null ? "sin dato" : (variant.isInStock ? "disponible" : "sin stock")) + " |"
    );
  }
}

summary.push("Los ID padre y de variación detectados son efímeros para esta verificación y no se escriben al mapping. La tienda sigue siendo la fuente de verdad de precios, variantes y stock.");

console.log(JSON.stringify({ catalog: report, variations: variationReports }, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) {
  await appendFile(process.env.GITHUB_STEP_SUMMARY, summary.join("\n") + "\n", "utf8");
}

const unresolved = report.state !== "connected" ||
  report.items?.some(item => !["available", "out_of_stock", "not_purchasable", "availability_unknown"].includes(item.state));

if (unresolved) {
  console.warn("::warning::Store API no verificada completamente. Se mantiene el handoff a las fichas oficiales.");
  if (process.argv.includes("--strict")) process.exitCode = 1;
} else {
  console.log("Store API respondió y los SKU pasaron la comprobación de identidad.");
}
