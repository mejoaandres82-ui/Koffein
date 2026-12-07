import assert from "node:assert/strict";
import {
  DEFAULT_STORE_API_BASE,
  buildSkuQueryUrl,
  reconcileStoreProducts,
  fetchStorefrontCatalog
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

console.log("PASS: WooCommerce Store API SKU matching, identity, availability and safe read-only request tests.");
