import { readFile, appendFile } from "node:fs/promises";
import { fetchStorefrontCatalog } from "../assets/js/koffein-woocommerce-storefront.v13.mjs";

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

const summary = [];
summary.push("## Koffein WooCommerce Store API — read-only probe");
summary.push("");
summary.push("Consulta de productos públicos por SKU. No crea carritos, pedidos ni pagos.");
summary.push("");
summary.push("| Producto | SKU | Resultado | ID detectado |");
summary.push("|---|---|---|---:|");

if (report.items?.length) {
  for (const item of report.items) {
    summary.push(
      "| " + item.mappingId +
      " | " + item.sku +
      " | " + item.state +
      " | " + (item.live?.id ?? "—") + " |"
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
summary.push("Los ID detectados son efímeros para esta verificación y no se escriben al mapping. La tienda sigue siendo la fuente de verdad de precios, variantes y stock.");

console.log(JSON.stringify(report, null, 2));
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
