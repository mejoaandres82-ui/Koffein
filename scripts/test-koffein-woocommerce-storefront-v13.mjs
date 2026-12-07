import assert from "node:assert/strict";
import {
  DEFAULT_STORE_API_BASE,
  buildSkuQueryUrl,
  buildVariationQueryUrl,
  summarizeStoreVariations,
  formatVariationLabel,
  reconcileStoreProducts,
  fetchStorefrontCatalog,
  fetchProductVariations
} from "../assets/js/koffein-woocommerce-storefront.v13.mjs";

const mapping = {
  products: {
    bourbune: {
      sku: "KFF-PUE-NAT-BAM",
      slug: "cafe-bourbune-ambar-natural-puebla",
      url: "https://koffein.mx/product/cafe-bourbune-ambar-natural-puebla/"
    },
    altamirano: {
      sku: "KFF-VER-MED-DAL",
      slug: "cafe-dinastia-altamirano-lavado-veracruz",
      url: "https://koffein.mx/product/cafe-dinastia-altamirano-lavado-veracruz/"
    }
  }
};

const liveProducts = [
  {
    id: 4101,
    sku: "KFF-PUE-NAT-BAM",
    name: "Bourbune Ámbar",
    slug: "cafe-bourbune-ambar-natural-puebla",
    permalink: "https://koffein.mx/product/cafe-bourbune-ambar-natural-puebla/",
    type: "variable",
    has_options: true,
    is_in_stock: true,
    is_purchasable: true
  },
  {
    id: 4102,
    sku: "KFF-VER-MED-DAL",
    name: "Dinastía Altamirano",
    slug: "cafe-dinastia-altamirano-lavado-veracruz",
    permalink: "https://koffein.mx/product/cafe-dinastia-altamirano-lavado-veracruz/",
    type: "variable",
    has_options: true,
    is_in_stock: false,
    is_purchasable: false
  }
];

const url = new URL(buildSkuQueryUrl(DEFAULT_STORE_API_BASE, ["KFF-PUE-NAT-BAM", "KFF-VER-MED-DAL"]));
assert.equal(url.pathname, "/wp-json/wc/store/v1/products");
assert.equal(url.searchParams.get("sku"), "KFF-PUE-NAT-BAM,KFF-VER-MED-DAL");
assert.equal(url.searchParams.get("per_page"), "100");

const reconciled = reconcileStoreProducts(mapping, liveProducts);
assert.equal(reconciled[0].state, "available");
assert.equal(reconciled[0].live.id, 4101);
assert.equal(reconciled[0].live.hasOptions, true);
assert.equal(reconciled[1].state, "out_of_stock");

assert.equal(reconcileStoreProducts(mapping, [])[0].state, "sku_not_found");
assert.equal(
  reconcileStoreProducts(mapping, [liveProducts[0], { ...liveProducts[0], id: 4999 }])[0].state,
  "duplicate_sku"
);
assert.equal(
  reconcileStoreProducts(mapping, [{ ...liveProducts[0], slug: "wrong-product" }])[0].state,
  "identity_mismatch"
);
assert.equal(
  reconcileStoreProducts(mapping, [{ ...liveProducts[0], permalink: "https://example.com/product/" }])[0].state,
  "identity_mismatch"
);
assert.equal(
  reconcileStoreProducts(mapping, [{ ...liveProducts[0], id: 0 }])[0].state,
  "invalid_product_id"
);
assert.throws(
  () => buildSkuQueryUrl("http://koffein.mx/wp-json/wc/store/v1", ["SKU"]),
  /HTTPS/
);

let requestedUrl = "";
let requestInit = null;
const report = await fetchStorefrontCatalog({
  mapping,
  fetchImpl: async (requestUrl, init) => {
    requestedUrl = requestUrl;
    requestInit = init;
    return { ok: true, status: 200, json: async () => liveProducts };
  }
});
assert.equal(report.state, "connected");
assert.equal(report.items.length, 2);
assert.equal(requestInit.credentials, "omit");
assert.equal(requestInit.method, "GET");
assert.equal(requestInit.headers.Accept, "application/json");
assert.equal(new URL(requestedUrl).searchParams.get("sku"), "KFF-PUE-NAT-BAM,KFF-VER-MED-DAL");

await assert.rejects(
  fetchStorefrontCatalog({
    mapping,
    fetchImpl: async () => ({ ok: false, status: 403 })
  }),
  /HTTP 403/
);

await assert.rejects(
  fetchStorefrontCatalog({
    mapping,
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ products: [] }) })
  }),
  /formato inesperado/
);


const variationUrl = new URL(buildVariationQueryUrl(DEFAULT_STORE_API_BASE, 4101));
assert.equal(variationUrl.pathname, "/wp-json/wc/store/v1/products");
assert.equal(variationUrl.searchParams.get("type"), "variation");
assert.equal(variationUrl.searchParams.get("parent"), "4101");
assert.equal(variationUrl.searchParams.get("per_page"), "100");
assert.throws(() => buildVariationQueryUrl(DEFAULT_STORE_API_BASE, 0), /entero positivo/);
assert.throws(() => buildVariationQueryUrl("http://koffein.mx/wp-json/wc/store/v1", 4101), /HTTPS/);

const normalizedVariations = summarizeStoreVariations(4101, [
  {
    id: 5101,
    sku: "KFF-PUE-NAT-BAM-250-WHOLE",
    variation: "Peso: 250 g, Molido: En grano",
    attributes: [{ name: "Peso", value: "250 g" }, { name: "Molido", value: "En grano" }],
    is_in_stock: true,
    is_purchasable: true
  }
]);
assert.equal(normalizedVariations.state, "variations_found");
assert.equal(normalizedVariations.variations[0].id, 5101);
assert.equal(normalizedVariations.variations[0].attributes.length, 2);
assert.equal(formatVariationLabel(normalizedVariations.variations[0]), "250 g");
assert.equal(formatVariationLabel({ label: "", attributes: [{ name: "Molienda", value: "En grano" }] }), "En grano");

assert.equal(summarizeStoreVariations(4101, []).state, "no_variations_returned");

let variationRequest = null;
const variationReport = await fetchProductVariations({
  parentId: 4101,
  fetchImpl: async (requestUrl, init) => {
    variationRequest = { url: requestUrl, init };
    return {
      ok: true,
      status: 200,
      json: async () => [{
        id: 5101,
        sku: "KFF-PUE-NAT-BAM-250-WHOLE",
        variation: "Peso: 250 g, Molido: En grano",
        attributes: [{ name: "Peso", value: "250 g" }],
        is_in_stock: true,
        is_purchasable: true
      }]
    };
  }
});
assert.equal(variationReport.count, 1);
assert.equal(variationReport.parentId, 4101);
assert.equal(variationRequest.init.credentials, "omit");
assert.equal(new URL(variationRequest.url).searchParams.get("parent"), "4101");
await assert.rejects(
  fetchProductVariations({
    parentId: 4101,
    fetchImpl: async () => ({ ok: false, status: 403 })
  }),
  /HTTP 403/
);

console.log("PASS: WooCommerce Store API product/variation SKU, identity, parent, availability and credential-free GET tests.");
